using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.MailFlow;

namespace Miautrix.Mail.Application.Admin;

public interface ILicenseQuotaService
{
    Task EnsureCanCreateUserMailboxAsync(Guid tenantId, CancellationToken cancellationToken = default);
}

public interface IAdminService
{
    Task<IReadOnlyList<AliasDto>> ListAliasesAsync(Guid tenantId, Guid userId, Guid? domainId, Guid? mailboxId, CancellationToken ct = default);
    Task<AliasDto> CreateAliasAsync(Guid tenantId, Guid userId, CreateAliasRequest request, CancellationToken ct = default);
    Task<AliasDto?> UpdateAliasAsync(Guid tenantId, Guid userId, Guid id, UpdateAliasRequest request, CancellationToken ct = default);
    Task<bool> DeleteAliasAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    // Domains
    Task<IReadOnlyList<DomainDto>> ListDomainsAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<DomainDto?> GetDomainAsync(Guid tenantId, Guid userId, Guid domainId, CancellationToken ct = default);
    Task<DomainDto> CreateDomainAsync(Guid tenantId, Guid userId, CreateDomainRequest request, CancellationToken ct = default);
    Task<VerifyDomainResult> VerifyDomainAsync(Guid tenantId, Guid userId, Guid domainId, CancellationToken ct = default);
    Task<bool> DeleteDomainAsync(Guid tenantId, Guid userId, Guid domainId, CancellationToken ct = default);
    Task<DomainDto?> UpdateDomainAsync(Guid tenantId, Guid userId, Guid domainId, UpdateDomainRequest request, CancellationToken ct = default);

    // Users
    Task<IReadOnlyList<AdminUserDto>> ListUsersAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<AdminUserDto?> GetUserAsync(Guid tenantId, Guid userId, Guid targetUserId, CancellationToken ct = default);
    Task<AdminUserDto> CreateUserAsync(Guid tenantId, Guid userId, CreateUserRequest request, CancellationToken ct = default);
    Task<AdminUserDto?> UpdateUserAsync(Guid tenantId, Guid userId, Guid targetUserId, UpdateUserRequest request, CancellationToken ct = default);
    Task<SharedMailboxDto> CreateSharedMailboxAsync(Guid tenantId, Guid userId, CreateSharedMailboxRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<SharedMailboxDto>> ListSharedMailboxesAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<SharedMailboxDto?> GetSharedMailboxAsync(Guid tenantId, Guid userId, Guid mailboxId, CancellationToken ct = default);
    Task<SharedMailboxDto> UpdateSharedMailboxDelegatesAsync(Guid tenantId, Guid userId, Guid mailboxId, IReadOnlyList<MailboxDelegateRequest> delegates, CancellationToken ct = default);
    Task<IReadOnlyList<SharedFolderDto>?> ListSharedFoldersAsync(Guid tenantId, Guid userId, Guid mailboxId, CancellationToken ct = default);
    Task<SharedFolderMoveResult?> MoveSharedFolderAsync(Guid tenantId, Guid userId, Guid mailboxId, Guid folderId, MoveSharedFolderRequest request, CancellationToken ct = default);
    Task<bool> DeleteSharedFolderAsync(Guid tenantId, Guid userId, Guid mailboxId, Guid folderId, string confirmName, CancellationToken ct = default);
    Task<ResetPasswordResult?> ResetPasswordAsync(Guid tenantId, Guid userId, Guid targetUserId, ResetPasswordRequest request, CancellationToken ct = default);
    Task<bool> DeleteUserAsync(Guid tenantId, Guid userId, Guid targetUserId, CancellationToken ct = default);

    // Orphan mailboxes
    Task<IReadOnlyList<OrphanMailboxDto>> ListOrphanMailboxesAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<SharedMailboxDto> AssignMailboxAsync(Guid tenantId, Guid userId, Guid mailboxId, AssignMailboxRequest request, CancellationToken ct = default);
    Task<DeleteMailboxResult> DeleteMailboxAsync(Guid tenantId, Guid userId, Guid mailboxId, DeleteMailboxRequest request, CancellationToken ct = default);
    Task<MailboxArchiveDto> ExportMailboxAsync(Guid tenantId, Guid userId, Guid mailboxId, CancellationToken ct = default);

    // Quarantine
    Task<IReadOnlyList<QuarantineItemDto>> ListQuarantineAsync(Guid tenantId, Guid userId, QuarantineFilter filter, CancellationToken ct = default);
    Task<QuarantineItemDto?> GetQuarantineItemAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<bool> ReleaseQuarantineItemAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<bool> DeliverAndDeleteQuarantineItemAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<MailFlowRuleContract?> BlockQuarantineSenderDomainAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<bool> DeleteQuarantineItemAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);

