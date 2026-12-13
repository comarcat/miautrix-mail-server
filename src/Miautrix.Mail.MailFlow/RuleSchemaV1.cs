using System.Net.Mail;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Miautrix.Mail.MailFlow;

public sealed record RuleScope(string Type, Guid? DomainId = null);
public sealed record RuleConditionV1(string Field, string Operator, JsonElement Value, bool Negate = false, string? HeaderName = null);
public sealed record RuleActionV1(
    string Type,
    int? SmtpCode = null,
    string? EnhancedCode = null,
    string? Message = null,
    string? FolderName = null,
    double? Score = null,
    string? Name = null,
    string? Value = null,
    string? Text = null,
    string? Address = null);

public sealed record MailFlowRuleWrite(
    string Name,
    string? Description,
    RuleScope Scope,
    string Direction,
    string MatchMode,
    int Priority,
    bool IsEnabled,
    bool StopAfterMatch,
    IReadOnlyList<RuleConditionV1> Conditions,
    IReadOnlyList<RuleActionV1> Actions);

public sealed record MailFlowRuleContract(
    Guid Id,
    string Name,
    string? Description,
    int SchemaVersion,
    string Direction,
    RuleScope Scope,
    string MatchMode,
    int Priority,
    bool IsEnabled,
    bool StopAfterMatch,
    bool PendingReview,
    IReadOnlyList<RuleConditionV1> Conditions,
    IReadOnlyList<RuleActionV1> Actions,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    Guid? UpdatedBy,
    DateTimeOffset? LastFiredAt,
    long FireCount);

public sealed record RuleValidationError(string Path, string Message);
public sealed record RuleAttachmentSample(string Name, string ContentType);
public sealed record RuleSampleV1(
    string Sender, string Recipient, string Subject,
    IReadOnlyDictionary<string, string> Headers,
    string? BodyText, long SizeBytes,
    IReadOnlyList<RuleAttachmentSample> Attachments,
    double SpamScore, string SpfResult, string DkimResult, string DmarcResult, string SourceIp,
    bool RecipientIsInternal = false, Guid? RecipientDomainId = null, int RecipientCount = 1);
public sealed record RuleSimulationRequestV1(MailFlowRuleWrite? Rule, bool UseEnabledRuleset, RuleSampleV1? Sample, Guid? QueueItemId);
public sealed record RuleConditionTrace(int Index, string Field, string Operator, JsonElement Expected, string? Actual, bool Result);
public sealed record RuleActionTrace(string Type);
public sealed record RuleEvaluationTrace(Guid? RuleId, string RuleName, bool Matched, string? SkippedReason,
    IReadOnlyList<RuleConditionTrace> Conditions, IReadOnlyList<RuleActionTrace> Actions,
    IReadOnlyList<RuleActionV1>? ActionDetails = null);
public sealed record RuleRejectResult(int SmtpCode, string EnhancedCode, string Message);
public sealed record RuleSimulationResultV1(string Disposition, RuleRejectResult? Reject,
    IReadOnlyList<RuleEvaluationTrace> Rules, IReadOnlyList<RuleActionTrace> FinalActions);
public sealed record RuleDryRunResult(int Evaluated, int Matched);
public sealed record FiredRuleTrace(Guid RuleId, string RuleName, IReadOnlyList<string> Actions, DateTimeOffset FiredAt);
public sealed class RuleValidationException(IReadOnlyList<RuleValidationError> errors) : Exception("The mail-flow rule is invalid.")
{
    public IReadOnlyList<RuleValidationError> Errors { get; } = errors;
}

public static class RuleSchemaV1Validator
{
    private static readonly HashSet<string> StringFields = ["sender_address", "recipient_address", "subject", "body_text", "header", "attachment_name", "attachment_extension", "attachment_content_type", "spf_result", "dkim_result", "dmarc_result"];
    private static readonly HashSet<string> AddressFields = ["sender_address", "recipient_address"];
    private static readonly HashSet<string> AuthResults = ["pass", "fail", "softfail", "neutral", "none", "temperror", "permerror"];
    private static readonly HashSet<string> DeliveryActions = ["quarantine", "deliver_to_folder", "mark_as_spam", "set_spam_score", "add_header", "remove_header", "prepend_subject", "redirect", "bcc"];
    private static readonly HashSet<string> ActionTypes = [.. DeliveryActions, "reject", "stop_processing"];

