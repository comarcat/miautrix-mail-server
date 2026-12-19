import type {
  CalendarEvent,
  Contact,
  EmailMessage,
  MailboxAccount,
  MailSignature,
  SieveFilterRule,
} from "../types";

/** Stitch v2.7 captures are anchored to Monday 14 December 2026, 14:20 CET. */
export const referenceClock = new Date("2026-12-14T13:20:00.000Z");
export function freezeReferenceTime() {
  const epoch = referenceClock.getTime();
  const NativeDate = Date;
  class FrozenDate extends NativeDate {
    constructor(...args: Array<number | string>) {
      if (args.length === 0) super(epoch);
      else if (typeof args[0] === "string") super(args[0]);
      else if (args.length === 1) super(args[0] as number);
      else if (args.length === 2) super(args[0] as number, args[1] as number);
      else if (args.length === 3) super(args[0] as number, args[1] as number, args[2] as number);
      else if (args.length === 4) super(args[0] as number, args[1] as number, args[2] as number, args[3] as number);
      else if (args.length === 5) super(args[0] as number, args[1] as number, args[2] as number, args[3] as number, args[4] as number);
      else if (args.length === 6) super(args[0] as number, args[1] as number, args[2] as number, args[3] as number, args[4] as number, args[5] as number);
      else super(args[0] as number, args[1] as number, args[2] as number, args[3] as number, args[4] as number, args[5] as number, args[6] as number);
    }
    static now() { return epoch; }
  }
  globalThis.Date = FrozenDate as DateConstructor;
}
export const visualScreens = [
  { id: "01", state: "reachable", view: "inbox" }, { id: "02", state: "reachable", view: "inbox" },
  { id: "03", state: "reachable", view: "login-mfa" }, { id: "04", state: "reachable", view: "login-mfa" },
  { id: "05", state: "reachable", view: "inbox" }, { id: "06", state: "reachable", view: "inbox" },
  { id: "07", state: "reachable", view: "compose" }, { id: "08", state: "reachable", view: "compose" },
  { id: "09", state: "reachable", view: "calendar" }, { id: "10", state: "reachable", view: "calendar" },
  { id: "11", state: "reachable", view: "settings" }, { id: "12", state: "reachable", view: "settings" },
  { id: "13", state: "reachable", view: "contacts" }, { id: "14", state: "reachable", view: "contacts" },
  { id: "15", state: "reachable", view: "read" },
  { id: "16", state: "pending", view: "state-specific" }, { id: "17", state: "reachable", view: "calendar" },
  { id: "18", state: "pending", view: "state-specific" }, { id: "19", state: "reachable", view: "empty-inbox" },
  { id: "20", state: "reachable", view: "settings-signatures" }, { id: "21", state: "pending", view: "state-specific" },
  { id: "22", state: "reachable", view: "search" }, { id: "23", state: "reachable", view: "attachment" },
  { id: "24", state: "reachable", view: "multiselect" }, { id: "25", state: "reachable", view: "settings-folders" },
  { id: "26", state: "reachable", view: "compose-identity" }, { id: "27", state: "reachable", view: "install-notifications" },
  { id: "28", state: "reachable", view: "system-notices" }, { id: "29", state: "reachable", view: "calendar" },
  { id: "31", state: "pending", view: "password-sessions" },
  { id: "31", state: "pending", view: "password-sessions" },
] as const;

export const mockUser = {
  id: "user-elena-vargas",
  tenantId: "tenant-miautrix-demo",
  tenant_id: "tenant-miautrix-demo",
  email: "elena.vargas@miautrix.com",
  name: "Elena Vargas",
  roles: ["owner", "user"],
  must_change_password: false,
};

export const mockAccounts: MailboxAccount[] = [
  {
    id: "mb-elena",
    address: "elena.vargas@miautrix.com",
    name: "Elena Vargas",
    kind: "user",
    accessLevel: "write",
    quotaBytes: 10_737_418_240,
    usedBytes: 3_200_000_000,
  },
  {
    id: "mb-sales",
    address: "facturacion@miautrix.com",
    name: "Facturación",
    kind: "shared",
    accessLevel: "write",
    quotaBytes: 5_368_709_120,
    usedBytes: 1_200_000_000,
  },
  {
    id: "mb-support",
    address: "soporte@miautrix.com",
    name: "Soporte",
    kind: "shared",
    accessLevel: "read",
    quotaBytes: 5_368_709_120,
    usedBytes: 2_100_000_000,
  },
];

