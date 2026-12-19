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
  const pdfPreviewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="740" viewBox="0 0 1000 740"><rect width="1000" height="740" fill="#fff"/><text x="48" y="58" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#26364b">MIAUTRIX ENTERPRISE</text><rect x="335" y="32" width="158" height="34" rx="17" fill="#86efac"/><text x="351" y="54" font-family="Arial,sans-serif" font-size="14" fill="#14532d">ANEXO TÉCNICO</text><text x="784" y="56" font-family="monospace" font-size="14" fill="#40536b">Ref. CTR-2027-019</text><path d="M48 80h904" stroke="#d4dae3"/><text x="48" y="132" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#26364b">2. Niveles de servicio (SLA) y disponibilidad</text><text x="48" y="179" font-family="Arial,sans-serif" font-size="19" fill="#40536b">El proveedor garantiza una disponibilidad mensual mínima del 99,95 % para los servicios de</text><text x="48" y="208" font-family="Arial,sans-serif" font-size="19" fill="#40536b">correo IMAP/SMTP, calendario CalDAV y acceso webmail PWA, excluyendo ventanas de</text><text x="48" y="237" font-family="Arial,sans-serif" font-size="19" fill="#40536b">mantenimiento programadas notificadas con 72 horas de antelación.</text><rect x="48" y="270" width="904" height="54" fill="#f0f4fb"/><path d="M48 324h904M48 376h904M48 428h904M48 480h904M48 270v210M300 270v210M594 270v210M952 270v210" stroke="#cbd5e1"/><text x="68" y="304" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#26364b">Prioridad</text><text x="320" y="304" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#26364b">Tiempo de respuesta</text><text x="614" y="304" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#26364b">Cobertura</text><text x="68" y="359" font-family="Arial,sans-serif" font-size="17" fill="#dc2626">P1 — Crítica</text><text x="320" y="359" font-family="monospace" font-size="16" fill="#26364b">15 minutos</text><text x="614" y="359" font-family="Arial,sans-serif" font-size="17" fill="#26364b">24/7/365</text><text x="68" y="411" font-family="Arial,sans-serif" font-size="17" fill="#d97706">P2 — Alta</text><text x="320" y="411" font-family="monospace" font-size="16" fill="#26364b">2 horas</text><text x="614" y="411" font-family="Arial,sans-serif" font-size="17" fill="#26364b">Lunes a domingo</text><text x="68" y="463" font-family="Arial,sans-serif" font-size="17" fill="#26364b">P3 — Normal</text><text x="320" y="463" font-family="monospace" font-size="16" fill="#26364b">1 día hábil</text><text x="614" y="463" font-family="Arial,sans-serif" font-size="17" fill="#26364b">Horario laboral</text><text x="48" y="526" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="#26364b">3. Cifrado y retención de copias</text><text x="48" y="562" font-family="Arial,sans-serif" font-size="18" fill="#40536b">Todas las comunicaciones entre cliente y servidor utilizan TLS 1.3. Las copias de seguridad</text><text x="48" y="589" font-family="Arial,sans-serif" font-size="18" fill="#40536b">diarias se almacenan cifradas con rotación de 30 días en infraestructura dedicada.</text><path d="M48 660h904" stroke="#d4dae3"/><text x="48" y="694" font-family="monospace" font-size="14" fill="#69788d">Confidencial · Cliente Corporativo</text><text x="870" y="694" font-family="monospace" font-size="14" fill="#69788d">2 / 8</text></svg>`;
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
  const mockState = query.get("mockState");
  if (screenId === "19" && mockState === "offline") {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
  }

  localStorage.setItem("miautrix_webmail_token", "e1-mock-session-token");
  localStorage.setItem(
    "miautrix_webmail_refresh_token",
    "e1-mock-refresh-token",
  );
  localStorage.setItem("miautrix_webmail_tenant_id", mockUser.tenantId);
  localStorage.setItem("miautrix_webmail_user_id", mockUser.id);
  localStorage.setItem("miautrix_webmail_refresh_interval", "1m");
  localStorage.setItem("miautrix_webmail_visual_screen", screenState?.id ?? "01");
  const { initializeMailScreen } = await import("./mailScreenInitializer");
  initializeMailScreen({
    searchQuery: screenId === "22" ? "factura marzo" : "",
    selectedIds: screenId === "24" ? ["message-security-audit", "message-deploy-invite", "message-contract-norte"] : [],
    readerOpen: screenId === "15",
    bulkMoveOpen: screenId === "24",
    attachmentId: screenId === "23" ? "att-contract-viewer" : null,
  });
  const { webmailClient } = await import("../components/WebmailApiClient");
  webmailClient.setToken("e1-mock-session-token");
  webmailClient.setTenantId(mockUser.tenantId);
  webmailClient.setUserId(mockUser.id);

  const originalFetch = window.fetch.bind(window);
  const searchMessages = [
    { sender: "Facturación Acme S.A.", email: "facturacion@acme.es", subject: "Factura #2026-084 — Servicios marzo", snippet: "Adjuntamos la factura correspondiente al periodo de marzo con el detalle de licencias activas.", folderId: "folder-inbox", day: 12, attachments: [{ id: "search-invoice", name: "Factura_2026_084.pdf", size: 284_000, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/search-invoice" }] },
    { sender: "Contabilidad Norte", email: "contabilidad@norte.es", subject: "Rectificación factura cierre marzo", snippet: "Confirmamos la recepción del comprobante PDF de la factura emitida en marzo.", folderId: "folder-archive", day: 8, attachments: [{ id: "search-correction", name: "Rectificacion_marzo.pdf", size: 192_000, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/search-correction" }] },
    { sender: "Para: Proveedores Cloud", email: "proveedores@miautrix.com", subject: "Re: Orden de compra y factura marzo 2026", snippet: "Envío los datos fiscales actualizados para emitir la factura de marzo.", folderId: "folder-sent", day: 4, attachments: [{ id: "search-order", name: "Orden_compra.pdf", size: 158_000, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/search-order" }] },
    { sender: "Carlos Ruiz", email: "carlos.ruiz@miautrix.com", subject: "Resumen gastos y factura hosting marzo", snippet: "Te comparto la hoja de cálculo con el desglose de servidores de marzo.", folderId: "folder-archive", day: 2, attachments: [{ id: "search-hosting", name: "Gastos_hosting.xlsx", size: 96_000, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", blobId: "/api/v1/webmail/attachments/search-hosting" }] },
  ].map((result, index) => ({ ...mockMessages[index], id: `message-search-${index + 1}`, mailboxId: "mb-elena", folderId: result.folderId, from: { name: result.sender, email: result.email }, subject: result.subject, snippet: result.snippet, receivedAt: `2026-03-${String(result.day).padStart(2, "0")}T12:00:00.000Z`, isUnread: index === 0, attachments: result.attachments, hasAttachments: true, bodyHtml: index === 0 ? `<p>${result.snippet}</p><p>Para: Elena Vargas · Periodo facturado: marzo 2026.</p>` : `<p>${result.snippet}</p>`, bodyText: result.snippet }));
  const screenMessages = screenId === "19" ? [] : screenId === "22" ? searchMessages : screenId === "15" ? mockMessages.map((message, index) => index === 0 ? { ...message, bodyHtml: "<p>Hola Elena y equipo,</p><p>Hemos completado la auditoría trimestral de los certificados TLS y rotación automática de claves DKIM para todos los dominios alojados en Miautrix Mail.</p>", bodyText: "Hola Elena y equipo. Hemos completado la auditoría trimestral de los certificados TLS y rotación automática de claves DKIM para todos los dominios alojados en Miautrix Mail.", attachments: message.attachments.slice(0, 1) } : message) : screenId === "23" ? mockMessages.map((message, index) => index === 0 ? { ...message, attachments: [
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

    if (screenId === "19" && method === "GET" && /\/mailboxes\/[^/]+\/messages$/.test(requestUrl.pathname)) {
      if (mockState === "loading") return new Promise<Response>(() => {});
      if (mockState === "error") return json({ error: "Fixture inbox request failed" }, 503);
      if (mockState === "offline") {
        throw new TypeError("Fixture inbox is offline");
      }
    }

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
      if (["01", "02", "05", "06", "15", "19", "22", "23", "24"].includes(screenId) && ["mb-sales", "mb-support"].includes(requestedMailbox)) folderData = [];
      if (screenId === "24" && requestedMailbox === "mb-elena") {
        const moveFolderIds = new Set(["folder-inbox", "folder-archive", "folder-clients", "folder-contracts-2026", "folder-infrastructure", "folder-junk", "folder-trash"]);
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
            (screenId === "22" || message.folderId === folderId) &&
            (mailboxId === "mb-elena" || mailboxId.startsWith("mb-")),
        )
        .filter(
          (message) =>
            !requestUrl.searchParams.has("search") ||
            requestUrl.searchParams.get("search")!.toLowerCase().split(/\s+/).every((term) => `${message.subject} ${message.snippet}`.toLowerCase().includes(term)),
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
