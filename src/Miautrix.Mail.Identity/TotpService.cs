using OtpNet;

namespace Miautrix.Mail.Identity;

public interface ITotpService
{
    string GenerateSecret();
    string GenerateQrCodeUri(string secret, string accountName, string issuer = "Miautrix Mail");
    bool VerifyCode(string secret, string code);
    bool TryVerifyCode(string secret, string code, out long timeStep);
}

public sealed class TotpService : ITotpService
{
    public string GenerateSecret()
    {
        byte[] secret = KeyGeneration.GenerateRandomKey(20);
        return Base32Encoding.ToString(secret);
    }

    public string GenerateQrCodeUri(string secret, string accountName, string issuer = "Miautrix Mail")
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(secret);
        ArgumentException.ThrowIfNullOrWhiteSpace(accountName);

        var encodedIssuer = Uri.EscapeDataString(issuer);
        var encodedAccount = Uri.EscapeDataString(accountName);

        return $"otpauth://totp/{encodedIssuer}:{encodedAccount}?secret={secret}&issuer={encodedIssuer}&algorithm=SHA1&digits=6&period=30";
    }

    public bool VerifyCode(string secret, string code)
        => TryVerifyCode(secret, code, out _);

    public bool TryVerifyCode(string secret, string code, out long timeStep)
    {
        timeStep = -1;
        if (string.IsNullOrWhiteSpace(secret) || string.IsNullOrWhiteSpace(code))
        {
            return false;
        }

        try
        {
            byte[] secretBytes = Base32Encoding.ToBytes(secret);
            var totp = new Totp(secretBytes);
            if (!totp.VerifyTotp(code, out var matchedStep, new VerificationWindow(previous: 1, future: 1))) return false;
            timeStep = matchedStep;
            return true;
        }
        catch
        {
            return false;
        }
    }
}
