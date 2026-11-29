using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Web.Infrastructure;

public sealed class MailRejectionRetentionService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<MailRejectionRetentionService> _logger;

    public MailRejectionRetentionService(IServiceScopeFactory scopeFactory,
        ILogger<MailRejectionRetentionService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromDays(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = _scopeFactory.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                await DeleteExpiredAsync(db, DateTimeOffset.UtcNow.AddDays(-90), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Mail rejection retention cleanup failed.");
            }
        }
    }

    public static Task<int> DeleteExpiredAsync(AppDbContext db, DateTimeOffset cutoff,
        CancellationToken ct = default) => db.MailRejectionEvents
        .Where(item => item.OccurredAt < cutoff).ExecuteDeleteAsync(ct);
}
