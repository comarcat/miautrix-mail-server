import { Select } from "../ui";
import { shellIcons } from "../ui/icons";
import { ConnectedDevicesCard } from "./ConnectedDevicesCard";
import type { SieveFilterRule } from "../../types";

type Props = {
  email: string;
  language: string;
  setLanguage: (language: "es" | "en") => void;
  theme: string;
  setTheme: (theme: "light" | "dark" | "system") => void;
  refreshInterval: string;
  setRefreshInterval: (interval: string) => void;
  rule?: SieveFilterRule;
  openSection: (section: string) => void;
};

export function StitchSettingsLayout({ section, children }: { section: string; children: React.ReactNode }) {
  const links = [["generalLanguage", "settings", "General e idioma"], ["folders", "folder", "Carpetas"], ["security", "verified_user", "Seguridad y MFA"], ["devices", "devices", "Dispositivos y PWA"], ["rules", "filter_alt", "Reglas y Sieve"], ["signatures", "draw", "Firmas y fuera de oficina"], ["flagAlerts", "flag", "Alertas de bandera"]];
  return <div className="settings-page flex h-full min-h-0 flex-1 overflow-y-auto bg-light-surface text-light-on-surface"><div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 desk:grid-cols-[220px_minmax(0,1fr)]"><aside className="hidden min-h-0 flex-col gap-gutter-sm border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md desk:flex"><span className="px-gutter-sm font-label text-label-md text-light-on-surface-variant">Configuración</span><nav aria-label="Secciones de ajustes"><ul className="flex flex-col gap-gutter-xs">{links.map(([key, icon, label]) => { const Glyph = shellIcons[icon as keyof typeof shellIcons]; return <li key={key}><a href={`#settings-${key}`} aria-current={section === key ? "page" : undefined} className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded ${section === key ? "bg-light-surface-container-highest text-light-primary font-label text-label-lg" : "text-light-on-surface-variant hover:bg-light-surface-container font-body text-body-md"}`}><Glyph className="size-5" aria-hidden="true" /><span>{label}</span></a></li>; })}</ul></nav></aside>{children}</div></div>;
}

