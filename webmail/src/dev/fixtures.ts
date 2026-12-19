import type {
  CalendarEvent,
  Contact,
  EmailMessage,
  MailboxAccount,
  MailSignature,
  SieveFilterRule,
} from "../types";

/** Stitch v2.7 screens use a fixed design capture date (Tuesday, 12 January 2027). */
export const referenceClock = new Date("2027-01-12T12:00:00.000Z");
export const visualScreens = [
  { id: "01", state: "reachable", view: "inbox" }, { id: "02", state: "reachable", view: "inbox" },
  { id: "03", state: "pending", view: "login-mfa" }, { id: "04", state: "pending", view: "login-mfa" },
  { id: "05", state: "reachable", view: "inbox" }, { id: "06", state: "reachable", view: "inbox" },
  { id: "07", state: "reachable", view: "compose" }, { id: "08", state: "reachable", view: "compose" },
  { id: "09", state: "reachable", view: "calendar" }, { id: "10", state: "reachable", view: "calendar" },
  { id: "11", state: "reachable", view: "settings" }, { id: "12", state: "reachable", view: "settings" },
  { id: "13", state: "reachable", view: "contacts" }, { id: "14", state: "reachable", view: "contacts" },
  { id: "15", state: "reachable", view: "read" }, ...Array.from({ length: 14 }, (_, i) => ({ id: String(i + 16).padStart(2, "0"), state: "pending", view: "state-specific" })),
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
    usedBytes: 3_247_718_400,
  },
  {
    id: "mb-sales",
    address: "ventas@miautrix.com",
    name: "Ventas",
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
      unread_count: 8,
      total_count: 30,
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
      total_count: 81,
    },
    {
      id: "folder-archive",
      name: "Archivo",
      role: "archive",
      parent_id: null,
      unread_count: 0,
      total_count: 214,
    },
    {
      id: "folder-junk",
      name: "Correo no deseado",
      role: "junk",
      parent_id: null,
      unread_count: 1,
      total_count: 4,
    },
    {
      id: "folder-trash",
      name: "Papelera",
      role: "trash",
      parent_id: null,
      unread_count: 0,
      total_count: 9,
    },
    {
      id: "folder-projects",
      name: "Proyectos",
      role: "custom",
      parent_id: null,
      unread_count: 2,
      total_count: 16,
    },
    {
      id: "folder-norte",
      name: "Cliente Norte",
      role: "custom",
      parent_id: "folder-projects",
      unread_count: 1,
      total_count: 7,
    },
    {
      id: "folder-team",
      name: "Equipo",
      role: "custom",
      parent_id: null,
      unread_count: 3,
      total_count: 22,
    },
  ],
  "mb-sales": [
    {
      id: "sales-inbox",
      name: "Bandeja de entrada",
      role: "inbox",
      parent_id: null,
      unread_count: 5,
      total_count: 42,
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
      unread_count: 12,
      total_count: 63,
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

const names = [
  ["Lucía Romero", "lucia.romero@miautrix.com"],
  ["Mateo Silva", "mateo.silva@miautrix.com"],
  ["Sofía Navarro", "sofia.navarro@miautrix.com"],
  ["Diego Torres", "diego.torres@miautrix.com"],
  ["Camila Ortega", "camila.ortega@miautrix.com"],
  ["Andrés Molina", "andres.molina@miautrix.com"],
  ["Valentina Cruz", "valentina.cruz@miautrix.com"],
];
const subjects = [
  "Propuesta para la reunión del jueves",
  "Actualización del proyecto Aurora",
  "Factura de servicios · noviembre",
  "Invitación: revisión trimestral del equipo",
  "Diseño final para aprobación",
  "Seguimiento de la cuenta Norte",
  "Resumen de la semana",
  "Documentación compartida contigo",
  "Confirmación de la reserva",
  "Ideas para la próxima campaña",
];

const receivedAt = (daysAgo: number, hour: number) => {
  const date = new Date(referenceClock);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 12, 0, 0);
  return date.toISOString();
};

const attachmentsFor = (index: number) => {
  if (index === 2)
    return [
      {
        id: "att-invoice-pdf",
        name: "factura-noviembre.pdf",
        size: 28_416,
        contentType: "application/pdf",
        blobId: "/api/v1/webmail/attachments/att-invoice-pdf",
      },
    ];
  if (index === 3)
    return [
      {
        id: "att-review-invitation-ics",
        name: "revision-trimestral.ics",
        size: 1_208,
        contentType: "text/calendar; method=REQUEST",
        blobId: "/api/v1/webmail/attachments/att-review-invitation-ics",
      },
    ];
  if (index === 5)
    return [
      {
        id: "att-mockup-png",
        name: "propuesta-campana.png",
        size: 18_204,
        contentType: "image/png",
        blobId: "/api/v1/webmail/attachments/att-mockup-png",
      },
    ];
  if (index === 9)
    return [
      {
        id: "att-agenda-pdf",
        name: "agenda-reunion.pdf",
        size: 31_502,
        contentType: "application/pdf",
        blobId: "/api/v1/webmail/attachments/att-agenda-pdf",
      },
      {
        id: "att-map-png",
        name: "sala-reunion.png",
        size: 12_890,
        contentType: "image/png",
        blobId: "/api/v1/webmail/attachments/att-map-png",
      },
    ];
  return [];
};

export const mockMessages: EmailMessage[] = Array.from(
  { length: 30 },
  (_, index) => {
    const [name, email] = names[index % names.length];
    const invitation = index === 3;
    return {
      id: `message-${String(index + 1).padStart(2, "0")}`,
      mailboxId: "mb-elena",
      folderId: "folder-inbox",
      from: { name, email },
      to: [{ name: "Elena Vargas", email: "elena.vargas@miautrix.com" }],
      cc:
        index === 6
          ? [{ name: "Mateo Silva", email: "mateo.silva@miautrix.com" }]
          : [],
      subject: invitation
        ? "Invitación: revisión trimestral del equipo"
        : subjects[index % subjects.length],
      snippet: `Hola Elena, te comparto los detalles y próximos pasos para ${subjects[index % subjects.length].toLowerCase()}.`,
      bodyHtml: `<h2>${subjects[index % subjects.length]}</h2><p>Hola Elena,</p><p>Te comparto una actualización del equipo. Hemos avanzado según lo previsto y dejamos aquí los puntos principales para que puedas revisarlos con calma.</p><ul><li>Los materiales ya están listos para revisión.</li><li>La fecha propuesta es el jueves a las 10:30.</li><li>Si tienes comentarios, responde a este mensaje.</li></ul><p>Un saludo,<br/>${name.split(" ")[0]}</p>`,
      bodyText: `Hola Elena, te comparto una actualización del equipo. Los materiales están listos para revisión. Un saludo, ${name.split(" ")[0]}.`,
      receivedAt: receivedAt(Math.floor(index / 4), 8 + (index % 9)),
      isUnread: [0, 2, 5, 7, 11, 14, 19, 25].includes(index),
      isFlagged: [0, 5, 14, 25].includes(index),
      flagColor:
        index === 0
          ? "red"
          : index === 5
            ? "blue"
            : index === 14
              ? "green"
              : index === 25
                ? "orange"
                : undefined,
      securityChecks: {
        spfPass: true,
        dkimPass: true,
        dmarcPass: true,
        tlsVersion: "TLS 1.3",
        spamScore: 0.2,
      },
      attachments: attachmentsFor(index),
      rawHeaders: "Received: by mail.miautrix.com; TLS1.3",
      ...(invitation
        ? {
            bodyHtml: `<h2>Revisión trimestral del equipo</h2><p>Hola Elena, te invitamos a nuestra revisión trimestral.</p><p><strong>Jueves, 10:30–11:30</strong><br/>Sala Roble · Planta 2</p><p>Confirma tu asistencia respondiendo a esta invitación.</p><div data-calendar-invite='{"method":"REQUEST","summary":"Revisión trimestral del equipo"}'></div>`,
          }
        : {}),
    };
  },
);

export const mockContacts: Contact[] = [
  {
    id: "contact-lucia",
    name: "Lucía Romero",
    email: "lucia.romero@miautrix.com",
    organization: "Miautrix",
    department: "Diseño",
    phone: "+34 600 123 456",
    book: "personal",
  },
  {
    id: "contact-mateo",
    name: "Mateo Silva",
    email: "mateo.silva@miautrix.com",
    organization: "Miautrix",
    department: "Producto",
    book: "personal",
  },
  {
    id: "contact-sofia",
    name: "Sofía Navarro",
    email: "sofia.navarro@miautrix.com",
    organization: "Miautrix",
    department: "Ventas",
    phone: "+34 600 987 321",
    book: "personal",
  },
  {
    id: "directory-diego",
    name: "Diego Torres",
    email: "diego.torres@miautrix.com",
    organization: "Miautrix",
    department: "Ingeniería",
    book: "directory",
  },
  {
    id: "directory-camila",
    name: "Camila Ortega",
    email: "camila.ortega@miautrix.com",
    organization: "Miautrix",
    department: "Atención al cliente",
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

const startOfWeek = () => {
  const date = new Date(referenceClock);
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
    id: "event-team-review",
    userId: "user-elena-vargas",
    title: "Revisión trimestral del equipo",
    startTime: at(3, 10, 30),
    endTime: at(3, 11, 30),
    location: "Sala Roble · Planta 2",
    organizer: "elena.vargas@miautrix.com",
    status: "confirmed",
    visibility: "private",
    showAs: "busy",
    attendees: [
      {
        id: "attendee-lucia",
        email: "lucia.romero@miautrix.com",
        displayName: "Lucía Romero",
        role: "required",
        isExternal: false,
        responseStatus: "accepted",
      },
    ],
    description:
      "Revisar avances y definir prioridades para el próximo trimestre.",
    isOwn: true,
    canEdit: true,
  },
  {
    id: "event-design",
    userId: "user-elena-vargas",
    title: "Revisión de diseño Aurora",
    startTime: at(1, 9),
    endTime: at(1, 10),
    location: "Videollamada",
    organizer: "sofia.navarro@miautrix.com",
    status: "confirmed",
    showAs: "busy",
    isOwn: true,
    canEdit: true,
  },
  {
    id: "event-lunch",
    userId: "user-elena-vargas",
    title: "Almuerzo con el equipo",
    startTime: at(2, 13),
    endTime: at(2, 14),
    location: "La Plaza",
    status: "tentative",
    showAs: "free",
    isOwn: true,
    canEdit: true,
  },
  {
    id: "event-offsite",
    userId: "user-elena-vargas",
    title: "Jornada de planificación",
    startTime: at(4, 0),
    endTime: at(5, 0),
    status: "confirmed",
    showAs: "busy",
    isOwn: true,
    canEdit: true,
    description: "Día completo · planificación y retrospectiva",
  },
  {
    id: "event-focus",
    userId: "user-elena-vargas",
    title: "Tiempo de concentración",
    startTime: at(0, 15),
    endTime: at(0, 16, 30),
    status: "confirmed",
    showAs: "busy",
    isOwn: true,
    canEdit: true,
  },
];

export const mockRules: SieveFilterRule[] = [
  {
    id: "rule-newsletter",
    name: "Boletines a Lecturas",
    field: "from",
    comparator: "contains",
    value: "boletin",
    action: "fileinto",
    targetFolder: "folder-projects",
    active: true,
  },
  {
    id: "rule-invoices",
    name: "Facturas destacadas",
    field: "subject",
    comparator: "contains",
    value: "factura",
    action: "addflag",
    active: true,
  },
  {
    id: "rule-old",
    name: "Archivo de notificaciones",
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
    name: "Personal",
    contentText: "Elena Vargas\nDirección de Producto · Miautrix",
    contentHtml:
      "<p><strong>Elena Vargas</strong><br/>Dirección de Producto · Miautrix</p>",
    isDefault: true,
  },
  {
    id: "signature-short",
    name: "Breve",
    contentText: "Elena Vargas · Miautrix",
    contentHtml: "<p>Elena Vargas · Miautrix</p>",
    isDefault: false,
  },
];

export const mockDevices = [
  {
    id: "device-macbook",
    name: "MacBook Pro · Chrome",
    createdAt: receivedAt(42, 9),
    lastUsedAt: receivedAt(0, 8),
  },
  {
    id: "device-iphone",
    name: "iPhone de Elena",
    createdAt: receivedAt(18, 13),
    lastUsedAt: receivedAt(1, 20),
  },
];

export const mockScripts = [
  {
    id: "script-vacation",
    name: "Out of office",
    active: true,
    content:
      'require ["vacation"];\nvacation :days 7 :subject "Fuera de la oficina" text:\nGracias por escribir. Responderé a mi regreso.\n.;',
  },
];

export const mockMfa = {
  enabled: true,
  enabledAt: receivedAt(90, 10),
  recoveryCodesRemaining: 7,
};
export const mockAttachmentNames = [
  "att-invoice-pdf",
  "att-review-invitation-ics",
  "att-agenda-pdf",
  "att-mockup-png",
  "att-map-png",
];
export const mockCalendarDirectory = [
  {
    user_id: "user-elena-vargas",
    display_name: "Elena Vargas",
    email: "elena.vargas@miautrix.com",
    kind: "user",
  },
  {
    user_id: "user-lucia",
    display_name: "Lucía Romero",
    email: "lucia.romero@miautrix.com",
    kind: "user",
  },
  {
    user_id: "room-roble",
    display_name: "Sala Roble",
    email: "sala.roble@miautrix.com",
    kind: "resource",
  },
];
