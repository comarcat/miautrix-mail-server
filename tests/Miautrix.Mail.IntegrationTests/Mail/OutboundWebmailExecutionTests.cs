using System.Text;
using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Miautrix.Mail.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.IntegrationTests.Mail;

public sealed class OutboundWebmailExecutionTests : IClassFixture<UidPostgresFixture>
{
    private readonly UidPostgresFixture _fixture;

    public OutboundWebmailExecutionTests(UidPostgresFixture fixture) => _fixture = fixture;

    [Fact]
    public async Task Reject_rule_returns_error_to_webmail_and_does_not_queue_or_store_message()
    {
        var setup = await CreateAsync();
        await using var db = setup.Db;
        db.MailFlowRules.Add(Rule(setup.Tenant.Id, "outbound", "subject", "contains", "blocked", [new("reject", 550, "5.7.1", "Denied by outbound policy")]));
        await db.SaveChangesAsync();
        var service = CreateService(db, setup.StoragePath, new MailFlowEngine(db));

        var result = await service.SendMessageAsync(setup.Tenant.Id, setup.User.Id, setup.Mailbox.Id,
            new SendMessageRequest(setup.Mailbox.Address, ["recipient@external.test"], null, null, "blocked subject", "webmail-body-marker", null));

        Assert.False(result.Success);
        Assert.Contains("Denied by outbound policy", result.Message, StringComparison.Ordinal);
        Assert.Empty(await db.SmtpQueue.Where(q => q.TenantId == setup.Tenant.Id).ToListAsync());
        Assert.Empty(await db.Messages.Where(m => m.TenantId == setup.Tenant.Id).ToListAsync());
        Cleanup(setup.StoragePath);
    }

    [Fact]
    public async Task Add_header_and_subject_tag_are_present_in_queued_raw_message()
    {
        var setup = await CreateAsync();
        await using var db = setup.Db;
        db.MailFlowRules.Add(Rule(setup.Tenant.Id, "outbound", "subject", "equals", "Quarterly report",
            [new("add_header", Name: "X-Outbound-Policy", Value: "tagged"), new("prepend_subject", Text: "[OUT] ")]));
        await db.SaveChangesAsync();
        var service = CreateService(db, setup.StoragePath, new MailFlowEngine(db));

        var result = await service.SendMessageAsync(setup.Tenant.Id, setup.User.Id, setup.Mailbox.Id,
            new SendMessageRequest(setup.Mailbox.Address, ["recipient@external.test"], null, null, "Quarterly report", "message-body", null));

        Assert.True(result.Success);
        var queued = await db.SmtpQueue.SingleAsync(q => q.TenantId == setup.Tenant.Id);
        Assert.Contains("X-Outbound-Policy: tagged", queued.RawMessage, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Subject: [OUT] Quarterly report", queued.RawMessage, StringComparison.OrdinalIgnoreCase);
        Assert.Equal("recipient@external.test", queued.Recipient);
        Cleanup(setup.StoragePath);
    }

    [Fact]
    public async Task Bcc_local_mailbox_creates_exactly_one_local_delivery_and_keeps_original_queue_recipient()
    {
        var setup = await CreateAsync();
        await using var db = setup.Db;
        db.MailFlowRules.Add(Rule(setup.Tenant.Id, "outbound", "subject", "equals", "Archive copy",
            [new("bcc", Address: setup.Mailbox.Address)]));
        await db.SaveChangesAsync();
        var service = CreateService(db, setup.StoragePath, new MailFlowEngine(db));

        var result = await service.SendMessageAsync(setup.Tenant.Id, setup.User.Id, setup.Mailbox.Id,
            new SendMessageRequest(setup.Mailbox.Address, ["recipient@external.test"], null, null, "Archive copy", "bcc-body", null));

        Assert.True(result.Success);
        Assert.Equal(1, await db.SmtpQueue.CountAsync(q => q.TenantId == setup.Tenant.Id));
        Assert.Equal("recipient@external.test", (await db.SmtpQueue.SingleAsync(q => q.TenantId == setup.Tenant.Id)).Recipient);
        var localCopies = await db.Messages.Where(m => m.TenantId == setup.Tenant.Id && m.MailboxId == setup.Mailbox.Id && m.FolderId != setup.SentFolder.Id && m.Subject == "Archive copy").ToListAsync();
        Assert.Single(localCopies);
        Assert.Equal("recipient@external.test", (await db.Messages.SingleAsync(m => m.Id == result.MessageId)).Recipient);
        Cleanup(setup.StoragePath);
    }

    [Fact]
    public async Task Engine_exception_fails_open_and_logged_output_omits_message_body()
    {
        var setup = await CreateAsync();
        await using var db = setup.Db;
        var logger = new CapturingLogger();
        var service = CreateService(db, setup.StoragePath, new ThrowingEngine(), logger);
        const string body = "private-outbound-body-marker";

        var result = await service.SendMessageAsync(setup.Tenant.Id, setup.User.Id, setup.Mailbox.Id,
            new SendMessageRequest(setup.Mailbox.Address, ["recipient@external.test"], null, null, "normal", body, null));

        Assert.True(result.Success);
        Assert.Single(await db.SmtpQueue.Where(q => q.TenantId == setup.Tenant.Id).ToListAsync());
        Assert.DoesNotContain(body, logger.Output, StringComparison.Ordinal);
        Cleanup(setup.StoragePath);
    }

    private async Task<Setup> CreateAsync()
    {
        var connection = await _fixture.CreateDatabaseAsync();
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
        await db.Database.MigrateAsync();
        var tenant = new Tenant { Id = Guid.NewGuid(), Slug = "outbound-send-" + Guid.NewGuid().ToString("N") };
        var domain = new Miautrix.Mail.Domain.Domain { Id = Guid.NewGuid(), TenantId = tenant.Id, Name = "outbound.test" };
        var user = new User { Id = Guid.NewGuid(), TenantId = tenant.Id, Email = "sender@outbound.test", Name = "Sender" };
        var mailbox = new Mailbox { Id = Guid.NewGuid(), TenantId = tenant.Id, DomainId = domain.Id, Address = user.Email, Kind = "user", Name = user.Name };
        var inbox = new Folder { Id = Guid.NewGuid(), TenantId = tenant.Id, MailboxId = mailbox.Id, Name = "INBOX", Role = "inbox" };
        var sent = new Folder { Id = Guid.NewGuid(), TenantId = tenant.Id, MailboxId = mailbox.Id, Name = "Sent", Role = "sent" };
        db.AddRange(tenant, domain, user, mailbox, inbox, sent);
        await db.SaveChangesAsync();
        return new Setup(db, tenant, user, mailbox, sent, Path.Combine(Path.GetTempPath(), "outbound-webmail-" + Guid.NewGuid().ToString("N")));
    }

    private static MessageService CreateService(AppDbContext db, string storagePath, IMailFlowEngine engine, ILogger<MessageService>? logger = null) =>
        new(db, new AllowAuthorization(), null!, new MessageUidAllocator(db), new FileSystemMailStorage(storagePath), logger ?? new TestLogger(), new SenderAuthorizationService(db), null, engine);

    private static MailFlowRule Rule(Guid tenantId, string direction, string field, string op, string value, IReadOnlyList<RuleActionV1> actions)
    {
        var options = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };
        return new MailFlowRule
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = "outbound test rule",
            Direction = direction,
            MatchMode = "all",
            Priority = 1,
            IsEnabled = true,
            SchemaVersion = 1,
            ConditionsJson = JsonSerializer.Serialize(new[] { new RuleConditionV1(field, op, JsonSerializer.SerializeToElement(value)) }, options),
            ActionsJson = JsonSerializer.Serialize(actions, options),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
    }

