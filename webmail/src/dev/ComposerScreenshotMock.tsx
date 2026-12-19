import { useEffect } from 'react';
import { ComposerView } from '../components/ComposerView';
import { webmailClient } from '../components/WebmailApiClient';
import type { Contact, MailSignature, SendIdentity } from '../types';
import { referenceClock } from './fixtures';

const accounts = [
  { id: 'mb-elena', mailboxId: 'mb-elena', address: 'elena.vargas@miautrix.com', name: 'Elena Vargas' },
  { id: 'mb-support', mailboxId: 'mb-support', address: 'soporte@miautrix.com', name: 'Soporte Miautrix' },
];
const contacts: Contact[] = [
  { id: 'c-carlos', name: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', organization: 'Miautrix', department: 'Operaciones', book: 'personal' },
  { id: 'c-sofia', name: 'Sofía Navarro', email: 'sofia.navarro@miautrix.com', organization: 'Miautrix', department: 'Seguridad', book: 'personal' },
];
const signatures: MailSignature[] = [
  { id: 'sig-corporate', name: 'Corporativa Miautrix', contentText: 'Elena Vargas\nArquitectura de Plataformas · Miautrix Secure Mail', isDefault: true },
  { id: 'sig-compact', name: 'Compacta', contentText: 'Elena Vargas · Miautrix', isDefault: false },
  { id: 'sig-none', name: 'Sin firma', contentText: '', isDefault: false },
];
const identities: SendIdentity[] = [
  { address: 'elena.vargas@miautrix.com', kind: 'mailbox', display_name: 'Elena Vargas' },
  { address: 'soporte@miautrix.com', kind: 'alias', display_name: 'Soporte Miautrix' },
];

const desktopBody = `<p>Hola Carlos y Sofía,</p><p>Comparto la lista final de comprobaciones antes del pase a producción de la v2.7:</p><ul class="list-disc pl-gutter-xl flex flex-col gap-gutter-xs"><li>Validación de cabeceras SPF, DKIM y alertas de Spam Suspect desde Rspamd.</li><li>Pruebas de instalación PWA y notificaciones push en Android e iOS.</li><li>Verificación del modo oscuro en lectura y bandejas compartidas.</li></ul><p>Adjunto el calendario de ventanas de mantenimiento.</p>`;
const mobileBody = `<p>Hola Carlos,</p><p>Te envío el calendario de ventanas de mantenimiento para la v2.7 y las pruebas de PWA en Android e iOS.</p>`;

if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('mockComposer')) {
  webmailClient.getSignatures = async () => ({ data: signatures });
  webmailClient.getSendIdentities = async () => ({ data: identities });
}

export function ComposerScreenshotMock() {
  void referenceClock;
  const mobile = new URLSearchParams(window.location.search).get('screen') === '08';
  useEffect(() => {
    document.body.classList.add('compose-mock-body');
    return () => document.body.classList.remove('compose-mock-body');
  }, []);

  return <ComposerView
    accounts={accounts}
    defaultAccountId="mb-elena"
    contacts={contacts}
    initialState={{ mode: 'new', to: mobile ? 'carlos.ruiz@miautrix.com' : 'carlos.ruiz@miautrix.com, sofia.navarro@miautrix.com', subject: mobile ? 'Planificación despliegue v2.7 y PWA' : 'Planificación despliegue Miautrix Webmail v2.7 y PWA', bodyHtml: mobile ? mobileBody : desktopBody, fromAddress: 'elena.vargas@miautrix.com', initialAutosaveStatus: 'Borrador autoguardado hace 12 s', attachments: [{ id: 'att-maintenance-calendar', name: mobile ? 'Ventanas_v27.pdf' : 'Ventanas_Mantenimiento_v27.pdf', size: 655360, contentType: 'application/pdf', blobId: '/api/v1/webmail/attachments/att-maintenance-calendar' }] }}
    onDiscardClick={() => undefined}
    onSendClick={async () => undefined}
  />;
}
