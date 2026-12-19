import { Shell } from '../app/Shell';
import { CalendarView } from '../components/CalendarView';
import type { CalendarEvent, DirectoryParticipant, Subscription } from '../types';

// Development-only fixture used to review the E4 screens without a test account.
// App.tsx only renders this component from import.meta.env.DEV.
const viewer = { id: 'preview-user', email: 'elena.vargas@miautrix.com' };
const monday = () => {
  const day = new Date();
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
    id: 'preview-own', userId: viewer.id, title: 'Revisión de despliegue v2.7',
    startTime: at(0, 10), endTime: at(0, 11), location: 'Sala Virtual Miautrix',
    organizer: viewer.email, status: 'confirmed', visibility: 'public', showAs: 'busy',
    description: 'Repasar el plan de entrega y confirmar responsables.', isOwn: true, canEdit: true,
    attendees: [
      { id: 'a1', email: 'casey@miautrix.com', displayName: 'Casey Quinn', role: 'required', isExternal: false, responseStatus: 'accepted' },
      { id: 'a2', email: 'sam@miautrix.com', displayName: 'Sam Rivera', role: 'required', isExternal: false, responseStatus: 'reschedule_proposed', proposedStartTime: at(0, 11), proposalNote: '¿Podemos empezar una hora más tarde?' },
    ],
  },
  {
    id: 'preview-pending', userId: 'preview-colleague', title: 'Revisión de seguridad',
    startTime: at(1, 14), endTime: at(1, 14, 45), location: 'Sala A', organizer: 'casey@miautrix.com',
    status: 'confirmed', visibility: 'public', showAs: 'busy', isOwn: false,
    attendees: [{ id: 'self', email: viewer.email, displayName: 'Elena Vargas', role: 'required', isExternal: false, responseStatus: 'needs_action' }],
  },
  {
    id: 'preview-busy', userId: 'preview-colleague', title: 'Busy', startTime: at(2, 9), endTime: at(2, 10),
    organizer: 'sam@miautrix.com', status: 'confirmed', visibility: 'private', showAs: 'busy', isOwn: false,
  },
  {
    id: 'preview-own-later', userId: viewer.id, title: 'Planificación de producto',
    startTime: at(3, 15), endTime: at(3, 16), location: 'Remoto', organizer: viewer.email,
    status: 'tentative', visibility: 'private', showAs: 'tentative', isOwn: true, canEdit: true,
  },
];

const directory: DirectoryParticipant[] = [
  { userId: viewer.id, displayName: 'Elena Vargas', email: viewer.email, kind: 'user' },
  { userId: 'preview-colleague', displayName: 'Casey Quinn', email: 'casey@miautrix.com', kind: 'user' },
  { userId: 'preview-room', displayName: 'Sala Virtual Miautrix', email: 'sala@miautrix.com', kind: 'resource' },
];
const subscriptions: Subscription[] = [{ userId: 'preview-colleague', displayName: 'Casey Quinn', email: 'casey@miautrix.com' }];
const previewData = { directory, subscriptions };

export function CalendarScreenshotMock() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('e4-view');
  const initialView = view === 'week' || view === 'agenda' ? view : 'month';
  return <Shell activeTab="calendar" email={viewer.email} onNavigate={() => {}} onCompose={() => {}} onSignOut={() => {}} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: () => {}, onMoveMessage: () => {}, onMoveFolder: async () => {}, onCreateFolder: async () => {}, onRenameFolder: async () => {}, onDeleteFolderWithConfirm: () => {} }} folderTitle="Calendario" unreadCount={0} searchQuery="" onSearchQueryChange={() => {}} messageFilter={null} onMessageFilterChange={() => {}} unreadVirtualCount={0} flaggedVirtualCount={0} pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: () => {}, dismiss: () => {} }}>
    <CalendarView events={events} onEventsChanged={() => {}} currentUserEmail={viewer.email} currentUserId={viewer.id} contacts={[]} initialView={initialView} previewData={previewData} />
  </Shell>;
}
