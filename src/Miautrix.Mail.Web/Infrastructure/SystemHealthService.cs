using Miautrix.Mail.Application.Licensing;
using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Miautrix.Mail.Web.Infrastructure;

public sealed record SystemHealthChecks(string Database, string License, string Worker, string Smtp, string Imap);
public sealed record SystemHealthResponse(string Status, SystemHealthChecks Checks, DateTimeOffset CheckedAt);
public sealed record SystemHealthResult(int HttpStatusCode, SystemHealthResponse Body);

public sealed class SystemHealthService(
    IServiceScopeFactory scopeFactory,
    WorkerHeartbeatStore heartbeatStore,
    TimeProvider? timeProvider = null)
{
    private static readonly TimeSpan DatabaseTimeout = TimeSpan.FromSeconds(2);
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public async Task<SystemHealthResult> CheckAsync(CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        var databaseHealthy = false;
        var licenseHealthy = false;
        var licenseSuspended = false;
        using (var scope = scopeFactory.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(DatabaseTimeout);
            try { databaseHealthy = await db.Database.CanConnectAsync(timeout.Token); }
            catch (Exception) when (!cancellationToken.IsCancellationRequested) { }

            if (databaseHealthy)
            {
                using var licenseTimeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                licenseTimeout.CancelAfter(DatabaseTimeout);
                try
                {
                    licenseSuspended = await scope.ServiceProvider.GetRequiredService<ILicenseService>()
                        .IsSuspendedAsync(licenseTimeout.Token);
                    licenseHealthy = true;
                }
                catch (Exception) when (!cancellationToken.IsCancellationRequested)
                {
                    // If the license state cannot be checked, report unhealthy without exposing details.
                }
            }
        }

        WorkerHeartbeat? heartbeat = null;
        try { heartbeat = await heartbeatStore.ReadAsync(cancellationToken); }
        catch (Exception) when (!cancellationToken.IsCancellationRequested) { }

        var heartbeatCurrent = SystemHealthAggregator.IsHeartbeatCurrent(heartbeat, now);
        return SystemHealthAggregator.Create(databaseHealthy, licenseHealthy, licenseSuspended, heartbeat, heartbeatCurrent, now);
    }
}

public static class SystemHealthAggregator
{
    public static bool IsHeartbeatCurrent(WorkerHeartbeat? heartbeat, DateTimeOffset now)
        => heartbeat is not null && heartbeat.WrittenAt <= now.AddSeconds(30) &&
            now - heartbeat.WrittenAt <= TimeSpan.FromMinutes(2);

    public static SystemHealthResult Create(bool databaseHealthy, bool licenseHealthy, bool licenseSuspended,
        WorkerHeartbeat? heartbeat, bool heartbeatCurrent, DateTimeOffset now)
    {
        var database = databaseHealthy ? "ok" : "unhealthy";
        var license = licenseHealthy && !licenseSuspended ? "ok" : "unhealthy";
        var workerAvailable = heartbeatCurrent && heartbeat is not null;
        var smtp = workerAvailable && heartbeat!.SmtpListening && !heartbeat.Suspended ? "ok" : "degraded";
        var imap = workerAvailable && heartbeat!.ImapListening && !heartbeat.Suspended ? "ok" : "degraded";
        var worker = workerAvailable && heartbeat!.SmtpListening && heartbeat.ImapListening && !heartbeat.Suspended
            ? "ok" : "degraded";
        var unhealthy = !databaseHealthy || !licenseHealthy || licenseSuspended;
        var status = unhealthy ? "unhealthy" : worker == "ok" && smtp == "ok" && imap == "ok" ? "ok" : "degraded";
        var checks = new SystemHealthChecks(database, license, worker, smtp, imap);
        return new SystemHealthResult(unhealthy ? StatusCodes.Status503ServiceUnavailable : StatusCodes.Status200OK,
            new SystemHealthResponse(status, checks, now.ToUniversalTime()));
    }
}
