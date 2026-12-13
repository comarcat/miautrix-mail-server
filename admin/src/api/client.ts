import {
  ApiResponse,
  QueueItem,
  QueueQueryParams,
  DomainItem,
  CreateDomainRequest,
  VerifyDomainResult,
  UpdateDomainRequest,
  AdminUserItem,
  CreateUserRequest,
  UpdateUserRequest,
  ResetPasswordRequest,
  ResetPasswordResult,
  SharedMailbox,
  SharedFolderItem,
  CreateSharedMailboxRequest,
  MailboxDelegateRequest,
  OrphanMailboxItem,
  AssignMailboxRequest,
  DeleteMailboxRequest,
  DeleteMailboxResult,
  QuarantineItem,
  MailReviewHeldItem,
  MailReviewHeldDetail,
  MailReviewBounce,
  MailReviewRejection,
  MailReviewActionResult,
  AuditLogItem,
  MailFlowRuleItem,
  DashboardSummary,
  SystemInfo,
  SystemVersion,
  LicensingInfo,
  BackupJobItem,
  SecuritySettings,
  AntiSpamSettings,
  AntiMalwareSettings,
  AntiMalwareStatus,
  TenantInfo,
  RuleWrite,
  RuleSimulationResult,
  AliasItem,
  ReportSummary,
  IdentityStatus,
  MfaUserStatus,
} from '../types';

const guidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const normalizeGuid = (value: string | null): string | null => {
  const trimmed = value?.trim();
  return trimmed && guidPattern.test(trimmed) ? trimmed : null;
};

export class AdminApiClient {
  private baseUrl: string;
  private token: string | null;
  private refreshToken: string | null;
  private tenantId: string | null;
  private userId: string | null;

  constructor(baseUrl: string = '/api/v1') {
    this.baseUrl = baseUrl;
    this.token =
      typeof window !== 'undefined'
        ? localStorage.getItem('miautrix_admin_token')
        : null;
    this.refreshToken =
      typeof window !== 'undefined'
        ? localStorage.getItem('miautrix_admin_refresh_token')
        : null;
    this.tenantId =
      typeof window !== 'undefined'
        ? normalizeGuid(localStorage.getItem('miautrix_admin_tenant_id'))
        : null;
    this.userId =
      typeof window !== 'undefined'
        ? normalizeGuid(localStorage.getItem('miautrix_admin_user_id'))
        : null;
  }

  setToken(token: string | null) {
    this.token = token;
    if (typeof window !== 'undefined') {
      if (token) {
        localStorage.setItem('miautrix_admin_token', token);
      } else {
        localStorage.removeItem('miautrix_admin_token');
      }
    }
  }

  private setRefreshToken(token: string | null) {
    this.refreshToken = token;
    if (typeof window !== 'undefined') {
      if (token) localStorage.setItem('miautrix_admin_refresh_token', token);
      else localStorage.removeItem('miautrix_admin_refresh_token');
    }
  }

  setTenantId(tenantId: string | null) {
    this.tenantId = normalizeGuid(tenantId);
    if (typeof window !== 'undefined') {
      if (this.tenantId) {
        localStorage.setItem('miautrix_admin_tenant_id', this.tenantId);
      } else {
        localStorage.removeItem('miautrix_admin_tenant_id');
      }
    }
  }

  setUserId(userId: string | null) {
    this.userId = normalizeGuid(userId);
    if (typeof window !== 'undefined') {
      if (this.userId) {
        localStorage.setItem('miautrix_admin_user_id', this.userId);
      } else {
        localStorage.removeItem('miautrix_admin_user_id');
      }
    }
  }

  getToken(): string | null {
    return this.token;
  }

  getTenantId(): string | null {
    return this.tenantId;
  }

  getUserId(): string | null {
    return this.userId;
  }

