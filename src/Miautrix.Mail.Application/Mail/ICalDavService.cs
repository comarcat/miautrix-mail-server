using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Mail;

public sealed record CalendarCollectionDto(Guid OwnerId, string Name, string DisplayName, string Color, bool CanWrite, long ChangeId, string OwnerEmail);
public sealed record CalendarResourceDto(CalendarEvent Event, IReadOnlyList<CalendarEventAttendee> Attendees, string CalendarData);
public sealed record DavWriteResult(int StatusCode, CalendarResourceDto? Resource = null, bool PreconditionFailed = false, bool UidConflict = false);
public sealed record CalendarSyncEntry(string Uid, bool Deleted, CalendarResourceDto? Resource);
public sealed record CalendarSyncResult(IReadOnlyList<CalendarSyncEntry> Entries, long NewToken, bool MoreResults);
public sealed class DavWriteForbiddenException : Exception;
public sealed class DavSyncTokenException : Exception;

public interface ICalDavService
{
    Task<IReadOnlyList<CalendarCollectionDto>> ListCollectionsAsync(Guid tenantId, Guid actorId, CancellationToken ct = default);
    Task<CalendarCollectionDto> GetCollectionAsync(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct = default);
    Task<CalendarService.CollectionSettings> UpsertCollectionSettingsAsync(Guid tenantId, Guid actorId, Guid ownerId, string? displayName, string? color, CancellationToken ct = default);
    Task<CalendarResourceDto?> GetAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, CancellationToken ct = default);
    Task<DavWriteResult> PutAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, string ical, string? ifMatch, bool ifNoneMatchStar, CancellationToken ct = default);
    Task<DavWriteResult> DeleteAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, string? ifMatch, CancellationToken ct = default);
    Task<IReadOnlyList<CalendarResourceDto>> QueryAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, DateTimeOffset start, DateTimeOffset end, CancellationToken ct = default);
    Task<IReadOnlyList<CalendarResourceDto?>> MultiGetAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, IReadOnlyList<string> uids, CancellationToken ct = default);
}

public interface ICalendarSyncService
{
    Task<CalendarSyncResult> SyncSinceAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string? token, int limit, CancellationToken ct = default);
}

