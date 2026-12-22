using Miautrix.Mail.Application.Licensing;
using Miautrix.Mail.Licensing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Miautrix.Mail.UnitTests.Licensing;

public sealed class LicenseCheckinHostedServiceTests
{
    [Fact]
    public async Task PersistentPastScheduleFailure_UsesBoundedExponentialBackoff()
    {
        var license = new FakeLicenseService
        {
            Status = _ => Task.FromResult(Status(DateTimeOffset.UtcNow.AddMinutes(-1))),
            Checkin = _ => Task.FromException(new InvalidOperationException("failure"))
        };

        var delays = await RunUntilDelayCountAsync(license, 9);

        Assert.Equal(new[] { 1, 2, 4, 8, 16, 32, 60, 60, 60 }, delays.Select(x => (int)x.TotalMinutes).ToArray());
        Assert.All(delays, delay => Assert.True(delay > TimeSpan.Zero));
    }

    [Fact]
    public async Task SuccessfulCheckin_ResetsBackoff()
    {
        var statusCount = 0;
        var checkinCount = 0;
        var license = new FakeLicenseService
        {
            Status = _ =>
            {
                statusCount++;
                var futureAfterSuccessfulCheckin = statusCount == 3;
                return Task.FromResult(Status(futureAfterSuccessfulCheckin
                    ? DateTimeOffset.UtcNow.AddHours(1)
                    : DateTimeOffset.UtcNow.AddMinutes(-1)));
            },
            Checkin = _ => ++checkinCount == 2
                ? Task.CompletedTask
                : Task.FromException(new InvalidOperationException("failure"))
        };

        var delays = await RunUntilDelayCountAsync(license, 2);

        Assert.Equal(new[] { 1, 1 }, delays.Select(x => (int)x.TotalMinutes).ToArray());
    }

    [Fact]
    public async Task StatusReadFailure_UsesExponentialBackoff()
    {
        var license = new FakeLicenseService
        {
            Status = _ => Task.FromException<LicenseStatusDto>(new InvalidOperationException("failure"))
        };

        var delays = await RunUntilDelayCountAsync(license, 4);

        Assert.Equal(new[] { 1, 2, 4, 8 }, delays.Select(x => (int)x.TotalMinutes).ToArray());
    }

    [Fact]
    public async Task SuccessfulCheckinWithPastSchedule_UsesBackoff()
    {
        var license = new FakeLicenseService
        {
            Status = _ => Task.FromResult(Status(DateTimeOffset.UtcNow.AddMinutes(-1))),
            Checkin = _ => Task.CompletedTask
        };

        var delays = await RunUntilDelayCountAsync(license, 1);

        Assert.Equal(TimeSpan.FromMinutes(1), Assert.Single(delays));
    }

    [Fact]
    public async Task ScheduleMovingToFuture_ResumesNormalSchedulingAndResetsBackoff()
    {
        var statusCount = 0;
        var checkinCount = 0;
        var license = new FakeLicenseService
        {
            Status = _ =>
            {
                statusCount++;
                var next = statusCount switch
                {
                    3 => DateTimeOffset.UtcNow.AddMinutes(10),
                    4 => DateTimeOffset.UtcNow.AddHours(24),
                    5 => DateTimeOffset.UtcNow.AddMinutes(5),
                    _ => DateTimeOffset.UtcNow.AddMinutes(-1)
                };
                return Task.FromResult(Status(next));
            },
            Checkin = _ => ++checkinCount == 3
                ? Task.CompletedTask
                : Task.FromException(new InvalidOperationException("failure"))
        };

        var delays = await RunUntilDelayCountAsync(license, 4);

        Assert.Equal(new[] { 1, 2 }, delays.Take(2).Select(x => (int)x.TotalMinutes).ToArray());
        Assert.InRange(delays[2].TotalMinutes, 9.9, 10);
        Assert.InRange(delays[3].TotalMinutes, 4.9, 5);
    }

    [Fact]
    public async Task CancellationDuringBackoffDelay_StopsHostedService()
    {
        var license = new FakeLicenseService
        {
            Status = _ => Task.FromResult(Status(DateTimeOffset.UtcNow.AddMinutes(-1))),
            Checkin = _ => Task.FromException(new InvalidOperationException("failure"))
        };
        var services = new ServiceCollection();
        services.AddSingleton<ILicenseService>(license);
        await using var provider = services.BuildServiceProvider();
        var delayEntered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var hosted = new LicenseCheckinHostedService(provider.GetRequiredService<IServiceScopeFactory>(),
            NullLogger<LicenseCheckinHostedService>.Instance, delayAsync: (_, token) =>
            {
                delayEntered.TrySetResult();
                return Task.Delay(Timeout.InfiniteTimeSpan, token);
            });

        await hosted.StartAsync(CancellationToken.None);
        await delayEntered.Task.WaitAsync(TimeSpan.FromSeconds(5));
        await hosted.StopAsync(CancellationToken.None);

        Assert.True(hosted.ExecuteTask!.IsCompleted);
    }

    private static async Task<List<TimeSpan>> RunUntilDelayCountAsync(FakeLicenseService license, int count)
    {
        var services = new ServiceCollection();
        services.AddSingleton<ILicenseService>(license);
        await using var provider = services.BuildServiceProvider();
        var reachedCount = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var delays = new List<TimeSpan>();
        var hosted = new LicenseCheckinHostedService(provider.GetRequiredService<IServiceScopeFactory>(),
            NullLogger<LicenseCheckinHostedService>.Instance, delayAsync: (delay, token) =>
            {
                delays.Add(delay);
                if (delays.Count >= count)
                {
                    reachedCount.TrySetResult();
                    return Task.Delay(Timeout.InfiniteTimeSpan, token);
                }
                return Task.CompletedTask;
            });

        await hosted.StartAsync(CancellationToken.None);
        await reachedCount.Task.WaitAsync(TimeSpan.FromSeconds(5));
        await hosted.StopAsync(CancellationToken.None);
        return delays;
    }

    private static LicenseStatusDto Status(DateTimeOffset next) => new(
        "Professional", "Suspended", null, null, 0, null, null, next, null, false, []);

    private sealed class FakeLicenseService : ILicenseService
    {
        public Func<CancellationToken, Task<LicenseStatusDto>> Status { get; init; } = _ => Task.FromResult(LicenseCheckinHostedServiceTests.Status(DateTimeOffset.UtcNow.AddHours(1)));
        public Func<CancellationToken, Task> Checkin { get; init; } = _ => Task.CompletedTask;
        private int _startupCalls;
        public Task<LicenseStatusDto> GetStatusAsync(CancellationToken cancellationToken = default) => Status(cancellationToken);
        public Task CheckinAtStartupAsync(CancellationToken cancellationToken = default)
            => Interlocked.Increment(ref _startupCalls) == 1 ? Task.CompletedTask : Checkin(cancellationToken);
        public Task<LicenseStatusDto> ActivateAsync(string licenseKey, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<LicenseStatusDto> CheckinAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<LicenseStatusDto> DeactivateAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<bool> IsSuspendedAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task RecordAdminActionAsync(Guid tenantId, Guid userId, string action, CancellationToken cancellationToken = default) => throw new NotImplementedException();
    }
}
