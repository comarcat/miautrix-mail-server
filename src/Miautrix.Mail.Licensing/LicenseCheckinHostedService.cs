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

public sealed class LicenseCheckinHostedService(
    IServiceScopeFactory scopeFactory,
    ILogger<LicenseCheckinHostedService> logger,
    TimeProvider? timeProvider = null,
    Func<TimeSpan, CancellationToken, Task>? delayAsync = null) : BackgroundService
{
    private static readonly TimeSpan InitialRetryDelay = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan MaximumRetryDelay = TimeSpan.FromHours(1);
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;
    private readonly Func<TimeSpan, CancellationToken, Task> _delayAsync = delayAsync ?? Task.Delay;

    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        // Host startup waits for the check-in attempt before opening web requests or mail listeners.
        await RunCheckinAsync(cancellationToken);
        await base.StartAsync(cancellationToken);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var retryDelay = InitialRetryDelay;
        while (!stoppingToken.IsCancellationRequested)
        {
            LicenseStatusDto status;
            try
            {
                using var scope = scopeFactory.CreateScope();
                status = await scope.ServiceProvider.GetRequiredService<ILicenseService>().GetStatusAsync(stoppingToken);
            }
            catch (Exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Unable to read licensing check-in schedule.");
                await _delayAsync(retryDelay, stoppingToken);
                retryDelay = NextRetryDelay(retryDelay);
                continue;
            }

            var untilCheckin = status.NextCheckinAt is { } next ? next - _timeProvider.GetUtcNow() : TimeSpan.Zero;
            if (untilCheckin > TimeSpan.Zero)
            {
                await _delayAsync(untilCheckin, stoppingToken);
            }

            if (!await RunCheckinAsync(stoppingToken))
            {
                await _delayAsync(retryDelay, stoppingToken);
                retryDelay = NextRetryDelay(retryDelay);
                continue;
            }

            try
            {
                using var scope = scopeFactory.CreateScope();
                var afterCheckin = await scope.ServiceProvider.GetRequiredService<ILicenseService>().GetStatusAsync(stoppingToken);
                if (afterCheckin.NextCheckinAt is { } scheduled && scheduled > _timeProvider.GetUtcNow())
                {
                    retryDelay = InitialRetryDelay;
                    continue;
                }
            }
            catch (Exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Unable to read licensing check-in schedule.");
            }

            await _delayAsync(retryDelay, stoppingToken);
            retryDelay = NextRetryDelay(retryDelay);
        }
    }

    private static TimeSpan NextRetryDelay(TimeSpan current)
        => TimeSpan.FromTicks(Math.Min(current.Ticks * 2, MaximumRetryDelay.Ticks));

    private async Task<bool> RunCheckinAsync(CancellationToken ct)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            await scope.ServiceProvider.GetRequiredService<ILicenseService>().CheckinAtStartupAsync(ct);
            return true;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { return false; }
        catch (Exception)
        {
            logger.LogWarning("Licensing check-in did not complete.");
            return false;
        }
    }
}
