using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.MailFlow;

[Trait("Category", "Rules")]
public sealed class MailFlowTests : IDisposable
{
    private readonly AppDbContext _dbContext;
    private readonly MailFlowEngine _engine;

    public MailFlowTests()
    {
        var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION environment variable is required.");
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options;
        _dbContext = new AppDbContext(options);
        _engine = new MailFlowEngine(_dbContext);
    }

    public void Dispose() => _dbContext.Dispose();

    [Fact]
    public async Task MailFlow_Simulation_ReportsConditionTracesAndActions_WithoutMutatingMessages()
    {
        var tenantId = Guid.NewGuid();
        _dbContext.Tenants.Add(new Tenant
        {
            Id = tenantId,
            Slug = $"tenant-flow-{Guid.NewGuid():N}",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        var rule1 = NewRule(tenantId, "Finance Tagging Rule", 1,
            [Condition("subject", "contains", "Invoice")],
            [Action("prepend_subject", text: "[FINANCE] "), Action("add_header", name: "X-Miautrix-Category", value: "Accounting")]);
        var rule2 = NewRule(tenantId, "Spam Quarantine Rule", 2,
            [Condition("spam_score", "greater_than", 4.0)], [Action("quarantine")]);
        _dbContext.MailFlowRules.AddRange(rule1, rule2);
        await _dbContext.SaveChangesAsync();

        var sample = new RuleSampleV1("billing@vendor.com", "accounting@company.local",
            "Urgent: January Invoice Due", new Dictionary<string, string> { ["X-Priority"] = "High" },
            "Please find attached the January invoice.", 1200,
            [new RuleAttachmentSample("invoice.pdf", "application/pdf")], 2.1, "pass", "pass", "pass", "203.0.113.5");
        var initialMessageCount = await _dbContext.Messages.CountAsync(message => message.TenantId == tenantId);

        var result = await _engine.SimulateRulesAsync(tenantId, sample);

        Assert.Equal("deliver", result.Disposition);
        Assert.Equal(2, result.Rules.Count);
        var match1 = result.Rules.Single(trace => trace.RuleId == rule1.Id);
        Assert.True(match1.Matched);
        Assert.Single(match1.Conditions);
        Assert.Equal("subject", match1.Conditions[0].Field);
        Assert.Equal(2, match1.Actions.Count);
        Assert.Contains(match1.Actions, action => action.Type == "prepend_subject");
        Assert.Contains(match1.Actions, action => action.Type == "add_header");

        var match2 = result.Rules.Single(trace => trace.RuleId == rule2.Id);
        Assert.False(match2.Matched);
        Assert.Single(match2.Conditions);
        Assert.Equal("spam_score", match2.Conditions[0].Field);
        Assert.Empty(match2.Actions);
        Assert.Equal(2, result.FinalActions.Count);

        Assert.Equal("Urgent: January Invoice Due", sample.Subject);
        Assert.Single(sample.Headers);
        Assert.Equal(initialMessageCount, await _dbContext.Messages.CountAsync(message => message.TenantId == tenantId));
    }

    [Fact]
    public async Task Outbound_evaluation_ignores_disabled_pending_and_inbound_rules_and_keeps_direction_separate()
    {
        var tenantId = Guid.NewGuid();
        _dbContext.Tenants.Add(new Tenant { Id = tenantId, Slug = $"tenant-out-{Guid.NewGuid():N}", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
        var outboundReject = NewRule(tenantId, "outbound reject", 1, [Condition("subject", "contains", "blocked")], [new RuleActionV1("reject", 550, "5.7.1", "policy")], "outbound");
        var disabled = NewRule(tenantId, "disabled", 2, [Condition("subject", "contains", "blocked")], [new RuleActionV1("reject", 550, "5.7.1", "disabled")], "outbound");
        disabled.IsEnabled = false;
        var pending = NewRule(tenantId, "pending", 3, [Condition("subject", "contains", "blocked")], [new RuleActionV1("reject", 550, "5.7.1", "pending")], "outbound");
        pending.PendingReview = true;
        var inboundReject = NewRule(tenantId, "inbound only", 4, [Condition("subject", "contains", "blocked")], [new RuleActionV1("reject", 550, "5.7.1", "inbound")]);
        _dbContext.MailFlowRules.AddRange(outboundReject, disabled, pending, inboundReject);
        await _dbContext.SaveChangesAsync();

        var sample = new RuleSampleV1("local@sender.test", "recipient@outside.test", "blocked subject", new Dictionary<string, string>(), null, 100, [], 0, "none", "none", "none", string.Empty);
        var outbound = await _engine.EvaluateOutboundAsync(tenantId, sample);
        Assert.Equal("policy", outbound.Reject?.Message);
        Assert.Single(outbound.Rules, trace => trace.Matched);
        Assert.DoesNotContain(outbound.Rules, trace => trace.RuleId == inboundReject.Id);

        var inbound = await _engine.EvaluateAsync(tenantId, sample);
        Assert.Equal("inbound only", inbound.Rules.Single(trace => trace.Matched).RuleName);
        Assert.DoesNotContain(inbound.Rules, trace => trace.RuleId == outboundReject.Id);
    }

    private static MailFlowRule NewRule(Guid tenantId, string name, int priority,
        IReadOnlyList<RuleConditionV1> conditions, IReadOnlyList<RuleActionV1> actions, string direction = "inbound")
    {
        var now = DateTimeOffset.UtcNow;
        return new MailFlowRule
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = name,
            Priority = priority,
            IsEnabled = true,
            Direction = direction,
            MatchMode = "all",
            SchemaVersion = 1,
            ConditionsJson = JsonSerializer.Serialize(conditions, JsonOptions),
            ActionsJson = JsonSerializer.Serialize(actions, JsonOptions),
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    private static RuleConditionV1 Condition(string field, string op, string value) =>
        new(field, op, JsonDocument.Parse(JsonSerializer.Serialize(value)).RootElement.Clone());
    private static RuleConditionV1 Condition(string field, string op, double value) =>
        new(field, op, JsonDocument.Parse(JsonSerializer.Serialize(value)).RootElement.Clone());
    private static RuleActionV1 Action(string type, string? text = null, string? name = null, string? value = null) =>
        new(type, Text: text, Name: name, Value: value);
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };
}
