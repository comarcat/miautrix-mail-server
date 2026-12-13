namespace Miautrix.Mail.Web.Infrastructure;

public sealed class DavRateLimitOptions
{
    public int RequestsPerMinute { get; set; } = 120;
    public int BurstRequestsPerSecond { get; set; } = 30;
}
