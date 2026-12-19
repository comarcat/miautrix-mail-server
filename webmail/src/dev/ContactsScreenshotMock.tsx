import { Shell } from '../app/Shell';
import { ContactsView } from '../components/ContactsView';
import type { Contact } from '../types';

const contacts: Contact[] = [
  { id: 'dev-c1', name: 'Carlos Ruiz', email: 'carlos.ruiz@northwind.test', organization: 'Northwind', department: 'Product', phone: '+1 555 0132', book: 'personal' },
  { id: 'dev-c2', name: 'Laura Méndez', email: 'laura.mendez@miautrix.test', organization: 'Miautrix', department: 'Customer success', phone: '+1 555 0144', book: 'personal' },
  { id: 'dev-c3', name: 'Morgan Lee', email: 'morgan.lee@contoso.test', organization: 'Contoso', department: 'Design', phone: '+1 555 0183', book: 'personal' },
  { id: 'dev-c4', name: 'Casey Quinn', email: 'casey.quinn@miautrix.test', organization: 'Miautrix', department: 'Engineering', phone: '+1 555 0108', book: 'directory', kind: 'user', canEdit: false },
  { id: 'dev-c5', name: 'Jordan Park', email: 'jordan.park@miautrix.test', organization: 'Miautrix', department: 'Operations', phone: '+1 555 0116', book: 'directory', kind: 'user', canEdit: false },
];

export function ContactsScreenshotMock() {
  const mode = new URLSearchParams(window.location.search).get('e5-screen');
  return <Shell activeTab="contacts" onNavigate={() => undefined} onCompose={() => undefined} email="alex.morgan@miautrix.test" onSignOut={() => undefined} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: () => {}, onMoveMessage: () => {}, onMoveFolder: async () => {}, onCreateFolder: async () => {}, onRenameFolder: async () => {}, onDeleteFolderWithConfirm: () => {} }} folderTitle="Contactos" unreadCount={0} searchQuery="" onSearchQueryChange={() => {}} messageFilter={null} onMessageFilterChange={() => {}} unreadVirtualCount={0} flaggedVirtualCount={0} pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: () => {}, dismiss: () => {} }}>
    <ContactsView contacts={contacts} onContactsChanged={() => undefined} onEmailContact={() => undefined} previewMode={mode === 'create' || mode === 'detail' ? mode : undefined} />
  </Shell>;
}
