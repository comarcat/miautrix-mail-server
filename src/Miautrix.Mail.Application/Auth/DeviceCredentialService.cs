using System.Security.Cryptography;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Auth;

public sealed record DeviceCredentialDto(Guid Id, string Name, DateTimeOffset CreatedAt, DateTimeOffset? LastUsedAt);

public interface IDeviceCredentialService
{
    Task<(Guid Id, string PlaintextToken)> CreateAsync(Guid tenantId, Guid userId, string name, CancellationToken ct = default);
    Task<IReadOnlyList<DeviceCredentialDto>> ListAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<bool> RevokeAsync(Guid tenantId, Guid userId, Guid credentialId, CancellationToken ct = default);
    Task RevokeAllAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<bool> VerifyAsync(Guid tenantId, Guid userId, string token, CancellationToken ct = default);
    Task<bool> AdminRevokeAsync(Guid tenantId, Guid actorId, Guid userId, CancellationToken ct = default);
}

public sealed class DeviceCredentialService(AppDbContext db, ITenantAuthorizationHelper authorization) : IDeviceCredentialService, IDeviceTokenVerifier
{
    public async Task<(Guid Id, string PlaintextToken)> CreateAsync(Guid tenantId, Guid userId, string name, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100) throw new ArgumentException("Device name is required and must be at most 100 characters.", nameof(name));
        var id = Guid.NewGuid();
        var secret = Base64Url(RandomNumberGenerator.GetBytes(32));
        var token = $"mdv_{id:N}_{secret}";
        db.DeviceCredentials.Add(new DeviceCredential { Id = id, TenantId = tenantId, UserId = userId, Name = name.Trim(), TokenHash = Hash(secret) });
        await db.SaveChangesAsync(ct);
        return (id, token);
    }

    public async Task<IReadOnlyList<DeviceCredentialDto>> ListAsync(Guid tenantId, Guid userId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        return await db.DeviceCredentials.AsNoTracking().Where(x => x.TenantId == tenantId && x.UserId == userId && x.RevokedAt == null)
            .OrderByDescending(x => x.CreatedAt).Select(x => new DeviceCredentialDto(x.Id, x.Name, x.CreatedAt, x.LastUsedAt)).ToListAsync(ct);
    }

    public async Task<bool> RevokeAsync(Guid tenantId, Guid userId, Guid credentialId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        var row = await db.DeviceCredentials.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId && x.Id == credentialId && x.RevokedAt == null, ct);
        if (row is null) return false;
        row.RevokedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task RevokeAllAsync(Guid tenantId, Guid userId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        await db.DeviceCredentials.Where(x => x.TenantId == tenantId && x.UserId == userId && x.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, DateTimeOffset.UtcNow), ct);
    }

    public async Task<bool> VerifyAsync(Guid tenantId, Guid userId, string token, CancellationToken ct = default)
    {
        var parts = token.Split('_', 3);
        if (parts.Length != 3 || parts[0] != "mdv" || !Guid.TryParseExact(parts[1], "N", out var id) || parts[2].Length < 40) return false;
        var row = await db.DeviceCredentials.FirstOrDefaultAsync(x => x.Id == id && x.TenantId == tenantId && x.UserId == userId && x.RevokedAt == null, ct);
        if (row is null) return false;
        var supplied = Convert.FromHexString(Hash(parts[2]));
        var expected = Convert.FromHexString(row.TokenHash);
        if (!CryptographicOperations.FixedTimeEquals(supplied, expected)) return false;
        var now = DateTimeOffset.UtcNow;
        if (row.LastUsedAt is null || now - row.LastUsedAt >= TimeSpan.FromMinutes(5))
        {
            row.LastUsedAt = now;
            await db.SaveChangesAsync(ct);
        }
        return true;
    }

    public async Task<bool> AdminRevokeAsync(Guid tenantId, Guid actorId, Guid userId, CancellationToken ct = default)
    {
        authorization.AssertPermission(tenantId, actorId, "user.device.revoke");
        var user = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Id == userId, ct);
        try { authorization.AuthorizeAccess(tenantId, actorId, user, "user.device.revoke"); }
        catch (ResourceNotFoundException) { return false; }
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.DeviceCredentials.Where(x => x.TenantId == tenantId && x.UserId == userId && x.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, DateTimeOffset.UtcNow), ct);
        db.AuditLogs.Add(new AuditLog { TenantId = tenantId, ActorId = actorId, Action = "user.device.revoke", TargetType = "user", TargetId = userId });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return true;
    }

    private static string Hash(string value) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(value)));
    private static string Base64Url(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
