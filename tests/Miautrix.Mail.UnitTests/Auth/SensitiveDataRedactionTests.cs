using Miautrix.Mail.Application.Auth;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.UnitTests.Auth;

public sealed class SensitiveDataRedactionTests
{
    [Fact]
    public void Logger_provider_redacts_messages_structured_fields_and_scopes()
    {
        using var output = new StringWriter();
        using var factory = LoggerFactory.Create(logging => logging.UseSensitiveDataRedaction(output));
        var logger = factory.CreateLogger("redaction-test");
        using (logger.BeginScope(new Dictionary<string, object?> { ["refresh_token"] = "scope-secret" }))
        {
            logger.LogWarning("Request Authorization: Basic {Authorization}; password={password}", "dXNlcjpwYXNz", "message-secret");
        }
        var text = output.ToString();
        Assert.DoesNotContain("scope-secret", text);
        Assert.DoesNotContain("message-secret", text);
        Assert.DoesNotContain("dXNlcjpwYXNz", text);
        Assert.Contains("[REDACTED]", text);
    }

    [Fact]
    public void Logger_provider_redacts_totp_recovery_and_otpauth_values()
    {
        using var output = new StringWriter();
        using var factory = LoggerFactory.Create(logging => logging.UseSensitiveDataRedaction(output));
        factory.CreateLogger("mfa-redaction-test").LogWarning(
            "totp_secret_encrypted={TotpSecretEncrypted}, recovery_code={RecoveryCode}, otpauth_uri={OtpAuthUri}",
            "encrypted-secret-value", "one-time-recovery-value", "otpauth://totp/user?secret=base32-secret");
        var text = output.ToString();
        Assert.DoesNotContain("encrypted-secret-value", text);
        Assert.DoesNotContain("one-time-recovery-value", text);
        Assert.DoesNotContain("base32-secret", text);
        Assert.Contains("[REDACTED]", text);
    }

    [Theory]
    [InlineData("Authorization: Basic dXNlcjpwYXNz", "dXNlcjpwYXNz")]
    [InlineData("Authorization: Bearer abc.def", "abc.def")]
    [InlineData("passwordOrDeviceToken=verbatim", "verbatim")]
    public void Redacts_secret_patterns(string message, string secret) =>
        Assert.DoesNotContain(secret, SensitiveDataRedactor.Redact(message));

    [Theory]
    [InlineData("totp_secret_encrypted")]
    [InlineData("recovery_code")]
    [InlineData("otpauth_uri")]
    [InlineData("enrollment_token")]
    [InlineData("device_token")]
    [InlineData("plaintext_token")]
    public void Redacts_mfa_secret_fields(string key) => Assert.True(SensitiveDataRedactor.IsSensitiveKey(key));
}
