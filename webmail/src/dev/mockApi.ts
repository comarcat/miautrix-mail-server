import type { EmailMessage } from "../types";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const messageDto = (message: EmailMessage) => ({
  id: message.id,
  mailbox_id: message.mailboxId,
  folder_id: message.folderId,
  sender: message.from.email,
  sender_name: message.from.name,
  recipient: message.to[0]?.email ?? "elena.vargas@miautrix.com",
  cc_recipients: message.cc?.map((person) => person.email).join(",") ?? "",
  bcc_recipients: "",
  subject: message.subject,
  preview: message.snippet,
  body_html: message.bodyHtml,
  body_text: message.bodyText,
  raw_headers: message.rawHeaders,
  date: message.receivedAt,
  is_read: !message.isUnread,
  flag_color: message.flagColor ?? null,
  attachments: message.attachments.map((attachment) => ({
    id: attachment.id,
    file_name: attachment.name,
    size_bytes: attachment.size,
    content_type: attachment.contentType,
    download_url: attachment.blobId,
  })),
});

function messageFromRequest(url: URL, messages: EmailMessage[]) {
  const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "");
  return messages.find((message) => message.id === id);
}

function attachmentResponse(id: string) {
  const isPdf = id.includes("pdf");
  const isCalendarInvite = id.includes("ics");
  const content = "BT /F1 14 Tf 36 150 Td (Miautrix sample invoice) Tj ET\n";
  const objects = [
    "1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n",
    "2 0 obj\n<</Type/Pages/Kids [3 0 R]/Count 1>>\nendobj\n",
    "3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox [0 0 320 200]/Resources <</Font <</F1 4 0 R>>>>/Contents 5 0 R>>\nendobj\n",
    "4 0 obj\n<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>\nendobj\n",
    `5 0 obj\n<</Length ${new TextEncoder().encode(content).length}>>\nstream\n${content}endstream\nendobj\n`,
  ];
  let pdf = "%PDF-1.4\n% Miautrix demo\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += object;
  }
  const crossReferenceOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("");
  pdf += `trailer\n<</Size ${offsets.length}/Root 1 0 R>>\nstartxref\n${crossReferenceOffset}\n%%EOF`;
  const calendarInvite =
    "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Miautrix//Webmail//ES\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:review-trimestral-2027@miautrix.com\r\nDTSTAMP:20270112T120000Z\r\nDTSTART:20270115T103000Z\r\nDTEND:20270115T113000Z\r\nSUMMARY:Revisión trimestral del equipo\r\nORGANIZER:mailto:elena.vargas@miautrix.com\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  const pngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ioAAAAASUVORK5CYII=";
  const bytes = isPdf
    ? new TextEncoder().encode(pdf)
    : isCalendarInvite
      ? new TextEncoder().encode(calendarInvite)
      : Uint8Array.from(atob(pngBase64), (char) => char.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      "Content-Type": isPdf
        ? "application/pdf"
        : isCalendarInvite
          ? "text/calendar; method=REQUEST"
          : "image/png",
      "Content-Disposition": `inline; filename="${id}.${isPdf ? "pdf" : isCalendarInvite ? "ics" : "png"}"`,
    },
  });
}

