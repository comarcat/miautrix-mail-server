using Miautrix.Mail.Application.Licensing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.Licensing;

/// <summary>Creates a short-lived license-service scope for long-running worker components.</summary>
public interface ILicenseSuspensionProbe
{
    Task<bool> IsSuspendedAsync(CancellationToken cancellationToken = default);
}

public sealed class LicenseSuspensionProbe(IServiceScopeFactory scopeFactory) : ILicenseSuspensionProbe
{
    public async Task<bool> IsSuspendedAsync(CancellationToken cancellationToken = default)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<ILicenseService>().IsSuspendedAsync(cancellationToken);
    }
}

public sealed class LicenseCheckinHostedService(IServiceScopeFactory scopeFactory, ILogger<LicenseCheckinHostedService> logger) : BackgroundService
{
    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        // Host startup waits for the check-in attempt before opening web requests or mail listeners.
        await RunCheckinAsync(cancellationToken);
        await base.StartAsync(cancellationToken);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            DateTimeOffset? next;
            try
            {
                using var scope = scopeFactory.CreateScope();
                var status = await scope.ServiceProvider.GetRequiredService<ILicenseService>().GetStatusAsync(stoppingToken);
                next = status.NextCheckinAt;
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Unable to read licensing check-in schedule: {Message}", ex.Message);
                next = null;
            }

            var delay = next.HasValue ? next.Value - DateTimeOffset.UtcNow : TimeSpan.FromHours(1);
            if (delay <= TimeSpan.Zero) { await RunCheckinAsync(stoppingToken); continue; }
            await Task.Delay(delay, stoppingToken);
            await RunCheckinAsync(stoppingToken);
        }
    }

    private async Task RunCheckinAsync(CancellationToken ct)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            await scope.ServiceProvider.GetRequiredService<ILicenseService>().CheckinAtStartupAsync(ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
        catch (Exception ex)
        {
            logger.LogWarning("Licensing check-in did not complete: {Message}", ex.Message);
        }
    }
}