/** Stitch 11/12 settings content, rendered inside the production App/Shell. */
export function StitchSettingsContent({ email, language, setLanguage, theme, setTheme, refreshInterval, setRefreshInterval, rule, openSection }: Props) {
  const isMobile = window.localStorage.getItem("miautrix_webmail_visual_screen") === "12";
  if (isMobile) return <>
    <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between desk:hidden">
      <h1 className="font-headline text-title-md text-light-primary">Ajustes</h1><span className="font-mono text-mono-sm text-light-on-surface-variant">{email}</span>
    </header>
    <main className="flex-1 px-gutter-lg py-gutter-md flex flex-col gap-gutter-lg desk:hidden">
      <section className="flex flex-col gap-gutter-sm">
        <span className="font-label text-label-md text-light-on-surface-variant">Preferencias</span>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest divide-y divide-light-outline-variant">
          <div className="p-gutter-md flex items-center justify-between"><span className="font-body text-body-md">Idioma</span><Select aria-label="Idioma" className="max-w-40" value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">Español (ES)</option><option value="en">English (EN)</option></Select></div>
          <div className="p-gutter-md flex items-center justify-between"><span className="font-body text-body-md">Tema</span><div className="flex gap-gutter-xs">{(["light", "dark", "system"] as const).map((value) => <button type="button" key={value} aria-pressed={theme === value} onClick={() => setTheme(value)} className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm ${theme === value ? "bg-light-primary-container text-light-on-primary" : "text-light-primary"}`}>{value === "light" ? "Claro" : value === "dark" ? "Oscuro" : "Sistema"}</button>)}</div></div>
          <div className="p-gutter-md flex items-center justify-between"><span className="font-body text-body-md">Notificaciones PWA</span><span className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">Activas</span></div>
        </div>
      </section>
      <section className="flex flex-col gap-gutter-sm">
        <span className="font-label text-label-md text-light-on-surface-variant">Cuenta y seguridad</span>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest divide-y divide-light-outline-variant">
          {[["verified_user", "Autenticación MFA (TOTP)", "security"], ["devices", "Dispositivos y perfil Apple/Android", "devices"], ["filter_alt", "Reglas de correo y Sieve", "rules"], ["draw", "Firmas y fuera de oficina", "signatures"]].map(([icon, label, section]) => <a key={section} href={`#settings-${section}`} onClick={() => openSection(section)} className="p-gutter-md flex items-center justify-between"><span className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">{icon}</span><span className="font-body text-body-md">{label}</span></span><span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">chevron_right</span></a>)}
        </div>
      </section>
      <button type="button" onClick={() => void import("../WebmailApiClient").then(({ webmailClient }) => webmailClient.logout().finally(() => window.location.reload()))} className="w-full py-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error font-label text-label-lg">Cerrar sesión</button>
    </main>
  </>;

  return <main className="p-gutter-xl bg-light-surface-container-lowest">
    <div className="max-w-3xl flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-md">
        <div><h1 className="font-headline text-headline-md text-light-primary">General e idioma</h1><p className="font-body text-body-md text-light-on-surface-variant">Personaliza el idioma, apariencia, densidad de lectura y sincronización del servidor.</p></div>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low divide-y divide-light-outline-variant">
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">Idioma de la interfaz</span><span className="font-body text-body-sm text-light-on-surface-variant">Aplica a webmail, calendario y mensajes del sistema.</span></div><Select aria-label="Idioma de la interfaz" value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}><option value="es">Español (ES)</option><option value="en">English (EN)</option></Select></div>
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">Tema visual</span><span className="font-body text-body-sm text-light-on-surface-variant">Alterna entre modo claro, oscuro o automático del sistema.</span></div><div className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xs gap-gutter-xs">{(["light", "dark", "system"] as const).map((value) => <button type="button" key={value} aria-pressed={theme === value} onClick={() => setTheme(value)} className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm ${theme === value ? "bg-light-primary-container text-light-on-primary" : "text-light-on-surface-variant"}`}>{value === "light" ? "Claro" : value === "dark" ? "Oscuro" : "Sistema"}</button>)}</div></div>
          <div className="p-gutter-lg flex items-center justify-between gap-gutter-md"><div><span className="font-body text-title-sm text-light-on-surface block">Auto-refresco de bandeja</span><span className="font-body text-body-sm text-light-on-surface-variant">Intervalo de comprobación y notificaciones PWA.</span></div><Select aria-label="Intervalo de auto-refresco" value={refreshInterval} onChange={(event) => setRefreshInterval(event.target.value)}><option value="1m">1 minuto</option><option value="5m">5 minutos</option><option value="15m">15 minutos</option><option value="off">Desactivado</option></Select></div>
        </div>
      </section>
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between"><div><h2 className="font-headline text-title-lg text-light-primary">Reglas de filtrado recientes</h2><p className="font-body text-body-sm text-light-on-surface-variant">Ahora puedes editar, reordenar y enviar correos a tus carpetas personales.</p></div><button type="button" onClick={() => openSection("rules")} className="px-gutter-md py-gutter-xs rounded bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90">Nueva regla</button></div>
        <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low divide-y divide-light-outline-variant"><div className="p-gutter-md flex items-center justify-between gap-gutter-md"><div className="flex items-center gap-gutter-md"><span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">drag_indicator</span><div className="flex flex-col"><span className="font-body text-title-sm text-light-on-surface">{rule?.name ?? "Mover contratos a Contratos 2026"}</span><span className="font-mono text-mono-sm text-light-on-surface-variant">Si Asunto contiene “Contrato” → Carpeta: Clientes/Contratos 2026</span></div></div><div className="flex items-center gap-gutter-sm"><button type="button" onClick={() => openSection("rules")} aria-label="Editar regla" className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm">Editar</button><button type="button" aria-label="Eliminar regla" className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error font-label text-label-sm">Eliminar</button></div></div></div>
      </section>
      <section className="flex flex-col gap-gutter-md"><div className="flex items-center justify-between"><div><h2 className="font-headline text-title-lg text-light-primary">Dispositivos conectados y móvil</h2><p className="font-body text-body-sm text-light-on-surface-variant">Descarga el perfil de configuración para iPhone/Mac o genera un token de aplicación.</p></div><div className="flex items-center gap-gutter-sm"><button type="button" className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface">Perfil iPhone/Mac</button><button type="button" onClick={() => openSection("devices")} className="px-gutter-md py-gutter-xs rounded bg-light-primary-container text-light-on-primary font-label text-label-sm">Conectar dispositivo</button></div></div><ConnectedDevicesCard compact /></section>
    </div>
  </main>;
}