    // Audit
    Task<IReadOnlyList<AuditLogDto>> ListAuditLogsAsync(Guid tenantId, Guid userId, AuditFilter filter, CancellationToken ct = default);

    // Mail Flow Rules
    Task<IReadOnlyList<MailFlowRuleContract>> ListRulesAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<MailFlowRuleContract?> GetRuleAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<MailFlowRuleContract> CreateRuleAsync(Guid tenantId, Guid userId, MailFlowRuleWrite request, CancellationToken ct = default);
    Task<MailFlowRuleContract?> UpdateRuleAsync(Guid tenantId, Guid userId, Guid id, MailFlowRuleWrite request, CancellationToken ct = default);
    Task<bool> DeleteRuleAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct = default);
    Task<IReadOnlyList<MailFlowRuleContract>?> OrderRulesAsync(Guid tenantId, Guid userId, IReadOnlyList<Guid> ids, CancellationToken ct = default);
    Task<MailFlowRuleContract?> SetRuleEnabledAsync(Guid tenantId, Guid userId, Guid id, bool enabled, CancellationToken ct = default);
    Task<RuleSimulationResultV1> SimulateRuleAsync(Guid tenantId, Guid userId, RuleSimulationRequestV1 request, CancellationToken ct = default);
    Task<RuleDryRunResult> DryRunRuleAsync(Guid tenantId, Guid userId, MailFlowRuleWrite request, int last, CancellationToken ct = default);
    Task<IReadOnlyList<FiredRuleTrace>?> GetFiredRulesAsync(Guid tenantId, Guid userId, Guid queueItemId, CancellationToken ct = default);

    // System
    Task<DashboardSummaryDto> GetDashboardSummaryAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<SystemInfoDto> GetSystemInfoAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<ReportSummaryDto> GetReportSummaryAsync(Guid tenantId, Guid userId, string range, CancellationToken ct = default);
    Task<IdentityStatusDto> GetIdentityStatusAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<IReadOnlyList<BackupJobDto>> GetBackupJobsAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<BackupJobDto> CreateBackupAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<IReadOnlyList<TenantDto>> ListTenantsAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<SecuritySettingsDto> GetSecuritySettingsAsync(Guid domainId, Guid userId, CancellationToken ct = default);
    Task<SecuritySettingsDto> UpdateSecuritySettingsAsync(Guid domainId, Guid userId, UpdateSecuritySettingsRequest request, CancellationToken ct = default);
    Task<AntiSpamSettingsDto> GetAntiSpamSettingsAsync(Guid domainId, Guid userId, CancellationToken ct = default);
    Task<AntiSpamSettingsDto> UpdateAntiSpamSettingsAsync(Guid domainId, Guid userId, UpdateAntiSpamSettingsRequest request, CancellationToken ct = default);
    Task<AntiMalwareSettingsDto> GetAntiMalwareSettingsAsync(Guid domainId, Guid userId, CancellationToken ct = default);
    Task<AntiMalwareSettingsDto> UpdateAntiMalwareSettingsAsync(Guid domainId, Guid userId, UpdateAntiMalwareSettingsRequest request, CancellationToken ct = default);
    Task<AntiMalwareStatusDto> GetAntiMalwareStatusAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
}
