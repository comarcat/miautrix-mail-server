using System.Security.Cryptography;
using System.Text;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.Seeder;

public static class Program
{
    private static readonly string[] PermissionCatalogue =
    [
        "mailbox.create",
        "mailbox.read",
        "mailbox.update",
        "mailbox.delete",
        "queue.retry",
        "queue.view",
        "queue.purge",
        "domain.add",
        "domain.delete",
        "domain.verify",
        "domain.view",
        "domain.manage",
        "user.invite",
        "user.manage",
        "user.mfa.reset",
        "user.device.revoke",
        "user.view",
        "audit.read",
        "audit.view",
        "licence.manage",
        "license.manage",
        "rule.manage",
        "rule.view",
        "alias.view",
        "alias.manage",
        "sieve.edit",
        "antispam.manage",
        "backup.create",
        "backup.restore",
        "system.view",
        "system.configure",
        "quarantine.view",
        "quarantine.manage"
    ];

    private static readonly string[] SystemRoles =
    [
        "owner",
        "admin",
        "operator",
        "member"
    ];

    /// <summary>
    /// Permissions held by each non-owner system role. The owner is seeded with the whole
    /// catalogue; every other role is listed explicitly so that adding a permission to the
    /// catalogue never hands it to every role by accident.
    /// </summary>
    /// <remarks>
    /// These permissions remain available for tenant mailbox administration. They do not
    /// authorize mail content; ownership or an explicit shared-mailbox delegation does.
    /// </remarks>
    private static readonly Dictionary<string, string[]> RolePermissionGrants = new(StringComparer.Ordinal)
    {
        ["admin"] =
        [
            "mailbox.read",
            "mailbox.update",
            "mailbox.create",
            "mailbox.delete",
            "user.view",
            "user.invite",
            "user.manage",
            "user.mfa.reset",
            "user.device.revoke",
            "domain.view",
            "queue.view",
            "queue.retry",
            "audit.view",
            "quarantine.view",
            "quarantine.manage",
            "rule.view",
            "rule.manage",
            "alias.view",
            "alias.manage",
            "sieve.edit",
            "system.view"
        ],
        ["operator"] =
        [
            "domain.view",
            "queue.view",
            "queue.retry",
            "audit.view",
            "quarantine.view",
            "rule.view",
            "sieve.edit",
            "system.view"
        ],
        ["member"] =
        [
            "rule.view",
            "sieve.edit"
        ]
    };

    public static async Task<int> Main(string[] args)
    {
        Console.WriteLine("[Miautrix.Mail.Seeder] Starting database seeder...");

        var conn = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(conn))
        {
            Console.Error.WriteLine("[Miautrix.Mail.Seeder] FATAL: MIAUTRIX_DB_CONNECTION environment variable is required.");
            return 1;
        }

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(conn)
            .Options;

        using var db = new AppDbContext(options);

        // --permissions-only reconciles roles and permissions for tenants that already exist
        // and touches no tenant or domain rows.
        if (args.Contains("--permissions-only", StringComparer.OrdinalIgnoreCase))
        {
            var existingTenants = await db.Tenants.ToListAsync();
            Console.WriteLine($"[Miautrix.Mail.Seeder] Reconciling roles and permissions for {existingTenants.Count} existing tenant(s).");
            foreach (var existingTenant in existingTenants)
            {
                await SeedPermissionsAndRolesAsync(db, existingTenant);
            }

            Console.WriteLine("[Miautrix.Mail.Seeder] Role/permission reconciliation completed successfully.");
            return 0;
        }

        var domainName = Environment.GetEnvironmentVariable("MIAUTRIX_SEED_DOMAIN");
        if (string.IsNullOrWhiteSpace(domainName))
        {
            Console.Error.WriteLine("[Miautrix.Mail.Seeder] FATAL: MIAUTRIX_SEED_DOMAIN is required for initial seeding.");
            return 1;
        }

