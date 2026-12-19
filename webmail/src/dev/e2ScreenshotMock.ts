import { freezeReferenceTime, referenceClock } from "./fixtures";

const atMinutesBefore = (minutes: number) =>
  new Date(referenceClock.getTime() - minutes * 60_000).toISOString();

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
  { id: "m-01", mailbox_id: "primary", folder_id: "inbox", sender: "seguridad@miautrix.com", sender_name: "Equipo de Seguridad Miautrix", recipient: "elena.vargas@miautrix.com", subject: "Auditoría de seguridad Q4 — Certificados TLS", preview: "Adjunto el informe actualizado con la verificación SPF/DKIM de los dominios corporativos.", date: referenceClock.toISOString(), is_read: false, has_attachments: true, flag_color: "red" },
  { id: "m-02", mailbox_id: "primary", folder_id: "inbox", sender: "carlos.ruiz@miautrix.com", sender_name: "Carlos Ruiz", recipient: "elena.vargas@miautrix.com", subject: "Invitación: Revisión de despliegue v2.7", preview: "Mañana 10:00 – 10:45 CET · Sala Virtual Miautrix. Por favor confirma tu asistencia.", date: atMinutesBefore(155), is_read: false, has_attachments: true, flag_color: "blue" },
  { id: "m-03", mailbox_id: "primary", folder_id: "inbox", sender: "laura.mendez@norte-sa.es", sender_name: "Laura Méndez", recipient: "elena.vargas@miautrix.com", subject: "Renovación contrato cliente Norte S.A.", preview: "Ya firmaron el anexo de SLA. ¿Lo movemos a la carpeta de Contratos 2026?", date: atMinutesBefore(308), is_read: false, has_attachments: true },
  { id: "m-04", mailbox_id: "primary", folder_id: "inbox", sender: "infra@miautrix.com", sender_name: "Monitorización Infra", recipient: "elena.vargas@miautrix.com", subject: "Reporte semanal de entregabilidad Postfix/Rspamd", preview: "Tasa de entrega 99.84%. Sin rebotes por reputación IP en los últimos 7 días.", date: "2026-12-12T15:05:00.000Z", is_read: true, has_attachments: false },
  { id: "m-05", mailbox_id: "primary", folder_id: "inbox", sender: "sofia.navarro@miautrix.com", sender_name: "Sofía Navarro", recipient: "elena.vargas@miautrix.com", subject: "Actualización de políticas Sieve para soporte", preview: "Hemos añadido el filtro automático para tickets prioritarios en el buzón compartido.", date: "2026-12-12T09:30:00.000Z", is_read: true, has_attachments: false },
];

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

export function installE2ScreenshotMock() {
  if (!import.meta.env.DEV || new URLSearchParams(location.search).get("mock") !== "e2") return false;
  freezeReferenceTime();
  const query = new URLSearchParams(location.search);
  document.documentElement.classList.toggle("dark", query.get("theme") === "dark");
  localStorage.setItem("miautrix.lang", query.get("lang") === "es" ? "es" : "en");
  localStorage.setItem("miautrix.theme", query.get("theme") === "dark" ? "dark" : "light");

  window.fetch = async (input: RequestInfo | URL) => {
    const url = new URL(String(input), location.origin);
    const path = url.pathname.replace(/^\/api\/v1/, "");
    if (path === "/system/version") return json({ data: { version: "2.7.0-dev", release_id: "e2", git_sha: "dev", built_at_utc: referenceClock.toISOString() } });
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
