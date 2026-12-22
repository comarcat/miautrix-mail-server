using System.Text.Json;
using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Web.Infrastructure;

namespace Miautrix.Mail.UnitTests.Licensing;

public sealed class SystemHealthTests
{
    [Fact]
    public void Aggregation_CoversEveryDatabaseLicenseAndWorkerCombination()
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var databaseHealthy in new[] { false, true })
        foreach (var licenseHealthy in new[] { false, true })
        foreach (var licenseSuspended in new[] { false, true })
        foreach (var heartbeatCurrent in new[] { false, true })
        foreach (var smtpListening in new[] { false, true })
        foreach (var imapListening in new[] { false, true })
        {
            var heartbeat = new WorkerHeartbeat(now, smtpListening, imapListening, false);
            var result = SystemHealthAggregator.Create(databaseHealthy, licenseHealthy, licenseSuspended,
                heartbeat, heartbeatCurrent, now);
            var unhealthy = !databaseHealthy || !licenseHealthy || licenseSuspended;
            var workerHealthy = heartbeatCurrent && smtpListening && imapListening;

            Assert.Equal(unhealthy ? 503 : 200, result.HttpStatusCode);
            Assert.Equal(unhealthy ? "unhealthy" : workerHealthy ? "ok" : "degraded", result.Body.Status);
            Assert.Equal(databaseHealthy ? "ok" : "unhealthy", result.Body.Checks.Database);
            Assert.Equal(licenseHealthy && !licenseSuspended ? "ok" : "unhealthy", result.Body.Checks.License);
            Assert.Equal(heartbeatCurrent && smtpListening && imapListening ? "ok" : "degraded", result.Body.Checks.Worker);
        }
    }

    [Fact]
    public void HeartbeatStaleness_ExpiresAfterTwoMinutesAndRejectsFarFuture()
    {
        var now = DateTimeOffset.UtcNow;

        Assert.True(SystemHealthAggregator.IsHeartbeatCurrent(new WorkerHeartbeat(now.AddMinutes(-2), true, true, false), now));
        Assert.False(SystemHealthAggregator.IsHeartbeatCurrent(new WorkerHeartbeat(now.AddMinutes(-2).AddTicks(-1), true, true, false), now));
        Assert.False(SystemHealthAggregator.IsHeartbeatCurrent(new WorkerHeartbeat(now.AddMinutes(1), true, true, false), now));
        Assert.False(SystemHealthAggregator.IsHeartbeatCurrent(null, now));
    }

    [Fact]
    public void ResponseBodyContainsNoExceptionText()
    {
        var result = SystemHealthAggregator.Create(false, false, false, null, false, DateTimeOffset.UtcNow);
        var body = JsonSerializer.Serialize(result.Body);

        Assert.DoesNotContain("exception details", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("connection string", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task HeartbeatStore_WritesAtomicJsonAtExpectedLocation()
    {
        var root = Path.Combine(Path.GetTempPath(), "miautrix-health-test-" + Guid.NewGuid().ToString("N"));
        try
        {
            var store = new WorkerHeartbeatStore(new StorageDirectoryOptions(root));
            var heartbeat = new WorkerHeartbeat(DateTimeOffset.UtcNow, true, false, true);
            await store.WriteAsync(heartbeat);

            var path = Path.Combine(root, ".health", "worker.json");
            Assert.True(File.Exists(path));
            Assert.Equal("worker.json", Path.GetFileName(path));
            Assert.Empty(Directory.GetFiles(Path.GetDirectoryName(path)!, "*.tmp"));
            var text = await File.ReadAllTextAsync(path);
            Assert.Contains("smtp_listening", text);
            Assert.Contains("imap_listening", text);
            Assert.Contains("written_at", text);
            Assert.Contains("suspended", text);
            Assert.Equal(heartbeat, await store.ReadAsync());
        }
        finally
        {
            if (Directory.Exists(root)) Directory.Delete(root, recursive: true);
        }
    }
}
