export const mfaEnrollFixture = {
  setup: {
    secret: "JBSW Y3DP EHPK 3PXP",
    otpauthUri: "otpauth://totp/Miautrix:elena.vargas%40miautrix.com?secret=JBSWY3DPEHPK3PXP&issuer=Miautrix",
  },
  recoveryCodes: ["8F4K-29LM", "Q7P2-9X1C", "3N9B-7W4Z", "M5V1-8K3D", "H2J6-4R9T", "X8C4-1N7P", "W9L3-5B2M", "D4T7-6Y8F"],
};

export const deviceTokenFixture = {
  name: "iPhone 16 Pro",
  token: "mx_dev_9f8a2c4b7e1d0a5c8831f4",
};

export const rulesEditorFixture = [
  { id: "rule-contracts", name: "Mover contratos a Contratos 2026", field: "subject" as const, comparator: "contains" as const, value: "Contrato", action: "fileinto" as const, targetFolder: "folder-contracts-2026", active: true },
  { id: "rule-monitoring", name: "Alertas de monitorización", field: "from" as const, comparator: "is" as const, value: "infra@miautrix.com", action: "addflag" as const, active: false },
];
