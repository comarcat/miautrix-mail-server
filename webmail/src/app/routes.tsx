import React, { useState, useEffect, useRef } from "react";
import type {
  Mailbox,
  MailboxAccount,
  SharedMailboxGroup,
  EmailMessage,
  Contact,
  CalendarEvent,
  SieveFilterRule,
  SendIdentity,
} from "../types";
import { getReplyAllRecipients } from "../components/mail/replyRecipients";
import type { ComposeInitialState } from "../components/ComposerView";
import { LoginView } from "../components/LoginView";
import { ChangePasswordView } from "../components/ChangePasswordView";
import { webmailClient } from "../components/WebmailApiClient";
import { Shell } from "../app/Shell";
import { I18nProvider } from "../i18n";
import { useI18n } from "../i18n";
import { brand } from "../brand";
import { ViewLoadBoundary } from "../components/ViewLoadBoundary";
import { usePwaRuntime } from "../pwa/usePwaRuntime";
import { PwaInstallPrompt } from "../components/pwa/PwaInstallPrompt";
import { PwaNotificationPrompt } from "../components/pwa/PwaNotificationPrompt";
import { dismissedVersionKey, hasNewWebmailVersion } from "../pwa/version";
import { notificationDismissalKey, shouldShowNotificationPrompt } from "../pwa/notifications";
import { SystemNotices } from "../components/SystemNotices";
import { Button } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";
import { Toast } from "../components/ui/Toast";
import { shellIcons } from "../components/ui/icons";
import { useSession } from "./useSession";

const InboxView = React.lazy(() =>
  import("../components/InboxView").then((module) => ({
    default: module.InboxView,
  })),
);
const ComposerView = React.lazy(() =>
  import("../components/ComposerView").then((module) => ({
    default: module.ComposerView,
  })),
);
const ContactsView = React.lazy(() =>
  import("../components/ContactsView").then((module) => ({
    default: module.ContactsView,
  })),
);
const CalendarView = React.lazy(() =>
  import("../components/CalendarView").then((module) => ({
    default: module.CalendarView,
  })),
);
const SieveRulesView = React.lazy(() =>
  import("../components/SieveRulesView").then((module) => ({
    default: module.SieveRulesView,
  })),
);
const ComposerScreenshotMock = import.meta.env.DEV
  ? React.lazy(() =>
      import("../dev/ComposerScreenshotMock").then((module) => ({
        default: module.ComposerScreenshotMock,
      })),
    )
  : null;
const CalendarScreenshotMock = import.meta.env.DEV
  ? React.lazy(() =>
      import("../dev/CalendarScreenshotMock").then((module) => ({
        default: module.CalendarScreenshotMock,
      })),
    )
  : null;
const ContactsScreenshotMock = import.meta.env.DEV
  ? React.lazy(() =>
      import("../dev/ContactsScreenshotMock").then((module) => ({
        default: module.ContactsScreenshotMock,
      })),
    )
  : null;

const folderIconMap: Record<string, string> = {
  inbox: "inbox.png",
  drafts: "drafts.png",
  sent: "sent.png",
  junk: "security.png",
  archive: "archive.png",
  trash: "trash.png",
};

const normalizeMailboxAccount = (mailbox: any): MailboxAccount => {
  const kind = (mailbox.kind ??
    mailbox.Kind ??
    "user") as MailboxAccount["kind"];
  const accessLevel = (mailbox.accessLevel ??
    mailbox.access_level ??
    mailbox.AccessLevel ??
    "write") as MailboxAccount["accessLevel"];

  return {
    id: mailbox.id,
    address: mailbox.address ?? mailbox.email ?? mailbox.name ?? "",
    name: mailbox.name ?? mailbox.address ?? mailbox.email ?? "",
    kind,
    accessLevel: kind === "shared" ? accessLevel : "write",
    quotaBytes: mailbox.quotaBytes ?? mailbox.quota_bytes ?? 0,
    usedBytes: mailbox.usedBytes ?? mailbox.used_bytes ?? 0,
  };
};

const mapFolders = (folders: any[], account: MailboxAccount): Mailbox[] =>
  folders.map((f: any) => ({
    id: f.id,
    name: f.name,
    role: f.role || "custom",
    unreadEmails: f.unread_count ?? f.unreadEmails ?? 0,
    flaggedEmails: f.flagged_count ?? f.flaggedEmails,
    totalEmails: f.total_count ?? f.totalEmails ?? 0,
    icon: folderIconMap[f.role] || "inbox.png",
    parentId: f.parentId ?? f.parent_id ?? null,
    mailboxId: account.id,
    quotaBytes: account.quotaBytes ?? 0,
    usedBytes: account.usedBytes ?? 0,
  }));