type FixtureFolder = {
  id: string;
  name: string;
  role: string;
  parent_id: string | null;
  unread_count: number;
  total_count: number;
};

export const mockFolders: Record<string, FixtureFolder[]> = {
  "mb-elena": [
    {
      id: "folder-inbox",
      name: "Bandeja de entrada",
      role: "inbox",
      parent_id: null,
      unread_count: 12,
      total_count: 248,
    },
    {
      id: "folder-drafts",
      name: "Borradores",
      role: "drafts",
      parent_id: null,
      unread_count: 0,
      total_count: 2,
    },
    {
      id: "folder-sent",
      name: "Enviados",
      role: "sent",
      parent_id: null,
      unread_count: 0,
      total_count: 812,
    },
    {
      id: "folder-archive",
      name: "Archivo",
      role: "archive",
      parent_id: null,
      unread_count: 0,
      total_count: 3490,
    },
    {
      id: "folder-junk",
      name: "Spam",
      role: "junk",
      parent_id: null,
      unread_count: 3,
      total_count: 3,
    },
    {
      id: "folder-trash",
      name: "Papelera",
      role: "trash",
      parent_id: null,
      unread_count: 0,
      total_count: 18,
    },
    {
      id: "folder-clients",
      name: "Clientes",
      role: "custom",
      parent_id: null,
      unread_count: 0,
      total_count: 214,
    },
    {
      id: "folder-contracts-2026",
      name: "Contratos 2026",
      role: "custom",
      parent_id: "folder-clients",
      unread_count: 0,
      total_count: 128,
    },
    {
      id: "folder-infrastructure",
      name: "Infraestructura",
      role: "custom",
      parent_id: null,
      unread_count: 0,
      total_count: 86,
    },
  ],
  "mb-sales": [
    {
      id: "sales-inbox",
      name: "Bandeja de entrada",
      role: "inbox",
      parent_id: null,
      unread_count: 4,
      total_count: 84,
    },
    {
      id: "sales-sent",
      name: "Enviados",
      role: "sent",
      parent_id: null,
      unread_count: 0,
      total_count: 19,
    },
    {
      id: "sales-archive",
      name: "Archivo",
      role: "archive",
      parent_id: null,
      unread_count: 0,
      total_count: 38,
    },
  ],
  "mb-support": [
    {
      id: "support-inbox",
      name: "Bandeja de entrada",
      role: "inbox",
      parent_id: null,
      unread_count: 0,
      total_count: 10,
    },
    {
      id: "support-archive",
      name: "Archivo",
      role: "archive",
      parent_id: null,
      unread_count: 0,
      total_count: 24,
    },
  ],
};

