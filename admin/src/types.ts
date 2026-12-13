export interface QueueItem {
  id: string;
  message_id: string;
  sender: string;
  recipient: string;
  size_bytes: number;
  status: 'queued' | 'retrying' | 'dead_letter' | 'delivered';
  attempts: number;
  next_retry_at: string;
  created_at: string;
  error_message?: string;
}

export interface ApiMeta {
  next_cursor?: string | null;
  has_more: boolean;
  total_count?: number;
}

export interface ApiResponse<T> {
  data: T;
  meta?: ApiMeta;
}

export interface QueueQueryParams {
  cursor?: string | null;
  limit?: number;
  status?: string;
  search?: string;
  start_at?: string;
  end_at?: string;
  domain?: string;
}

// Domain Types
export interface DomainItem {
  id: string;
  name: string;
  is_verified: boolean;
  dkim_selector?: string;
  dkim_public_key?: string;
  spf_record?: string;
  dmarc_record?: string;
  is_primary: boolean;
  created_at: string;
  transport_mode: string;
  cloudflare_zone_id?: string | null;
  cloudflare_worker_url?: string | null;
  mta_sts_mode?: 'none' | 'testing' | 'enforce';
  mta_sts_max_age?: number;
  tls_report_rua?: string | null;
  mta_sts_id?: string;
  mta_sts_mx?: string | null;
}

export interface CreateDomainRequest {
  name: string;
  is_primary?: boolean;
  transport_mode?: string;
  cloudflare_zone_id?: string;
  cloudflare_worker_url?: string;
  mta_sts_mode?: 'none' | 'testing' | 'enforce';
  mta_sts_max_age?: number;
  tls_report_rua?: string | null;
  mta_sts_mx?: string | null;
}

export interface UpdateDomainRequest {
  name?: string;
  is_primary?: boolean;
  dkim_selector?: string;
  spf_record?: string;
  dmarc_record?: string;
  transport_mode?: string;
  cloudflare_zone_id?: string;
  cloudflare_worker_url?: string;
  mta_sts_mode?: 'none' | 'testing' | 'enforce';
  mta_sts_max_age?: number;
  tls_report_rua?: string | null;
  mta_sts_mx?: string | null;
}

export interface VerifyDomainResult {
  is_verified: boolean;
  message: string;
  transport_mode: string;
  dkim_status?: string | null;
  spf_status?: string | null;
  dmarc_status?: string | null;
  worker_status?: string | null;
}

// User Types
export interface AdminUserItem {
  id: string;
  email: string;
  name: string;
  is_active: boolean;
  role: string;
  mailbox_quota_bytes: number;
  mailbox_used_bytes: number;
  created_at: string;
  must_change_password: boolean;
  is_service: boolean;
  mailbox_kind: string;
  mailbox_id?: string | null;
}

