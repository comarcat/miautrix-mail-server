import { useState } from "react";
import { I18nProvider } from "../../i18n";
import { LoginView } from "../../components/LoginView";
import { PwaInstallPrompt } from "../../components/pwa/PwaInstallPrompt";
import { PwaNotificationPrompt } from "../../components/pwa/PwaNotificationPrompt";
import { PwaOfflineNotice } from "../../components/pwa/PwaOfflineNotice";
import { SystemNotices } from "../../components/SystemNotices";
import { Dialog } from "../../components/ui/Dialog";
import { Button } from "../../components/ui/Button";
import { shellIcons } from "../../components/ui/icons";
import type { BeforeInstallPromptEvent } from "../../pwa/types";

const installPrompt = {
  prompt: async () => undefined,
  userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
} as BeforeInstallPromptEvent;

function InstallScreen() {
  const [open, setOpen] = useState(true);
  const [noticeOpen, setNoticeOpen] = useState(true);
  const dismiss = () => setOpen(false);
  const Dots = shellIcons.menu;
  return <div className="relative min-h-screen bg-light-surface text-light-on-surface">
    <header className="sticky top-0 z-10 flex items-center justify-between border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm"><div className="flex items-center gap-gutter-sm"><Dots size={20} aria-hidden="true" /><span className="font-headline text-title-md text-light-primary">Bandeja de entrada</span></div><span className="flex size-8 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary">EV</span></header>
    <main className="flex flex-col gap-gutter-md p-gutter-md pb-96">
      {noticeOpen && <PwaNotificationPrompt onDismiss={() => setNoticeOpen(false)} />}
      <div className="divide-y divide-light-outline-variant rounded-md border border-light-outline-variant bg-light-surface-container-lowest"><div className="flex flex-col gap-gutter-xs p-gutter-md"><div className="flex items-center justify-between"><span className="font-body text-title-sm text-light-primary">Equipo de Seguridad Miautrix</span><span className="font-mono text-mono-sm">14:20</span></div><span className="font-label text-label-md">Auditoría de seguridad Q4</span></div><div className="flex flex-col gap-gutter-xs p-gutter-md"><div className="flex items-center justify-between"><span className="font-body text-title-sm">Carlos Ruiz</span><span className="font-mono text-mono-sm">11:45</span></div><span className="font-label text-label-md">Invitación: Revisión de despliegue v2.7</span></div></div>
    </main>
    {open && <PwaInstallPrompt installPrompt={installPrompt} ios={false} onInstall={dismiss} onDismiss={dismiss} />}
  </div>;
}

function NoticesScreen() {
  const CloudOff = shellIcons.cloudOff;
  const Lock = shellIcons.security;
  const Mail = shellIcons.mail;
  const Contacts = shellIcons.contacts;
  const Calendar = shellIcons.calendar_month;
  const Settings = shellIcons.tune;
  const Verified = shellIcons.verified;
  return <div className="min-h-screen bg-light-surface text-light-on-surface">
    <header className="flex h-14 items-center justify-between gap-gutter-lg border-b border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg"><div className="flex items-center gap-gutter-xl"><a className="flex items-center gap-gutter-sm" href="#correo"><Verified size={28} className="text-light-primary" aria-hidden="true" /><span className="font-headline text-title-md text-light-primary tracking-tight">MIAUTRIX</span></a><nav className="hidden items-center gap-gutter-xs font-label text-label-lg text-light-on-surface-variant sm:flex"><span className="inline-flex items-center gap-gutter-xs rounded bg-light-surface-container-high px-gutter-md py-gutter-xs text-light-primary"><Mail size={16} aria-hidden="true" />Correo</span><span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs"><Contacts size={16} aria-hidden="true" />Contactos</span><span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs"><Calendar size={16} aria-hidden="true" />Calendario</span><span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs"><Settings size={16} aria-hidden="true" />Ajustes</span></nav></div><div className="flex items-center gap-gutter-sm"><span className="flex size-7 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary">EV</span><span className="font-mono text-mono-sm">elena.vargas@miautrix.com</span></div></header>
    <PwaOfflineNotice online={false} />
    <SystemNotices updateAvailable onReload={() => window.location.reload()} />
    <div className="grid min-h-[70vh] grid-cols-[260px_380px_1fr] opacity-40 max-sm:grid-cols-1"><aside className="flex flex-col gap-gutter-sm border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md"><span className="rounded bg-light-secondary p-gutter-sm text-center text-light-on-secondary">Nuevo mensaje</span><span className="rounded bg-light-surface-container-highest p-gutter-sm">Bandeja de entrada (12)</span><span>Borradores (2)</span><span>Enviados</span></aside><section className="divide-y divide-light-outline-variant border-r border-light-outline-variant"><div className="p-gutter-lg"><b>Equipo de Seguridad Miautrix</b><br />Auditoría de seguridad Q4</div><div className="p-gutter-lg">Carlos Ruiz<br />Invitación: Revisión de despliegue v2.7</div></section><main className="bg-light-surface-container-lowest p-gutter-xl"><h1 className="font-headline text-headline-md text-light-primary">Auditoría de seguridad Q4 — Certificados TLS</h1></main></div>
    <Dialog open title="Tu sesión ha expirado" ariaLabel="Tu sesión ha expirado" hideHeader onClose={() => undefined} className="max-w-md"><div className="flex items-start gap-gutter-md p-gutter-xl"><div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-light-error-container text-light-on-error-container"><Lock size={20} aria-hidden="true" /></div><div className="flex flex-col gap-gutter-xs"><h2 className="font-headline text-title-lg text-light-primary">Tu sesión ha expirado</h2><p className="font-body text-body-md text-light-on-surface-variant">Por seguridad, vuelve a iniciar sesión. Tu borrador se guardó.</p></div></div><div className="flex justify-end px-gutter-xl pb-gutter-xl"><Button className="h-9 min-h-9 py-0">Iniciar sesión</Button></div></Dialog>
    <div role="status" className="fixed bottom-6 right-6 z-40 flex items-center gap-gutter-lg rounded-md bg-light-inverse-surface px-gutter-lg py-gutter-md text-light-inverse-on-surface shadow-xl"><div className="flex items-center gap-gutter-sm"><CloudOff size={18} className="text-dark-secondary" aria-hidden="true" /><span className="font-body text-body-md">Mensaje en cola: se enviará al recuperar la conexión</span></div><Button variant="ghost" className="text-dark-secondary">Deshacer</Button></div>
  </div>;
}

export function R6Screen({ screen }: { screen: string }) {
  return <I18nProvider>{screen === "03" || screen === "04" ? <LoginView onLoginSuccess={() => undefined} /> : screen === "27" ? <InstallScreen /> : <NoticesScreen />}</I18nProvider>;
}