export async function installMockApi() {
  const query = new URLSearchParams(window.location.search);
  if (!import.meta.env.DEV || query.get("mock") !== "1") return;

  const {
    mockAccounts,
    mockAttachmentNames,
    mockCalendarDirectory,
    mockContacts,
    mockDevices,
    mockEvents,
    mockFolders,
    mockMfa,
    mockMessages,
    referenceClock,
    mockRules,
    mockScripts,
    mockSignatures,
    mockUser,
  } = await import("./fixtures");
  const screenId = query.get("screen") ?? "01";
  const { settingsScreenFixtures } = await import("./fixtures/settingsScreens");
  const settingsFixture = settingsScreenFixtures[screenId as keyof typeof settingsScreenFixtures];
  const screenUser = screenId === "26" ? { ...mockUser, email: "ana@empresa.com", name: "Ana Pérez" } : mockUser;
  const screenMailboxes = screenId === "26" ? [{ id: "mb-ana", address: "ana@empresa.com", name: "Ana Pérez", kind: "user", access_level: "write", accessLevel: "write", quota_bytes: 10_737_418_240, used_bytes: 3_200_000_000 }] : mockAccounts;
  const screenDevices = screenId === "11" ? [mockDevices[0]] : mockDevices;
  const screenSignatures = screenId === "26" ? mockSignatures.map((signature) => ({ ...signature, name: "Corporativa" })) : mockSignatures;
  const mfaSetupPreview = new URLSearchParams(window.location.search).get("mfa") === "setup";

  localStorage.setItem("miautrix_webmail_token", "e1-mock-session-token");
  localStorage.setItem(
    "miautrix_webmail_refresh_token",
    "e1-mock-refresh-token",
  );
  localStorage.setItem("miautrix_webmail_tenant_id", screenUser.tenantId);
  localStorage.setItem("miautrix_webmail_user_id", screenUser.id);
  localStorage.setItem("miautrix_webmail_refresh_interval", "5m");
  if (screenId === "20") window.location.hash = "#settings-signatures";
  else if (screenId === "25") window.location.hash = "#settings-folders";
  if (settingsFixture) window.history.replaceState({ ...window.history.state, settingsFixture }, "");
  const { webmailClient } = await import("../components/WebmailApiClient");
  webmailClient.setToken("e1-mock-session-token");
  webmailClient.setTenantId(screenUser.tenantId);
  webmailClient.setUserId(screenUser.id);

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = new URL(
      typeof input === "string" || input instanceof URL
        ? input.toString()
        : input.url,
      window.location.origin,
    );
    if (!requestUrl.pathname.startsWith("/api/v1/"))
      return originalFetch(input, init);

    const path = requestUrl.pathname.replace(/^\/api\/v1/, "");
    const method = (init?.method ?? "GET").toUpperCase();

    if (path === "/auth/me") return json({ data: screenUser });
    if (path === "/auth/logout") return json({ data: true });
    if (path === "/auth/mfa/status") return json({ data: mfaSetupPreview ? { enabled: false, enabledAt: null, recoveryCodesRemaining: 0 } : mockMfa });
    if (path.startsWith("/auth/mfa/"))
      return json({
        data: {
          secret: "JBSWY3DPEHPK3PXP",
          otauthUri: "otpauth://totp/Miautrix:Elena?secret=JBSWY3DPEHPK3PXP",
          recoveryCodes: ["MAUI-TRIX-2027"],
        },
      });
    if (path === "/system/version")
      return json({
        data: {
          version: "2.7.0-dev",
          release_id: "e1-mock",
          git_sha: "dev",
          built_at_utc: referenceClock.toISOString(),
        },
      });
    if (path === "/mailboxes") return json({ data: ["27", "28"].includes(screenId) ? mockAccounts.slice(0, 1) : screenMailboxes });

    const folderMatch = path.match(/^\/mailboxes\/([^/]+)\/folders$/);
    if (folderMatch)
      return json({
        data: screenId === "25" ? settingsScreenFixtures["25"].folders.map((folder) => ({ ...folder, parentId: folder.parent_id, unreadEmails: folder.unread_count, totalEmails: folder.total_count, icon: folder.role })) : ["27", "28"].includes(screenId) ? (mockFolders[decodeURIComponent(folderMatch[1])] ?? []).filter((folder) => ["inbox", "drafts", "sent"].includes(folder.role)) : mockFolders[decodeURIComponent(folderMatch[1])] ?? [],
      });

    const identitiesMatch = path.match(
      /^\/mailboxes\/([^/]+)\/send-identities$/,
    );
    if (identitiesMatch) {
      const account = screenMailboxes.find(
        (item) => item.id === decodeURIComponent(identitiesMatch[1]),
      );
      if (screenId === "26") return json({ data: [
        { address: "ana@empresa.com", kind: "mailbox", display_name: "Ana Pérez" },
        { address: "a.perez@empresa.com", kind: "alias", display_name: "Ana Pérez" },
        { address: "ventas@empresa.com", kind: "shared", display_name: "Ventas" },
      ] });
      return json({
        data:
          account?.accessLevel === "read"
            ? []
            : [
                {
                  address: account?.address ?? mockUser.email,
                  kind: "mailbox",
                  display_name: account?.name ?? "Elena Vargas",
                },
                ...(account?.id === "mb-elena"
                  ? [
                      {
                        address: "elena@miautrix.com",
                        kind: "alias",
                        display_name: "Elena · Miautrix",
                      },
                    ]
                  : []),
              ],
      });
    }

    const messagesMatch = path.match(/^\/mailboxes\/([^/]+)\/messages$/);
    if (messagesMatch) {
      if (method !== "GET") return json({ data: messageDto(mockMessages[0]) });
      const mailboxId = decodeURIComponent(messagesMatch[1]);
      const folderId =
        requestUrl.searchParams.get("folder_id") ?? "folder-inbox";
      const filtered = mockMessages
        .filter(
          (message) =>
            message.folderId === folderId &&
            (mailboxId === "mb-elena" || mailboxId.startsWith("mb-")),
        )
        .filter(
          (message) =>
            !requestUrl.searchParams.has("search") ||
            message.subject
              .toLowerCase()
              .includes(requestUrl.searchParams.get("search")!.toLowerCase()),
        );
      return json({ data: (["27", "28"].includes(screenId) ? filtered.slice(0, 2) : filtered).map(messageDto) });
    }

    if (/^\/mailboxes\/[^/]+\/messages\/[^/]+$/.test(path)) {
      const message = messageFromRequest(requestUrl, mockMessages);
      return message
        ? json({ data: messageDto(message) })
        : json({ error: "Message not found" }, 404);
    }

    if (path === "/mailboxes/mb-elena/messages" && method !== "GET")
      return json({ data: true });
    if (/^\/mailboxes\/[^/]+\/(messages|drafts|folders)/.test(path))
      return json({ data: true });
    if (path === "/contacts") return json({ data: mockContacts });
    if (path.startsWith("/contacts/")) return json({ data: true });
    if (path === "/calendar/events") return json({ data: mockEvents });
    if (path.startsWith("/calendar/")) {
      if (path === "/calendar/directory")
        return json({ data: mockCalendarDirectory });
      if (path === "/calendar/subscriptions") return json({ data: [] });
      if (path === "/calendar/availability") return json({ data: [] });
      if (path === "/calendar/availability/compare")
        return json({
          data: { participants: [], conflicts: [], allAvailable: true },
        });
      return json({ data: true });
    }
    if (path === "/mail/signatures")
      return json({
        data: screenSignatures.map((signature) => ({
          id: signature.id,
          name: signature.name,
          content_text: signature.contentText,
          content_html: signature.contentHtml,
          is_default: signature.isDefault,
        })),
      });
    if (path.startsWith("/mail/signatures/")) return json({ data: true });
    if (path === "/mail/rules") return json({ data: mockRules });
    if (path.startsWith("/mail/rules/")) return json({ data: true });
    if (path === "/mail/sieve/scripts") return json({ data: mockScripts.map((script) => ({ ...script, name: screenId === "20" ? "Fuera de oficina" : script.name, is_active: script.active })) });
    if (path.startsWith("/mail/sieve/scripts/")) {
      const scriptId = path.split("/").at(-2);
      return json({
        data:
          mockScripts.find((script) => script.id === scriptId) ??
          mockScripts[0],
      });
    }
    if (path === "/webmail/devices/notice")
      return json({ data: { show: false } });
    if (path === "/webmail/devices" && method === "POST")
      return json({ data: { id: "device-mock-new", token: "dev-only-one-time-token" } });
    if (path === "/webmail/devices") return json({ data: screenDevices });
    if (path.startsWith("/webmail/devices/")) return json({ data: true });
    if (path === "/webmail/mobileconfig/device")
      return new Response("MOCK MOBILE CONFIG");
    if (/^\/mailboxes\/[^/]+\/settings\/flags\/alerts$/.test(path))
      return json({ data: [] });
    if (path.includes("/settings/flags/")) return json({ data: true });
    if (path.includes("/attachments/")) {
      const attachmentId = decodeURIComponent(
        path.split("/attachments/").at(-1) ?? "",
      );
      if (mockAttachmentNames.includes(attachmentId))
        return attachmentResponse(attachmentId);
    }

    return json({ data: true });
  };
}

