using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.MailFlow;

namespace Miautrix.Mail.UnitTests.MailFlow;

public sealed class RuleSchemaV1Tests
{
    private static readonly RuleSampleV1 Sample = new("alice@example.com", "bob@miautrix.tech", "Hi there",
        new Dictionary<string, string> { ["X-Color"] = "blue" }, "invoice payload", 100,
        [new("paper.pdf", "application/pdf")], 3.5, "pass", "pass", "pass", "203.0.113.5", true);

    public static IEnumerable<object[]> ConditionCases()
    {
        yield return ["sender_address", "equals", "\"alice@example.com\""];
        yield return ["sender_address", "contains", "\"alice@\""];
        yield return ["sender_address", "starts_with", "\"alice\""];
        yield return ["sender_address", "ends_with", "\"example.com\""];
        yield return ["sender_address", "matches_regex", "\"^alice@.*\\\\.com$\""];
        yield return ["sender_address", "in_list", "[\"alice@example.com\"]"];
        yield return ["sender_domain", "equals", "\"example.com\""];
        yield return ["sender_domain", "ends_with", "\"example.com\""];
        yield return ["sender_domain", "in_list", "[\"example.com\"]"];
        yield return ["recipient_address", "equals", "\"bob@miautrix.tech\""];
        yield return ["recipient_address", "contains", "\"bob@\""];
        yield return ["recipient_address", "starts_with", "\"bob\""];
        yield return ["recipient_address", "ends_with", "\"miautrix.tech\""];
        yield return ["recipient_address", "matches_regex", "\"^bob@miautrix\\\\.tech$\""];
        yield return ["recipient_address", "in_list", "[\"bob@miautrix.tech\"]"];
        yield return ["recipient_domain", "equals", "\"miautrix.tech\""];
        yield return ["recipient_domain", "ends_with", "\"miautrix.tech\""];
        yield return ["recipient_domain", "in_list", "[\"miautrix.tech\"]"];
        yield return ["recipient_is_internal", "equals", "true"];
        yield return ["subject", "equals", "\"Hi there\""];
        yield return ["subject", "contains", "\"HI\""];
        yield return ["subject", "starts_with", "\"hi\""];
        yield return ["subject", "ends_with", "\"THERE\""];
        yield return ["subject", "matches_regex", "\"^hi.*there$\""];
        yield return ["subject", "in_list", "[\"Hi there\"]"];
        yield return ["header", "equals", "\"BLUE\""];
        yield return ["header", "contains", "\"lu\""];
        yield return ["header", "starts_with", "\"bl\""];
        yield return ["header", "ends_with", "\"ue\""];
        yield return ["header", "matches_regex", "\"^b.*e$\""];
        yield return ["header", "in_list", "[\"blue\"]"];
        yield return ["body_text", "equals", "\"invoice payload\""];
        yield return ["body_text", "contains", "\"payload\""];
        yield return ["body_text", "starts_with", "\"invoice\""];
        yield return ["body_text", "ends_with", "\"PAYLOAD\""];
        yield return ["body_text", "matches_regex", "\"invoice.*payload\""];
        yield return ["body_text", "in_list", "[\"invoice payload\"]"];
        yield return ["size_bytes", "greater_than", "50"];
        yield return ["size_bytes", "less_than", "200"];
        yield return ["has_attachment", "equals", "true"];
        yield return ["attachment_name", "equals", "\"PAPER.PDF\""];
        yield return ["attachment_name", "contains", "\"aper\""];
        yield return ["attachment_name", "ends_with", "\".pdf\""];
        yield return ["attachment_name", "matches_regex", "\"paper\\\\.pdf\""];
        yield return ["attachment_name", "in_list", "[\"paper.pdf\"]"];
        yield return ["attachment_extension", "equals", "\".pdf\""];
        yield return ["attachment_extension", "contains", "\"pd\""];
        yield return ["attachment_extension", "ends_with", "\"PDF\""];
        yield return ["attachment_extension", "matches_regex", "\"\\\\.pdf$\""];
        yield return ["attachment_extension", "in_list", "[\".pdf\"]"];
        yield return ["attachment_content_type", "equals", "\"APPLICATION/PDF\""];
        yield return ["attachment_content_type", "contains", "\"pdf\""];
        yield return ["attachment_content_type", "ends_with", "\"/pdf\""];
        yield return ["attachment_content_type", "matches_regex", "\"^application/.*\""];
        yield return ["attachment_content_type", "in_list", "[\"application/pdf\"]"];
        yield return ["spam_score", "greater_than", "2"];
        yield return ["spam_score", "less_than", "5"];
        foreach (var field in new[] { "spf_result", "dkim_result", "dmarc_result" })
        {
            yield return [field, "equals", "\"pass\""];
            yield return [field, "in_list", "[\"pass\"]"];
        }
        yield return ["source_ip", "equals", "\"203.0.113.5\""];
        yield return ["source_ip", "in_cidr", "\"203.0.113.0/24\""];
        yield return ["source_ip", "in_list", "[\"203.0.113.5\"]"];
    }