const refDate = (day: number, hour: number, minute: number) => {
  const date = new Date("2026-12-" + String(day).padStart(2, "0") + `T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+01:00`);
  return date.toISOString();
};
const receivedAt = (daysAgo: number, hour: number) => {
  const date = new Date(referenceClock.getTime());
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 12, 0, 0);
  return date.toISOString();
};
const referenceRows = [
  { id: "message-security-audit", sender: "Equipo de Seguridad Miautrix", email: "seguridad@miautrix.com", subject: "Auditoría de seguridad Q4 — Certificados TLS y rotación de claves", snippet: "Adjunto el informe actualizado con la verificación SPF/DKIM de los dominios corporativos.", day: 14, hour: 14, minute: 20, unread: true, threadCount: 3, attachments: [{ id: "att-audit-report", name: "Informe_Auditoria_Q4.pdf", size: 1_468_006, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/att-audit-report" }, { id: "att-audit-topology", name: "topologia_mx_tls.png", size: 430_080, contentType: "image/png", blobId: "/api/v1/webmail/attachments/att-audit-topology" }] },
  { id: "message-deploy-invite", sender: "Carlos Ruiz", email: "carlos.ruiz@miautrix.com", subject: "Invitación: Revisión de despliegue v2.7", snippet: "Mañana 10:00 – 10:45 CET · Sala Virtual Miautrix. Por favor confirma tu asistencia.", day: 14, hour: 11, minute: 45, unread: true, attachments: [{ id: "att-deploy-invite", name: "Invitacion_Despliegue_v27.ics", size: 1_208, contentType: "text/calendar; method=REQUEST", blobId: "/api/v1/webmail/attachments/att-deploy-invite" }] },
  { id: "message-contract-norte", sender: "Laura Méndez", email: "laura.mendez@norte-sa.es", subject: "Renovación contrato cliente Norte S.A.", snippet: "Ya firmaron el anexo de SLA. ¿Lo movemos a la carpeta de Contratos 2026?", day: 14, hour: 9, minute: 12, unread: true, attachments: [{ id: "att-contract", name: "Anexo_SLA_Norte.pdf", size: 284_160, contentType: "application/pdf", blobId: "/api/v1/webmail/attachments/att-contract" }] },
  { id: "message-delivery-report", sender: "Monitorización Infra", email: "infra@miautrix.com", subject: "Reporte semanal de entregabilidad Postfix/Rspamd", snippet: "Tasa de entrega 99.84%. Sin rebotes por reputación IP en los últimos 7 días.", day: 13, hour: 16, minute: 5, unread: false, attachments: [] },
  { id: "message-sieve-update", sender: "Sofía Navarro", email: "sofia.navarro@miautrix.com", subject: "Actualización de políticas Sieve para soporte", snippet: "Hemos añadido el filtro automático para tickets prioritarios en el buzón compartido.", day: 13, hour: 10, minute: 30, unread: false, attachments: [] },
];
const details: Record<string, { bodyHtml: string; bodyText: string }> = {
  "message-security-audit": { bodyHtml: "<p>Hola Elena y equipo,</p><p>Hemos completado la auditoría trimestral de los certificados TLS y la rotación automática de claves DKIM para todos los dominios alojados en Miautrix Mail. Todos los nodos MX principales superaron la validación sin incidencias.</p><p>En la reunión de mañana revisaremos el calendario de despliegue de la interfaz v2.7 y la activación del soporte offline PWA para los buzones corporativos en Android e iOS.</p><p>Saludos,<br/>Equipo de Seguridad · Miautrix</p>", bodyText: "Hola Elena y equipo. Hemos completado la auditoría trimestral de los certificados TLS y la rotación automática de claves DKIM para todos los dominios alojados en Miautrix Mail. Todos los nodos MX principales superaron la validación sin incidencias. En la reunión de mañana revisaremos el calendario de despliegue de la interfaz v2.7 y la activación del soporte offline PWA para los buzones corporativos en Android e iOS. Saludos, Equipo de Seguridad · Miautrix." },
  "message-deploy-invite": { bodyHtml: "<p>Hola Elena,</p><p>Te invitamos a la revisión del despliegue v2.7.</p><p><strong>Lun 14 dic · 10:00 – 10:45 CET</strong><br/>Sala Virtual Miautrix</p>", bodyText: "Te invitamos a la revisión del despliegue v2.7, Sala Virtual Miautrix." },
  "message-contract-norte": { bodyHtml: "<p>Hola Elena,</p><p>Ya firmaron el anexo de SLA. ¿Lo movemos a la carpeta de Contratos 2026?</p>", bodyText: "Ya firmaron el anexo de SLA. ¿Lo movemos a la carpeta de Contratos 2026?" },
};
export const mockMessages: EmailMessage[] = referenceRows.map((row) => {
  const detail = details[row.id] ?? { bodyHtml: `<p>${row.snippet}</p>`, bodyText: row.snippet };
  return {
    id: row.id,
    threadCount: row.threadCount,
    mailboxId: "mb-elena", folderId: "folder-inbox",
    from: { name: row.sender, email: row.email },
    to: [{ name: "Elena Vargas", email: "elena.vargas@miautrix.com" }],
    cc: row.id === "message-security-audit" ? [{ name: "Carlos Ruiz", email: "carlos.ruiz@miautrix.com" }, { name: "Sofía Navarro", email: "sofia.navarro@miautrix.com" }] : [],
    bcc: row.id === "message-security-audit" ? [{ name: "Laura Méndez", email: "laura.mendez@norte-sa.es" }, { name: "Equipo de soporte", email: "soporte@miautrix.com" }] : [],
    subject: row.subject, snippet: row.snippet, ...detail,
    bodyHtml: detail.bodyHtml, bodyText: detail.bodyText, receivedAt: refDate(row.day, row.hour, row.minute),
    isUnread: row.unread, isFlagged: row.id === "message-security-audit" || row.id === "message-deploy-invite",
    flagColor: row.id === "message-security-audit" ? "red" : row.id === "message-deploy-invite" ? "blue" : undefined,
    securityChecks: { spfPass: true, dkimPass: true, dmarcPass: true, tlsVersion: "TLS 1.3", spamScore: row.id === "message-security-audit" ? 6.8 : 0.2 },
    attachments: row.attachments, rawHeaders: row.id === "message-security-audit" ? "Received: by mail.miautrix.com; TLS1.3\nX-Spam-Score: 6.8\nX-Calendar-Invite: true\nX-Calendar-Title: Invitación: Revisión de despliegue v2.7\nX-Calendar-Date: Lun 14 dic 2026 · 10:00 – 10:45 CET · Sala Virtual Miautrix" : "Received: by mail.miautrix.com; TLS1.3",
  };
});

export const mockContacts: Contact[] = [
  {
    id: "contact-carlos-ruiz",
    name: "Carlos Ruiz",
    email: "carlos.ruiz@miautrix.com",
    organization: "Miautrix",
    department: "Operaciones",
    phone: "+34 612 340 891",
    book: "personal",
  },
  {
    id: "contact-laura-mendez",
    name: "Laura Méndez",
    email: "laura.mendez@norte-sa.es",
    organization: "Norte S.A.",
    department: "Compras",
    phone: "+34 611 284 112",
    book: "personal",
  },
  {
    id: "contact-sofia",
    name: "Sofía Navarro",
    email: "sofia.navarro@miautrix.com",
    organization: "Miautrix",
    department: "Seguridad",
    phone: "+34 610 775 209",
    book: "personal",
  },
  {
    id: "directory-carlos-ruiz",
    name: "Carlos Ruiz",
    email: "carlos.ruiz@miautrix.com",
    organization: "Miautrix",
    department: "Operaciones",
    phone: "+34 612 340 891",
    book: "directory",
  },
  {
    id: "directory-laura-mendez",
    name: "Laura Méndez",
    email: "laura.mendez@norte-sa.es",
    organization: "Norte S.A.",
    department: "Compras",
    book: "directory",
  },
  {
    id: "directory-sales",
    name: "Equipo de ventas",
    email: "ventas@miautrix.com",
    organization: "Miautrix",
    department: "Ventas",
    book: "directory",
    kind: "shared",
  },
];

for (let index = 4; index <= 28; index += 1) {
  mockContacts.push({
    ...mockContacts[2],
    id: `contact-reference-${index}`,
    name: `Contacto Miautrix ${index}`,
    email: `contacto${index}@miautrix.com`,
  });
}
for (let index = 3; index <= 142; index += 1) {
  mockContacts.push({
    id: `directory-reference-${index}`,
    name: `Contacto de empresa ${index}`,
    email: `directorio${index}@miautrix.com`,
    organization: "Miautrix",
    department: "Operaciones",
    book: "directory",
    kind: "user",
    canEdit: false,
  });
}

const startOfWeek = () => {
  const date = new Date(referenceClock.getTime());
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
};
const at = (day: number, hour: number, minute = 0) => {
  const date = startOfWeek();
  date.setDate(date.getDate() + day);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};
export const mockEvents: CalendarEvent[] = [
  {
    id: "carlos-busy",
    userId: "carlos-ruiz",
    title: "Carlos Ruiz: Ocupado",
    startTime: at(0, 9),
    endTime: at(0, 10),
    organizer: "carlos.ruiz@miautrix.com",
    status: "confirmed",
    visibility: "private",
    showAs: "busy",
    isOwn: false,
    canEdit: false,
  },
  {
    id: "deploy-review",
    userId: "carlos-ruiz",
    title: "Revisión de despliegue v2.7",
    startTime: at(0, 10),
    endTime: at(0, 10, 45),
    location: "Sala Virtual Miautrix",
    organizer: "carlos.ruiz@miautrix.com",
    status: "confirmed",
    visibility: "public",
    showAs: "busy",
    attendees: [
      {
        id: "attendee-carlos",
        email: "carlos.ruiz@miautrix.com",
        displayName: "Carlos Ruiz",
        role: "required",
        isExternal: false,
        responseStatus: "accepted",
      },
      { id: "attendee-elena", email: "elena.vargas@miautrix.com", displayName: "Elena Vargas", role: "required", isExternal: false, responseStatus: "needs_action" },
    ],
    description: "Revisión del despliegue v2.7 y la ventana de mantenimiento.",
    isOwn: false,
    canEdit: false,
  },
  {
    id: "security-sync",
    userId: "security-team",
    title: "Sincronización Seguridad",
    startTime: at(0, 10),
    endTime: at(0, 11),
    location: "Sala A",
    organizer: "seguridad@miautrix.com",
    status: "confirmed",
    showAs: "busy",
    isOwn: false,
    canEdit: false,
  },
  {
    id: "pwa-review",
    userId: "user-elena-vargas",
    title: "Revisión PWA Android/iOS",
    startTime: at(1, 11),
    endTime: at(1, 12),
    location: "Remoto",
    status: "confirmed",
    showAs: "busy",
    isOwn: true,
    canEdit: true,
  },
  {
    id: "weekly-close",
    userId: "user-elena-vargas",
    title: "Cierre semanal (Serie)",
    startTime: at(3, 12),
    endTime: at(3, 12, 30),
    location: "Remoto",
    status: "confirmed",
    showAs: "busy",
    isOwn: true,
    canEdit: true,
    recurrenceFrequency: "weekly",
  },
  {
    id: "tls-audit",
    userId: "security-team",
    title: "Auditoría TLS y rotación DKIM",
    startTime: at(1, 16),
    endTime: at(1, 16, 45),
    location: "Remoto",
    status: "confirmed",
    showAs: "busy",
    isOwn: false,
    canEdit: false,
  },
  {
    id: "maintenance-window",
    userId: "user-elena-vargas",
    title: "Ventana mantenimiento MX (14–15 dic)",
    startTime: at(0, 0),
    endTime: at(1, 0),
    location: "Infraestructura Miautrix",
    status: "confirmed",
    showAs: "out_of_office",
    isOwn: true,
    canEdit: true,
    description: "Día sin reuniones",
  },
];

export const mockRules: SieveFilterRule[] = [
  {
    id: "rule-contracts",
    name: "Mover contratos a Contratos 2026",
    field: "subject",
    comparator: "contains",
    value: "Contrato",
    action: "fileinto",
    targetFolder: "folder-contracts-2026",
    active: true,
  },
  {
    id: "rule-monitoring",
    name: "Alertas de monitorización",
    field: "from",
    comparator: "is",
    value: "infra@miautrix.com",
    action: "addflag",
    active: true,
  },
  {
    id: "rule-archive-old",
    name: "Archivar notificaciones",
    field: "header",
    comparator: "exists",
    value: "List-Id",
    action: "fileinto",
    targetFolder: "folder-archive",
    active: false,
  },
];

export const mockSignatures: MailSignature[] = [
  {
    id: "signature-elena",
    name: "Corporativa Miautrix",
    contentText: "Elena Vargas\nArquitectura de Plataformas · Miautrix Secure Mail\n+34 612 340 891",
    contentHtml:
      "<p><strong>Elena Vargas</strong><br/>Arquitectura de Plataformas · Miautrix Secure Mail<br/>+34 612 340 891</p>",
    isDefault: true,
  },
  {
    id: "signature-short",
    name: "Soporte Técnico (Compacta)",
    contentText: "Elena Vargas · Miautrix",
    contentHtml: "<p>Elena Vargas · Miautrix</p>",
    isDefault: false,
  },
];

export const mockDevices = [
  {
    id: "device-pixel-pwa",
    name: "Pixel 9 Pro · PWA Android",
    createdAt: receivedAt(42, 9),
    lastUsedAt: receivedAt(0, 14),
  },
  {
    id: "device-iphone",
    name: "iPhone 16 Pro · Miautrix PWA",
    createdAt: receivedAt(18, 13),
    lastUsedAt: receivedAt(1, 20),
  },
];

export const mockScripts = [
  {
    id: "script-vacation",
    name: "Respuesta fuera de oficina",
    active: true,
    content:
      'require ["vacation"];\nvacation :days 1 :subject "Fuera de la oficina" text:\nGracias por tu mensaje. Estaré fuera de la oficina hasta el 4 de enero. Para incidencias urgentes escribe a soporte@miautrix.com.\n.;',
  },
];

export const mockMfa = {
  enabled: true,
  enabledAt: receivedAt(90, 10),
  recoveryCodesRemaining: 8,
};
export const mockAttachmentNames = [
  "att-audit-report", "att-audit-topology", "att-deploy-invite", "att-contract", "att-maintenance-calendar", "contrato-pdf", "diagrama-png", "presupuesto-xlsx",
];
export const mockCalendarDirectory = [
  {
    user_id: "user-elena-vargas",
    display_name: "Elena Vargas",
    email: "elena.vargas@miautrix.com",
    kind: "user",
  },
  {
    user_id: "user-carlos-ruiz",
    display_name: "Carlos Ruiz",
    email: "carlos.ruiz@miautrix.com",
    kind: "user",
  },
  {
    user_id: "user-sofia-navarro",
    display_name: "Sofía Navarro",
    email: "sofia.navarro@miautrix.com",
    kind: "user",
  },
  {
    user_id: "room-virtual-miautrix",
    display_name: "Sala Virtual Miautrix",
    email: "sala.virtual@miautrix.com",
    kind: "resource",
  },
];