export interface AliasItem {
  id: string;
  address: string;
  domain_id: string;
  mailbox_id: string;
  mailbox_address: string;
  mailbox_kind: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface MailboxDelegate {
  user_id: string;
  email: string;
  name: string;
  access_level: 'read' | 'write';
  can_send_as: boolean;
  can_send_on_behalf: boolean;
}

export interface MailboxDelegateRequest {
  user_id: string;
  access_level: 'read' | 'write';
  can_send_as?: boolean;
  can_send_on_behalf?: boolean;
}

export interface SharedMailbox {
  id: string;
  email: string;
  name: string;
  mailbox_quota_bytes: number;
  mailbox_used_bytes: number;
  is_active: boolean;
  created_at: string;
  delegates: MailboxDelegate[];
}

export interface CreateSharedMailboxRequest {
  email: string;
  name: string;
  quota_bytes?: number;
  delegates?: MailboxDelegateRequest[];
}

export interface SharedFolderItem {
  id: string;
  mailbox_id: string;
  name: string;
  path: string;
  message_count: number;
  origin: string | null;
  parent_id: string | null;
}

export interface CreateUserRequest {
  email: string;
  name: string;
  password?: string;
  role?: string;
  quota_bytes?: number;
  must_change_password?: boolean;
  is_service?: boolean;
  mailbox_kind?: string;
}

export interface UpdateUserRequest {
  email?: string;
  name?: string;
  is_active?: boolean;
  role?: string;
  quota_bytes?: number;
  must_change_password?: boolean;
  is_service?: boolean;
}

export interface ResetPasswordRequest {
  password?: string;
  must_change_password: boolean;
  generate_password?: boolean;
}

export interface ResetPasswordResult {
  generated_password?: string | null;
}

export interface OrphanMailboxItem {
  id: string;
  email: string;
  name: string;
  kind: string;
  mailbox_quota_bytes: number;
  mailbox_used_bytes: number;
  is_active: boolean;
  created_at: string;
  message_count: number;
  attachment_count: number;
}

export interface AssignMailboxRequest {
  address: string;
  name?: string;
  delegates?: MailboxDelegateRequest[];
  quota_bytes?: number;
}

export interface DeleteMailboxRequest {
  confirm_address: string;
}

export interface DeleteMailboxResult {
  messages_deleted: number;
  attachments_deleted: number;
  blobs_deleted: number;
}

// Quarantine Types
export interface QuarantineItem {
  id: string;
  sender: string;
  recipient: string;
  subject?: string;
  spam_score: number;
  threshold: number;
  reasons_json: string;
  status: string;
  quarantined_at: string;
  released_at?: string;
}

export interface MailReviewHeldItem {
  id: string;
  sender: string;
  recipient: string;
  subject?: string | null;
  reason: string;
  score: number;
  quarantined_at: string;
  status: string;
}

export interface MailReviewHeldDetail {
  headers: Record<string, string>;
  preview: string;
  attachments: { name?: string | null; size: number; type: string }[];
}

export interface MailReviewBounce {
  id: string;
  sender: string;
  recipient: string;
  subject?: string | null;
  attempts: number;
  last_error?: string | null;
  last_response_code?: number | null;
  last_attempt_at?: string | null;
}

export interface MailReviewRejection {
  id: string;
  occurred_at: string;
  stage: string;
  reason: string;
  reply_code: number;
  remote_ip?: string | null;
  mail_from?: string | null;
  rcpt_to?: string | null;
  rule_name?: string | null;
}

export interface MailReviewActionResult {
  id: string;
  success: boolean;
  error?: string | null;
}

// Audit Types
export interface AuditLogItem {
  id: string;
  action: string;
  actor_id?: string;
  actor_email?: string;
  target_type: string;
  target_id?: string;
  details_json?: string;
  ip_address?: string;
  created_at: string;
}

// Mail Flow Rules
export interface MailFlowRuleItem {
  id: string;
  name: string;
  description?: string | null;
  schema_version: number;
  direction: 'inbound' | 'outbound';
  scope: { type: 'tenant' } | { type: 'domain'; domain_id: string };
  match_mode: 'all' | 'any';
  priority: number;
  is_enabled: boolean;
  stop_after_match: boolean;
  pending_review: boolean;
  conditions: RuleCondition[];
  actions: RuleAction[];
  created_at: string;
  updated_at: string;
  updated_by?: string | null;
  last_fired_at?: string | null;
  fire_count: number;
}

export type RuleValue = string | string[] | number | boolean;
export interface RuleCondition {
  field: string;
  operator: string;
  value: RuleValue;
  negate?: boolean;
  header_name?: string;
}
export type RuleAction = {
  type: string;
  [key: string]: string | number | boolean | undefined;
};
export type RuleWrite = Pick<
  MailFlowRuleItem,
  | 'name'
  | 'description'
  | 'schema_version'
  | 'direction'
  | 'scope'
  | 'match_mode'
  | 'priority'
  | 'is_enabled'
  | 'stop_after_match'
  | 'conditions'
  | 'actions'
>;
export interface RuleSimulationResult {
  disposition: 'deliver' | 'reject' | 'quarantine';
  reject: { smtp_code: number; enhanced_code: string; message: string } | null;
  rules: Array<{
    rule_id: string | null;
    rule_name: string;
    matched: boolean;
    skipped_reason: string | null;
    conditions: Array<{
      index: number;
      field: string;
      operator: string;
      expected: unknown;
      actual: unknown;
      result: boolean;
    }>;
    actions: RuleAction[];
  }>;
  final_actions: RuleAction[];
}

// System & Telemetry
export interface TransportDashboardMetric {
  transport_mode: string;
  active_queued: number;
  retrying: number;
  dead_letters: number;
  outbound_delivered24h: number;
  outbound_delivered_total: number;
  successful_attempts24h: number;
  failed_attempts24h: number;
  total_attempts24h: number;
  retry_attempts24h: number;
  delivery_success_rate24h: number | null;
  last_delivery_attempt_at?: string | null;
  last_delivery_response_code?: number | null;
  last_delivery_error?: string | null;
}

export interface DashboardSummary {
  active_queued: number;
  retrying: number;
  dead_letters: number;
  delivered24h: number;
  quarantined24h: number;
  spam_blocked24h: number;
  system_health: string;
  uptime_seconds: number;
  tenant_count: number;