const AppContent: React.FC = () => {
  const { t } = useI18n();
  const pwa = usePwaRuntime();
  const { sessionExpired, setSessionExpired, isAuthenticated, setIsAuthenticated, isInitializing, setIsInitializing, currentUserEmail, setCurrentUserEmail, currentUserId, setCurrentUserId, currentUserRoles, setCurrentUserRoles, mustChangePassword, setMustChangePassword } = useSession();
  const [newVersionAvailable, setNewVersionAvailable] = useState(false);
  const [showDeviceNotice, setShowDeviceNotice] = useState(false);
  const [notificationPromptOpen, setNotificationPromptOpen] = useState(false);
  const [mockExpiredDialogOpen, setMockExpiredDialogOpen] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get("screen") === "28");
  const [mockQueuedToastOpen, setMockQueuedToastOpen] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get("screen") === "28");

  const [activeTab, setActiveTab] = useState<
    "inbox" | "compose" | "contacts" | "calendar" | "rules"
  >(() => {
    if (!import.meta.env.DEV) return "inbox";
    const query = new URLSearchParams(window.location.search);
    return query.get("view") === "settings" ? "rules" : query.get("screen") === "26" ? "compose" : "inbox";
  });
  const [searchQuery, setSearchQuery] = useState("");
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void import("../dev/mailScreenInitializer").then(({ subscribeMailScreenSeed }) => {
      if (cancelled) return;
      unsubscribe = subscribeMailScreenSeed((seed) => {
        if (seed.searchQuery !== undefined) setSearchQuery(seed.searchQuery);
      });
    });
    return () => { cancelled = true; unsubscribe?.(); };
  }, []);
  const [messageFilter, setMessageFilter] = useState<"unread" | "flagged" | null>(null);
  const [mobileInboxFilter, setMobileInboxFilter] = useState<"all" | "unread" | "attachments" | "flagged">("all");
  const [mobileMailOverlayOpen, setMobileMailOverlayOpen] = useState(false);
  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [mailboxAccounts, setMailboxAccounts] = useState<MailboxAccount[]>([]);
  const [composerAccounts, setComposerAccounts] = useState<
    Array<{ id: string; mailboxId: string; address: string; name?: string }>
  >([]);
  const [sharedMailboxGroups, setSharedMailboxGroups] = useState<
    SharedMailboxGroup[]
  >([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [rules, setRules] = useState<SieveFilterRule[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [selectedMailboxAccount, setSelectedMailboxAccount] =
    useState<string>("");
  const [activeFolderId, setActiveFolderId] = useState<string>("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [composeInitialState, setComposeInitialState] = useState<ComposeInitialState>(() => {
    const screen26 = import.meta.env.DEV && new URLSearchParams(window.location.search).get("screen") === "26";
    return screen26 ? { mode: "new", to: "comercial@acme.es", subject: "Re: Propuesta comercial Q2", body: "Hola equipo de Acme, adjuntamos la propuesta actualizada para el segundo trimestre.", fromAddress: "ana@empresa.com" } : { mode: "new" };
  });
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canEditCompanyDirectory =
    currentUserRoles.includes("owner") || currentUserRoles.includes("admin");

  useEffect(() => {
    const username = currentUserEmail?.trim();
    document.title = username
      ? `${brand.productName} - ${username}`
      : `${brand.productName} - `;
  }, [currentUserEmail]);

  useEffect(() => {
    if (
      !isAuthenticated ||
      !currentUserId ||
      localStorage.getItem(`miautrix_device_notice_dismissed_${currentUserId}`)
    )
      return;
    void webmailClient
      .getDeviceNotice()
      .then(setShowDeviceNotice)
      .catch(() => setShowDeviceNotice(false));
  }, [isAuthenticated, currentUserId]);

  useEffect(() => {
    if (!isAuthenticated || typeof Notification === "undefined" || Notification.permission !== "default") {
      setNotificationPromptOpen(false);
      return;
    }
    const key = notificationDismissalKey(currentUserId, currentUserEmail);
    setNotificationPromptOpen(shouldShowNotificationPrompt(Notification.permission, localStorage.getItem(key)));
  }, [isAuthenticated, currentUserId, currentUserEmail]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const checkVersion = async () => {
      try {
        const bundleId = import.meta.env.VITE_BUILD_ID ?? "dev";
        const response = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: "no-store" });
        if (!response.ok) return;
        const deployed = await response.json() as { build_id?: string };
        setNewVersionAvailable(hasNewWebmailVersion(bundleId, deployed.build_id ?? "", localStorage.getItem(dismissedVersionKey(bundleId))));
      } catch {
        // Version checks are advisory and should not interrupt webmail use.
      }
    };
    void checkVersion();
    const interval = window.setInterval(checkVersion, 10 * 60 * 1000);
    window.addEventListener("focus", checkVersion);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", checkVersion);
    };
  }, [isAuthenticated]);

  const loadAppData = async (userEmail: string = currentUserEmail) => {
    setIsLoadingData(true);
    try {
      // 1. Get user's mailbox account(s)
      const mbRes = await webmailClient.getMailboxes();
      if (mbRes.data.length === 0) {
        setIsLoadingData(false);
        return;
      }
      const accounts = mbRes.data.map((m: any) => normalizeMailboxAccount(m));
      const primaryMailbox =
        accounts.find(
          (m) => m.address.toLowerCase() === userEmail.toLowerCase(),
        ) ?? accounts[0];
      const sharedAccounts = accounts.filter(
        (m) => m.id !== primaryMailbox.id && m.kind === "shared",
      );
      setMailboxAccounts(accounts);
      const identitySets = await Promise.all(
        accounts.map(async (account) => {
          try {
            const response = await webmailClient.getSendIdentities(account.id);
            return { account, identities: response.data };
          } catch {
            const canFallback =
              account.kind !== "shared" || account.accessLevel === "write";
            return {
              account,
              identities: canFallback
                ? [
                    {
                      address: account.address,
                      kind: "mailbox" as const,
                      display_name: account.name,
                    },
                  ]
                : [],
            };
          }
        }),
      );
      const identities = identitySets.flatMap(
        ({ account, identities: mailboxIdentities }) =>
          mailboxIdentities.map((identity: SendIdentity) => ({
            id:
              identity.kind === "mailbox"
                ? account.id
                : `${account.id}:${identity.address.toLowerCase()}`,
            mailboxId: account.id,
            address: identity.address,
            name: identity.display_name || identity.address,
          })),
      );
      setComposerAccounts(identities);
      setSelectedMailboxAccount(primaryMailbox.id);

      // 2. Fetch Folders and other resources
      const [folderRes, sharedFolderResults, ctRes, evRes, ruleRes] =
        await Promise.all([
          webmailClient.getFolders(primaryMailbox.id),
          Promise.all(
            sharedAccounts.map((account) =>
              webmailClient.getFolders(account.id).catch(() => ({ data: [] })),
            ),
          ),
          webmailClient.getContacts().catch((err) => {
            console.error("Contacts failed:", err);
            return { data: [] };
          }),
          webmailClient.getCalendarEvents().catch(() => ({ data: [] })),
          webmailClient
            .getSieveRules(primaryMailbox.id)
            .catch(() => ({ data: [] })),
        ]);

      const folders = mapFolders(folderRes.data, primaryMailbox);
      const sharedGroups = sharedAccounts.map((account, index) => ({
        account,
        folders: mapFolders(sharedFolderResults[index]?.data ?? [], account),
      }));

      setMailboxes(folders);
      setSharedMailboxGroups(sharedGroups);

      const allContacts = ctRes.data.filter(
        (c: Contact) => c.book === "personal" || c.book === "directory",
      );
      setContacts(allContacts);

      setEvents(evRes.data);
      setRules(ruleRes.data);

      // 3. Fetch messages from Inbox folder
      const inboxFolder = folders.find((f) => f.role === "inbox") || folders[0];
      if (inboxFolder) {
        setActiveFolderId(inboxFolder.id);
        const msgRes = await webmailClient
          .getMessages(primaryMailbox.id, inboxFolder.id)
          .catch(() => ({ data: [] }));
        setMessages(msgRes.data);
      }
    } catch (err) {
      console.error("Failed to load app data", err);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      const isE2Screenshot =
        import.meta.env.DEV &&
        new URLSearchParams(window.location.search).get("mock") === "e2";
      if (isE2Screenshot) {
        const { installE2ScreenshotMock } = await import(
          "../dev/e2ScreenshotMock"
        );
        if (!installE2ScreenshotMock()) return;
        const screenshotEmail = "alex@miautrix.example";
        setCurrentUserEmail(screenshotEmail);
        setCurrentUserId("e2-screenshot-user");
        setCurrentUserRoles(["user"]);
        setIsAuthenticated(true);
        await loadAppData(screenshotEmail);
        setIsInitializing(false);
        return;
      }
      const token = webmailClient.getToken();
      if (!token) {
        setIsAuthenticated(false);
        setMustChangePassword(false);
        setCurrentUserRoles([]);
        setIsInitializing(false);
        return;
      }

      try {
        const res = await webmailClient.me();
        const userEmail = res.data.email || "";
        setCurrentUserEmail(userEmail);
        setCurrentUserId(res.data.id ?? "");
        webmailClient.setTenantId(
          res.data.tenant_id ?? res.data.tenantId ?? null,
        );
        webmailClient.setUserId(res.data.id ?? null);

        const flag = !!(
          res.data.must_change_password ?? res.data.mustChangePassword
        );
        setMustChangePassword(flag);
        setCurrentUserRoles(
          (res.data.roles ?? []).map((role: string) => role.toLowerCase()),
        );

        setIsAuthenticated(true);
        await loadAppData(userEmail);
      } catch (err) {
        console.error("Failed to initialize app", err);
        webmailClient.logout();
        setIsAuthenticated(false);
        setMustChangePassword(false);
        setCurrentUserRoles([]);
      } finally {
        setIsInitializing(false);
      }
    };

    initAuth();

    const handleAuthExpired = () => {
      setSessionExpired(true);
      setIsAuthenticated(false);
      setMustChangePassword(false);
    };

    window.addEventListener("miautrix:auth:expired", handleAuthExpired);
    return () => {
      window.removeEventListener("miautrix:auth:expired", handleAuthExpired);
    };
  }, [setSessionExpired, setIsAuthenticated, setIsInitializing, setCurrentUserId, setMustChangePassword, setCurrentUserRoles, setCurrentUserEmail]);

  const handleSignOut = () => {
    webmailClient.logout().then(() => {
      setIsAuthenticated(false);
      setMustChangePassword(false);
    });
  };

  const refreshMessagesForFolder = async (
    folderId: string,
    opts: {
      retryOnEmpty?: boolean;
      retries?: number;
      retryDelayMs?: number;
      mailboxId?: string;
    } = {},
  ) => {
    const mailboxId = opts.mailboxId ?? selectedMailboxAccount;
    if (!mailboxId) return [];

    const retries = opts.retries ?? 0;
    const retryDelayMs = opts.retryDelayMs ?? 250;

    let attempt = 0;
    while (true) {
      try {
        const msgRes = await webmailClient.getMessages(mailboxId, folderId);
        const data = msgRes.data;

        if (opts.retryOnEmpty && data.length === 0 && attempt < retries) {
          attempt++;
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }

        setMessages(data);
        return data;
      } catch (err) {
        if (attempt < retries) {
          attempt++;
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }
        // Keep current UI on transient failures.
        console.error("Failed to refresh messages", { folderId, err });
        return [];
      }
    }
  };

  const handleFolderChange = async (mailboxId: string, folderId: string) => {
    setSelectedMailboxAccount(mailboxId);
    setActiveFolderId(folderId);
    await refreshMessagesForFolder(folderId, { mailboxId });
  };

  const getMailboxAccount = (mailboxId: string) =>
    mailboxAccounts.find((account) => account.id === mailboxId);
  const canWriteMailbox = (mailboxId: string) => {
    const account = getMailboxAccount(mailboxId);
    return (
      !account || account.kind !== "shared" || account.accessLevel === "write"
    );
  };

  const writableComposeMailboxId = () => {
    if (selectedMailboxAccount && canWriteMailbox(selectedMailboxAccount))
      return selectedMailboxAccount;
    return (
      mailboxAccounts.find((account) => account.kind !== "shared")?.id ??
      mailboxAccounts[0]?.id ??
      ""
    );
  };

  const escapeComposeHtml = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/\n/g, "<br/>");
  const quoteMessage = (message: EmailMessage) =>
    `\n\nOn ${message.receivedAt}, ${message.from.email} wrote:\n${(
      message.bodyText ||
      message.snippet ||
      ""
    )
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n")}`;
  const quoteMessageHtml = (message: EmailMessage) => {
    const bodyHtml =
      message.bodyHtml?.trim() ||
      escapeComposeHtml(message.bodyText || message.snippet || "");
    return (
      `<div data-miautrix-quote-separator="true"><br></div><blockquote ` +
      `style="border-left:3px solid #cbd5e1;margin:0;padding-left:12px;color:#64748b">` +
      `<div>On ${escapeComposeHtml(message.receivedAt)}, ` +
      `${escapeComposeHtml(message.from.email)} wrote:</div>${bodyHtml}</blockquote>`
    );
  };

  const handleNewMessage = () => {
    setComposeInitialState({ mode: "new" });
    setActiveTab("compose");
  };

  const handleReplyMessage = (message: EmailMessage) => {
    const headerIdentities = [
      ...(message.rawHeaders?.matchAll(
        /^(?:X-Original-To|Delivered-To):\s*(.+)$/gim,
      ) ?? []),
    ].map((match) => match[1].trim());
    const recipientIdentities = [
      ...headerIdentities,
      ...message.to.map((recipient) => recipient.email),
      ...(message.cc ?? []).map((recipient) => recipient.email),
    ];
    const replyFrom = recipientIdentities.find((recipient) =>
      composerAccounts.some(
        (identity) =>
          identity.address.toLowerCase() === recipient.toLowerCase(),
      ),
    );
    setComposeInitialState({
      mode: "reply",
      fromAddress: replyFrom,
      to: message.from.email,
      cc: message.cc?.map((recipient) => recipient.email).join(", "),
      subject: /^re:/i.test(message.subject)
        ? message.subject
        : `Re: ${message.subject}`,
      body: quoteMessage(message),
      bodyHtml: `<div><br></div>${quoteMessageHtml(message)}`,
    });
    setActiveTab("compose");
  };

  const handleReplyAllMessage = (message: EmailMessage) => {
    const ownAddresses = composerAccounts.map((identity) => identity.address);
    const recipients = getReplyAllRecipients(message, ownAddresses);
    const replyFrom = ownAddresses.find((address) =>
      [
        ...message.to.map((recipient) => recipient.email),
        ...(message.cc ?? []).map((recipient) => recipient.email),
      ].some((recipient) => recipient.toLowerCase() === address.toLowerCase()),
    );
    setComposeInitialState({
      mode: "reply",
      fromAddress: replyFrom,
      to: recipients.to.join(", "),
      cc: recipients.cc.join(", "),
      subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`,
      body: quoteMessage(message),
      bodyHtml: `<div><br></div>${quoteMessageHtml(message)}`,
    });
    setActiveTab("compose");
  };

  const handleForwardMessage = (message: EmailMessage) => {
    setComposeInitialState({
      mode: "forward",
      to: "",
      subject: /^fwd?:/i.test(message.subject)
        ? message.subject
        : `Fwd: ${message.subject}`,
      body: `\n\n---------- Forwarded message ----------\nFrom: ${message.from.email}\nTo: ${message.to.map((t) => t.email).join(", ")}\nDate: ${message.receivedAt}\nSubject: ${message.subject}${quoteMessage(message)}`,
      bodyHtml:
        `<div><br></div><div data-miautrix-quote-separator="true"><br></div>` +
        `<blockquote style="border-left:3px solid #cbd5e1;margin:0;padding-left:12px;color:#64748b">` +
        `<div>---------- Forwarded message ----------</div>` +
        `<div>From: ${escapeComposeHtml(message.from.email)}</div>` +
        `<div>To: ${escapeComposeHtml(message.to.map((to) => to.email).join(", "))}</div>` +
        `<div>Date: ${escapeComposeHtml(message.receivedAt)}</div>` +
        `<div>Subject: ${escapeComposeHtml(message.subject)}</div><br/>` +
        `${message.bodyHtml?.trim() || escapeComposeHtml(message.bodyText || message.snippet || "")}</blockquote>`,
    });
    setActiveTab("compose");
  };

  const handleEditDraft = (message: EmailMessage) => {
    setComposeInitialState({
      mode: "draft",
      draftId: message.id,
      mailboxId: message.mailboxId,
      to: message.to.map((t) => t.email).join(", "),
      cc: message.cc?.map((recipient) => recipient.email).join(", "),
      subject: message.subject,
      body: message.bodyText ?? "",
      bodyHtml: message.bodyHtml || undefined,
      attachments: message.attachments,
    });
    setActiveTab("compose");
  };

  const handleMarkRead = async (messageId: string, isRead: boolean) => {
    if (!selectedMailboxAccount || !canWriteMailbox(selectedMailboxAccount))
      return;
    await webmailClient.markRead(selectedMailboxAccount, messageId, isRead);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, isUnread: !isRead } : m)),
    );

    // Keep sidebar unread counters in sync.
    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const handleMoveMessage = async (
    messageId: string,
    targetFolderId: string,
    targetMailboxId?: string,
  ) => {
    if (!selectedMailboxAccount || !canWriteMailbox(selectedMailboxAccount))
      return;

    if (targetMailboxId && targetMailboxId !== selectedMailboxAccount) {
      if (!canWriteMailbox(targetMailboxId)) return;
      await webmailClient.moveMessageToMailbox(
        selectedMailboxAccount,
        messageId,
        targetMailboxId,
        targetFolderId,
      );
      await refreshMessagesForFolder(activeFolderId, {
        mailboxId: selectedMailboxAccount,
      });
      await Promise.all([
        refreshFoldersForMailbox(selectedMailboxAccount),
        refreshFoldersForMailbox(targetMailboxId),
      ]);
      return;
    }

    const sourceFolderId = activeFolderId;
    await webmailClient.moveMessage(
      selectedMailboxAccount,
      messageId,
      targetFolderId,
    );

    // Move UX: avoid the “UI disappears” moment by loading destination messages
    // first, then switching the active folder.
    if (targetFolderId !== sourceFolderId) {
      // Refresh destination first so the UI doesn't go empty.
      await refreshMessagesForFolder(targetFolderId, {
        retryOnEmpty: true,
        retries: 6,
        retryDelayMs: 200,
      });
      setActiveFolderId(targetFolderId);

      await refreshFoldersForMailbox(selectedMailboxAccount);
      return;
    }

    await refreshMessagesForFolder(sourceFolderId, {
      retryOnEmpty: true,
      retries: 3,
      retryDelayMs: 150,
    });

    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const handleMarkReadMany = async (messageIds: string[], isRead: boolean) => {
    if (
      !selectedMailboxAccount ||
      !canWriteMailbox(selectedMailboxAccount) ||
      messageIds.length === 0
    )
      return;

    await Promise.all(
      messageIds.map((id) =>
        webmailClient.markRead(selectedMailboxAccount, id, isRead),
      ),
    );

    setMessages((prev) =>
      prev.map((m) =>
        messageIds.includes(m.id) ? { ...m, isUnread: !isRead } : m,
      ),
    );

    // Refresh for consistency (handles server-side ordering / counts / any missed optimistic updates).
    await refreshMessagesForFolder(activeFolderId, {
      retryOnEmpty: false,
      retries: 1,
      retryDelayMs: 100,
    });

    // Keep sidebar unread counters in sync.
    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const handleMoveMessages = async (
    messageIds: string[],
    targetFolderId: string,
  ) => {
    if (
      !selectedMailboxAccount ||
      !canWriteMailbox(selectedMailboxAccount) ||
      messageIds.length === 0
    )
      return;

    const sourceFolderId = activeFolderId;

    await Promise.all(
      messageIds.map((id) =>
        webmailClient.moveMessage(selectedMailboxAccount, id, targetFolderId),
      ),
    );

    if (targetFolderId !== sourceFolderId) {
      await refreshMessagesForFolder(targetFolderId, {
        retryOnEmpty: true,
        retries: 6,
        retryDelayMs: 200,
      });
      setActiveFolderId(targetFolderId);

      await refreshFoldersForMailbox(selectedMailboxAccount);
      return;
    }

    await refreshMessagesForFolder(sourceFolderId, {
      retryOnEmpty: true,
      retries: 3,
      retryDelayMs: 150,
    });

    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const handleDeleteMessages = async (
    messageIds: string[],
    permanent: boolean = false,
  ) => {
    if (
      !selectedMailboxAccount ||
      !canWriteMailbox(selectedMailboxAccount) ||
      messageIds.length === 0
    )
      return;

    await Promise.all(
      messageIds.map((id) =>
        webmailClient.deleteMessage(selectedMailboxAccount, id, permanent),
      ),
    );

    setMessages((prev) =>
      prev.filter((message) => !messageIds.includes(message.id)),
    );

    await refreshMessagesForFolder(activeFolderId, {
      retryOnEmpty: false,
      retries: 1,
      retryDelayMs: 150,
    });

    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const handleFlagMessage = async (messageId: string, color: string | null) => {
    if (!selectedMailboxAccount || !canWriteMailbox(selectedMailboxAccount))
      return;

    await webmailClient.setFlag(selectedMailboxAccount, messageId, color);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, flagColor: color as EmailMessage["flagColor"] }
          : m,
      ),
    );
  };

  const refreshFoldersForMailbox = async (mailboxId: string) => {
    const account = mailboxAccounts.find((a) => a.id === mailboxId);
    if (!account) return [] as Mailbox[];

    const folderRes = await webmailClient
      .getFolders(mailboxId)
      .catch(() => ({ data: [] }));
    const mapped: Mailbox[] = mapFolders(folderRes.data ?? [], account);

    if (account.kind === "shared") {
      setSharedMailboxGroups((prev) =>
        prev.map((g) =>
          g.account.id === mailboxId ? { ...g, folders: mapped } : g,
        ),
      );
    } else {
      setMailboxes(mapped);
    }
    return mapped;
  };

  const handleRefreshMessages = async () => {
    if (!activeFolderId || !selectedMailboxAccount) return;

    await refreshMessagesForFolder(activeFolderId, {
      mailboxId: selectedMailboxAccount,
    });
    await refreshFoldersForMailbox(selectedMailboxAccount);
  };

  const setupAutoRefresh = () => {
    if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
    refreshTimerRef.current = null;

    const intervalStr =
      window.localStorage.getItem("miautrix_webmail_refresh_interval") || "5m";
    if (intervalStr === "off") return;

    const minutes = parseInt(intervalStr.replace("m", ""), 10);
    const safeMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : 5;
    const ms = safeMinutes * 60 * 1000;

    refreshTimerRef.current = setInterval(async () => {
      if (!activeFolderId || !selectedMailboxAccount) return;

      await refreshMessagesForFolder(activeFolderId, {
        mailboxId: selectedMailboxAccount,
      });
      await refreshFoldersForMailbox(selectedMailboxAccount);
    }, ms);
  };

  const setupAutoRefreshRef = React.useRef<() => void>(() => undefined);
  useEffect(() => {
    setupAutoRefreshRef.current = setupAutoRefresh;
  });

  // Rebuild the interval only on its named configuration event; each invocation reads current state.
  useEffect(() => {
    const onIntervalChanged = () => {
      setupAutoRefreshRef.current();
    };

    window.addEventListener(
      "miautrix:webmail:refresh-interval-changed",
      onIntervalChanged,
    );
    setupAutoRefreshRef.current();

    return () => {
      window.removeEventListener(
        "miautrix:webmail:refresh-interval-changed",
        onIntervalChanged,
      );
      if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
      refreshTimerRef.current = null;
    };
    // Keep the interval listener bound to the current mailbox and folder values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFolderId, selectedMailboxAccount]);

  const getPrimaryMailboxId = () =>
    mailboxAccounts.find(
      (account) =>
        account.address.toLowerCase() === currentUserEmail.toLowerCase(),
    )?.id ??
    mailboxAccounts.find((account) => account.kind === "user")?.id ??
    "";
  const handleCreateFolder = async (
    name: string,
    parentId: string | null = null,
  ) => {
    const mailboxId = getPrimaryMailboxId();
    if (!mailboxId) return;
    setFolderError(null);
    try {
      await webmailClient.createFolder(mailboxId, name, parentId);
      await refreshFoldersForMailbox(mailboxId);
    } catch (err: any) {
      setFolderError(err?.message ?? "Folder creation failed.");
      throw err;
    }
  };

  const handleMoveFolder = async (
    folderId: string,
    parentId: string | null,
  ) => {
    const mailboxId = getPrimaryMailboxId();
    if (!mailboxId) return;

    try {
      setFolderError(null);
      await webmailClient.updateFolderParent(mailboxId, folderId, parentId);
      await refreshFoldersForMailbox(mailboxId);
    } catch (err: any) {
      console.error("Folder move failed", { folderId, parentId, err });
      setFolderError(err?.message ?? "Folder move failed.");
      throw err;
    }
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    const mailboxId = getPrimaryMailboxId();
    if (!mailboxId) return;
    setFolderError(null);
    try {
      await webmailClient.renameFolder(mailboxId, folderId, name);
      await refreshFoldersForMailbox(mailboxId);
    } catch (err: any) {
      setFolderError(err?.message ?? "Folder rename failed.");
      throw err;
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    const mailboxId = getPrimaryMailboxId();
    if (!mailboxId) return;

    try {
      setFolderError(null);
      await webmailClient.deleteFolder(mailboxId, folderId);
      const folders = await refreshFoldersForMailbox(mailboxId);

      // If we just deleted the active folder, jump to Inbox.
      if (activeFolderId === folderId) {
        const inbox = folders.find((f) => f.role === "inbox") ?? folders[0];
        if (inbox) {
          setActiveFolderId(inbox.id);
          // Load messages for the new folder.
          void refreshMessagesForFolder(inbox.id, { mailboxId });
        }
      }
    } catch (err: any) {
      console.error("Folder delete failed", { folderId, err });
      setFolderError(err?.message ?? "Folder delete failed.");
    }
  };

  // Keep prop type changes localized: InboxView will only use this via a callback when needed.

  const handleDeleteMessage = async (
    messageId: string,
    permanent: boolean = false,
  ) => {
    if (!selectedMailboxAccount || !canWriteMailbox(selectedMailboxAccount))
      return;
    await webmailClient.deleteMessage(
      selectedMailboxAccount,
      messageId,
      permanent,
    );
    await refreshMessagesForFolder(activeFolderId);
  };

  const getFolderIdByRole = (role: string) => {
    const folders =
      selectedMailboxAccount === mailboxAccounts[0]?.id
        ? mailboxes
        : (sharedMailboxGroups.find(
            (group) => group.account.id === selectedMailboxAccount,
          )?.folders ?? []);
    return folders.find((f) => f.role === role)?.id;
  };

  const handleArchiveSelected = async (messageId: string) => {
    const archiveId = getFolderIdByRole("archive");
    if (!archiveId) return;
    await handleMoveMessage(messageId, archiveId);
  };

  const handleJunkSelected = async (messageId: string) => {
    const junkId = getFolderIdByRole("junk");
    if (!junkId) return;
    await handleMoveMessage(messageId, junkId);
  };

  const handleSendEmail = async (msgData: {
    mailboxId: string;
    from: string;
    to: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    bodyHtml?: string;
  }) => {
    if (!canWriteMailbox(msgData.mailboxId)) return;

    await webmailClient.sendMessage(msgData.mailboxId, {
      from: msgData.from,
      to: msgData.to,
      cc: msgData.cc,
      bcc: msgData.bcc,
      subject: msgData.subject || "(No Subject)",
      body: msgData.body,
      bodyHtml: msgData.bodyHtml,
    });

    setSelectedMailboxAccount(msgData.mailboxId);
    const sentFolder = [
      ...mailboxes,
      ...sharedMailboxGroups.flatMap((group) => group.folders),
    ].find(
      (folder) =>
        folder.mailboxId === msgData.mailboxId && folder.role === "sent",
    );
    if (sentFolder) {
      setActiveFolderId(sentFolder.id);
      await refreshMessagesForFolder(sentFolder.id, {
        mailboxId: msgData.mailboxId,
        retryOnEmpty: false,
        retries: 1,
      });
    }
    setActiveTab("inbox");
  };

  if (isInitializing || isLoadingData) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "var(--surface-canvas)",
          color: "var(--deep-navy)",
        }}
      >
        {isInitializing ? t("nav.loadingWebmail") : t("nav.loadingData")}
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <SystemNotices offline={!pwa.isOnline} />
        {pwa.showInstallPrompt && (
          <PwaInstallPrompt
            installPrompt={pwa.installPrompt}
            ios={pwa.ios}
            onInstall={() => void pwa.promptInstall()}
            onDismiss={pwa.dismissInstall}
          />
        )}
        <LoginView
          sessionExpired={sessionExpired}
          onLoginSuccess={async (user) => {
            setSessionExpired(false);
            const userEmail = user.email || "";
            setCurrentUserEmail(userEmail);
            setCurrentUserId(user.id ?? "");
            webmailClient.setTenantId(user.tenant_id ?? user.tenantId ?? null);
            webmailClient.setUserId(user.id ?? null);

            const flag = !!(user.must_change_password ?? user.mustChangePassword);
            setMustChangePassword(flag);
            setCurrentUserRoles(
              (user.roles ?? []).map((role: string) => role.toLowerCase()),
            );

            setIsAuthenticated(true);
            await loadAppData(userEmail);
          }}
        />
      </>
    );
  }

  if (mustChangePassword) {
    return (
      <ChangePasswordView
        onChanged={async () => {
          const res = await webmailClient.me();
          setCurrentUserEmail(res.data.email || currentUserEmail);
          setCurrentUserId(res.data.id ?? "");
          const flag = !!(
            res.data.must_change_password ?? res.data.mustChangePassword
          );
          setMustChangePassword(flag);
          setCurrentUserRoles(
            (res.data.roles ?? []).map((role: string) => role.toLowerCase()),
          );
        }}
      />
    );
  }

  const activeFolder = mailboxes.find((folder) => folder.id === activeFolderId);
  const folderTitleKey = activeFolder ? ({
    inbox: "settings.folderInbox", drafts: "settings.folderDrafts", sent: "settings.folderSent",
    archive: "settings.folderArchive", junk: "settings.folderSpam", trash: "settings.folderTrash",
  } as const)[activeFolder.role as "inbox" | "drafts" | "sent" | "archive" | "junk" | "trash"] : undefined;
  const selectedSharedMailbox = sharedMailboxGroups.find((group) => group.account.id === selectedMailboxAccount);
  const virtualInbox = selectedSharedMailbox?.folders.find((folder) => folder.role === "inbox")
    ?? mailboxes.find((folder) => folder.role === "inbox");

  return (
    <Shell
      activeTab={activeTab}
      onNavigate={setActiveTab}
      onCompose={handleNewMessage}
      email={currentUserEmail}
      onSignOut={handleSignOut}
      folders={{
        mailboxes,
        sharedMailboxGroups,
        currentMailboxId: selectedMailboxAccount,
        currentFolderId: activeFolderId,
        canWriteCurrentMailbox: canWriteMailbox(selectedMailboxAccount),
        canManagePersonalFolders: Boolean(mailboxAccounts.find((account) => account.kind === "user")),
        folderError,
        quotaUsedBytes: mailboxes[0]?.usedBytes ?? 0,
        quotaBytes: mailboxes[0]?.quotaBytes ?? 0,
        onSelectFolder: handleFolderChange,
        onMoveMessage: handleMoveMessage,
        onMoveFolder: handleMoveFolder,
        onCreateFolder: handleCreateFolder,
        onRenameFolder: handleRenameFolder,
        onDeleteFolderWithConfirm: handleDeleteFolder,
      }}
      folderTitle={folderTitleKey ? t(folderTitleKey) : t("nav.mail")}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      messageFilter={messageFilter}
      onMessageFilterChange={(filter) => { setMessageFilter(filter); setActiveTab("inbox"); }}
      unreadCount={mailboxes.find((folder) => folder.id === activeFolderId)?.unreadEmails ?? 0}
      unreadVirtualCount={virtualInbox?.unreadEmails ?? 0}
      flaggedVirtualCount={virtualInbox?.flaggedEmails ?? messages.filter((message) => Boolean(message.flagColor)).length}
      pwa={{ show: pwa.showInstallPrompt, prompt: pwa.installPrompt, ios: pwa.ios, standalone: pwa.standalone, isOnline: pwa.isOnline, install: () => void pwa.promptInstall(), dismiss: pwa.dismissInstall }}
      mobileMailOverlayOpen={mobileMailOverlayOpen}
      mobileInboxFilter={mobileInboxFilter}
      onMobileInboxFilterChange={setMobileInboxFilter}
    >
      {notificationPromptOpen && <PwaNotificationPrompt onDismiss={() => { localStorage.setItem(notificationDismissalKey(currentUserId, currentUserEmail), "1"); setNotificationPromptOpen(false); }} onEnable={() => { void Notification.requestPermission().finally(() => { localStorage.setItem(notificationDismissalKey(currentUserId, currentUserEmail), "1"); setNotificationPromptOpen(false); }); }} />}
      {(newVersionAvailable || pwa.updateWaiting || !pwa.isOnline) && <SystemNotices offline={!pwa.isOnline} updateAvailable={newVersionAvailable || pwa.updateWaiting} onDismissUpdate={() => { const id = import.meta.env.VITE_BUILD_ID ?? "dev"; localStorage.setItem(dismissedVersionKey(id), id); setNewVersionAvailable(false); }} onReload={pwa.updateWaiting ? pwa.activateWaitingWorker : () => window.location.reload()} />}
      {showDeviceNotice && (
        <div className="sanitization-banner" role="status">
          <span>Conecta tus dispositivos</span>
          <button type="button" onClick={() => setActiveTab("rules")}>
            Settings → Devices
          </button>
          <button
            type="button"
            aria-label={t("nav.dismissDeviceNotice")}
            onClick={() => {
              localStorage.setItem(
                `miautrix_device_notice_dismissed_${currentUserId}`,
                "1",
              );
              setShowDeviceNotice(false);
            }}
          >
            {t("nav.dismiss")}
          </button>
        </div>
      )}
      <ViewLoadBoundary online={pwa.isOnline}>
        <React.Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[40vh] items-center justify-center bg-light-surface font-body text-body-md text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"
            >
              {t("nav.loadingData")}
            </div>
          }
        >
      {/* Main View Display */}
      {activeTab === "inbox" && (
        <InboxView
          onMobileChromeVisibilityChange={setMobileMailOverlayOpen}
          mobileInboxFilter={mobileInboxFilter}
          onMobileInboxFilterChange={setMobileInboxFilter}
          mailboxes={mailboxes}
          sharedMailboxGroups={sharedMailboxGroups}
          messages={messages}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          messageFilter={messageFilter}
          onMessageFilterChange={setMessageFilter}
          hideFoldersSidebar
          currentFolderId={activeFolderId}
          currentMailboxId={selectedMailboxAccount}
          onFolderChange={handleFolderChange}
          onComposeClick={handleNewMessage}
          onOpenRulesClick={() => setActiveTab("rules")}
          onRefreshMessages={handleRefreshMessages}
          onReplyMessage={handleReplyMessage}
          onReplyAllMessage={handleReplyAllMessage}
          onForwardMessage={handleForwardMessage}
          onEditDraft={handleEditDraft}
          onMarkRead={handleMarkRead}
          onDeleteMessage={handleDeleteMessage}
          onArchiveSelected={handleArchiveSelected}
          onJunkSelected={handleJunkSelected}
          onMoveMessage={handleMoveMessage}
          onCreateFolder={handleCreateFolder}
          onMoveFolder={handleMoveFolder}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          folderError={folderError}
          canManagePersonalFolders={Boolean(
            mailboxAccounts.find((account) => account.kind === "user"),
          )}
          canWriteCurrentMailbox={canWriteMailbox(selectedMailboxAccount)}
          quotaUsedBytes={mailboxes[0]?.usedBytes ?? 0}
          quotaBytes={mailboxes[0]?.quotaBytes ?? 0}
          onMarkReadMany={handleMarkReadMany}
          onMoveMessages={handleMoveMessages}
          onDeleteMessages={handleDeleteMessages}
          onFlagMessage={handleFlagMessage}
        />
      )}
      {activeTab === "compose" && (
        <ComposerView
          accounts={composerAccounts}
          defaultAccountId={writableComposeMailboxId()}
          initialState={composeInitialState}
          contacts={contacts}
          onDiscardClick={() => setActiveTab("inbox")}
          onSendClick={handleSendEmail}
          onSent={handleRefreshMessages}
        />
      )}
      {mockExpiredDialogOpen && <Dialog open title={t("pwa.sessionExpiredTitle")} ariaLabel={t("pwa.sessionExpiredTitle")} hideHeader onClose={() => setMockExpiredDialogOpen(false)} className="!w-[448px] !max-w-[calc(100vw-2rem)] !p-0">
        <div className="flex items-start gap-gutter-md p-gutter-xl"><div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-light-error-container text-light-on-error-container"><shellIcons.security size={20} aria-hidden="true" /></div><div className="flex flex-col gap-gutter-xs"><h2 className="font-headline text-title-lg text-light-primary">{t("pwa.sessionExpiredTitle")}</h2><p className="font-body text-body-md text-light-on-surface-variant">{t("pwa.sessionExpiredMessage")}</p></div></div>
        <div className="flex justify-end px-gutter-xl pb-gutter-xl"><Button onClick={() => { setMockExpiredDialogOpen(false); setIsAuthenticated(false); }}>{t("login.submit")}</Button></div>
      </Dialog>}
      {mockQueuedToastOpen && <Toast className="fixed bottom-6 right-6 z-[110] flex items-center gap-gutter-lg !rounded-md !bg-light-inverse-surface !px-gutter-lg !py-gutter-md !text-light-inverse-on-surface shadow-xl dark:!bg-dark-inverse-surface dark:!text-dark-inverse-on-surface"><span>{t("notices.queuedMessage")}</span><Button variant="ghost" className="text-dark-secondary" onClick={() => setMockQueuedToastOpen(false)}>{t("notices.undo")}</Button></Toast>}
      {activeTab === "contacts" && (
        <ContactsView
          contacts={contacts.map((contact) =>
            contact.book === "directory"
              ? { ...contact, canEdit: canEditCompanyDirectory }
              : contact,
          )}
          onContactsChanged={(nextContacts) => setContacts(nextContacts)}
          onEmailContact={(email) => {
            setComposeInitialState({ mode: "new", to: email });
            setActiveTab("compose");
          }}
        />
      )}
      {activeTab === "calendar" && (
        <CalendarView
          events={events}
          onEventsChanged={(nextEvents) => setEvents(nextEvents)}
          currentUserEmail={currentUserEmail}
          currentUserId={currentUserId}
          currentUserRoles={currentUserRoles}
          contacts={contacts}
          mailboxAccounts={mailboxAccounts}
        />
      )}
      {activeTab === "rules" && (
        <>
          <section aria-label={t("settings.installApp")} className="mx-auto mb-gutter-md flex w-full max-w-4xl items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
            <div><h2 className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">{t("settings.installApp")}</h2><p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{pwa.standalone ? t("pwa.installedStatus") : t("settings.installAppHelp")}</p></div>
            {!pwa.standalone && <PwaInstallPrompt installPrompt={pwa.installPrompt} ios={pwa.ios} showInstructions onInstall={() => void pwa.promptInstall()} onDismiss={() => undefined} />}
          </section>
          <SieveRulesView
            initialRules={rules}
            mailboxId={selectedMailboxAccount}
            currentUserEmail={currentUserEmail}
            onRulesChanged={(nextRules) => setRules(nextRules)}
            pwa={pwa}
          />
        </>
      )}
        </React.Suspense>
      </ViewLoadBoundary>
    </Shell>
  );
};

export const App: React.FC = () => (
  <I18nProvider>
    <React.Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-screen items-center justify-center bg-light-surface font-body text-body-md text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"
        >
          Loading webmail…
        </div>
      }
    >
      {import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has("e5-preview") &&
      ContactsScreenshotMock ? (
        <ContactsScreenshotMock />
      ) : import.meta.env.DEV &&
        new URLSearchParams(window.location.search).has("mockComposer") &&
        ComposerScreenshotMock ? (
        <ComposerScreenshotMock />
      ) : import.meta.env.DEV &&
        new URLSearchParams(window.location.search).has("e4-preview") &&
        CalendarScreenshotMock ? (
        <CalendarScreenshotMock />
      ) : (
        <AppContent />
      )}
    </React.Suspense>
  </I18nProvider>
);
export default App;
