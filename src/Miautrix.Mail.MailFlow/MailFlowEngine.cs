using System.Text.Json;
using System.Text.RegularExpressions;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.MailFlow;

public sealed record RuleCondition(
    string Field,        // "Subject", "Sender", "Recipient", "Header", "HasAttachment", "SpamScore"
    string Operator,     // "Contains", "Equals", "StartsWith", "EndsWith", "GreaterThan"
    string Value
);

public sealed record RuleAction(
    string ActionType,   // "AddHeader", "PrependSubject", "Redirect", "Reject", "Quarantine", "StopProcessing"
    string? Parameter
);

public sealed record MailFlowMessageContext(
    string Sender,
    string Recipient,
    string Subject,
    string? Body,
    IReadOnlyDictionary<string, string> Headers,
    bool HasAttachment,
    double SpamScore
);

public sealed record SimulatedAction(
    string RuleName,
    string ActionType,
    string? Parameter
);

public sealed record RuleMatchReport(
    Guid RuleId,
    string RuleName,
    int Priority,
    bool IsMatch,
    IReadOnlyList<SimulatedAction> ProposedActions
);

public sealed record MailFlowSimulationResult(
    bool HasMatches,
    IReadOnlyList<RuleMatchReport> Matches,
    IReadOnlyList<SimulatedAction> FiredActions
);

public interface IMailFlowSimulator
{
    Task<MailFlowSimulationResult> SimulateAsync(
        Guid tenantId,
        MailFlowMessageContext message,
        CancellationToken cancellationToken = default);
}

public interface IMailFlowEngine
{
    Task<IReadOnlyList<SimulatedAction>> ExecuteAsync(
        Guid tenantId,
        MailFlowMessageContext message,
        CancellationToken cancellationToken = default);
}

public sealed class MailFlowEngine : IMailFlowSimulator, IMailFlowEngine
{
    private readonly AppDbContext _dbContext;
    private readonly ILogger<MailFlowEngine>? _logger;

    public MailFlowEngine(AppDbContext dbContext, ILogger<MailFlowEngine>? logger = null)
    {
        _dbContext = dbContext;
        _logger = logger;
    }

    public async Task<MailFlowSimulationResult> SimulateAsync(
        Guid tenantId,
        MailFlowMessageContext message,
        CancellationToken cancellationToken = default)
    {
        var rules = await _dbContext.MailFlowRules
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.IsEnabled)
            .OrderBy(r => r.Priority)
            .ToListAsync(cancellationToken);

        var matchReports = new List<RuleMatchReport>();
        var allFiredActions = new List<SimulatedAction>();

        foreach (var rule in rules)
        {
            if (!TryParseConditions(rule.ConditionsJson, out var conditions) ||
                !TryParseActions(rule.ActionsJson, out var actions) || conditions.Count == 0)
            {
                _logger?.LogWarning("Skipping invalid mail-flow rule {RuleId} for tenant {TenantId}", rule.Id, tenantId);
                matchReports.Add(new RuleMatchReport(rule.Id, rule.Name, rule.Priority, false, []));
                continue;
            }

            bool isMatch = EvaluateConditions(conditions, message);
            var proposed = new List<SimulatedAction>();

            if (isMatch)
            {
                foreach (var action in actions)
                {
                    var simulated = new SimulatedAction(rule.Name, action.ActionType, action.Parameter);
                    proposed.Add(simulated);
                    allFiredActions.Add(simulated);
                }
            }

            matchReports.Add(new RuleMatchReport(rule.Id, rule.Name, rule.Priority, isMatch, proposed));

            if (isMatch && (rule.StopAfterMatch || proposed.Any(p => p.ActionType.Equals("StopProcessing", StringComparison.OrdinalIgnoreCase) ||
                p.ActionType.Equals("reject", StringComparison.OrdinalIgnoreCase) || p.ActionType.Equals("quarantine", StringComparison.OrdinalIgnoreCase))))
            {
                break;
            }
        }

