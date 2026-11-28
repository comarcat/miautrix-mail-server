namespace Miautrix.Mail.Licensing;

public enum LicenseEdition { Community, Professional, Enterprise, MSP }

public static class LicenseEditionMapper
{
    public static LicenseEdition Map(string? versionName, Action<string>? logUnknown = null)
    {
        if (Enum.TryParse<LicenseEdition>(versionName, ignoreCase: true, out var edition)) return edition;
        if (!string.IsNullOrWhiteSpace(versionName)) logUnknown?.Invoke("Unknown licensing edition received; using Community.");
        return LicenseEdition.Community;
    }
}

public interface IEntitlements
{
    bool Has(string entitlement);
}

public sealed class Entitlements : IEntitlements
{
    public bool Has(string entitlement) => entitlement == "advanced_mail_flow";
}

public static class LicenseCheckinSchedule
{
    public static TimeSpan FromSignedIntervalHours(int hours)
    {
        var interval = TimeSpan.FromHours(Math.Max(1, hours));
        return interval > TimeSpan.FromDays(30) ? TimeSpan.FromDays(30) : interval;
    }
}