    public static IReadOnlyList<RuleValidationError> Validate(MailFlowRuleWrite rule)
    {
        var errors = new List<RuleValidationError>();
        if (rule is null) return [new("rule", "Rule is required.")];
        if (string.IsNullOrWhiteSpace(rule.Name)) errors.Add(new("name", "Name is required."));
        if (rule.Direction is not ("inbound" or "outbound")) errors.Add(new("direction", "Direction must be inbound or outbound."));
        if (rule.MatchMode is not ("all" or "any")) errors.Add(new("match_mode", "Match mode must be all or any."));
        if (rule.Scope is null || rule.Scope.Type is not ("tenant" or "domain") || (rule.Scope.Type == "domain" && rule.Scope.DomainId is null))
            errors.Add(new("scope", "Scope must be tenant or a domain with domain_id."));
        if (rule.Conditions is null || rule.Conditions.Count == 0) errors.Add(new("conditions", "At least one condition is required."));
        if (rule.Actions is null || rule.Actions.Count == 0) errors.Add(new("actions", "At least one action is required."));
        if (rule.Conditions is not null) for (var i = 0; i < rule.Conditions.Count; i++) { if (rule.Conditions[i] is null) errors.Add(new($"conditions[{i}]", "Condition is required.")); else ValidateCondition(rule.Conditions[i], i, errors, rule.Direction); }
        if (rule.Actions is not null) for (var i = 0; i < rule.Actions.Count; i++) { if (rule.Actions[i] is null) errors.Add(new($"actions[{i}]", "Action is required.")); else ValidateAction(rule.Actions[i], i, errors, rule.Direction); }
        if (rule.Actions?.Any(a => a?.Type == "reject") == true && rule.Actions.Any(a => a is not null && DeliveryActions.Contains(a.Type)))
            errors.Add(new("actions", "A reject action cannot be combined with delivery-stage actions."));
        return errors;
    }