    [Theory]
    [MemberData(nameof(ConditionCases))]
    public void Every_schema_condition_operator_evaluates(string field, string op, string value)
    {
        var condition = new RuleConditionV1(field, op, Element(value), false, field == "header" ? "X-Color" : null);
        var result = MailFlowEngine.EvaluateRules([Rule([condition])], Sample);
        Assert.True(result.Rules.Single().Matched, $"{field} {op} should match");
        Assert.Single(result.Rules.Single().Conditions);
    }

    [Fact]
    public void Negation_and_any_match_mode_are_honored()
    {
        var conditions = new[]
        {
            new RuleConditionV1("subject", "contains", Element("absent"), true),
            new RuleConditionV1("sender_domain", "equals", Element("wrong.test"))
        };
        var any = MailFlowEngine.EvaluateRules([Rule(conditions, matchMode: "any")], Sample);
        Assert.True(any.Rules.Single().Matched);
        Assert.False(any.Rules.Single().Conditions[1].Result);
    }

    [Fact]
    public void Every_action_is_returned_and_terminal_actions_decide_disposition()
    {
        var actions = new RuleActionV1[]
        {
            new("add_header", Name: "X-Test", Value: "1"), new("remove_header", Name: "X-Old"),
            new("prepend_subject", Text: "[tag] "), new("redirect", Address: "redirect@example.com"),
            new("bcc", Address: "archive@example.com"), new("deliver_to_folder", FolderName: "Review"),
            new("mark_as_spam"), new("set_spam_score", Score: 7.5)
        };
        var deliveries = MailFlowEngine.EvaluateRules([Rule(actions: actions)], Sample);
        Assert.Equal(actions.Select(action => action.Type), deliveries.FinalActions.Select(action => action.Type));

        var quarantined = MailFlowEngine.EvaluateRules([Rule(actions: [new("quarantine")])], Sample);
        Assert.Equal("quarantine", quarantined.Disposition);
        var rejected = MailFlowEngine.EvaluateRules([Rule(actions: [new("reject", 554, "5.7.1", "Denied")])], Sample);
        Assert.Equal(554, rejected.Reject!.SmtpCode);
        Assert.Equal("reject", rejected.Disposition);
    }

    [Fact]
    public void Priority_and_stop_processing_are_deterministic()
    {
        var rules = new[]
        {
            Rule([new("subject", "equals", Element("Hi there"))], [new("add_header", Name: "X-First", Value: "1")], priority: 10),
            Rule([new("subject", "equals", Element("Hi there"))], [new("stop_processing")], priority: 20),
            Rule([new("subject", "equals", Element("Hi there"))], [new("reject", 550, "5.7.1", "Denied")], priority: 30)
        };
        var result = MailFlowEngine.EvaluateRules(rules, Sample);
        Assert.Equal(2, result.Rules.Count);
        Assert.Equal("deliver", result.Disposition);
        Assert.Equal(new[] { "add_header", "stop_processing" }, result.FinalActions.Select(action => action.Type));
    }

    [Fact]
    public void Domain_scoped_rules_match_only_their_recipient_domain()
    {
        var domainId = Guid.NewGuid();
        var scoped = Rule([new("subject", "equals", Element("Hi there"))]) with
        {
            Scope = new RuleScope("domain", domainId)
        };
        var otherDomain = Sample with { RecipientDomainId = Guid.NewGuid() };
        var wrongDomainResult = MailFlowEngine.EvaluateRules([scoped], otherDomain);
        Assert.False(wrongDomainResult.Rules.Single().Matched);
        Assert.NotNull(wrongDomainResult.Rules.Single().SkippedReason);

        var sameDomainResult = MailFlowEngine.EvaluateRules([scoped], Sample with { RecipientDomainId = domainId });
        Assert.True(sameDomainResult.Rules.Single().Matched);
    }

