using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.Domain;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Queue;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.IntegrationTests.Mail;

public sealed class SmtpRejectionRecordingTests(IsolatedPostgresFixture fixture)
    : IClassFixture<IsolatedPostgresFixture>
{
    [Fact]
    public async Task Unknown_recipient_records_rcpt_and_recording_failure_keeps_reply()
    {
        var tenantId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        db.Domains.Add(new DomainEntity { TenantId = tenantId, Name = "recording.test" });
        await db.SaveChangesAsync();
        using var provider = CreateProvider(fixture.PrimaryConnectionString);
        var handler = CreateHandler(fixture.PrimaryConnectionString, tenantId,
            new UnknownRecipientResolver(), provider.GetRequiredService<IServiceScopeFactory>());

        var (response, _) = await handler.HandleRcptToWithContextAsync(
            "missing@recording.test", "sender@example.test", "192.0.2.10");
        Assert.Equal(550, response.Code);
        await WaitForEventAsync(db, tenantId, "rcpt");

        var failingHandler = CreateHandler(fixture.PrimaryConnectionString, tenantId,
            new UnknownRecipientResolver(), new FailingScopeFactory());
        var (unchangedResponse, _) = await failingHandler.HandleRcptToWithContextAsync(
            "missing@recording.test", "sender@example.test", "192.0.2.10");
        Assert.Equal(response.ToSmtpString(), unchangedResponse.ToSmtpString());
    }

    [Theory]
    [InlineData(InboundMailPath.Smtp25, "data")]
    [InlineData(InboundMailPath.CloudflareWebhook, "webhook")]
    public async Task Data_rule_rejection_records_smtp_or_webhook_stage(
        InboundMailPath path, string expectedStage)
    {
        var tenantId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        db.Domains.Add(new DomainEntity { TenantId = tenantId, Name = "recording.test" });
        db.MailFlowRules.Add(new MailFlowRule
        {
            TenantId = tenantId, Name = "Reject test sender", Priority = 1,
            IsEnabled = true, Direction = "inbound", MatchMode = "all", SchemaVersion = 1,
            ConditionsJson = "[{\"field\":\"sender_domain\",\"operator\":\"equals\",\"value\":\"example.test\"}]",
            ActionsJson = "[{\"type\":\"reject\",\"smtp_code\":550,\"enhanced_code\":\"5.7.1\",\"message\":\"Rejected\"}]"
        });
        await db.SaveChangesAsync();
        using var provider = CreateProvider(fixture.PrimaryConnectionString);
        var handler = CreateHandler(fixture.PrimaryConnectionString, tenantId,
            new KnownRecipientResolver(), provider.GetRequiredService<IServiceScopeFactory>(), db);

        var (response, _) = await handler.HandleDataAsync(tenantId,
            "sender@example.test", "recipient@recording.test",
            "From: sender@example.test\r\nTo: recipient@recording.test\r\nSubject: test\r\n\r\nbody",
            path: path);
        Assert.Equal(550, response.Code);
        await WaitForEventAsync(db, tenantId, expectedStage);
    }

    private static SmtpInboundHandler CreateHandler(string connectionString,
        Guid tenantId, IRecipientResolver resolver, IServiceScopeFactory scopeFactory,
        AppDbContext? db = null)
    {
        var domain = new TestDomainValidator(tenantId);
        return new SmtpInboundHandler(domain, new UnusedQueue(),
            mailFlowEngine: db is null ? null : new MailFlowEngine(db),
            recipientResolver: resolver, scopeFactory: scopeFactory);
    }

    private static ServiceProvider CreateProvider(string connectionString)
    {
        var services = new ServiceCollection();
        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));
        return services.BuildServiceProvider();
    }

    private static async Task WaitForEventAsync(AppDbContext db, Guid tenantId,
        string stage)
    {
        for (var attempt = 0; attempt < 40; attempt++)
        {
            if (await db.MailRejectionEvents.AnyAsync(row => row.TenantId == tenantId &&
                row.Stage == stage)) return;
            await Task.Delay(50);
        }
        throw new InvalidOperationException($"No {stage} mail rejection event was recorded.");
    }

    private sealed class FailingScopeFactory : IServiceScopeFactory
    {
        public IServiceScope CreateScope() => throw new InvalidOperationException("test failure");
    }

    private sealed class TestDomainValidator(Guid tenantId) : ISmtpDomainValidator
    {
        public bool IsDomainLocal(string emailAddress, out Guid resolvedTenantId)
        {
            resolvedTenantId = tenantId;
            return emailAddress.EndsWith("@recording.test", StringComparison.OrdinalIgnoreCase);
        }
    }

    private sealed class UnknownRecipientResolver : IRecipientResolver
    {
        public Task<RecipientResolution> ResolveAsync(Guid tenantId, string address,
            CancellationToken cancellationToken = default) => Task.FromResult(
            new RecipientResolution(RecipientResolutionKind.Unknown, null, null, []));
    }

    private sealed class KnownRecipientResolver : IRecipientResolver
    {
        public Task<RecipientResolution> ResolveAsync(Guid tenantId, string address,
            CancellationToken cancellationToken = default) => Task.FromResult(
            new RecipientResolution(RecipientResolutionKind.Mailbox, Guid.NewGuid(), address, []));
    }

    private sealed class UnusedQueue : ISmtpQueueManager
    {
        public Task<SmtpQueueItem> EnqueueAsync(Guid tenantId, string sender,
            string recipient, string rawMessage, QueueDirection direction, string? subject = null,
            CancellationToken cancellationToken = default, string? sourceIp = null) =>
            throw new InvalidOperationException("The rejection should not enqueue mail.");

        public Task<SmtpDeliveryAttempt> RecordDeliveryAttemptAsync(Guid queueItemId,
            bool success, string? errorMessage = null, int? responseCode = null,
            CancellationToken cancellationToken = default, bool permanentFailure = false) =>
            throw new NotSupportedException();
    }
}
