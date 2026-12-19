import { useEffect } from 'react';
import { Shell } from '../app/Shell';
import { CalendarView } from '../components/CalendarView';
import type { CalendarEvent, DirectoryParticipant, Subscription } from '../types';
import { referenceClock } from './fixtures';
import { referenceCalendarDetailEvent } from './fixtures/calendar';

// Development-only fixture used to review the E4 screens without a test account.
// App.tsx only renders this component from import.meta.env.DEV.
const viewer = { id: 'preview-user', email: 'elena.vargas@miautrix.com' };
const monday = () => {
  const day = new Date(referenceClock);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
};
const at = (dayOffset: number, hour: number, minutes = 0) => {
  const value = monday();
  value.setDate(value.getDate() + dayOffset);
  value.setHours(hour, minutes, 0, 0);
  return value.toISOString();
};

const events: CalendarEvent[] = [
  {
    id: 'maintenance-window', userId: viewer.id, title: 'Ventana mantenimiento MX',
    startTime: at(0, 0), endTime: at(1, 0), location: 'Infraestructura Miautrix',
    organizer: viewer.email, status: 'confirmed', visibility: 'public', showAs: 'out_of_office',
    description: 'Ventana de mantenimiento de infraestructura. Día sin reuniones.', isOwn: true, canEdit: true,
  },
  {
    id: 'carlos-busy', userId: 'carlos-ruiz', title: 'Carlos Ruiz: Ocupado',
    startTime: at(1, 9), endTime: at(1, 10), organizer: 'carlos.ruiz@miautrix.com',
    status: 'confirmed', visibility: 'private', showAs: 'busy', isOwn: false, canEdit: false,
  },
  {
    id: 'deploy-review', userId: 'carlos-ruiz', title: 'Revisión de despliegue v2.7',
    startTime: at(0, 10), endTime: at(0, 10, 45), location: 'Sala Virtual Miautrix',
    organizer: 'carlos.ruiz@miautrix.com', status: 'confirmed', visibility: 'public', showAs: 'busy',
    description: 'Revisar el despliegue v2.7 y confirmar la ventana de mantenimiento.', isOwn: false, canEdit: false,
    attendees: [
      { id: 'a1', email: 'carlos.ruiz@miautrix.com', displayName: 'Carlos Ruiz', role: 'required', isExternal: false, responseStatus: 'accepted' },
      { id: 'a2', email: viewer.email, displayName: 'Elena Vargas', role: 'required', isExternal: false, responseStatus: 'needs_action' },
    ],
  },
  {
    id: 'security-sync', userId: 'security-team', title: 'Sincronización Seguridad',
    startTime: at(2, 10), endTime: at(2, 11), location: 'Sala A', organizer: 'seguridad@miautrix.com',
    status: 'confirmed', visibility: 'public', showAs: 'busy', isOwn: false,
    attendees: [{ id: 'self', email: viewer.email, displayName: 'Elena Vargas', role: 'required', isExternal: false, responseStatus: 'accepted' }],
  },
  {
    id: 'pwa-review', userId: viewer.id, title: 'Revisión PWA Android/iOS',
    startTime: at(3, 11), endTime: at(3, 12), location: 'Remoto', organizer: viewer.email,
    status: 'confirmed', visibility: 'public', showAs: 'busy', isOwn: true, canEdit: true,
  },
  {
    id: 'weekly-close', userId: viewer.id, title: 'Cierre semanal (Serie)',
    startTime: at(4, 12), endTime: at(4, 12, 30), location: 'Remoto', organizer: viewer.email,
    status: 'confirmed', visibility: 'private', showAs: 'busy', isOwn: true, canEdit: true,
    recurrenceFrequency: 'weekly', recurrenceInterval: 1,
  },
  {
    id: 'tls-audit', userId: 'security-team', title: 'Auditoría TLS y rotación DKIM',
    startTime: at(0, 16), endTime: at(0, 16, 45), location: 'Remoto', organizer: 'seguridad@miautrix.com',
    status: 'confirmed', visibility: 'public', showAs: 'busy', isOwn: false,
  },
];

