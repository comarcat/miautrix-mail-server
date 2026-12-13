using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.Application.Auth;

public static partial class SensitiveDataRedactor
{
    private static readonly HashSet<string> SensitiveKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        "authorization", "cookie", "setcookie", "password", "passwordOrDeviceToken", "deviceToken", "plaintextToken", "totp", "totpsecret", "totpsecretencrypted", "code", "recoverycode", "recoverycodes", "otpauthuri", "enrollmenttoken", "token", "accesstoken", "refreshtoken", "tokenhash", "secret", "apikey", "credential", "credentials", "basic", "decodedbasiccredentials", "body", "requestbody", "eventbody", "ical", "calendardata"
    };

    public static bool IsSensitiveKey(string key)
    {
        var normalized = key.Replace("-", "", StringComparison.Ordinal).Replace("_", "", StringComparison.Ordinal).Replace(" ", "", StringComparison.Ordinal);
        return SensitiveKeys.Contains(normalized);
    }
    public static string Redact(string? message)
    {
        if (string.IsNullOrEmpty(message)) return message ?? string.Empty;
        var masked = AuthorizationPattern().Replace(message, "$1[REDACTED]");
        masked = KeyValuePattern().Replace(masked, m => IsSensitiveKey(m.Groups[1].Value) ? $"{m.Groups[1].Value}=[REDACTED]" : m.Value);
        return masked;
    }

    [GeneratedRegex(@"(?i)(Authorization\s*:\s*(?:Basic|Bearer)\s+)[A-Za-z0-9+/=_\-.]+")]
    private static partial Regex AuthorizationPattern();
    [GeneratedRegex(@"(?i)([A-Za-z][A-Za-z0-9_-]*)\s*[:=]\s*([^\s,;]+)")]
    private static partial Regex KeyValuePattern();
}

/// <summary>Single console logging provider that masks secret structured fields, scopes, and message patterns.</summary>
public sealed class SensitiveDataLoggerProvider : ILoggerProvider
{
    private readonly LoggerExternalScopeProvider _scopes = new();
    private readonly TextWriter _writer;
    public SensitiveDataLoggerProvider(TextWriter? writer = null) => _writer = writer ?? Console.Error;
    public ILogger CreateLogger(string categoryName) => new RedactingLogger(categoryName, _scopes, _writer);
    public void Dispose() { }
}

public static class SensitiveLoggingBuilderExtensions
{
    public static ILoggingBuilder UseSensitiveDataRedaction(this ILoggingBuilder logging, TextWriter? writer = null)
    {
        logging.ClearProviders();
        logging.AddProvider(new SensitiveDataLoggerProvider(writer));
        return logging;
    }
}

internal sealed class RedactingLogger(string category, LoggerExternalScopeProvider scopes, TextWriter writer) : ILogger
{
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => scopes.Push(state);
    public bool IsEnabled(LogLevel logLevel) => logLevel != LogLevel.None;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        if (!IsEnabled(logLevel)) return;
        var message = SensitiveDataRedactor.Redact(formatter(state, exception));
        if (state is IEnumerable<KeyValuePair<string, object?>> fields)
            foreach (var field in fields)
                if (field.Key != "{OriginalFormat}" && SensitiveDataRedactor.IsSensitiveKey(field.Key))
                    message = message.Replace(Convert.ToString(field.Value) ?? string.Empty, "[REDACTED]", StringComparison.Ordinal);
        var scopeText = new List<string>();
        scopes.ForEachScope((scope, list) => list.Add(FormatScope(scope)), scopeText);
        var line = $"{DateTimeOffset.UtcNow:O} [{logLevel}] {category}: {message}";
        if (scopeText.Count > 0) line += " => " + string.Join(" => ", scopeText);
        if (exception is not null) line += " " + SensitiveDataRedactor.Redact(exception.ToString());
        writer.WriteLine(line);
    }
    private static string FormatScope(object? scope)
    {
        if (scope is IEnumerable<KeyValuePair<string, object?>> fields)
            return string.Join(", ", fields.Select(x => $"{x.Key}={(SensitiveDataRedactor.IsSensitiveKey(x.Key) ? "[REDACTED]" : SensitiveDataRedactor.Redact(Convert.ToString(x.Value)))}"));
        return SensitiveDataRedactor.Redact(Convert.ToString(scope));
    }
}