        return new MailFlowSimulationResult(
            matchReports.Any(m => m.IsMatch),
            matchReports,
            allFiredActions
        );
    }

    public async Task<IReadOnlyList<SimulatedAction>> ExecuteAsync(
        Guid tenantId,
        MailFlowMessageContext message,
        CancellationToken cancellationToken = default)
    {
        var simulation = await SimulateAsync(tenantId, message, cancellationToken);
        return simulation.FiredActions;
    }

    private static bool TryParseConditions(string json, out List<RuleCondition> conditions)
    {
        conditions = [];
        if (string.IsNullOrWhiteSpace(json)) return false;
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Array) return false;
            conditions = document.RootElement.EnumerateArray().Select(item => new RuleCondition(
                ReadString(item, "field") ?? ReadString(item, "Field") ?? string.Empty,
                ReadString(item, "operator") ?? ReadString(item, "Operator") ?? string.Empty,
                ReadString(item, "value") ?? ReadString(item, "Value") ?? string.Empty)).ToList();
            return conditions.Count > 0 && conditions.All(c => !string.IsNullOrWhiteSpace(c.Field) && !string.IsNullOrWhiteSpace(c.Operator));
        }
        catch
        {
            return false;
        }
    }

    private static bool TryParseActions(string json, out List<RuleAction> actions)
    {
        actions = [];
        if (string.IsNullOrWhiteSpace(json)) return false;
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Array) return false;
            actions = document.RootElement.EnumerateArray().Select(item => new RuleAction(
                ReadString(item, "type") ?? ReadString(item, "actionType") ?? ReadString(item, "ActionType") ?? string.Empty,
                ReadString(item, "message") ?? ReadString(item, "value") ?? ReadString(item, "parameter") ?? ReadString(item, "Parameter"))).ToList();
            return actions.Count > 0 && actions.All(a => !string.IsNullOrWhiteSpace(a.ActionType));
        }
        catch
        {
            return false;
        }
    }

    private static string? ReadString(JsonElement element, string property)
    {
        if (!element.TryGetProperty(property, out var value)) return null;
        return value.ValueKind switch
        {
            JsonValueKind.String => value.GetString(),
            JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => value.ToString(),
            _ => value.GetRawText()
        };
    }

    private static bool EvaluateConditions(List<RuleCondition> conditions, MailFlowMessageContext message)
    {
        if (conditions.Count == 0) return false;

        foreach (var cond in conditions)
        {
            string actualValue = cond.Field.ToLowerInvariant() switch
            {
                "subject" => message.Subject,
                "sender" => message.Sender,
                "recipient" => message.Recipient,
                "hasattachment" or "has_attachment" => message.HasAttachment.ToString(),
                "spamscore" or "spam_score" => message.SpamScore.ToString(System.Globalization.CultureInfo.InvariantCulture),
                "sender_domain" => message.Sender.Split('@').LastOrDefault() ?? string.Empty,
                "recipient_domain" => message.Recipient.Split('@').LastOrDefault() ?? string.Empty,
                "sender_address" => message.Sender,
                "recipient_address" => message.Recipient,
                _ => message.Headers.TryGetValue(cond.Field, out var headerVal) ? headerVal : string.Empty
            };

            bool condMatch = cond.Operator.ToLowerInvariant() switch
            {
                "contains" => actualValue.Contains(cond.Value, StringComparison.OrdinalIgnoreCase),
                "equals" => string.Equals(actualValue, cond.Value, StringComparison.OrdinalIgnoreCase),
                "startswith" => actualValue.StartsWith(cond.Value, StringComparison.OrdinalIgnoreCase),
                "endswith" => actualValue.EndsWith(cond.Value, StringComparison.OrdinalIgnoreCase),
                "greaterthan" => double.TryParse(actualValue, out var actNum) &&
                                 double.TryParse(cond.Value, out var tgtNum) &&
                                 actNum > tgtNum,
                "greater_than" => double.TryParse(actualValue, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var actNum2) &&
                                  double.TryParse(cond.Value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var tgtNum2) && actNum2 > tgtNum2,
                "less_than" => double.TryParse(actualValue, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var actNum3) &&
                               double.TryParse(cond.Value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var tgtNum3) && actNum3 < tgtNum3,
                "matches_regex" => IsRegexMatch(actualValue, cond.Value),
                "in_list" => cond.Value.Split('|').Any(value => string.Equals(actualValue, value, StringComparison.OrdinalIgnoreCase)),
                _ => false
            };

            if (!condMatch) return false;
        }

        return true;
    }

    private static bool IsRegexMatch(string actual, string pattern)
    {
        try
        {
            return Regex.IsMatch(actual, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
        }
        catch (RegexMatchTimeoutException)
        {
            return false;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