public sealed class CalDavService(AppDbContext db, ITenantAuthorizationHelper authorization, ICalendarIcalMapper mapper, ICalendarService calendar) : ICalDavService, ICalendarSyncService
{
    public async Task<IReadOnlyList<CalendarCollectionDto>> ListCollectionsAsync(Guid tenantId, Guid actorId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, actorId);
        var subscriptions = await db.CalendarSubscriptions.Where(x => x.TenantId == tenantId && x.UserId == actorId).Select(x => x.TargetUserId).ToListAsync(ct);
        var targets = new HashSet<Guid>(subscriptions) { actorId };
        var addresses = await db.MailboxDelegates.Where(x => x.TenantId == tenantId && x.UserId == actorId)
            .Join(db.Mailboxes.Where(m => m.TenantId == tenantId && m.Kind == "user"), d => d.MailboxId, m => m.Id, (_, m) => m.Address.ToLower()).ToListAsync(ct);
        targets.UnionWith(await db.Users.Where(u => u.TenantId == tenantId && addresses.Contains(u.Email.ToLower())).Select(u => u.Id).ToListAsync(ct));
        var users = await db.Users.Where(x => x.TenantId == tenantId && targets.Contains(x.Id) && x.IsActive && !x.IsService).ToListAsync(ct);
        var result = new List<CalendarCollectionDto>();
        foreach (var user in users)
        {
            authorization.AssertActiveTenantMembership(tenantId, user.Id);
            if (user.Id != actorId) await AssertSharedAccess(tenantId, actorId, user.Id, ct);
            result.Add(await MakeCollection(tenantId, actorId, user, ct));
        }
        return result;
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
        row.DisplayName = displayName ?? row.DisplayName; row.Color = color ?? row.Color; row.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct); return new(row.DisplayName ?? "Calendario", row.Color ?? "#3A78C2");
    }

    public async Task<CalendarResourceDto?> GetAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, CancellationToken ct = default)
    {
        await GetCollectionChecked(tenantId, actorId, ownerId, collection, false, ct);
        var item = await db.CalendarEvents.FirstOrDefaultAsync(e => e.TenantId == tenantId && e.UserId == ownerId && e.Uid == uid && e.DeletedAt == null, ct);
        return item is null ? null : await Resource(item, ct);
    }

    public async Task<DavWriteResult> PutAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, string ical, string? ifMatch, bool ifNoneMatchStar, CancellationToken ct = default)
    {
        var permission = await GetCollectionChecked(tenantId, actorId, ownerId, collection, true, ct);
        if (!permission.CanWrite) throw new DavWriteForbiddenException();
        if (System.Text.Encoding.UTF8.GetByteCount(ical) > 1024 * 1024) throw new ICalendarMappingException(ICalendarMappingError.TooLarge, "Calendar resource exceeds 1 MiB.");
        var existing = await db.CalendarEvents.FirstOrDefaultAsync(e => e.TenantId == tenantId && e.UserId == ownerId && e.Uid == uid && e.DeletedAt == null, ct);
        if (ifNoneMatchStar && existing is not null) return new(412, null, true, true);
        if (ifMatch is not null && (existing is null || !ETagMatches(ifMatch, existing.Etag))) return new(412, null, true);
        var id = existing?.Id ?? Guid.NewGuid();
        var mapped = mapper.Parse(ical, uid, tenantId, ownerId, id);
        mapped.Series.Id = id; mapped.Series.UserId = ownerId; mapped.Series.TenantId = tenantId; mapped.Series.IcalRaw = ical;
        mapped.Series.ParentEventId = null; mapped.Series.RecurrenceId = null; mapped.Series.DeletedAt = null;
        var saved = await calendar.SaveDavEventAsync(tenantId, actorId, ownerId, mapped.Series, mapped.Attendees, ct);
        var resultResource = saved is null ? null : await Resource(saved, ct);
        return new(existing is null ? 201 : 204, resultResource);
    }

    public async Task<DavWriteResult> DeleteAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string uid, string? ifMatch, CancellationToken ct = default)
    {
        var permission = await GetCollectionChecked(tenantId, actorId, ownerId, collection, true, ct);
        if (!permission.CanWrite) throw new DavWriteForbiddenException();
        var item = await db.CalendarEvents.FirstOrDefaultAsync(e => e.TenantId == tenantId && e.UserId == ownerId && e.Uid == uid && e.DeletedAt == null, ct);
        if (item is null) throw new ResourceNotFoundException();
        if (ifMatch is not null && !ETagMatches(ifMatch, item.Etag)) return new(412, null, true);
        await calendar.DeleteDavEventAsync(tenantId, actorId, ownerId, item.Id, ct); return new(204);
    }

    public async Task<IReadOnlyList<CalendarResourceDto>> QueryAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, DateTimeOffset start, DateTimeOffset end, CancellationToken ct = default)
    {
        await GetCollectionChecked(tenantId, actorId, ownerId, collection, false, ct);
        var items = await db.CalendarEvents.Where(e => e.TenantId == tenantId && e.UserId == ownerId && e.DeletedAt == null && e.ParentEventId == null).ToListAsync(ct);
        var output = new List<CalendarResourceDto>();
        foreach (var item in items)
        {
            var resource = await Resource(item, ct);
            var occurrences = mapper.ExpandAsync(item, resource.CalendarData, start, end);
            if (occurrences.Count > 0 || (item.RecurrenceFrequency is null && item.StartTime < end && item.EndTime > start)) output.Add(resource);
            if (output.Count > 2000) throw new InvalidOperationException("number-of-matches-within-limits");
        }
        return output;
    }

    public async Task<IReadOnlyList<CalendarResourceDto?>> MultiGetAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, IReadOnlyList<string> uids, CancellationToken ct = default)
    {
        await GetCollectionChecked(tenantId, actorId, ownerId, collection, false, ct);
        var output = new List<CalendarResourceDto?>();
        foreach (var uid in uids) output.Add(await GetAsync(tenantId, actorId, ownerId, collection, uid, ct));
        return output;
    }

    public async Task<CalendarSyncResult> SyncSinceAsync(Guid tenantId, Guid actorId, Guid ownerId, string collection, string? token, int limit, CancellationToken ct = default)
    {
        await GetCollectionChecked(tenantId, actorId, ownerId, collection, false, ct);
        var latest = await db.CalendarChanges.Where(x => x.TenantId == tenantId && x.OwnerUserId == ownerId && x.Collection == collection).Select(x => (long?)x.Id).MaxAsync(ct) ?? 0;
        long since = 0;
        if (!string.IsNullOrWhiteSpace(token))
        {
            var parts = token.Split(':');
            if (parts.Length != 6 || parts[0] != "urn" || parts[1] != "uuid" || parts[2] != tenantId.ToString("D") || parts[3] != ownerId.ToString("D") || parts[4] != collection) throw new DavSyncTokenException();
            // Canonical token also carries collection before sequence; split from the right to tolerate UUID colons.
            var prefix = $"urn:uuid:{tenantId:D}:{ownerId:D}:{collection}:";
            if (!token.StartsWith(prefix, StringComparison.Ordinal) || !long.TryParse(token[prefix.Length..], out since) || since < 0 || since > latest) throw new DavSyncTokenException();
            if (since != 0 && !await db.CalendarChanges.AnyAsync(x => x.TenantId == tenantId && x.OwnerUserId == ownerId && x.Collection == collection && x.Id == since, ct)) throw new DavSyncTokenException();
        }
        limit = Math.Clamp(limit, 1, 2000);
        var changes = await db.CalendarChanges.Where(x => x.TenantId == tenantId && x.OwnerUserId == ownerId && x.Collection == collection && x.Id > since).OrderBy(x => x.Id).Take(limit + 1).ToListAsync(ct);
        var more = changes.Count > limit; if (more) changes.RemoveAt(changes.Count - 1);
        var entries = new List<CalendarSyncEntry>();
        foreach (var change in changes)
        {
            var item = await db.CalendarEvents.FirstOrDefaultAsync(e => e.TenantId == tenantId && e.UserId == ownerId && e.Uid == change.Uid, ct);
            var deleted = change.ChangeType == "delete" || item is null || item.DeletedAt is not null;
            entries.Add(new(change.Uid, deleted, deleted ? null : await Resource(item!, ct)));
        }
        return new(entries, changes.Count == 0 ? latest : changes[^1].Id, more);
    }

    private async Task<CalendarCollectionDto> GetCollectionChecked(Guid tenantId, Guid actorId, Guid ownerId, string collection, bool write, CancellationToken ct)
    {
        if (collection != "default") throw new ResourceNotFoundException();
        var result = await GetCollectionAsync(tenantId, actorId, ownerId, ct);
        if (write && ownerId != actorId && !result.CanWrite)
        {
            var email = await db.Users.Where(u => u.TenantId == tenantId && u.Id == ownerId).Select(u => u.Email).FirstOrDefaultAsync(ct);
            var mailbox = email is null ? null : await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == email.ToLower(), ct);
            try { authorization.AssertMailboxAccess(tenantId, actorId, mailbox, requireWrite: true); }
            catch (ResourceNotFoundException) { throw new DavWriteForbiddenException(); }
            throw new DavWriteForbiddenException();
        }
        return result;
    }

    private async Task<CalendarResourceDto> Resource(CalendarEvent item, CancellationToken ct)
    {
        var attendees = await db.CalendarEventAttendees.Where(a => a.TenantId == item.TenantId && a.EventId == item.Id).ToListAsync(ct);
        return new(item, attendees, mapper.Serialize(item, attendees));
    }

    private async Task<CalendarCollectionDto> MakeCollection(Guid tenantId, Guid actorId, User user, CancellationToken ct)
    {
        var setting = await db.CalendarCollectionSettings.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == user.Id && x.Collection == "default", ct);
        var latest = await db.CalendarChanges.Where(x => x.TenantId == tenantId && x.OwnerUserId == user.Id && x.Collection == "default").Select(x => (long?)x.Id).MaxAsync(ct) ?? 0;
        return new(user.Id, "default", setting?.DisplayName ?? "Calendario", setting?.Color ?? "#3A78C2", actorId == user.Id || await CanWriteShared(tenantId, actorId, user.Id, ct), latest, user.Email);
    }
    private async Task AssertSharedAccess(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct)
    {
        if (await db.CalendarSubscriptions.AnyAsync(x => x.TenantId == tenantId && x.UserId == actorId && x.TargetUserId == ownerId, ct)) return;
        var email = await db.Users.Where(u => u.TenantId == tenantId && u.Id == ownerId).Select(u => u.Email).FirstOrDefaultAsync(ct);
        var mailbox = email is null ? null : await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == email.ToLower(), ct);
        if (mailbox is not null && await db.MailboxDelegates.AnyAsync(d => d.TenantId == tenantId && d.UserId == actorId && d.MailboxId == mailbox.Id && (d.AccessLevel.ToLower() == "read" || d.AccessLevel.ToLower() == "write"), ct)) return;
        authorization.AssertMailboxAccess(tenantId, actorId, mailbox, requireWrite: false);
    }
    private async Task<bool> CanWriteShared(Guid tenantId, Guid actorId, Guid ownerId, CancellationToken ct)
    {
        var email = await db.Users.Where(u => u.TenantId == tenantId && u.Id == ownerId).Select(u => u.Email).FirstOrDefaultAsync(ct);
        if (email is not null && await db.Mailboxes.Where(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == email.ToLower())
                .AnyAsync(m => db.MailboxDelegates.Any(d => d.TenantId == tenantId && d.UserId == actorId && d.MailboxId == m.Id && d.AccessLevel.ToLower() == "write"), ct)) return true;
        var mailbox = email is null ? null : await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == tenantId && m.Kind == "user" && m.Address.ToLower() == email.ToLower(), ct);
        try { authorization.AssertMailboxAccess(tenantId, actorId, mailbox, requireWrite: true); return true; } catch (ResourceNotFoundException) { return false; }
    }
    private static bool ETagMatches(string supplied, string current) => supplied.Split(',').Any(x => x.Trim() == "*" || x.Trim().TrimStart('W').Trim().Trim('"') == current.Trim('"'));
}