    private static void ValidateCondition(RuleConditionV1 condition, int index, List<RuleValidationError> errors, string direction)
    {
        var path = $"conditions[{index}]";
        if (string.IsNullOrWhiteSpace(condition.Field)) { errors.Add(new($"{path}.field", "Field is required.")); return; }
        if (string.IsNullOrWhiteSpace(condition.Operator)) { errors.Add(new($"{path}.operator", "Operator is required.")); return; }
        var allowed = condition.Field switch
        {
            "sender_address" or "recipient_address" or "subject" or "body_text" => new[] { "equals", "contains", "starts_with", "ends_with", "matches_regex", "in_list" },
            "header" => new[] { "exists", "equals", "contains", "starts_with", "ends_with", "matches_regex", "in_list" },
            "sender_domain" or "recipient_domain" => new[] { "equals", "ends_with", "in_list" },
            "recipient_is_internal" or "has_attachment" => new[] { "equals" },
            "size_bytes" or "spam_score" or "recipient_count" => new[] { "greater_than", "less_than" },
            "attachment_name" or "attachment_extension" or "attachment_content_type" => new[] { "equals", "contains", "ends_with", "matches_regex", "in_list" },
            "spf_result" or "dkim_result" or "dmarc_result" => new[] { "equals", "in_list" },
            "source_ip" => new[] { "equals", "in_cidr", "in_list" },
            _ => Array.Empty<string>()
        };
        if (allowed.Length == 0) errors.Add(new($"{path}.field", "Unknown condition field."));
        if (direction == "outbound" && condition.Field is "body_text" or "attachment_name" or "attachment_extension" or "attachment_content_type" or "recipient_is_internal" or "spam_score" or "spf_result" or "dkim_result" or "dmarc_result" or "source_ip") errors.Add(new($"{path}.field", "Condition is not supported for outbound rules."));
        if (!allowed.Contains(condition.Operator)) errors.Add(new($"{path}.operator", "Operator is not supported for this field."));
        if (condition.Field == "header" && string.IsNullOrWhiteSpace(condition.HeaderName)) errors.Add(new($"{path}.header_name", "Header name is required."));
        if (condition.Field == "header" && condition.HeaderName is { } headerName && !Regex.IsMatch(headerName, "^[!#$%&'*+\\-.^_`|~0-9A-Za-z]+$"))
            errors.Add(new($"{path}.header_name", "Header name must be a valid token."));
        var isList = condition.Operator == "in_list";
        var expectsBoolean = condition.Field is "recipient_is_internal" or "has_attachment" || condition.Field == "header" && condition.Operator == "exists";
        var expectsNumber = condition.Field is "size_bytes" or "spam_score" or "recipient_count";
        if (condition.Value.ValueKind == JsonValueKind.Undefined) errors.Add(new($"{path}.value", "Value is required."));
        else if (isList && condition.Value.ValueKind != JsonValueKind.Array) errors.Add(new($"{path}.value", "Value must be an array for in_list."));
        else if (expectsBoolean && condition.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) errors.Add(new($"{path}.value", "Value must be a boolean."));
        else if (expectsNumber && (condition.Value.ValueKind != JsonValueKind.Number || !condition.Value.TryGetDouble(out _))) errors.Add(new($"{path}.value", "Value must be a number."));
        else if (!expectsBoolean && !expectsNumber && !isList && condition.Value.ValueKind != JsonValueKind.String) errors.Add(new($"{path}.value", "Value must be a string."));
        if ((StringFields.Contains(condition.Field) || condition.Field is "sender_domain" or "recipient_domain") && !isList && condition.Value.ValueKind == JsonValueKind.String)
        {
            var value = condition.Value.GetString() ?? string.Empty;
            if (condition.Operator == "matches_regex")
            {
                try { _ = new Regex(value, RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100)); }
                catch (ArgumentException) { errors.Add(new($"{path}.value", "Regex is invalid.")); }
            }
            if (AddressFields.Contains(condition.Field) && condition.Operator == "equals" && !MailAddress.TryCreate(value, out _))
                errors.Add(new($"{path}.value", "Address is invalid."));
            if (condition.Field.EndsWith("_domain", StringComparison.Ordinal) && (value.Length > 253 || value.Contains('@') || !Regex.IsMatch(value, "^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")))
                errors.Add(new($"{path}.value", "Domain name is invalid."));
            if (condition.Field.EndsWith("_result", StringComparison.Ordinal) && !AuthResults.Contains(value))
                errors.Add(new($"{path}.value", "Authentication result is invalid."));
        }
        if (condition.Field == "source_ip" && !isList && condition.Value.ValueKind == JsonValueKind.String &&
            !ValidIpOrCidr(condition.Value.GetString() ?? string.Empty)) errors.Add(new($"{path}.value", "IP address or CIDR is invalid."));
        if (isList && condition.Value.ValueKind == JsonValueKind.Array)
        {
            var entries = condition.Value.EnumerateArray().ToList();
            if (entries.Count == 0 || entries.Any(entry => entry.ValueKind != JsonValueKind.String)) errors.Add(new($"{path}.value", "List must contain at least one string."));
            if (AddressFields.Contains(condition.Field) && entries.Any(entry => !MailAddress.TryCreate(entry.GetString(), out _))) errors.Add(new($"{path}.value", "List contains an invalid address."));
            if (condition.Field.EndsWith("_result", StringComparison.Ordinal) && entries.Any(entry => !AuthResults.Contains(entry.GetString() ?? string.Empty))) errors.Add(new($"{path}.value", "List contains an invalid authentication result."));
            if (condition.Field == "source_ip" && entries.Any(entry => !ValidIpOrCidr(entry.GetString() ?? string.Empty))) errors.Add(new($"{path}.value", "List contains an invalid IP address or CIDR."));
        }
    }

    private static void ValidateAction(RuleActionV1 action, int index, List<RuleValidationError> errors, string direction)
    {
        var path = $"actions[{index}]";
        if (!ActionTypes.Contains(action.Type)) errors.Add(new($"{path}.type", "Unknown action type."));
        if (direction == "outbound" && action.Type is "quarantine" or "deliver_to_folder" or "mark_as_spam" or "set_spam_score" or "remove_header" or "redirect") errors.Add(new($"{path}.type", "Action is not supported for outbound rules."));
        if (direction == "inbound" && action.Type is "subject_tag") errors.Add(new($"{path}.type", "Action is not supported for inbound rules."));
        if (action.Type == "reject")
        {
            if (action.SmtpCode is not (550 or 554)) errors.Add(new($"{path}.smtp_code", "SMTP code must be 550 or 554."));
            if (action.EnhancedCode is null || !Regex.IsMatch(action.EnhancedCode, "^5\\.[0-9]\\.[0-9]{1,3}$")) errors.Add(new($"{path}.enhanced_code", "Enhanced code must be a 5.x.x code."));
            if (action.Message is null || action.Message.Length > 200 || action.Message.Any(c => c < 32 || c > 126)) errors.Add(new($"{path}.message", "Message must be at most 200 printable ASCII characters."));
        }
        if (action.Type == "deliver_to_folder" && string.IsNullOrWhiteSpace(action.FolderName)) errors.Add(new($"{path}.folder_name", "Folder name is required."));
        if (action.Type == "set_spam_score" && action.Score is null) errors.Add(new($"{path}.score", "Score is required."));
        if (action.Type is "redirect" or "bcc" && (!MailAddress.TryCreate(action.Address, out _))) errors.Add(new($"{path}.address", "Address is invalid."));
        if (action.Type is "add_header" or "remove_header" && string.IsNullOrWhiteSpace(action.Name)) errors.Add(new($"{path}.name", "Header name is required."));
        if (action.Type is "add_header" or "remove_header" && action.Name is { } headerName && !Regex.IsMatch(headerName, "^[!#$%&'*+\\-.^_`|~0-9A-Za-z]+$")) errors.Add(new($"{path}.name", "Header name must be a valid token."));
        if (action.Type == "add_header" && action.Value is null) errors.Add(new($"{path}.value", "Header value is required."));
        if (action.Type == "prepend_subject" && action.Text is null) errors.Add(new($"{path}.text", "Text is required."));
    }

    private static bool ValidIpOrCidr(string input)
    {
        var parts = input.Split('/');
        if (parts.Length > 2 || !System.Net.IPAddress.TryParse(parts[0], out var ip)) return false;
        if (parts.Length == 1) return true;
        return int.TryParse(parts[1], out var prefix) && prefix >= 0 && prefix <= ip.GetAddressBytes().Length * 8;
    }
}
