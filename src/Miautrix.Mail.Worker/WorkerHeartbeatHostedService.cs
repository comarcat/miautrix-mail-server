using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Licensing;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.Worker;

public sealed class WorkerHeartbeatHostedService(
    WorkerHeartbeatStore store,
    IEnumerable<SmtpListenerService> smtpListeners,
    ImapListenerService imapListener,
    ILicenseSuspensionProbe licenseProbe,
    ILogger<WorkerHeartbeatHostedService> logger) : BackgroundService
{
    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await WriteHeartbeatAsync(stoppingToken);
            try { await Task.Delay(HeartbeatInterval, stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task WriteHeartbeatAsync(CancellationToken cancellationToken)
    {
        var suspended = true;
        try { suspended = await licenseProbe.IsSuspendedAsync(cancellationToken); }
        catch (Exception) when (!cancellationToken.IsCancellationRequested) { }

        try
        {
            await store.WriteAsync(new WorkerHeartbeat(DateTimeOffset.UtcNow,
                smtpListeners.All(listener => listener.BoundPort > 0),
                imapListener.BoundPort > 0,
                suspended), cancellationToken);
        }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Unable to write worker health heartbeat.");
        }
    }
}
