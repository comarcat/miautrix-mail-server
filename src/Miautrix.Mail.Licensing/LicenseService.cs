using System.Security.Cryptography;
using System.Text;
using Miautrix.Licensing.Client;
using Miautrix.Mail.Application.Licensing;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.Licensing;

public sealed record LicensingOptions(string BaseUrl, int CommunityMaxUsers)
{
    public static LicensingOptions FromEnvironment()
    {
        var url = Environment.GetEnvironmentVariable("MIAUTRIX_LICENSING_URL") ?? "https://licensing-api.miautrix.tech";
        if (!Uri.TryCreate(url, UriKind.Absolute, out var parsed) || parsed.Scheme is not ("https" or "http"))
            throw new InvalidOperationException("MIAUTRIX_LICENSING_URL must be an absolute HTTP(S) URL.");
        var capValue = Environment.GetEnvironmentVariable("MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS");
        var cap = string.IsNullOrWhiteSpace(capValue) ? 5 : int.TryParse(capValue, out var parsedCap) ? parsedCap : -1;
        if (cap < 1) throw new InvalidOperationException("MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS must be a positive integer.");
        return new LicensingOptions(parsed.ToString().TrimEnd('/'), cap);
    }
}

/// <summary>Supplies the public key used to verify signed license files.</summary>
public interface ILicensePublicKeyProvider
{
    string PublicKeyPem { get; }
}

/// <summary>Production public key. Keep this bound to the vendored client key in every host.</summary>
public sealed class EmbeddedLicensePublicKeyProvider : ILicensePublicKeyProvider
{
    public string PublicKeyPem => Keys.LicensingPublicKeyPem;
}

/// <summary>The HTTP boundary around the vendored activation API. Tests may replace this boundary.</summary>
public interface ILicensingApiClient
{
    Task<(int HttpStatus, ApiResult Result)> ActivateAsync(ActivateRequest request, CancellationToken ct);
    Task<(int HttpStatus, ApiResult Result)> CheckinAsync(CheckinRequest request, CancellationToken ct);
}

public sealed class LicensingApiClient(LicensingOptions options) : ILicensingApiClient
{
    public async Task<(int HttpStatus, ApiResult Result)> ActivateAsync(ActivateRequest request, CancellationToken ct)
    {
        using var client = new ActivationApiClient(options.BaseUrl);
        return await client.ActivateAsync(request, ct);
    }

    public async Task<(int HttpStatus, ApiResult Result)> CheckinAsync(CheckinRequest request, CancellationToken ct)
    {
        using var client = new ActivationApiClient(options.BaseUrl);
        return await client.CheckinAsync(request, ct);
    }
}

public sealed class LicenseService : ILicenseService
{
    private readonly AppDbContext _db;
    private readonly ILicensingApiClient _api;
    private readonly IHardwareFingerprintProvider _hardware;
    private readonly IDataProtector _protector;
    private readonly LicensingOptions _options;
    private readonly ILogger<LicenseService> _logger;
    private readonly ILicensePublicKeyProvider _publicKey;

    public LicenseService(AppDbContext db, ILicensingApiClient api, IHardwareFingerprintProvider hardware,
        IDataProtectionProvider protection, LicensingOptions options, ILogger<LicenseService> logger,
        ILicensePublicKeyProvider publicKey)
    {
        _db = db; _api = api; _hardware = hardware; _options = options; _logger = logger;
        _publicKey = publicKey;
        _protector = protection.CreateProtector("Miautrix.Mail.Licensing.v1");
    }

    public async Task<LicenseStatusDto> GetStatusAsync(CancellationToken ct = default)
    {
        var license = await GetLicenseAsync(ct);
        if (license is not null) await ApplyLocalExpiryAsync(license, ct);
        return await ToStatusAsync(license, ct);
    }