const directory: DirectoryParticipant[] = [
  { userId: viewer.id, displayName: 'Elena Vargas', email: viewer.email, kind: 'user' },
  { userId: 'carlos-ruiz', displayName: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', kind: 'user' },
  { userId: 'security-team', displayName: 'Equipo de Seguridad Miautrix', email: 'seguridad@miautrix.com', kind: 'user' },
  { userId: 'preview-room', displayName: 'Sala Virtual Miautrix', email: 'sala.virtual@miautrix.com', kind: 'resource' },
];
const subscriptions: Subscription[] = [{ userId: 'carlos-ruiz', displayName: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com' }];
const previewData = { directory, subscriptions };

export function CalendarScreenshotMock() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('e4-view');
  const screen = params.get('screen') ?? '';
  const initialView = view === 'month' || view === 'agenda' ? view : 'week';
  useEffect(() => {
    const setInput = (input: HTMLInputElement | null, value: string) => {
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, value);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    if (screen === '17') {
      const timer = window.setTimeout(() => {
        const createButton = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Nuevo evento');
        createButton?.click();
        window.setTimeout(() => {
          const dialog = document.querySelector('[aria-labelledby="calendar-editor-title"]');
          setInput(dialog?.querySelector<HTMLInputElement>('input[placeholder="Título"]') ?? dialog?.querySelector<HTMLInputElement>('input:not([type])') ?? null, 'Revisión de despliegue v2.7');
          const times = [...(dialog?.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]') ?? [])];
          setInput(times[0] ?? null, '2026-12-14T10:00');
          setInput(times[1] ?? null, '2026-12-14T10:45');
          const email = dialog?.querySelector<HTMLInputElement>('input[placeholder*="correo" i]') ?? dialog?.querySelector<HTMLInputElement>('input[placeholder*="email" i]');
          const addInvitee = (address: string, index: number) => window.setTimeout(() => {
            setInput(email ?? null, address);
            const add = [...(document.querySelector('[data-testid="calendar-create-dialog"]')?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((button) => button.textContent?.trim() === 'Add');
            add?.click();
          }, index * 120);
          ['elena.vargas@miautrix.com', 'carlos.ruiz@miautrix.com', 'sofia.navarro@miautrix.com'].forEach(addInvitee);
          window.setTimeout(() => dialog?.setAttribute('data-fixture-seeded', 'true'), 400);
        }, 150);
      }, 250);
      return () => window.clearTimeout(timer);
    }

    if (screen === '29') {
      const timer = window.setTimeout(() => document.querySelector<HTMLElement>('[data-calendar-event-id="reference-calendar-detail"]')?.click(), 300);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [screen]);
  const initialDate = screen === '29' ? new Date(2027, 2, 18) : new Date(referenceClock);
  return <Shell activeTab="calendar" email={viewer.email} onNavigate={() => {}} onCompose={() => {}} onSignOut={() => {}} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: () => {}, onMoveMessage: () => {}, onMoveFolder: async () => {}, onCreateFolder: async () => {}, onRenameFolder: async () => {}, onDeleteFolderWithConfirm: () => {} }} folderTitle="Calendario" unreadCount={0} searchQuery="" onSearchQueryChange={() => {}} messageFilter={null} onMessageFilterChange={() => {}} unreadVirtualCount={0} flaggedVirtualCount={0} pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: () => {}, dismiss: () => {} }}>
    <CalendarView events={screen === '29' ? [...events, referenceCalendarDetailEvent] : events} onEventsChanged={() => {}} currentUserEmail={viewer.email} currentUserId={viewer.id} contacts={[]} initialView={initialView} initialDate={initialDate} previewData={previewData} />
  </Shell>;
}
