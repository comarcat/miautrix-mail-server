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
  recipient_name: message.to[0]?.name ?? "Elena Vargas",
  to: message.to,
  cc: message.cc ?? [],
  bcc: message.bcc ?? [],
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
  security_checks: message.securityChecks ? {
    spf_pass: message.securityChecks.spfPass,
    dkim_pass: message.securityChecks.dkimPass,
    dmarc_pass: message.securityChecks.dmarcPass,
    spam_score: message.securityChecks.spamScore,
    tls_version: message.securityChecks.tlsVersion,
  } : undefined,
  attachments: message.attachments.map((attachment) => ({
    id: attachment.id,
    file_name: attachment.name,
    size_bytes: attachment.size,
    content_type: attachment.contentType,
    download_url: attachment.blobId,
  })),
  thread_count: message.threadCount ?? 1,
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
  const pdfPreviewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="900" viewBox="0 0 640 900"><rect width="640" height="900" fill="#fff"/><text x="54" y="72" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="#26364b">MIAUTRIX ENTERPRISE</text><text x="54" y="126" font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#26364b">Contrato de servicios 2027</text><path d="M54 148h532" stroke="#d4dae3" stroke-width="2"/><text x="54" y="202" font-family="Arial,sans-serif" font-size="15" fill="#40536b">Acuerdo de servicios de correo electrónico</text><text x="54" y="232" font-family="Arial,sans-serif" font-size="15" fill="#40536b">Vigencia: 1 de enero — 31 de diciembre de 2027</text><rect x="54" y="282" width="532" height="112" rx="8" fill="#f0f4fb"/><text x="76" y="320" font-family="Arial,sans-serif" font-size="16" font-weight="700" fill="#26364b">1. Alcance del servicio</text><text x="76" y="350" font-family="Arial,sans-serif" font-size="14" fill="#40536b">Correo seguro, calendario y soporte para la organización.</text><text x="54" y="450" font-family="Arial,sans-serif" font-size="16" font-weight="700" fill="#26364b">2. Niveles de servicio</text><text x="54" y="482" font-family="Arial,sans-serif" font-size="14" fill="#40536b">Disponibilidad mensual mínima: 99,95 %.</text><path d="M54 820h532" stroke="#d4dae3"/><text x="54" y="850" font-family="Arial,sans-serif" font-size="12" fill="#69788d">Contrato 2027 · Página 1 de 8</text></svg>`;
  const isContractPreview = id === "contrato-pdf";
  const bytes = isContractPreview
    ? new TextEncoder().encode(pdfPreviewSvg)
    : isPdf
    ? new TextEncoder().encode(pdf)
    : isCalendarInvite
      ? new TextEncoder().encode(calendarInvite)
      : Uint8Array.from(atob(pngBase64), (char) => char.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      "Content-Type": isContractPreview
        ? "image/svg+xml"
        : isPdf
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
    visualScreens,
  } = await import("./fixtures");
  const screenId = query.get("screen") ?? "01";
  const screenState = visualScreens.find((screen) => screen.id === screenId);
  const mfaSetupPreview = new URLSearchParams(window.location.search).get("mfa") === "setup";

  localStorage.setItem("miautrix_webmail_token", "e1-mock-session-token");
  localStorage.setItem(
    "miautrix_webmail_refresh_token",
    "e1-mock-refresh-token",
  );
  localStorage.setItem("miautrix_webmail_tenant_id", mockUser.tenantId);
  localStorage.setItem("miautrix_webmail_user_id", mockUser.id);
  localStorage.setItem("miautrix_webmail_refresh_interval", "1m");
  localStorage.setItem("miautrix_webmail_visual_screen", screenState?.id ?? "01");
  localStorage.setItem("miautrix_webmail_mock_search_query", screenId === "22" ? "Auditoría de seguridad" : "");
  localStorage.setItem("miautrix_webmail_mock_selected_ids", JSON.stringify(screenId === "24" ? ["message-security-audit", "message-deploy-invite", "message-contract-norte"] : []));
  localStorage.setItem("miautrix_webmail_mock_reader_open", screenId === "15" ? "1" : "0");
  localStorage.setItem("miautrix_webmail_mock_bulk_move_open", screenId === "24" ? "1" : "0");
  localStorage.setItem("miautrix_webmail_mock_state_gallery", screenId === "19" ? "1" : "0");
  localStorage.setItem("miautrix_webmail_mock_attachment", screenId === "23" ? "att-contract-viewer" : "");
  const { webmailClient } = await import("../components/WebmailApiClient");
  webmailClient.setToken("e1-mock-session-token");
  webmailClient.setTenantId(mockUser.tenantId);
  webmailClient.setUserId(mockUser.id);

  const originalFetch = window.fetch.bind(window);
  const screenMessages = screenId === "19" ? [] : screenId === "23" ? mockMessages.map((message, index) => index === 0 ? { ...message, attachments: [
    { id: "att-contract-viewer", name: "Contrato_servicios_2027.pdf", size: 1_200_000, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/contrato-pdf" },
    { id: "att-diagram-viewer", name: "Diagrama_red_v2.jpg", size: 840_000, contentType: "image/jpeg", blobId: "/api/v1/webmail/attachments/diagrama-png" },
    { id: "att-budget-viewer", name: "Presupuesto_Q2_2027.xlsx", size: 238_000, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", blobId: "/api/v1/webmail/attachments/presupuesto-xlsx" },
  ] } : message) : mockMessages;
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

    if (path === "/auth/me") return json({ data: mockUser });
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
    if (path === "/mailboxes") return json({ data: mockAccounts });

    const folderMatch = path.match(/^\/mailboxes\/([^/]+)\/folders$/);
    if (folderMatch) {
      const requestedMailbox = decodeURIComponent(folderMatch[1]);
      let folderData = mockFolders[requestedMailbox] ?? [];
      if (["01", "02", "05", "06"].includes(screenId) && ["mb-sales", "mb-support"].includes(requestedMailbox)) folderData = [];
      if (screenId === "24" && requestedMailbox === "mb-elena") {
        const moveFolderIds = new Set(["folder-inbox", "folder-archive", "folder-clients", "folder-acme", "folder-globex", "folder-projects", "folder-junk", "folder-trash"]);
        folderData = folderData.filter((folder) => moveFolderIds.has(folder.id)).map((folder) => folder.id === "folder-junk" ? { ...folder, name: "Spam" } : folder);
      }
      return json({ data: folderData });
    }

    const identitiesMatch = path.match(
      /^\/mailboxes\/([^/]+)\/send-identities$/,
    );
    if (identitiesMatch) {
      const account = mockAccounts.find(
        (item) => item.id === decodeURIComponent(identitiesMatch[1]),
      );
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
      if (method !== "GET") return json({ data: messageDto(screenMessages[0]) });
      const mailboxId = decodeURIComponent(messagesMatch[1]);
      const folderId =
        requestUrl.searchParams.get("folder_id") ?? "folder-inbox";
      const filtered = screenMessages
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
      return json({ data: filtered.map(messageDto) });
    }

    if (/^\/mailboxes\/[^/]+\/messages\/[^/]+$/.test(path)) {
      const message = messageFromRequest(requestUrl, screenMessages);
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
        data: mockSignatures.map((signature) => ({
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
    if (path === "/mail/sieve/scripts") return json({ data: mockScripts });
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
    if (path === "/webmail/devices") return json({ data: mockDevices });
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