    private static void Cleanup(string path) { if (Directory.Exists(path)) Directory.Delete(path, true); }

    private sealed record Setup(AppDbContext Db, Tenant Tenant, User User, Mailbox Mailbox, Folder SentFolder, string StoragePath);

    private sealed class ThrowingEngine : IMailFlowEngine
    {
        public Task<RuleSimulationResultV1> EvaluateAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default) => throw new InvalidOperationException("Synthetic engine failure.");
    }

    private sealed class CapturingLogger : ILogger<MessageService>
    {
        public string Output { get; private set; } = string.Empty;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => Output += formatter(state, exception) + exception?.ToString();
    }

    private sealed class TestLogger : ILogger<MessageService>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => false;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) { }
    }

    private sealed class AllowAuthorization : ITenantAuthorizationHelper
    {
        public void AssertActiveTenantMembership(Guid tenantId, Guid userId) { }
        public void AssertTenantOwnerOrAdmin(Guid tenantId, Guid userId) { }
        public Miautrix.Mail.Domain.Contact AuthorizePersonalContact(Guid tenantId, Guid userId, Miautrix.Mail.Domain.Contact? contact) => contact!;
        public TResource AuthorizeAccess<TResource>(Guid tenantId, Guid userId, TResource? resource, string permission) where TResource : TenantScopedEntityBase => resource ?? throw new ResourceNotFoundException();
        public void AssertPermission(Guid tenantId, Guid userId, string permission) { }
        public void AssertMailboxAccess(Guid tenantId, Guid userId, Mailbox? mailbox, bool requireWrite) { if (mailbox is null) throw new ResourceNotFoundException(); }
        public void ValidateOwnerDemotion(Guid tenantId, Guid userId) { }
    }
}