    public async Task<LicenseStatusDto> ActivateAsync(string licenseKey, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(licenseKey)) throw new ArgumentException("A license key is required.", nameof(licenseKey));
        var license = await GetOrCreateLicenseAsync(ct);
        var fingerprint = _hardware.Read();
        try
        {
            var request = new ActivateRequest
            {
                LicenseKey = licenseKey.Trim(), InstallGuid = license.InstallGuid, Hardware = fingerprint,
                AppVersion = typeof(LicenseService).Assembly.GetName().Version?.ToString() ?? "unknown",
                ClientTimestampUtc = DateTime.UtcNow, VersionId = null
            };
            var (_, result) = await _api.ActivateAsync(request, ct);
            var code = result.Code.ToString();
            if (code == "PendingReview")
            {
                await AddEventAsync("warning", code, "Activation requires licensing administrator review.", ct);
                license.LastResultCode = code;
                await _db.SaveChangesAsync(ct);
            }
            else if (code == "LicenseRevoked" || (code == "Locked" && (result.Data?.Reason?.Contains("revok", StringComparison.OrdinalIgnoreCase) ?? false)))
            {
                license.Status = "Suspended"; license.LastResultCode = code;
                await AddEventAsync("suspended", code, "The licensing service rejected this activation.", ct);
                await _db.SaveChangesAsync(ct);
            }
            else if (result.Success && result.Data?.LicenseFileBase64 is { Length: > 0 } file)
            {
                LicenseFileContents verified;
                try { verified = VerifyFile(file, fingerprint); }
                catch (CryptographicException)
                {
                    license.LastResultCode = "InvalidLicenseFile";
                    await AddEventAsync("failure", "InvalidLicenseFile", "Activation returned a license file that failed verification.", ct);
                    await _db.SaveChangesAsync(ct);
                    return await ToStatusAsync(license, ct);
                }
                license.ActivationId = result.Data.ActivationId;
                license.LicenseKeyEncrypted = _protector.Protect(licenseKey.Trim());
                license.LicenseKeyHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(licenseKey.Trim())));
                license.MaskedKey = MaskKey(licenseKey.Trim());
                license.LicenseFile = _protector.Protect(file);
                license.Edition = MapEdition(verified.VersionName);
                license.Status = verified.Status.Equals("pending_review", StringComparison.OrdinalIgnoreCase) ? "PendingReview" : "Active";
                license.VersionId = verified.VersionId; license.ProductId = verified.ProductId;
                license.MaxUsers = verified.MaxUsers; license.SubscriptionExpiryUtc = ToOffset(verified.SubscriptionExpiryUtc);
                license.LastCheckinAt = DateTimeOffset.UtcNow;
                license.NextCheckinAt = DateTimeOffset.UtcNow.Add(LicenseCheckinSchedule.FromSignedIntervalHours(verified.Policy?.CheckIntervalHours ?? 24));
                license.LastResultCode = code;
                await AddEventAsync("activated", code, "License activation succeeded and its signature and hardware were verified.", ct);
                await _db.SaveChangesAsync(ct);
            }
            else
            {
                license.LastResultCode = code;
                var serverError = code == "ServerError";
                if (serverError && license.LicenseFile is not null)
                {
                    try { ScheduleRetry(license, VerifyFile(_protector.Unprotect(license.LicenseFile), fingerprint)); }
                    catch (CryptographicException) { }
                }
                await AddEventAsync(serverError ? "warning" : "failure", code,
                    serverError ? "Licensing service failed; the previous verified license remains in effect." : SafeMessage(result.Message), ct);
                await _db.SaveChangesAsync(ct);
            }
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning("Licensing service is unreachable during activation: {Message}", ex.Message);
            license.LastResultCode = "Unreachable";
            await AddEventAsync("warning", "Unreachable", "Licensing service could not be reached; the previous verified license remains in effect.", ct);
            await _db.SaveChangesAsync(ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning("Licensing service activation request timed out.");
            license.LastResultCode = "Unreachable";
            await AddEventAsync("warning", "Unreachable", "Licensing service timed out; the previous verified license remains in effect.", ct);
            await _db.SaveChangesAsync(ct);
        }
        return await GetStatusAsync(ct);
    }

    public async Task<LicenseStatusDto> CheckinAsync(CancellationToken ct = default)
    {
        var license = await GetLicenseAsync(ct);
        if (license?.ActivationId is null || license.LicenseFile is null) return await ToStatusAsync(license, ct);
        var fingerprint = _hardware.Read();
        LicenseFileContents signed;
        try
        {
            signed = VerifyFile(_protector.Unprotect(license.LicenseFile), fingerprint);
        }
        catch (CryptographicException)
        {
            var alreadyRecorded = license.Status == "Suspended" && license.LastResultCode == "InvalidLicenseFile";
            license.Status = "Suspended";
            license.LastResultCode = "InvalidLicenseFile";
            license.NextCheckinAt = DateTimeOffset.UtcNow.AddHours(1);
            if (!alreadyRecorded)
            {
                await AddEventAsync("failure", "InvalidLicenseFile",
                    "The stored license file failed verification; re-activate the license key to restore service.", ct);
            }
            await _db.SaveChangesAsync(ct);
            return await GetStatusAsync(ct);
        }
        try
        {
            var request = new CheckinRequest
            {
                ActivationId = license.ActivationId.Value, InstallGuid = license.InstallGuid,
                Hardware = fingerprint, LastLocalStatus = license.Status, ClientTimestampUtc = DateTime.UtcNow
            };
            var (_, result) = await _api.CheckinAsync(request, ct);
            var code = result.Code.ToString();
            license.LastCheckinAt = DateTimeOffset.UtcNow; license.LastResultCode = code;
            if (code == "PendingReview")
            {
                ScheduleRetry(license, signed);
                await AddEventAsync("warning", code, "License is pending review; the previous verified state remains active.", ct);
            }
            else if (code == "LicenseRevoked" || (code == "Locked" && (result.Data?.Reason?.Contains("revok", StringComparison.OrdinalIgnoreCase) ?? false)))
            {
                license.Status = "Suspended";
                ScheduleRetry(license, signed);
                await AddEventAsync("suspended", code, "License is revoked or expired beyond its grace period; mail services are suspended.", ct);
            }
            else if (result.Success && result.Data?.LicenseFileBase64 is { Length: > 0 } file)
            {
                LicenseFileContents refreshed;
                try { refreshed = VerifyFile(file, fingerprint); }
                catch (CryptographicException)
                {
                    license.LastResultCode = "InvalidLicenseFile";
                    ScheduleRetry(license, signed);
                    await AddEventAsync("failure", "InvalidLicenseFile", "Check-in returned a license file that failed verification; the previous verified license remains in effect.", ct);
                    await _db.SaveChangesAsync(ct);
                    return await GetStatusAsync(ct);
                }
                license.LicenseFile = _protector.Protect(file);
                license.Edition = MapEdition(refreshed.VersionName); license.VersionId = refreshed.VersionId;
                license.ProductId = refreshed.ProductId; license.MaxUsers = refreshed.MaxUsers;
                license.SubscriptionExpiryUtc = ToOffset(refreshed.SubscriptionExpiryUtc);
                license.Status = refreshed.Status.Equals("pending_review", StringComparison.OrdinalIgnoreCase) ? "PendingReview" : "Active";
                license.NextCheckinAt = DateTimeOffset.UtcNow.Add(LicenseCheckinSchedule.FromSignedIntervalHours(refreshed.Policy?.CheckIntervalHours ?? signed.Policy?.CheckIntervalHours ?? 24));
                await AddEventAsync("checkin", code, "License check-in succeeded and the refreshed signature and hardware were verified.", ct);
            }
            else
            {
                ScheduleRetry(license, signed);
                var serverError = code is "ServerError" or "RateLimited" || (int)result.Code == 0;
                if (!serverError && !Enum.IsDefined(result.Code))
                    await AddEventAsync("failure", code, "Licensing service returned an unrecognized result code.", ct);
                else
                    await AddEventAsync("warning", code, "Licensing service could not validate the license; the last verified license remains in effect.", ct);
            }
            await ApplyLocalExpiryAsync(license, ct);
            await _db.SaveChangesAsync(ct);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning("Licensing service is unreachable during check-in: {Message}", ex.Message);
            license.LastResultCode = "Unreachable";
            ScheduleRetry(license, signed);
            await AddEventAsync("warning", "Unreachable", "Licensing service could not be reached; the last verified license remains in effect.", ct);
            await ApplyLocalExpiryAsync(license, ct); await _db.SaveChangesAsync(ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning("Licensing service check-in request timed out.");
            license.LastResultCode = "Unreachable";
            ScheduleRetry(license, signed);
            await AddEventAsync("warning", "Unreachable", "Licensing service timed out; the last verified license remains in effect.", ct);
            await ApplyLocalExpiryAsync(license, ct); await _db.SaveChangesAsync(ct);
        }
        return await GetStatusAsync(ct);
    }

    public async Task<LicenseStatusDto> DeactivateAsync(CancellationToken ct = default)
    {
        var license = await GetLicenseAsync(ct);
        if (license is null) return await ToStatusAsync(null, ct);
        license.LicenseKeyEncrypted = null; license.LicenseKeyHash = null; license.MaskedKey = null;
        license.ActivationId = null; license.LicenseFile = null; license.Edition = "Community";
        license.VersionId = null; license.ProductId = null; license.MaxUsers = null;
        license.Status = "Community"; license.SubscriptionExpiryUtc = null;
        license.LastCheckinAt = null; license.NextCheckinAt = null; license.LastResultCode = "Deactivated";
        await AddEventAsync("deactivated", "Deactivated", "The local license was deactivated; this does not modify mailbox data.", ct);
        await _db.SaveChangesAsync(ct);
        return await ToStatusAsync(license, ct);
    }

    public Task CheckinAtStartupAsync(CancellationToken ct = default) => CheckinAsync(ct);

    public async Task RecordAdminActionAsync(Guid tenantId, Guid userId, string action, CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        _db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(), TenantId = tenantId, ActorId = userId, Action = $"license.{action}",
            TargetType = "installation_license", DetailsJson = "{}", CreatedAt = now, UpdatedAt = now
        });
        await _db.SaveChangesAsync(ct);
    }

    public async Task<bool> IsSuspendedAsync(CancellationToken ct = default)
    {
        var license = await GetLicenseAsync(ct);
        if (license is null) return false;
        await ApplyLocalExpiryAsync(license, ct);
        return string.Equals(license.Status, "Suspended", StringComparison.OrdinalIgnoreCase);
    }

    private async Task ApplyLocalExpiryAsync(InstallationLicense license, CancellationToken ct)
    {
        if (license.LicenseFile is null || license.Status == "Suspended") return;
        LicenseFileContents signed;
        try { signed = VerifyFile(_protector.Unprotect(license.LicenseFile), _hardware.Read()); }
        catch (CryptographicException)
        {
            license.Status = "Suspended";
            license.LastResultCode = "InvalidLicenseFile";
            await AddEventAsync("suspended", "InvalidLicenseFile", "Stored license verification failed; mail services are suspended.", ct);
            await _db.SaveChangesAsync(ct);
            return;
        }
        var graceDays = signed.Policy?.SubscriptionGraceDays ?? signed.Policy?.GraceDays ?? 0;
        if (signed.SubscriptionExpiryUtc is { } expiry && DateTime.UtcNow > expiry.AddDays(graceDays))
        {
            license.Status = "Suspended";
            license.LastResultCode = "LicenseExpired";
            await AddEventAsync("suspended", "LicenseExpired", "Subscription expired beyond its signed grace period; mail services are suspended.", ct);
            await _db.SaveChangesAsync(ct);
        }
    }

    private LicenseFileContents VerifyFile(string file, HardwareInfo hardware)
    {
        try
        {
            using var rsa = RSA.Create(); rsa.ImportFromPem(_publicKey.PublicKeyPem);
            var parsed = LicenseFile.VerifyAndParse(file, rsa);
            if (!parsed.SignatureVerified || !parsed.MatchesHardware(hardware))
                throw new CryptographicException("License signature or hardware verification failed.");
            return parsed;
        }
        catch (Exception)
        {
            // Parser details may include source data. Never let the signed XML or key escape in logs.
            throw new CryptographicException("License signature or hardware verification failed.");
        }
    }

    private async Task<InstallationLicense?> GetLicenseAsync(CancellationToken ct)
    {
        // Hosted listeners keep a scoped service/context alive for the process lifetime. Refresh
        // the singleton row on every status probe so a check-in performed by a later scope can
        // resume those listeners without leaving a stale tracked "Suspended" row behind.
        foreach (var entry in _db.ChangeTracker.Entries<InstallationLicense>().ToArray())
            entry.State = EntityState.Detached;
        return await _db.InstallationLicenses.FirstOrDefaultAsync(ct);
    }

    private async Task<InstallationLicense> GetOrCreateLicenseAsync(CancellationToken ct)
    {
        var license = await GetLicenseAsync(ct);
        if (license is not null) return license;
        license = new InstallationLicense { Id = Guid.NewGuid(), SingletonKey = 1, InstallGuid = Guid.NewGuid(), Edition = "Community", Status = "Community", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _db.InstallationLicenses.Add(license);
        await _db.SaveChangesAsync(ct);
        return license;
    }

    private async Task AddEventAsync(string kind, string? code, string message, CancellationToken ct)
    {
        _db.InstallationLicenseEvents.Add(new InstallationLicenseEvent { Id = Guid.NewGuid(), OccurredAt = DateTimeOffset.UtcNow, Kind = kind, ResultCode = code, Message = message, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
        await Task.CompletedTask;
    }

    private async Task<LicenseStatusDto> ToStatusAsync(InstallationLicense? license, CancellationToken ct)
    {
        var active = await _db.Mailboxes.CountAsync(m => m.IsActive && m.Kind == "user", ct);
        var events = await _db.InstallationLicenseEvents.AsNoTracking()
            .OrderByDescending(e => e.OccurredAt).Take(100)
            .Select(e => new LicenseEventDto(e.OccurredAt, e.Kind, e.ResultCode, e.Message)).ToListAsync(ct);
        return new LicenseStatusDto(license?.Edition ?? "Community", license?.Status ?? "Community", license?.MaskedKey,
            license?.MaxUsers ?? (license?.Edition is "Professional" or "Enterprise" or "MSP" ? null : _options.CommunityMaxUsers),
            active, license?.SubscriptionExpiryUtc, license?.LastCheckinAt, license?.NextCheckinAt,
            license?.LastResultCode, license?.LastResultCode == "PendingReview", events);
    }

    private string MapEdition(string? versionName)
    {
        var edition = LicenseEditionMapper.Map(versionName, message => _logger.LogWarning("{Message}", message));
        return edition.ToString();
    }

    private static DateTimeOffset? ToOffset(DateTime? value) => value.HasValue ? new DateTimeOffset(DateTime.SpecifyKind(value.Value, DateTimeKind.Utc)) : null;
    private static void ScheduleRetry(InstallationLicense license, LicenseFileContents signed) =>
        license.NextCheckinAt = DateTimeOffset.UtcNow.Add(LicenseCheckinSchedule.FromSignedIntervalHours(signed.Policy?.CheckIntervalHours ?? 24));
    private static string MaskKey(string key) => key.Length <= 4 ? new string('*', key.Length) : new string('*', Math.Max(0, key.Length - 4)) + key[^4..];
    private static string SafeMessage(string? message) => string.IsNullOrWhiteSpace(message) ? "Licensing request failed." : "Licensing request failed; check the license key and service status.";
}
