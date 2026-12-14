import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebmailApiClient } from '../components/WebmailApiClient';

function authHeader(fetchMock: { mock: { calls: Array<[RequestInfo | URL, RequestInit?]> } }, index: number) {
  const call = fetchMock.mock.calls[index];
  if (!call || !call[1]) return undefined;
  const headers = call[1].headers as Record<string, string>;
  return headers.Authorization;
}

describe('WebmailApiClient session authentication', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('refreshes once and retries an authenticated JSON request', async () => {
    localStorage.setItem('miautrix_webmail_token', 'old-access');
    localStorage.setItem('miautrix_webmail_refresh_token', 'old-refresh');
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ status: 401, ok: false } as Response)
      .mockResolvedValueOnce({ status: 200, ok: true, json: async () => ({ token: 'new-access', refresh_token: 'new-refresh' }) } as Response)
      .mockResolvedValueOnce({ status: 200, ok: true, json: async () => ({ data: [] }) } as Response);
    const client = new WebmailApiClient('http://test/api/v1');
    await client.getMailboxes();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(authHeader(fetchMock, 0)).toBe('Bearer old-access');
    expect(fetchMock.mock.calls[1][0]).toBe('http://test/api/v1/auth/refresh');
    expect(authHeader(fetchMock, 2)).toBe('Bearer new-access');
    expect(localStorage.getItem('miautrix_webmail_refresh_token')).toBe('new-refresh');
  });

  it('sends the session bearer token to the Sieve script API', async () => {
    localStorage.setItem('miautrix_webmail_token', 'sieve-access');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ data: [] }),
    } as Response);
    const client = new WebmailApiClient('http://test/api/v1');
    await client.getSieveScripts('mailbox-1');
    expect(fetchMock.mock.calls[0][0]).toBe('http://test/api/v1/mail/sieve/scripts?mailboxId=mailbox-1');
    expect(authHeader(fetchMock, 0)).toBe('Bearer sieve-access');
  });

  it('sends folder, server search, page size, and cursor to the message API', async () => {
    localStorage.setItem('miautrix_webmail_token', 'mail-access');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ data: [], meta: { next_cursor: 'next', has_more: true } }),
    } as Response);
    const client = new WebmailApiClient('http://test/api/v1');
    const page = await client.getMessages('mb-1', 'folder-1', { search: 'invoice', limit: 25, cursor: 'after' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://test/api/v1/mailboxes/mb-1/messages?folder_id=folder-1&search=invoice&limit=25&cursor=after');
    expect(page.meta).toEqual({ nextCursor: 'next', hasMore: true, totalCount: undefined });
  });

  it('preserves only authentication results returned by the message API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ data: { id: 'm-1', mailbox_id: 'mb-1', folder_id: 'inbox', sender: 'sender@example.test', recipient: 'user@example.test', date: '2026-12-14T12:00:00Z', security_checks: { spf_pass: false, dkim_pass: true }, attachments: [] } }),
    } as Response);
    const client = new WebmailApiClient('http://test/api/v1');

    const { data } = await client.getMessageDetail('mb-1', 'm-1');

    expect(data.securityChecks).toEqual({ spfPass: false, dkimPass: true });
    expect(data.securityChecks).not.toHaveProperty('dmarcPass');
  });

  it('leaves authentication results absent when the API omits them', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ data: { id: 'm-1', mailbox_id: 'mb-1', folder_id: 'inbox', sender: 'sender@example.test', recipient: 'user@example.test', date: '2026-12-14T12:00:00Z', attachments: [] } }),
    } as Response);
    const client = new WebmailApiClient('http://test/api/v1');

    const { data } = await client.getMessageDetail('mb-1', 'm-1');

    expect(data.securityChecks).toBeUndefined();
  });

  it('uses bearer auth and refresh retry for attachment downloads', async () => {
    localStorage.setItem('miautrix_webmail_token', 'old-access');
    localStorage.setItem('miautrix_webmail_refresh_token', 'old-refresh');
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ status: 401, ok: false } as Response)
      .mockResolvedValueOnce({ status: 200, ok: true, json: async () => ({ token: 'new-access', refresh_token: 'new-refresh' }) } as Response)
      .mockResolvedValueOnce({ status: 200, ok: true, blob: async () => new Blob(['file']) } as Response);
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:test') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const client = new WebmailApiClient('http://test/api/v1');
    await client.downloadAttachment('/api/v1/messages/1/attachments/2', 'file.bin');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(authHeader(fetchMock, 0)).toBe('Bearer old-access');
    expect(authHeader(fetchMock, 2)).toBe('Bearer new-access');
  });

  it('returns to login after a failed one-time refresh', async () => {
    localStorage.setItem('miautrix_webmail_token', 'expired');
    localStorage.setItem('miautrix_webmail_refresh_token', 'invalid');
    const expired = vi.fn();
    window.addEventListener('miautrix:auth:expired', expired);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ status: 401, ok: false } as Response)
      .mockResolvedValueOnce({ status: 401, ok: false } as Response);
    const client = new WebmailApiClient('http://test/api/v1');
    await expect(client.getMailboxes()).rejects.toThrow('Unauthorized');
    expect(localStorage.getItem('miautrix_webmail_token')).toBeNull();
    expect(localStorage.getItem('miautrix_webmail_refresh_token')).toBeNull();
    expect(expired).toHaveBeenCalledOnce();
    window.removeEventListener('miautrix:auth:expired', expired);
  });
});
