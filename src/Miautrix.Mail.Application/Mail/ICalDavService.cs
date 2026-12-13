using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Mail;

public sealed record CalendarCollectionDto(Guid OwnerId, string Name, string DisplayName, string Color, bool CanWrite, long ChangeId, string OwnerEmail);

public interface ICalDavService
{
    Task<IReadOnlyList<CalendarCollectionDto>> ListCollectionsAsync(Guid tenantId, Guid actorId, CancellationToken ct = default);
    Task<CalendarCollectionDto> GetCollectionAsync(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct = default);
    Task<CalendarService.CollectionSettings> UpsertCollectionSettingsAsync(Guid tenantId, Guid actorId, Guid ownerId, string? displayName, string? color, CancellationToken ct = default);
}

public sealed class CalDavService(AppDbContext db, ITenantAuthorizationHelper authorization) : ICalDavService
{
    public async Task<IReadOnlyList<CalendarCollectionDto>> ListCollectionsAsync(Guid tenantId, Guid actorId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, actorId);
        var subscriptions = await db.CalendarSubscriptions.Where(x => x.TenantId == tenantId && x.UserId == actorId).Select(x => x.TargetUserId).ToListAsync(ct);
        var targets = new HashSet<Guid>(subscriptions) { actorId };
        var delegatedAddresses = await db.MailboxDelegates.Where(x => x.TenantId == tenantId && x.UserId == actorId)
            .Join(db.Mailboxes.Where(m => m.TenantId == tenantId && m.Kind == "user"), d => d.MailboxId, m => m.Id, (_, m) => m.Address.ToLower()).ToListAsync(ct);
        var delegatedUsers = await db.Users.Where(u => u.TenantId == tenantId && delegatedAddresses.Contains(u.Email.ToLower())).Select(u => u.Id).ToListAsync(ct);
        targets.UnionWith(delegatedUsers);
        var users = await db.Users.Where(x => x.TenantId == tenantId && targets.Contains(x.Id) && x.IsActive && !x.IsService).OrderBy(x => x.Id).ToListAsync(ct);
        var collections = new List<CalendarCollectionDto>();
        foreach (var user in users)
        {
            authorization.AssertActiveTenantMembership(tenantId, user.Id);
            if (user.Id != actorId) await AssertSharedAccess(tenantId, actorId, user.Id, ct);
            collections.Add(await MakeCollection(tenantId, actorId, user, ct));
        }
        return collections;
    }

    public async Task<CalendarCollectionDto> GetCollectionAsync(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, actorId);
        var owner = await db.Users.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == ownerId && x.IsActive && !x.IsService, ct);
        if (owner is null) throw new ResourceNotFoundException();
        authorization.AssertActiveTenantMembership(tenantId, ownerId);
        if (ownerId != actorId) await AssertSharedAccess(tenantId, actorId, ownerId, ct);
        return await MakeCollection(tenantId, actorId, owner, ct);
    }

    public async Task<CalendarService.CollectionSettings> UpsertCollectionSettingsAsync(Guid tenantId, Guid actorId, Guid ownerId, string? displayName, string? color, CancellationToken ct = default)
    {
        var collection = await GetCollectionAsync(tenantId, actorId, ownerId, ct);
        if (!collection.CanWrite) throw new ResourceNotFoundException();
        var row = await db.CalendarCollectionSettings.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == ownerId && x.Collection == "default", ct);
        if (row is null) { row = new CalendarCollectionSetting { TenantId = tenantId, UserId = ownerId, Collection = "default" }; db.CalendarCollectionSettings.Add(row); }
        row.DisplayName = displayName ?? row.DisplayName;
        row.Color = color ?? row.Color;
        row.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return new(row.DisplayName ?? "Calendario", row.Color ?? "#3A78C2");
    }

    private async Task<CalendarCollectionDto> MakeCollection(Guid tenantId, Guid actorId, User user, CancellationToken ct)
    {
        var setting = await db.CalendarCollectionSettings.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == user.Id && x.Collection == "default", ct);
        var latest = await db.CalendarChanges.Where(x => x.TenantId == tenantId && x.OwnerUserId == user.Id && x.Collection == "default").Select(x => (long?)x.Id).MaxAsync(ct) ?? 0;
        return new(user.Id, "default", setting?.DisplayName ?? "Calendario", setting?.Color ?? "#3A78C2", actorId == user.Id || await CanWriteShared(tenantId, actorId, user.Id, ct), latest, user.Email);
    }

    private async Task AssertSharedAccess(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct)
    {
        var subscribed = await db.CalendarSubscriptions.AnyAsync(x => x.TenantId == tenantId && x.UserId == actorId && x.TargetUserId == ownerId, ct);
        if (subscribed) return;
        var mailbox = await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == db.Users.Where(u => u.TenantId == tenantId && u.Id == ownerId).Select(u => u.Email.ToLower()).FirstOrDefault(), ct);
        authorization.AssertMailboxAccess(tenantId, actorId, mailbox, requireWrite: false);
    }

    private async Task<bool> CanWriteShared(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct)
    {
        if (actorId == ownerId) return true;
        var email = await db.Users.Where(u => u.TenantId == tenantId && u.Id == ownerId).Select(u => u.Email).FirstOrDefaultAsync(ct);
        var mailbox = email is null ? null : await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == email.ToLower(), ct);
        if (mailbox is null) return false;
        try { authorization.AssertMailboxAccess(tenantId, actorId, mailbox, requireWrite: true); return true; }
        catch (ResourceNotFoundException) { return false; }
    }
}