    [Fact]
    public void Invalid_json_is_skipped_and_regex_timeout_is_a_non_match()
    {
        var now = DateTimeOffset.UtcNow;
        var entity = new MailFlowRule { Id = Guid.NewGuid(), TenantId = Guid.NewGuid(), Name = "broken", ConditionsJson = "{", ActionsJson = "[]", CreatedAt = now, UpdatedAt = now };
        var broken = MailFlowEngine.ToContract(entity);
        var skipped = MailFlowEngine.EvaluateRules([broken], Sample);
        Assert.False(skipped.Rules.Single().Matched);
        Assert.NotNull(skipped.Rules.Single().SkippedReason);

        var unsupported = Rule() with { SchemaVersion = 2 };
        var unsupportedResult = MailFlowEngine.EvaluateRules([unsupported], Sample);
        Assert.False(unsupportedResult.Rules.Single().Matched);
        Assert.Contains("schema version", unsupportedResult.Rules.Single().SkippedReason, StringComparison.OrdinalIgnoreCase);

        var longSample = Sample with { Subject = new string('a', 40_000) + "!" };
        var timeoutRule = Rule([new("subject", "matches_regex", Element("(a+)+$"))]);
        var timeout = MailFlowEngine.EvaluateRules([timeoutRule], longSample);
        Assert.False(timeout.Rules.Single().Matched);
    }

    [Fact]
    public void Validator_rejects_empty_conditions_invalid_fields_and_mixed_reject_actions()
    {
        var request = new MailFlowRuleWrite("", null, new("tenant"), "invalid", "sometimes", 10, true, false,
            [], [new("reject", 250, "4.2.0", "bad"), new("quarantine")]);
        var errors = RuleSchemaV1Validator.Validate(request);
        Assert.Contains(errors, error => error.Path == "conditions");
        Assert.Contains(errors, error => error.Path == "direction");
        Assert.Contains(errors, error => error.Path == "match_mode");
        Assert.Contains(errors, error => error.Path == "actions");
        Assert.Contains(errors, error => error.Path == "actions[0].smtp_code");
    }

    [Fact]
    public void Outbound_rules_accept_supported_fields_and_actions_and_reject_inbound_only_features()
    {
        var allowed = new MailFlowRuleWrite("out", null, new("tenant"), "outbound", "all", 10, true, false,
            [new("sender_domain", "equals", Element("example.com")), new("has_attachment", "equals", Element("true")), new("recipient_count", "greater_than", Element("1"))],
            [new("add_header", Name: "X-Policy", Value: "yes"), new("prepend_subject", Text: "[tag] "), new("bcc", Address: "archive@example.com")]);
        Assert.Empty(RuleSchemaV1Validator.Validate(allowed));
        var rejected = RuleSchemaV1Validator.Validate(allowed with
        {
            Conditions = [new("source_ip", "equals", Element("203.0.113.1"))],
            Actions = [new("quarantine")]
        });
        Assert.Contains(rejected, e => e.Path == "conditions[0].field");
        Assert.Contains(rejected, e => e.Path == "actions[0].type");
    }

    [Fact]
    public void Header_exists_is_valid_and_matches_presence_for_both_directions()
    {
        var condition = new RuleConditionV1("header", "exists", Element("true"), HeaderName: "X-Color");
        foreach (var direction in new[] { "inbound", "outbound" })
        {
            var write = new MailFlowRuleWrite("header", null, new("tenant"), direction, "all", 1, true, false,
                [condition], [new("reject", 550, "5.7.1", "blocked")]);
            Assert.Empty(RuleSchemaV1Validator.Validate(write));
            var contract = Rule() with { Direction = direction, Conditions = [condition], Actions = write.Actions };
            Assert.True(MailFlowEngine.EvaluateRules([contract], Sample).Rules.Single().Matched);
            Assert.False(MailFlowEngine.EvaluateRules([contract], Sample with { Headers = new Dictionary<string, string>() }).Rules.Single().Matched);
        }
    }

    private static MailFlowRuleContract Rule(IReadOnlyList<RuleConditionV1>? conditions = null,
        IReadOnlyList<RuleActionV1>? actions = null, int priority = 1, string matchMode = "all")
    {
        var now = DateTimeOffset.UtcNow;
        return new(Guid.NewGuid(), "unit rule", null, 1, "inbound", new("tenant"), matchMode,
            priority, true, false, false,
            conditions ?? [new("subject", "equals", Element("Hi there"))],
            actions ?? [new("quarantine")], now, now, null, null, 0);
    }

    private static JsonElement Element(string json)
    {
        try { return JsonDocument.Parse(json).RootElement.Clone(); }
        catch (JsonException) { return JsonSerializer.SerializeToElement(json); }
    }
}