        try
        {
            await SeedInitialDataAsync(db, domainName);
            return 0;
        }
        catch (ArgumentException ex)
        {
            Console.Error.WriteLine($"[Miautrix.Mail.Seeder] FATAL: {ex.Message}");
            return 1;
        }
    }

    public static async Task SeedInitialDataAsync(AppDbContext db, string domainName)
    {
        domainName = NormalizeDomainName(domainName);
        const string defaultTenantSlug = "default";
        var defaultTenantId = DeterministicGuid(Guid.Empty, $"tenant:{defaultTenantSlug}");
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == defaultTenantId || t.Slug == defaultTenantSlug);
        if (tenant is null)
        {
            tenant = new Tenant { Id = defaultTenantId, Slug = defaultTenantSlug, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
            db.Tenants.Add(tenant);
            await db.SaveChangesAsync();
        }

        // Only add the requested domain when it is absent. Existing domain values and all
        // user/mailbox rows are left untouched; users/bootstrap-admin owns account creation.
        var domain = await db.Domains.FirstOrDefaultAsync(d => d.TenantId == tenant.Id && d.Name == domainName);
        if (domain is null)
        {
            var hasDomains = await db.Domains.AnyAsync(d => d.TenantId == tenant.Id);
            domain = new DomainEntity
            {
                Id = DeterministicGuid(tenant.Id, $"domain:{domainName}"),
                TenantId = tenant.Id,
                Name = domainName,
                IsVerified = false,
                DkimSelector = "default",
                IsPrimary = !hasDomains,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            };
            db.Domains.Add(domain);
            await db.SaveChangesAsync();
        }

        foreach (var seededTenant in await db.Tenants.ToListAsync())
            await SeedPermissionsAndRolesAsync(db, seededTenant);
    }

    public static string NormalizeDomainName(string domainName)
    {
        var normalized = domainName.Trim().TrimEnd('.').ToLowerInvariant();
        if (normalized.Length is < 3 or > 253 || !System.Text.RegularExpressions.Regex.IsMatch(
                normalized,
                "^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$",
                System.Text.RegularExpressions.RegexOptions.CultureInvariant))
            throw new ArgumentException("MIAUTRIX_SEED_DOMAIN must be a valid DNS domain name.", nameof(domainName));
        return normalized;
    }

    /// <summary>
    /// Seeds the permission catalogue, the four system roles, and the role→permission grants
    /// for a single tenant. Idempotent: every row id is derived deterministically from the
    /// tenant id, so re-running adds only what is genuinely missing.
    /// </summary>
    private static async Task SeedPermissionsAndRolesAsync(AppDbContext db, Tenant tenant)
    {
        // Match on Code, never on the deterministic id alone. A tenant seeded by an older
        // build — or by a script — can already hold roles and permissions under different
        // ids. Inventing parallel rows would leave the existing membership bound to a role
        // that still has no permissions, which is the exact defect being repaired.
        var permissionMap = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var existing in await db.Permissions
            .Where(p => p.TenantId == tenant.Id)
            .Select(p => new { p.Id, p.Code })
            .ToListAsync())
        {
            permissionMap.TryAdd(existing.Code, existing.Id);
        }

        var newPermissions = new List<Permission>();
        foreach (var permName in PermissionCatalogue)
        {
            if (permissionMap.ContainsKey(permName))
            {
                continue;
            }

            var permId = DeterministicGuid(tenant.Id, $"permission:{permName}");
            permissionMap[permName] = permId;
            newPermissions.Add(new Permission
            {
                Id = permId,
                TenantId = tenant.Id,
                Code = permName,
                Name = permName,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        }

        if (newPermissions.Count > 0)
        {
            db.Permissions.AddRange(newPermissions);
            await db.SaveChangesAsync();
            Console.WriteLine($"[Miautrix.Mail.Seeder] Tenant {tenant.Slug}: seeded {newPermissions.Count} new permissions.");
        }

        var roleMap = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var existing in await db.Roles
            .Where(r => r.TenantId == tenant.Id)
            .Select(r => new { r.Id, r.Code })
            .ToListAsync())
        {
            roleMap.TryAdd(existing.Code, existing.Id);
        }

        var newRoles = new List<Role>();
        foreach (var roleName in SystemRoles)
        {
            if (roleMap.ContainsKey(roleName))
            {
                continue;
            }

            var roleId = DeterministicGuid(tenant.Id, $"role:{roleName}");
            roleMap[roleName] = roleId;
            newRoles.Add(new Role
            {
                Id = roleId,
                TenantId = tenant.Id,
                Code = roleName,
                Name = roleName,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        }

        if (newRoles.Count > 0)
        {
            db.Roles.AddRange(newRoles);
            await db.SaveChangesAsync();
            Console.WriteLine($"[Miautrix.Mail.Seeder] Tenant {tenant.Slug}: seeded {newRoles.Count} system roles.");
        }

        // Role permissions: owner gets the whole catalogue, the rest their explicit grant.
        var existingRolePerms = (await db.RolePermissions
            .Where(rp => rp.TenantId == tenant.Id)
            .Select(rp => new { rp.RoleId, rp.PermissionId })
            .ToListAsync())
            .Select(rp => (RoleId: rp.RoleId, PermissionId: rp.PermissionId))
            .ToHashSet();

        var grants = new Dictionary<string, IEnumerable<string>>(StringComparer.Ordinal)
        {
            ["owner"] = PermissionCatalogue
        };
        foreach (var (roleCode, permissions) in RolePermissionGrants)
        {
            grants[roleCode] = permissions;
        }

        var newRolePermissions = new List<RolePermission>();
        foreach (var (roleCode, permissions) in grants)
        {
            if (!roleMap.TryGetValue(roleCode, out var roleId))
            {
                continue;
            }

            foreach (var permName in permissions)
            {
                if (!permissionMap.TryGetValue(permName, out var permId))
                {
                    // A grant naming a permission outside the catalogue is a coding error, not
                    // a data condition. Throw rather than quietly seeding a weaker role.
                    throw new InvalidOperationException(
                        $"Role '{roleCode}' grants permission '{permName}', which is not in the permission catalogue.");
                }

                if (existingRolePerms.Contains((roleId, permId)))
                {
                    continue;
                }

                newRolePermissions.Add(new RolePermission
                {
                    Id = DeterministicGuid(tenant.Id, $"roleperm:{roleId}:{permId}"),
                    TenantId = tenant.Id,
                    RoleId = roleId,
                    PermissionId = permId,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
            }
        }

        if (newRolePermissions.Count > 0)
        {
            db.RolePermissions.AddRange(newRolePermissions);
            await db.SaveChangesAsync();
            Console.WriteLine($"[Miautrix.Mail.Seeder] Tenant {tenant.Slug}: seeded {newRolePermissions.Count} role permissions.");
        }
    }

    private static Guid DeterministicGuid(Guid namespaceId, string value)
    {
        var input = $"{namespaceId}:{value}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        var guidBytes = new byte[16];
        Array.Copy(hash, guidBytes, 16);

        // Set version to 5 (or 4) and RFC 4122 variant
        guidBytes[6] = (byte)((guidBytes[6] & 0x0F) | 0x50);
        guidBytes[8] = (byte)((guidBytes[8] & 0x3F) | 0x80);

        return new Guid(guidBytes);
    }
}
