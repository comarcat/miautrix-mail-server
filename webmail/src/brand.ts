export const normalizeBaseUrl = (baseUrl: string) =>
  baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;

export const brand = {
  name: "Miautrix",
  productName: "Miautrix Webmail",
  logo: `${normalizeBaseUrl(import.meta.env.BASE_URL)}images/LogoIcon.png`,
} as const;
