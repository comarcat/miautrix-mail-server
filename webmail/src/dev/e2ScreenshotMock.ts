const primaryFolders = [
  { id: "inbox", name: "Inbox", role: "inbox", unread_count: 3, total_count: 38 },
  { id: "drafts", name: "Drafts", role: "drafts", unread_count: 0, total_count: 2 },
  { id: "sent", name: "Sent", role: "sent", unread_count: 0, total_count: 12 },
  { id: "archive", name: "Archive", role: "archive", unread_count: 0, total_count: 84 },
  { id: "junk", name: "Spam", role: "junk", unread_count: 0, total_count: 1 },
  { id: "trash", name: "Trash", role: "trash", unread_count: 0, total_count: 5 },
  { id: "projects", name: "Projects", role: "custom", parent_id: null, unread_count: 1, total_count: 6 },
  { id: "design", name: "Design", role: "custom", parent_id: "projects", unread_count: 0, total_count: 2 },
];

const sharedFolders = [
  { id: "shared-inbox", name: "Inbox", role: "inbox", unread_count: 2, total_count: 9 },
  { id: "shared-archive", name: "Archive", role: "archive", unread_count: 0, total_count: 10 },
];

const messages = [
  { id: "m-01", mailbox_id: "primary", folder_id: "inbox", sender: "marisol@contoso.example", sender_name: "Marisol Vega", recipient: "alex@miautrix.example", subject: "Revisión final del lanzamiento", preview: "Te comparto el resumen y los últimos pendientes…", date: new Date().toISOString(), is_read: false, has_attachments: true, flag_color: "blue" },
  { id: "m-02", mailbox_id: "primary", folder_id: "inbox", sender: "sam@studio.example", sender_name: "Samir Patel", recipient: "alex@miautrix.example", subject: "Propuesta de diseño para el portal", preview: "Adjunto las variantes para la pantalla principal…", date: new Date(Date.now() - 3600000).toISOString(), is_read: false, has_attachments: true, flag_color: "orange" },
  { id: "m-03", mailbox_id: "primary", folder_id: "inbox", sender: "noreply@calendar.example", sender_name: "Calendario", recipient: "alex@miautrix.example", subject: "Invitación: planificación semanal", preview: "Mar 15 dic · 10:00–10:45 · Sala Norte…", date: new Date(Date.now() - 7200000).toISOString(), is_read: false, has_attachments: false },
  { id: "m-04", mailbox_id: "primary", folder_id: "inbox", sender: "leon@miautrix.example", sender_name: "León Martín", recipient: "alex@miautrix.example", subject: "Notas de la reunión de producto", preview: "Gracias por la conversación de hoy. Aquí están las notas…", date: new Date(Date.now() - 86400000).toISOString(), is_read: true, has_attachments: false },
  { id: "m-05", mailbox_id: "primary", folder_id: "inbox", sender: "billing@cloud.example", sender_name: "Cloud Billing", recipient: "alex@miautrix.example", subject: "Factura de noviembre", preview: "El recibo mensual ya está listo para descargar…", date: new Date(Date.now() - 172800000).toISOString(), is_read: true, has_attachments: true },
];

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

export function installE2ScreenshotMock() {
  if (!import.meta.env.DEV || new URLSearchParams(location.search).get("mock") !== "e2") return false;
  const query = new URLSearchParams(location.search);
  document.documentElement.classList.toggle("dark", query.get("theme") === "dark");
  localStorage.setItem("miautrix.lang", query.get("lang") === "es" ? "es" : "en");
  localStorage.setItem("miautrix.theme", query.get("theme") === "dark" ? "dark" : "light");

  window.fetch = async (input: RequestInfo | URL) => {
    const url = new URL(String(input), location.origin);
    const path = url.pathname.replace(/^\/api\/v1/, "");
    if (path === "/system/version") return json({ data: { version: "2.7.0-dev", release_id: "e2", git_sha: "dev", built_at_utc: new Date().toISOString() } });
    if (path === "/mailboxes") return json({ data: [
      { id: "primary", address: "alex@miautrix.example", name: "Alex Rivera", kind: "user", quota_bytes: 10737418240, used_bytes: 3489660928 },
      { id: "shared", address: "equipo@miautrix.example", name: "Equipo de producto", kind: "shared", access_level: "read" },
    ] });
    if (path.endsWith("/send-identities")) return json({ data: path.includes("/shared/") ? [] : [{ address: "alex@miautrix.example", kind: "mailbox", display_name: "Alex Rivera" }, { address: "hola@miautrix.example", kind: "alias", display_name: "Alex Rivera" }] });
    if (path.endsWith("/folders")) return json({ data: path.includes("/shared/") ? sharedFolders : primaryFolders });
    if (path === "/webmail/devices/notice") return json({ data: { show: false } });
    if (path === "/contacts" || path.startsWith("/calendar/events") || path.startsWith("/mail/rules")) return json({ data: [] });
    if (path.includes("/attachments/")) return new Response(new Blob(["Miautrix E2 preview attachment"]), { status: 200, headers: { "Content-Type": path.endsWith("att-pdf") ? "application/pdf" : "image/png" } });
    if (path.startsWith("/mailboxes/") && path.includes("/messages/")) {
      const messageId = path.split("/").at(-1) ?? "m-01";
      const summary = messages.find((item) => item.id === messageId) ?? messages[0];
      return json({ data: { ...summary, cc: ["daniela@miautrix.example"], body_html: `<div style="font-family:Manrope,sans-serif"><p>Hola, Alex:</p><p>Te dejo la actualización para la revisión final.</p><p>El equipo ya aprobó el resumen. ¿Podrías confirmar si queda algo pendiente antes del lanzamiento?</p><img src="https://images.example.test/remote.png" alt="Imagen del proyecto"><p>Gracias,<br>${summary.sender_name}</p></div>`, body_text: "Hola Alex: Te dejo la actualización para la revisión final.", attachments: [{ id: "att-pdf", file_name: "Resumen-lanzamiento.pdf", size_bytes: 183000, content_type: "application/pdf", download_url: `/api/v1/messages/${messageId}/attachments/att-pdf` }, { id: "att-img", file_name: "Vista-previa.png", size_bytes: 92000, content_type: "image/png", download_url: `/api/v1/messages/${messageId}/attachments/att-img` }] } });
    }
    if (path.includes("/messages") && url.searchParams.has("folder_id")) {
      const term = (url.searchParams.get("search") ?? "").toLowerCase();
      const data = messages.filter((item) => !term || `${item.subject} ${item.preview} ${item.sender}`.toLowerCase().includes(term));
      return json({ data, meta: { next_cursor: null, has_more: false, total_count: data.length } });
    }
    return json({ data: [] });
  };
  return true;
}