  // Transport-aware outbound delivery metrics
  transport_breakdown: TransportDashboardMetric[];
}

export interface SystemInfo {
  version: string | null;
  runtime: string | null;
  uptime_seconds: number;
  os: string | null;
  cpu_cores: number | null;
}

export interface ReportDay {
  day: string;
  inbound: number;
  outbound: number;
  delivered: number;
  bounced: number;
  rejected: number;
  spam: number;
}

export interface ReportSummary {
  range: string;
  from: string;
  to: string;
  totals: {
    inbound: number;
    outbound: number;
    delivered: number;
    deferred: number;
    bounced: number;
    rejected: number;
    spam: number;
    quarantined: number;
  };
  series: ReportDay[];
}

export interface IdentityStatus {
  local_accounts: number;
  mfa_enforced_domains: number;
  users_with_mfa: number | null;
  app_passwords: number;
  external_providers: 'not_available';
}

export interface MfaUserStatus { user_id: string; email: string; enabled: boolean; enabled_at: string | null; }

export interface SystemVersion {
  version: string;
  release_id: string;
  git_sha: string;
  built_at_utc: string;
}

export interface SecuritySettings {
  password_hashing_algorithm: string;
  argon2_memory_kb: number;
  argon2_iterations: number;
  argon2_parallelism: number;
  session_lifetime_minutes: number;
  refresh_lifetime_days: number;
  lockout_max_failed_attempts: number;
  lockout_duration_minutes: number;
  mfa_enforced: boolean;
}

export interface AntiSpamSettings {
  reject_score: number;
  quarantine_score: number;
  header_score: number;
  greylist_score: number;
  greylisting_enabled: boolean;
  spf_dmarc_enforcement_enabled: boolean;
}

export interface AntiMalwareSettings {
  scanning_enabled: boolean;
  block_executables: boolean;
  block_macros: boolean;
  block_encrypted_archives: boolean;
  max_file_size_bytes: number;
  archive_recursion_limit: number;
  scan_timeout_seconds: number;
  timeout_action: string;
  detected_action: 'quarantine' | 'discard';
}

export interface AntiMalwareStatus {
  scanner_configured: boolean;
  scanner_available: boolean;
  engine: string;
  version?: string;
  socket_path?: string;
  clean24h: number;
  threats24h: number;
  errors24h: number;
  last_scan_at?: string;
  last_error?: string;
}

export interface TenantInfo {
  id: string;
  slug: string;
}

export interface LicensingInfo {
  edition: string;
  status: string;
  masked_key?: string | null;
  max_users?: number | null;
  active_user_mailboxes: number;
  subscription_expiry_utc?: string | null;
  last_checkin_at?: string | null;
  next_checkin_at?: string | null;
  last_result_code?: string | null;
  pending_review: boolean;
  events: LicensingEvent[];
}

export interface LicensingEvent {
  occurred_at: string;
  kind: string;
  result_code?: string | null;
  message: string;
}

export interface BackupJobItem {
  id: string;
  name: string;
  status: string;
  size_bytes: number;
  created_at: string;
  completed_at?: string;
}

export interface BackupItem {
  id: string;
  filename: string;
  backup_type: string;
  size_bytes: number;
  storage_location: string;
  status: string;
  created_at: string;
}
