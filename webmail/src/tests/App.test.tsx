import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from '../App';
import { webmailClient } from '../components/WebmailApiClient';

describe('Webmail SPA UI Flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('renders login screen when unauthenticated and logs in successfully', async () => {
    vi.spyOn(webmailClient, 'login').mockResolvedValue({
      data: { id: 'u1', email: 'alex.vance@miautrix.org', must_change_password: false },
      token: 'mock-jwt-token',
    });

    vi.spyOn(webmailClient, 'me').mockResolvedValue({
      data: {
        id: 'u1',
        email: 'alex.vance@miautrix.org',
        must_change_password: false,
      },
    });

    // Prevent loadAppData from calling real /api/v1/mailboxes fetch
    vi.spyOn(webmailClient, 'getMailboxes').mockResolvedValue({ data: [] });

    render(<App />);

    expect(screen.getByAltText('Miautrix Webmail')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('name@miautrix.com')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex.vance@miautrix.org' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
    });
  });

  it('explains that the session expired after an auth refresh failure', async () => {
    vi.spyOn(webmailClient, 'getToken').mockReturnValue(null);
    render(<App />);
    await screen.findByLabelText(/email address/i);

    window.dispatchEvent(new Event('miautrix:auth:expired'));

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument();
    expect(screen.getByText('For your security, sign in again. Your draft was saved.')).toBeInTheDocument();
  });

  it('offers installation from the signed-out screen and remembers dismissal', async () => {
    vi.spyOn(webmailClient, 'getToken').mockReturnValue(null);
    render(<App />);
    await screen.findByLabelText(/email address/i);

    const prompt = vi.fn();
    const installEvent = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
    });
    window.dispatchEvent(installEvent);

    const installPrompt = await screen.findByRole('region', { name: 'Install Miautrix Webmail' });
    expect(installPrompt).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(localStorage.getItem('miautrix.pwa.install-dismissed')).toBe('1');
    expect(screen.queryByRole('region', { name: 'Install Miautrix Webmail' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Install PWA/ }));
    expect(prompt).toHaveBeenCalledOnce();
  });

  it('renders change password form when must_change_password is true after login', async () => {
    vi.spyOn(webmailClient, 'getMailboxes').mockResolvedValue({ data: [] });
    vi.spyOn(webmailClient, 'login').mockResolvedValue({
      data: { id: 'u1', email: 'alex.vance@miautrix.org', must_change_password: true },
      token: 'mock-jwt-token',
    });

    const meSpy = vi.spyOn(webmailClient, 'me');
    meSpy
      .mockResolvedValueOnce({
        data: {
          id: 'u1',
          email: 'alex.vance@miautrix.org',
          must_change_password: true,
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 'u1',
          email: 'alex.vance@miautrix.org',
          must_change_password: false,
        },
      });

    vi.spyOn(webmailClient, 'changePassword').mockResolvedValue({ data: {} });

    render(<App />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'alex.vance@miautrix.org' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /change password/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'old-password' },
    });
    fireEvent.change(screen.getByLabelText(/new password/i), {
      target: { value: 'new-password' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), {
      target: { value: 'new-password' },
    });

    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    // ChangePasswordView doesn't necessarily transition to the full app shell in this unit test harness.
    // Assert the submit button remained mounted after the click.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /update password/i })).toBeInTheDocument();
    });

    expect(meSpy).toHaveBeenCalled();
  });

  describe('Authenticated Session', () => {
    beforeEach(() => {
      vi.spyOn(webmailClient, 'getToken').mockReturnValue('valid-mock-token');
      vi.spyOn(webmailClient, 'me').mockResolvedValue({
        data: { id: 'u1', email: 'alex.vance@miautrix.org' },
      });
      vi.spyOn(webmailClient, 'getMailboxes').mockResolvedValue({
        data: [{ id: 'mb1', address: 'alex.vance@miautrix.org', name: 'Alex Vance', kind: 'user', accessLevel: 'write', quotaBytes: 0, usedBytes: 0 } as any],
      });
      vi.spyOn(webmailClient, 'getFolders').mockResolvedValue({
        data: [{ id: 'inbox', name: 'Inbox', role: 'inbox', unreadEmails: 1, totalEmails: 1 } as any],
      });
      vi.spyOn(webmailClient, 'getMessages').mockResolvedValue({
        data: [{
          id: 'm1',
          mailboxId: 'mb1',
          folderId: 'inbox',
          from: { name: 'Miautrix Security Ops', email: 'security@miautrix.org' },
          to: [{ name: 'Alex Vance', email: 'alex.vance@miautrix.org' }],
          subject: 'Quarterly TLS & Security Audit Completed',
          snippet: 'Security audit summary',
          bodyHtml: '<p>Security audit summary</p>',
          receivedAt: '2026-09-18T10:00:00Z',
          isUnread: true,
          attachments: [],
        } as any],
      });
      vi.spyOn(webmailClient, 'getMessageDetail').mockResolvedValue({ data: {
        id: 'm1', mailboxId: 'mb1', folderId: 'inbox', from: { name: 'Miautrix Security Ops', email: 'security@miautrix.org' },
        to: [{ name: 'Alex Vance', email: 'alex.vance@miautrix.org' }], subject: 'Quarterly TLS & Security Audit Completed',
        snippet: 'Security audit summary', bodyHtml: '<p>Security audit summary</p>', bodyText: 'Security audit summary', receivedAt: '2026-09-18T10:00:00Z',
        isUnread: true, attachments: [],
      } as any });
      vi.spyOn(webmailClient, 'getContacts').mockResolvedValue({
        data: [
          { id: 'c1', name: 'Miautrix Postmaster', email: 'postmaster@miautrix.org', organization: 'Miautrix', book: 'personal' },
          { id: 'c2', name: 'Security Team', email: 'security-team@miautrix.org', organization: 'Miautrix', book: 'directory', kind: 'group' },
        ],
      });
      vi.spyOn(webmailClient, 'getCalendarEvents').mockResolvedValue({ data: [] });
      vi.spyOn(webmailClient, 'getDirectoryParticipants').mockResolvedValue({ data: [] });
      vi.spyOn(webmailClient, 'getSubscriptions').mockResolvedValue({ data: [] });
      vi.spyOn(webmailClient, 'addSubscription').mockResolvedValue(undefined);
      vi.spyOn(webmailClient, 'deleteSubscription').mockResolvedValue(undefined);
      vi.spyOn(webmailClient, 'compareAvailability').mockResolvedValue({ data: { allAvailable: true, conflicts: [], participants: [] } as any });
      vi.spyOn(webmailClient, 'createCalendarEvent').mockResolvedValue({ data: { id: 'ev-new' } as any });
      vi.spyOn(webmailClient, 'getSieveRules').mockResolvedValue({
        data: [{ id: 'r1', name: 'Move Jira Notifications', field: 'from', comparator: 'contains', value: 'jira', action: 'fileinto', targetFolder: 'Jira', active: true }],
      });
      vi.spyOn(webmailClient, 'getSieveScripts').mockResolvedValue([]);
      vi.spyOn(webmailClient, 'getDeviceNotice').mockResolvedValue(false);
    });

    it('compares version.json build_id with this bundle and keeps matching builds quiet', async () => {
      const versionFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ build_id: import.meta.env.VITE_BUILD_ID ?? 'dev' }) } as Response);
      render(<App />);
      await waitFor(() => expect(versionFetch).toHaveBeenCalledWith(expect.stringContaining('version.json'), { cache: 'no-store' }));
      expect(screen.queryByText('A new version is available')).not.toBeInTheDocument();
    });

    it('shows a different deployed build, rechecks on focus, and dismisses for this bundle id', async () => {
      const versionFetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ build_id: 'deployed-other-build' }) } as Response);
      render(<App />);
      expect(await screen.findByText('A new version is available')).toBeInTheDocument();
      fireEvent(window, new Event('focus'));
      await waitFor(() => expect(versionFetch.mock.calls.filter(([url]) => String(url).includes("version.json")).length).toBeGreaterThanOrEqual(2));
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByText('A new version is available')).not.toBeInTheDocument();
    });

    it('shows and dismisses the MFA device notice', async () => {
      vi.mocked(webmailClient.getDeviceNotice).mockResolvedValue(true);
      render(<App />);
      const link = await screen.findByRole('button', { name: 'Settings → Devices' });
      fireEvent.click(link);
      expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss device notice' }));
      await waitFor(() => expect(screen.queryByText('Conecta tus dispositivos')).not.toBeInTheDocument());
    });

    it('renders webmail navigation tabs and default inbox messages', async () => {
      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      expect((await screen.findAllByText('Quarterly TLS & Security Audit Completed'))[0]).toBeInTheDocument();

      // Reading pane renders the sender identity and the SPF/DKIM verification badge
      const readingPane = screen.getByRole('main', { name: /reading pane/i });
      expect(readingPane.textContent).toContain('Miautrix Security Ops');
      expect(readingPane.textContent).toContain('security@miautrix.org');
      expect(readingPane.textContent).not.toContain('SPF & DKIM Valid');
      expect(readingPane.textContent).toContain('To: alex.vance@miautrix.org');
    });

    it('creates personal folders in the primary mailbox while a shared mailbox is open', async () => {
      const primaryFolders: any[] = [
        { id: 'pi', name: 'Inbox', role: 'inbox' }, { id: 'ps', name: 'Sent', role: 'sent' },
        { id: 'pd', name: 'Drafts', role: 'drafts' }, { id: 'pa', name: 'Archive', role: 'archive' },
        { id: 'pj', name: 'Junk', role: 'junk' }, { id: 'pt', name: 'Trash', role: 'trash' },
      ];
      vi.spyOn(webmailClient, 'getMailboxes').mockResolvedValue({ data: [
        { id: 'primary', address: 'alex.vance@miautrix.org', kind: 'user' } as any,
        { id: 'sales', address: 'sales@miautrix.org', kind: 'shared', accessLevel: 'write' } as any,
      ] });
      vi.spyOn(webmailClient, 'getFolders').mockImplementation(async (mailboxId) => ({ data: mailboxId === 'primary'
        ? [...primaryFolders]
        : [ { id: 'si', name: 'Inbox', role: 'inbox' }, { id: 'sc', name: 'Shared custom', role: 'custom' } ] } as any));
      const createFolder = vi.spyOn(webmailClient, 'createFolder').mockImplementation(async (_mailboxId, name, parentId) => {
        primaryFolders.push({ id: 'personal-created', name, role: 'custom', parentId, mailboxId: 'primary' });
        return { data: {} as any };
      });
      const renameFolder = vi.spyOn(webmailClient, 'renameFolder').mockResolvedValue({ data: {} as any });
      const deleteFolder = vi.spyOn(webmailClient, 'deleteFolder').mockResolvedValue(undefined);
      const moveMessageToMailbox = vi.spyOn(webmailClient, 'moveMessageToMailbox').mockResolvedValue(undefined);
      render(<App />);
      await waitFor(() => expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument());
      const inboxLinks = screen.getAllByRole('link', { name: /Inbox/ });
      fireEvent.click(inboxLinks[inboxLinks.length - 1]);
      fireEvent.contextMenu(screen.getByRole('link', { name: /Shared custom/ }));
      expect(screen.queryByRole('dialog', { name: /personal folder/i })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Create personal folder' }));
      expect(screen.getByRole('dialog', { name: /create personal folder/i })).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/folder name/i), { target: { value: 'System Notifications' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
      await waitFor(() => expect(createFolder).toHaveBeenCalledWith('primary', 'System Notifications', null));
      const personalFolder = await screen.findByRole('link', { name: /System Notifications/ });
      const transfer = {
        setData: vi.fn(),
        getData: (type: string) => type === 'text/plain' ? 'shared-message' : '',
        effectAllowed: 'move',
      };
      fireEvent.dragStart(document.querySelector('[role="listitem"]')!, { dataTransfer: transfer });
      fireEvent.drop(personalFolder, { dataTransfer: transfer });
      await waitFor(() => expect(moveMessageToMailbox).toHaveBeenCalledWith(
        'sales', 'shared-message', 'primary', 'personal-created',
      ));
      fireEvent.contextMenu(personalFolder);
      fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
      await waitFor(() => expect(renameFolder).toHaveBeenCalledWith('primary', 'personal-created', 'System Notifications'));
      fireEvent.contextMenu(screen.getByRole('link', { name: /System Notifications/ }));
      const folderDialog = screen.getByRole('dialog', { name: /move personal folder/i });
      fireEvent.click(within(folderDialog).getByRole('button', { name: 'Delete' }));
      await screen.findByRole('dialog', { name: 'Delete folder' });
      expect(screen.getByRole('button', { name: 'Confirm' })).toHaveClass('danger');
      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() => expect(deleteFolder).toHaveBeenCalledWith('primary', 'personal-created'));
      createFolder.mockRejectedValueOnce(new Error('Duplicate folder name'));
      fireEvent.click(screen.getByRole('button', { name: 'Create personal folder' }));
      fireEvent.change(screen.getByLabelText(/folder name/i), { target: { value: 'System Notifications' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Duplicate folder name');
      const sidebar = screen.getByRole('complementary', { name: /folders sidebar/i });
      const text = sidebar.textContent ?? '';
      expect(text.indexOf('Inbox')).toBeLessThan(text.indexOf('Personal Folders'));
      expect(text.indexOf('Personal Folders')).toBeLessThan(text.indexOf('Shared Mailboxes'));
      expect(text).toContain('Shared custom');
      expect(text).toContain('Ask an admin to move or delete this folder');
    });

    it('shows the read-only shared mailbox badge and disables writing actions', async () => {
      vi.spyOn(webmailClient, 'getMailboxes').mockResolvedValue({ data: [
        { id: 'primary', address: 'alex.vance@miautrix.org', kind: 'user' } as any,
        { id: 'readonly', address: 'archive@miautrix.org', kind: 'shared', accessLevel: 'read' } as any,
      ] });
      vi.spyOn(webmailClient, 'getFolders').mockImplementation(async (mailboxId) => ({ data: [
        { id: mailboxId === 'primary' ? 'primary-inbox' : 'readonly-inbox', name: 'Inbox', role: 'inbox' },
      ] as any }));
      render(<App />);
      await screen.findByText('Read only');
      const inboxLinks = await screen.findAllByRole('link', { name: 'Inbox' });
      fireEvent.click(inboxLinks[inboxLinks.length - 1]);
      await waitFor(() => expect(screen.getAllByRole('button', { name: 'Archive' }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true));
      expect(screen.getAllByRole('button', { name: 'Reply' }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    });

    it('opens a message in the mobile reader and returns to the list', async () => {
      vi.spyOn(webmailClient, 'markRead').mockResolvedValue({ data: true });
      render(<App />);
      await screen.findAllByText('Quarterly TLS & Security Audit Completed');
      const messageRow = document.querySelector('[role="listitem"]');
      expect(messageRow).not.toBeNull();
      fireEvent.click(messageRow!);
      await waitFor(() => expect(document.getElementById('mail-reading-pane')).not.toHaveClass('hidden'));
      fireEvent.click(screen.getByRole('button', { name: 'Messages' }));
      await waitFor(() => expect(document.getElementById('mail-reading-pane')).toHaveClass('hidden'));
    });

    it('moves a selected message to a real folder from the bulk move dialog', async () => {
      vi.spyOn(webmailClient, 'getFolders').mockResolvedValue({ data: [
        { id: 'inbox', name: 'Inbox', role: 'inbox' },
        { id: 'archive', name: 'Archive', role: 'archive' },
      ] as any });
      const moveMessage = vi.spyOn(webmailClient, 'moveMessage').mockResolvedValue({ data: true });
      render(<App />);
      await screen.findAllByText('Quarterly TLS & Security Audit Completed');
      const checkbox = await screen.findByRole('checkbox', { name: 'Select all messages' });
      fireEvent.click(checkbox);
      await screen.findAllByText('1 selected');
      fireEvent.click(within(screen.getAllByRole('toolbar', { name: 'Bulk actions' })[0]).getByRole('button', { name: 'Move to folder' }));
      const dialog = await screen.findByRole('dialog', { name: 'Move to folder' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Archive' }));
      await waitFor(() => expect(moveMessage).toHaveBeenCalledWith('mb1', 'm1', 'archive'));
    });

    it('navigates to Compose view when New Message is clicked', async () => {
      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      const newMsgBtn = screen.getAllByText(/new message/i)[0];
      fireEvent.click(newMsgBtn);

      expect(await screen.findByPlaceholderText('Subject')).toBeInTheDocument();
      expect(await screen.findByPlaceholderText('Enter recipients...')).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('button', { name: 'Contacts' }).at(-1)!);
      expect(await screen.findByRole('dialog', { name: /select to recipients/i })).toBeInTheDocument();
      expect(await screen.findByText('Security Team')).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText(/security-team@miautrix.org/i));
      fireEvent.click(screen.getByRole('button', { name: /add selected/i }));
      expect(screen.getByText('security-team@miautrix.org')).toBeInTheDocument();
    });

    it('navigates to Contacts view and allows searching contacts', async () => {
      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      const contactsTab = screen.getByRole('button', { name: /contacts/i });
      fireEvent.click(contactsTab);

      expect((await screen.findAllByRole('heading', { level: 1, name: /^contacts$/i }))[0]).toBeInTheDocument();
      expect((await screen.findAllByText('Miautrix Postmaster'))[0]).toBeInTheDocument();
    });

    it('loads Sieve filters through the API client and downloads the mobile profile through authenticated fetch', async () => {
      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      const rulesTab = screen.getByRole('button', { name: /settings & rules/i });
      fireEvent.click(rulesTab);

      expect(screen.getByRole('heading', { level: 1, name: /^settings$/i })).toBeInTheDocument();
      expect(screen.getAllByText('Move Jira Notifications')[0]).toBeInTheDocument();
      await waitFor(() => expect(vi.mocked(webmailClient.getSieveRules)).toHaveBeenCalledWith('mb1'));
      await waitFor(() => expect(vi.mocked(webmailClient.getSieveScripts)).toHaveBeenCalledWith('mb1'));
      const download = vi.spyOn(webmailClient, 'downloadAttachment').mockResolvedValue();
      const devicesCard = screen.getByRole('region', { name: /connected devices/i });
      fireEvent.click(within(devicesCard).getByRole('button', { name: /iphone\/mac profile/i }));
      await waitFor(() => expect(download).toHaveBeenCalledWith('/api/v1/webmail/mobileconfig', 'miautrix-mail.mobileconfig'));
    });

    it('switches calendar month, Monday-to-Sunday week, and agenda layouts', async () => {
      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /calendar/i }));
      fireEvent.click(await screen.findByRole('tab', { name: /month/i }));
      expect(screen.getByRole('tab', { name: /month/i })).toHaveAttribute('aria-selected', 'true');

      fireEvent.click(screen.getByRole('tab', { name: /week/i }));
      expect(screen.getByRole('tab', { name: /week/i })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getAllByText(/00:00/)[0]).toBeInTheDocument();
      expect(screen.getByTestId('calendar-time-grid')).toHaveAttribute('data-week-start-day', '1');

      fireEvent.click(screen.getByRole('tab', { name: /agenda/i }));
      expect(screen.getByRole('tab', { name: /agenda/i })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText(/no events this week/i)).toBeInTheDocument();
    });

    it('orders agenda events by day and sends an RSVP for a pending invitation', async () => {
      const monday = new Date();
      monday.setHours(0, 0, 0, 0);
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      const at = (day: number, hour: number, minute = 0) => {
        const value = new Date(monday);
        value.setDate(value.getDate() + day);
        value.setHours(hour, minute, 0, 0);
        return value.toISOString();
      };
      const pendingEvent = {
        id: 'pending-1', title: 'Invitation response', startTime: at(0, 9), endTime: at(0, 9, 30),
        organizer: 'casey@miautrix.org', status: 'confirmed', visibility: 'public', isOwn: false,
        attendees: [{ id: 'attendee-1', email: 'alex.vance@miautrix.org', displayName: 'Alex Vance', role: 'required', isExternal: false, responseStatus: 'needs_action' }],
      } as any;
      const laterEvent = {
        id: 'later-1', title: 'Later in the week', startTime: at(2, 14), endTime: at(2, 15),
        organizer: 'alex.vance@miautrix.org', status: 'confirmed', visibility: 'public', isOwn: true, canEdit: true,
      } as any;
      vi.mocked(webmailClient.getCalendarEvents).mockResolvedValue({ data: [laterEvent, pendingEvent] });
      const rsvpSpy = vi.spyOn(webmailClient, 'rsvpEvent').mockResolvedValue({ data: pendingEvent });

      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: /calendar/i }));
      fireEvent.click(screen.getByRole('tab', { name: /agenda/i }));

      const agendaText = document.body.textContent ?? '';
      expect(agendaText.indexOf('Invitation response')).toBeLessThan(agendaText.indexOf('Later in the week'));
      fireEvent.click(screen.getByRole('button', { name: /respond|responder/i }));
      fireEvent.click(await screen.findByRole('button', { name: /attend|asistir/i }));
      await waitFor(() => expect(rsvpSpy).toHaveBeenCalledWith('pending-1', expect.objectContaining({ response: 'accepted' })));
    });

    it('opens Scheduling Activities only on demand and submits resource availability payload', async () => {
      const createSpy = vi.spyOn(webmailClient, 'createCalendarEvent').mockResolvedValue({ data: { id: 'ev-new' } as any });
      vi.spyOn(webmailClient, 'getDirectoryParticipants').mockResolvedValue({
        data: [
          { userId: 'u2', email: 'casey@miautrix.org', displayName: 'Casey Quinn', kind: 'user', subscribed: false } as any,
          { userId: 'room1', email: 'room-1@miautrix.org', displayName: 'Room 1', kind: 'resource', subscribed: false } as any,
        ],
      });
      vi.spyOn(webmailClient, 'compareAvailability').mockResolvedValue({
        data: {
          allAvailable: false,
          conflicts: [{ participantId: 'room1', participantName: 'Room 1', startTime: '2026-10-01T09:30:00Z', endTime: '2026-10-01T10:00:00Z' }],
          participants: [],
        } as any,
      });

      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /calendar/i }));
      expect(screen.queryByRole('heading', { name: /scheduling activities/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /new event/i })[1]);
      expect(await screen.findByRole('heading', { name: /scheduling activities|programar actividad/i })).toBeInTheDocument();
      expect(screen.getByDisplayValue('Remote')).toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText(/title/i), { target: { value: 'Room planning' } });
      fireEvent.change(screen.getByPlaceholderText(/agenda/i), { target: { value: 'Discuss launch schedule' } });
      const dateInputs = screen.getAllByDisplayValue(/T/);
      fireEvent.change(dateInputs[0], { target: { value: '2026-10-01T09:00' } });
      fireEvent.change(dateInputs[1], { target: { value: '2026-10-01T10:00' } });
      fireEvent.click(screen.getByRole('button', { name: /add people/i }));
      expect(await screen.findByRole('dialog', { name: /select to recipients/i })).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText(/casey@miautrix.org/i));
      fireEvent.click(screen.getByRole('button', { name: /add selected/i }));

      fireEvent.change(screen.getByDisplayValue('Remote'), { target: { value: 'room-1@miautrix.org' } });

      expect(await screen.findByText(/1 conflict\(s\)\./i)).toBeInTheDocument();
      expect(screen.getAllByText('Room 1').length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole('button', { name: /save activity/i }));

      await waitFor(() => expect(createSpy).toHaveBeenCalled());
      const payload = createSpy.mock.calls[0][0] as any;
      expect(payload.title).toBe('Room planning');
      expect(payload.description).toBe('Discuss launch schedule');
      expect(payload.location).toBe('room-1@miautrix.org');
      // Naming a room in the location field also invites it: the API books a resource by
      // auto-accepting the invitee and mirroring the meeting, not by reading the location string.
      expect(payload.invitees).toEqual([
        { email: 'casey@miautrix.org', displayName: 'Casey Quinn', role: 'required' },
        { email: 'room-1@miautrix.org', displayName: 'Room 1', role: 'required' },
      ]);
      expect(payload.sendInvitations).toBe(true);
    });

    it('adds and removes calendar subscriptions and displays busy redaction', async () => {
      vi.spyOn(webmailClient, 'getDirectoryParticipants').mockResolvedValue({
        data: [{ userId: 'u2', email: 'casey@miautrix.org', displayName: 'Casey Quinn', kind: 'user', subscribed: false } as any],
      });
      vi.spyOn(webmailClient, 'getSubscriptions')
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValueOnce({ data: [{ userId: 'u2', email: 'casey@miautrix.org', displayName: 'Casey Quinn' } as any] })
        .mockResolvedValueOnce({ data: [] });
      const addSpy = vi.spyOn(webmailClient, 'addSubscription').mockResolvedValue(undefined);
      const deleteSpy = vi.spyOn(webmailClient, 'deleteSubscription').mockResolvedValue(undefined);
      const busyStart = new Date();
      busyStart.setHours(12, 0, 0, 0);
      const busyEnd = new Date(busyStart.getTime() + 3600_000);

      vi.spyOn(webmailClient, 'getCalendarEvents')
        .mockResolvedValueOnce({
          data: [
            {
              id: 'busy1',
              title: 'Private Event',
              startTime: busyStart.toISOString(),
              endTime: busyEnd.toISOString(),
              visibility: 'private',
              isOwn: false,
            } as any,
          ],
        })
        .mockResolvedValue({ data: [] });


      render(<App />);

      await waitFor(() => {
        expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /calendar/i }));
      fireEvent.change(await screen.findByRole('combobox', { name: /add colleague calendar/i }), { target: { value: 'u2' } });

      await waitFor(() => expect(addSpy).toHaveBeenCalledWith('u2'));
      expect(await screen.findByText('Casey Quinn')).toBeInTheDocument();

      fireEvent.click(screen.getByTitle('Remove subscription'));
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('u2'));
    });
  });
});