  private async refreshAccessToken(): Promise<boolean> {
    if (!this.refreshToken) return false;
    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refresh_token: this.refreshToken }),
      });
      if (!response.ok) return false;
      const result = await response.json();
      if (!result.token || !result.refresh_token) return false;
      this.setToken(result.token);
      this.setRefreshToken(result.refresh_token);
      return true;
    } catch {
      return false;
    }
  }

  private async fetchWithRefresh(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    const headers = init.headers as Record<string, string>;
    let response = await fetch(url, init);
    if (response.status === 401 && (await this.refreshAccessToken())) {
      const retryHeaders = {
        ...headers,
        Authorization: `Bearer ${this.token}`,
      };
      response = await fetch(url, { ...init, headers: retryHeaders });
    }
    if (response.status === 401) {
      this.setToken(null);
      this.setRefreshToken(null);
      this.setTenantId(null);
      this.setUserId(null);
      if (typeof window !== 'undefined')
        window.dispatchEvent(new CustomEvent('miautrix:auth:expired'));
    }
    return response;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const method = options.method?.toUpperCase() || 'GET';
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
      !headers['Idempotency-Key']
    ) {
      headers['Idempotency-Key'] =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `idemp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    }

    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const res = await this.fetchWithRefresh(url, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      throw new Error('Unauthorized');
    }

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      throw new Error(
        `API error (${res.status}): ${errorText || res.statusText}`,
      );
    }

    if (res.status === 204) {
      return {} as T;
    }

    return res.json();
  }

  // Authentication
  async login(
    emailOrUsername: string,
    password: string,
    totpCode?: string,
  ): Promise<{ data: any; token: string; refresh_token?: string }> {
    const idempotencyKey =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `idemp-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const res = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        email_or_username: emailOrUsername,
        password,
        totp_code: totpCode,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(
        err?.error?.message ||
          err?.message ||
          'Login failed. Check credentials.',
      );
    }

    const result = await res.json();
    if (result.token) {
      this.setToken(result.token);
    }
    this.setRefreshToken(result.refresh_token ?? result.refreshToken ?? null);
    if (result.data?.tenantId) {
      this.setTenantId(result.data.tenantId);
    }
    if (result.data?.id) {
      this.setUserId(result.data.id);
    }
    return result;
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore errors on logout
    } finally {
      this.setToken(null);
      this.setRefreshToken(null);
      this.setTenantId(null);
      this.setUserId(null);
    }
  }

  async me(): Promise<{ data: AdminUserItem }> {
    return this.request<{ data: AdminUserItem }>('/auth/me');
  }

  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<{ data?: any; message?: string }> {
    return this.request<{ data?: any; message?: string }>(
      '/auth/change-password',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      },
    );
  }

  // Queue
  async getQueue(
    params: QueueQueryParams = {},
  ): Promise<ApiResponse<QueueItem[]>> {
    const query = new URLSearchParams();
    if (params.cursor) query.set('cursor', params.cursor);
    if (params.limit) query.set('limit', params.limit.toString());
    if (params.status && params.status !== 'all')
      query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    if (params.start_at) query.set('start_at', params.start_at);
    if (params.end_at) query.set('end_at', params.end_at);
    if (params.domain && params.domain !== 'all')
      query.set('domain', params.domain);

    const qs = query.toString();
    return this.request<ApiResponse<QueueItem[]>>(
      `/mail/queue${qs ? `?${qs}` : ''}`,
    );
  }

  async retryQueueItem(
    id: string,
    reason: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/mail/queue/${id}/retry`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      },
    );
  }

  async deleteQueueItem(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/mail/queue/${id}`, {
      method: 'DELETE',
    });
  }

  async reassignQueueItem(
    id: string,
    targetMailboxAddress: string,
  ): Promise<ApiResponse<QueueItem>> {
    return this.request<ApiResponse<QueueItem>>(`/mail/queue/${id}/reassign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_mailbox_address: targetMailboxAddress }),
    });
  }

  // Domains
  async getDomains(): Promise<ApiResponse<DomainItem[]>> {
    return this.request<ApiResponse<DomainItem[]>>('/domains');
  }

  async getAliases(domainId?: string, mailboxId?: string): Promise<ApiResponse<AliasItem[]>> {
    const params = new URLSearchParams();
    if (domainId) params.set('domain_id', domainId);
    if (mailboxId) params.set('mailbox_id', mailboxId);
    const query = params.size ? `?${params.toString()}` : '';
    return this.request<ApiResponse<AliasItem[]>>(`/admin/aliases${query}`);
  }

  async createAlias(data: { address: string; mailbox_id: string; is_enabled: boolean }): Promise<ApiResponse<AliasItem>> {
    return this.request<ApiResponse<AliasItem>>('/admin/aliases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  }

  async updateAlias(id: string, data: { mailbox_id: string; is_enabled: boolean }): Promise<ApiResponse<AliasItem>> {
    return this.request<ApiResponse<AliasItem>>(`/admin/aliases/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  }

  async deleteAlias(id: string): Promise<void> {
    return this.request<void>(`/admin/aliases/${id}`, { method: 'DELETE' });
  }

  async createDomain(
    data: CreateDomainRequest,
  ): Promise<ApiResponse<DomainItem>> {
    return this.request<ApiResponse<DomainItem>>('/domains', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async verifyDomain(id: string): Promise<ApiResponse<VerifyDomainResult>> {
    return this.request<ApiResponse<VerifyDomainResult>>(
      `/domains/${id}/verify`,
      {
        method: 'POST',
      },
    );
  }

  async deleteDomain(id: string): Promise<void> {
    return this.request<void>(`/domains/${id}`, {
      method: 'DELETE',
    });
  }

  async updateDomain(
    id: string,
    data: UpdateDomainRequest,
  ): Promise<ApiResponse<DomainItem>> {
    return this.request<ApiResponse<DomainItem>>('/domains/' + id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  // Users
  async getUsers(): Promise<ApiResponse<AdminUserItem[]>> {
    return this.request<ApiResponse<AdminUserItem[]>>('/users');
  }

  async createUser(
    data: CreateUserRequest,
  ): Promise<ApiResponse<AdminUserItem>> {
    return this.request<ApiResponse<AdminUserItem>>('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async updateUser(
    id: string,
    data: UpdateUserRequest,
  ): Promise<ApiResponse<AdminUserItem>> {
    return this.request<ApiResponse<AdminUserItem>>(`/users/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async resetPassword(
    id: string,
    data: ResetPasswordRequest,
  ): Promise<ApiResponse<ResetPasswordResult>> {
    return this.request<ApiResponse<ResetPasswordResult>>(
      `/users/${id}/reset-password`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      },
    );
  }

  async deleteUser(id: string): Promise<void> {
    return this.request<void>(`/users/${id}`, {
      method: 'DELETE',
    });
  }

  async getSharedMailboxes(): Promise<ApiResponse<SharedMailbox[]>> {
    return this.request<ApiResponse<SharedMailbox[]>>('/shared-mailboxes');
  }

  async createSharedMailbox(
    data: CreateSharedMailboxRequest,
  ): Promise<ApiResponse<SharedMailbox>> {
    return this.request<ApiResponse<SharedMailbox>>('/shared-mailboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async replaceSharedMailboxDelegates(
    id: string,
    delegates: MailboxDelegateRequest[],
  ): Promise<ApiResponse<SharedMailbox>> {
    return this.request<ApiResponse<SharedMailbox>>(
      `/shared-mailboxes/${id}/delegates`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delegates }),
      },
    );
  }

  async getSharedFolders(mailboxId: string): Promise<ApiResponse<SharedFolderItem[]>> {
    return this.request<ApiResponse<SharedFolderItem[]>>(`/admin/shared-mailboxes/${mailboxId}/folders`);
  }

  async moveSharedFolder(mailboxId: string, folderId: string, targetMailboxId: string, dryRun: boolean) {
    return this.request<ApiResponse<{ folder_count: number; message_count: number; dry_run: boolean }>>(
      `/admin/shared-mailboxes/${mailboxId}/folders/${folderId}/move`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_mailbox_id: targetMailboxId, dry_run: dryRun }),
      },
    );
  }

  async deleteSharedFolder(mailboxId: string, folderId: string, confirmName: string): Promise<void> {
    return this.request<void>(`/admin/shared-mailboxes/${mailboxId}/folders/${folderId}?confirm_name=${encodeURIComponent(confirmName)}`, { method: 'DELETE' });
  }

  // Orphan mailboxes
  async getOrphanMailboxes(): Promise<ApiResponse<OrphanMailboxItem[]>> {
    return this.request<ApiResponse<OrphanMailboxItem[]>>('/mailboxes/orphans');
  }

  async assignMailbox(
    id: string,
    data: AssignMailboxRequest,
  ): Promise<ApiResponse<SharedMailbox>> {
    return this.request<ApiResponse<SharedMailbox>>(`/mailboxes/${id}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async deleteMailbox(
    id: string,
    data: DeleteMailboxRequest,
  ): Promise<ApiResponse<DeleteMailboxResult>> {
    return this.request<ApiResponse<DeleteMailboxResult>>(`/mailboxes/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async exportMailbox(id: string): Promise<Blob> {
    const headers: Record<string, string> = { Accept: 'application/zip' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    const res = await this.fetchWithRefresh(
      `${this.baseUrl}/mailboxes/${id}/export`,
      { headers },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || `Export failed (${res.status})`);
    }

    return res.blob();
  }

  // Quarantine
  async getQuarantine(
    params: {
      status?: string;
      search?: string;
      from?: string;
      to?: string;
    } = {},
  ): Promise<ApiResponse<QuarantineItem[]>> {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.search) query.set('search', params.search);
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    const qs = query.toString();
    return this.request<ApiResponse<QuarantineItem[]>>(
      `/quarantine${qs ? `?${qs}` : ''}`,
    );
  }

  async releaseQuarantine(
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/quarantine/${id}/release`,
      {
        method: 'POST',
      },
    );
  }

  async deliverAndDeleteQuarantine(
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/quarantine/${id}/deliver-and-delete`,
      {
        method: 'POST',
      },
    );
  }

  async blockQuarantineSenderDomain(
    id: string,
  ): Promise<ApiResponse<MailFlowRuleItem>> {
    return this.request<ApiResponse<MailFlowRuleItem>>(
      `/quarantine/${id}/block-sender-domain`,
      {
        method: 'POST',
      },
    );
  }

  async deleteQuarantine(id: string): Promise<void> {
    return this.request<void>(`/quarantine/${id}`, {
      method: 'DELETE',
    });
  }

  async acknowledgeMailReview(): Promise<void> {
    await this.request<void>('/admin/mail-review/ack', { method: 'POST' });
  }

  async getMailReviewHeld(params: { status?: string; from?: string; to?: string;
    q?: string; page?: number; pageSize?: number } = {}) {
    return this.request<ApiResponse<MailReviewHeldItem[]>>(
      `/admin/mail-review/held${this.mailReviewQuery(params)}`,
    );
  }

  async getMailReviewHeldDetail(id: string) {
    return this.request<ApiResponse<MailReviewHeldDetail>>(
      `/admin/mail-review/held/${id}`,
    );
  }

  async releaseMailReviewHeld(id: string) {
    return this.request<void>(`/admin/mail-review/held/${id}/release`, {
      method: 'POST',
    });
  }

  async releaseMailReviewMany(ids: string[]) {
    return this.request<ApiResponse<MailReviewActionResult[]>>(
      '/admin/mail-review/held/release', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      },
    );
  }

  async deleteMailReviewHeld(id: string) {
    return this.request<void>(`/admin/mail-review/held/${id}`, { method: 'DELETE' });
  }

  async deleteMailReviewMany(ids: string[], confirm: string) {
    return this.request<ApiResponse<MailReviewActionResult[]>>(
      '/admin/mail-review/held/delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, confirm }),
      },
    );
  }

  async getMailReviewBounces(params: { from?: string; to?: string; q?: string;
    page?: number; pageSize?: number } = {}) {
    return this.request<ApiResponse<MailReviewBounce[]>>(
      `/admin/mail-review/bounces${this.mailReviewQuery(params)}`,
    );
  }

  async retryMailReviewBounce(id: string) {
    return this.request<void>(`/admin/mail-review/bounces/${id}/retry`, { method: 'POST' });
  }

  async deleteMailReviewBounce(id: string) {
    return this.request<void>(`/admin/mail-review/bounces/${id}`, { method: 'DELETE' });
  }

  async getMailReviewRejections(params: { from?: string; to?: string; reason?: string;
    sender_domain?: string; page?: number; pageSize?: number } = {}) {
    return this.request<ApiResponse<MailReviewRejection[]>>(
      `/admin/mail-review/rejections${this.mailReviewQuery(params)}`,
    );
  }

  async exportMailReviewRejections(params: { from?: string; to?: string;
    reason?: string; sender_domain?: string } = {}): Promise<Blob> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) query.set(key, value);
    });
    const response = await this.fetchWithRefresh(
      `${this.baseUrl}/admin/mail-review/rejections/export?${query}`,
      { headers: { Authorization: `Bearer ${this.token}` } },
    );
    if (!response.ok) throw new Error(`Export failed (${response.status})`);
    return response.blob();
  }

  async blockRejectedSenderDomain(id: string): Promise<ApiResponse<{ rule: MailFlowRuleItem; created: boolean }>> {
    return this.request<ApiResponse<{ rule: MailFlowRuleItem; created: boolean }>>(
      `/admin/mail-review/rejections/${encodeURIComponent(id)}/block-sender-domain`, { method: 'POST' },
    );
  }

  private mailReviewQuery(params: Record<string, string | number | undefined>): string {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        query.set(key === 'pageSize' ? 'page_size' : key, String(value));
      }
    });
    const encoded = query.toString();
    return encoded ? `?${encoded}` : '';
  }

  // Audit Logs
  async getAuditLogs(
    params: { action?: string; search?: string } = {},
  ): Promise<ApiResponse<AuditLogItem[]>> {
    const query = new URLSearchParams();
    if (params.action) query.set('action', params.action);
    if (params.search) query.set('search', params.search);
    const qs = query.toString();
    return this.request<ApiResponse<AuditLogItem[]>>(
      `/audit${qs ? `?${qs}` : ''}`,
    );
  }

  // Rules
  async getRules(): Promise<ApiResponse<MailFlowRuleItem[]>> {
    return this.request<ApiResponse<MailFlowRuleItem[]>>('/admin/mail/rules');
  }

  async getRule(id: string): Promise<ApiResponse<MailFlowRuleItem>> {
    return this.request<ApiResponse<MailFlowRuleItem>>(
      `/admin/mail/rules/${id}`,
    );
  }

  async createRule(rule: RuleWrite): Promise<ApiResponse<MailFlowRuleItem>> {
    return this.request<ApiResponse<MailFlowRuleItem>>('/admin/mail/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
  }

  async updateRule(
    id: string,
    rule: RuleWrite,
  ): Promise<ApiResponse<MailFlowRuleItem>> {
    return this.request<ApiResponse<MailFlowRuleItem>>(
      `/admin/mail/rules/${id}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rule),
      },
    );
  }

  async deleteRule(id: string): Promise<void> {
    return this.request<void>(`/admin/mail/rules/${id}`, { method: 'DELETE' });
  }

  async reorderRules(
    ruleIds: string[],
  ): Promise<ApiResponse<MailFlowRuleItem[]>> {
    return this.request<ApiResponse<MailFlowRuleItem[]>>(
      '/admin/mail/rules/order',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule_ids: ruleIds }),
      },
    );
  }

  async setRuleEnabled(
    id: string,
    enabled: boolean,
  ): Promise<ApiResponse<MailFlowRuleItem>> {
    return this.request<ApiResponse<MailFlowRuleItem>>(
      `/admin/mail/rules/${id}/${enabled ? 'enable' : 'disable'}`,
      { method: 'POST' },
    );
  }

  async simulateRule(payload: {
    rule: RuleWrite | null;
    use_enabled_ruleset: boolean;
    sample?: {
      sender: string;
      recipient: string;
      subject: string;
      headers: Record<string, string>;
      body_text: string;
      size_bytes: number;
      attachments: Array<{ name: string; content_type: string }>;
      spam_score: number;
      spf_result: string;
      dkim_result: string;
      dmarc_result: string;
      source_ip: string;
    };
    queue_item_id?: string | null;
  }): Promise<ApiResponse<RuleSimulationResult>> {
    return this.request<ApiResponse<RuleSimulationResult>>(
      '/admin/mail/rules/simulate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
  }

  async dryRunRule(
    rule: RuleWrite,
  ): Promise<ApiResponse<{ evaluated: number; matched: number }>> {
    return this.request<ApiResponse<{ evaluated: number; matched: number }>>(
      '/admin/mail/rules/dry-run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rule, last: 500 }),
      },
    );
  }

  async getFiredRules(queueItemId: string): Promise<
    ApiResponse<
      Array<{
        rule_id: string;
        rule_name: string;
        actions: string[];
        fired_at: string;
      }>
    >
  > {
    return this.request(
      `/admin/mail/rules/fired?queue_item_id=${encodeURIComponent(queueItemId)}`,
    );
  }

  // System
  async getDashboardSummary(): Promise<ApiResponse<DashboardSummary>> {
    return this.request<ApiResponse<DashboardSummary>>(
      '/system/dashboard-summary',
    );
  }

  async getSystemInfo(): Promise<ApiResponse<SystemInfo>> {
    return this.request<ApiResponse<SystemInfo>>('/system/info');
  }

  async getSystemVersion(): Promise<ApiResponse<SystemVersion>> {
    return this.request<ApiResponse<SystemVersion>>('/system/version');
  }

  async getReportSummary(range: string): Promise<ApiResponse<ReportSummary>> {
    return this.request<ApiResponse<ReportSummary>>(`/admin/reports/summary?range=${encodeURIComponent(range)}`);
  }

  async getIdentityStatus(): Promise<ApiResponse<IdentityStatus>> {
    return this.request<ApiResponse<IdentityStatus>>('/admin/identity/status');
  }

  async getMfaUsers(): Promise<ApiResponse<MfaUserStatus[]>> {
    return this.request<ApiResponse<MfaUserStatus[]>>('/admin/identity/mfa-users');
  }

  async resetUserMfa(userId: string): Promise<void> {
    await this.request<void>(`/users/${encodeURIComponent(userId)}/mfa/reset`, { method: 'POST' });
  }

  async revokeUserDevices(userId: string): Promise<void> {
    await this.request<void>(`/users/${encodeURIComponent(userId)}/devices`, { method: 'DELETE' });
  }

  async downloadReport(range: string, format: 'csv' | 'json'): Promise<void> {
    const path = `/admin/reports/export?range=${encodeURIComponent(range)}&format=${format}`;
    const headers: Record<string, string> = { Accept: format === 'csv' ? 'text/csv' : 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const response = await this.fetchWithRefresh(`${this.baseUrl}${path}`, { headers });
    if (!response.ok) throw new Error(`API error (${response.status}): ${response.statusText}`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mail-report-${range}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async getSecuritySettings(): Promise<ApiResponse<SecuritySettings>> {
    return this.request<ApiResponse<SecuritySettings>>('/system/security');
  }

  async updateSecuritySettings(
    data: Partial<
      Pick<
        SecuritySettings,
        | 'mfa_enforced'
        | 'session_lifetime_minutes'
        | 'lockout_max_failed_attempts'
        | 'lockout_duration_minutes'
      >
    >,
  ): Promise<ApiResponse<SecuritySettings>> {
    return this.request<ApiResponse<SecuritySettings>>('/system/security', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async getLicensing(): Promise<ApiResponse<LicensingInfo>> {
    return this.request<ApiResponse<LicensingInfo>>('/admin/licensing');
  }

  async activateLicense(licenseKey: string): Promise<ApiResponse<LicensingInfo>> {
    return this.request<ApiResponse<LicensingInfo>>('/admin/licensing/activate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ license_key: licenseKey }),
    });
  }

  async checkinLicense(): Promise<ApiResponse<LicensingInfo>> {
    return this.request<ApiResponse<LicensingInfo>>('/admin/licensing/checkin', { method: 'POST' });
  }

  async deactivateLicense(): Promise<ApiResponse<LicensingInfo>> {
    return this.request<ApiResponse<LicensingInfo>>('/admin/licensing', { method: 'DELETE' });
  }

  async getTenants(): Promise<ApiResponse<TenantInfo[]>> {
    return this.request<ApiResponse<TenantInfo[]>>('/system/tenants');
  }

  async getDomainSecuritySettings(
    domainId: string,
  ): Promise<ApiResponse<SecuritySettings>> {
    return this.request<ApiResponse<SecuritySettings>>(
      `/system/domains/${domainId}/security`,
    );
  }

  async updateDomainSecuritySettings(
    domainId: string,
    data: Partial<
      Pick<
        SecuritySettings,
        | 'mfa_enforced'
        | 'session_lifetime_minutes'
        | 'lockout_max_failed_attempts'
        | 'lockout_duration_minutes'
      >
    >,
  ): Promise<ApiResponse<SecuritySettings>> {
    return this.request<ApiResponse<SecuritySettings>>(
      `/system/domains/${domainId}/security`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      },
    );
  }

  async getDomainAntiSpamSettings(
    domainId: string,
  ): Promise<ApiResponse<AntiSpamSettings>> {
    return this.request<ApiResponse<AntiSpamSettings>>(
      `/system/domains/${domainId}/anti-spam`,
    );
  }

  async updateDomainAntiSpamSettings(
    domainId: string,
    data: Partial<AntiSpamSettings>,
  ): Promise<ApiResponse<AntiSpamSettings>> {
    return this.request<ApiResponse<AntiSpamSettings>>(
      `/system/domains/${domainId}/anti-spam`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      },
    );
  }

  async getDomainAntiMalwareSettings(
    domainId: string,
  ): Promise<ApiResponse<AntiMalwareSettings>> {
    return this.request<ApiResponse<AntiMalwareSettings>>(
      `/system/domains/${domainId}/anti-malware`,
    );
  }

  async updateDomainAntiMalwareSettings(
    domainId: string,
    data: Partial<AntiMalwareSettings>,
  ): Promise<ApiResponse<AntiMalwareSettings>> {
    return this.request<ApiResponse<AntiMalwareSettings>>(
      `/system/domains/${domainId}/anti-malware`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      },
    );
  }

  async getAntiMalwareStatus(): Promise<ApiResponse<AntiMalwareStatus>> {
    return this.request<ApiResponse<AntiMalwareStatus>>(
      '/system/anti-malware/status',
    );
  }

  async getBackups(): Promise<ApiResponse<BackupJobItem[]>> {
    return this.request<ApiResponse<BackupJobItem[]>>('/system/backup');
  }

  async createBackup(): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      '/system/backup',
      {
        method: 'POST',
      },
    );
  }
}

export const apiClient = new AdminApiClient();
