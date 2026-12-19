export const settingsScreenFixtures = {
    "11": { screen: "settings", language: "es", theme: "light", refreshInterval: "1m", recentRule: "Mover contratos a Contratos 2026" },
  "12": { screen: "settings-mobile", language: "es", theme: "light", notifications: "unavailable" },
  "20": { screen: "signatures-ooo", signatureName: "Corporativa Miautrix", signatureHtml: "<p><strong>Elena Vargas</strong><br>Arquitectura de Plataformas · Miautrix Secure Mail<br>+34 612 340 891</p>", from: "2026-12-24", until: "2027-01-04", days: 3, subject: "Fuera de oficina hasta el 4 de enero", message: "Gracias por tu mensaje. Estaré fuera de la oficina hasta el 4 de enero. Para incidencias urgentes escribe a soporte@miautrix.com.", enabled: true },
  "25": { screen: "folders", systemFolders: ["inbox", "sent", "archive", "trash"], personalFolders: ["Clientes", "Acme", "Globex", "Facturas"], folders: [
    { id: "s-inbox", name: "Bandeja de entrada", role: "inbox", parent_id: null, unread_count: 0, total_count: 1240 },
    { id: "s-sent", name: "Enviados", role: "sent", parent_id: null, unread_count: 0, total_count: 812 },
    { id: "s-archive", name: "Archivo", role: "archive", parent_id: null, unread_count: 0, total_count: 3490 },
    { id: "s-trash", name: "Papelera", role: "trash", parent_id: null, unread_count: 0, total_count: 18 },
    { id: "p-clientes", name: "Clientes", role: "custom", parent_id: null, unread_count: 0, total_count: 214 },
    { id: "p-acme", name: "Acme", role: "custom", parent_id: "p-clientes", unread_count: 0, total_count: 96 },
    { id: "p-globex", name: "Globex", role: "custom", parent_id: "p-clientes", unread_count: 0, total_count: 54 },
    { id: "p-proyectos", name: "Proyectos", role: "custom", parent_id: null, unread_count: 0, total_count: 0 },
    { id: "p-facturas", name: "Facturas", role: "custom", parent_id: null, unread_count: 0, total_count: 128 },
  ] },
  "26": { screen: "mailbox-identity", defaultAddress: "ana@empresa.com", alias: "a.perez@empresa.com", sharedAddress: "ventas@empresa.com" },
} as const;

export type SettingsScreenFixture = (typeof settingsScreenFixtures)[keyof typeof settingsScreenFixtures];
