import { Shell } from '../app/Shell';
import { ContactsView } from '../components/ContactsView';
import type { Contact } from '../types';
import { referenceClock } from './fixtures';

const contacts: Contact[] = [
  { id: 'dev-c1', name: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', organization: 'Miautrix', department: 'Operaciones', phone: '+34 612 340 891', book: 'personal' },
  { id: 'dev-c2', name: 'Laura Méndez', email: 'laura.mendez@norte-sa.es', organization: 'Norte S.A.', department: 'Compras', phone: '+34 611 284 112', book: 'personal' },
  { id: 'dev-c3', name: 'Sofía Navarro', email: 'sofia.navarro@miautrix.com', organization: 'Miautrix', department: 'Seguridad', phone: '+34 610 775 209', book: 'personal' },
  { id: 'dev-c4', name: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', organization: 'Miautrix', department: 'Operaciones', phone: '+34 612 340 891', book: 'directory', kind: 'user', canEdit: false },
  { id: 'dev-c5', name: 'Laura Méndez', email: 'laura.mendez@norte-sa.es', organization: 'Norte S.A.', department: 'Compras', phone: '+34 611 284 112', book: 'directory', kind: 'user', canEdit: false },
];
for (let index = 5; index <= 29; index += 1) contacts.push({
  id: `dev-c${index}`, name: `Contacto Miautrix ${index}`, email: `contacto${index}@miautrix.com`,
  organization: 'Miautrix', department: 'Operaciones', book: 'personal',
});
for (let index = 3; index <= 142; index += 1) contacts.push({
  id: `dev-directory-${index}`, name: `Contacto de empresa ${index}`, email: `directorio${index}@miautrix.com`,
  organization: 'Miautrix', department: 'Operaciones', book: 'directory', kind: 'user', canEdit: false,
});

export function ContactsScreenshotMock() {
  void referenceClock;
  const mode = new URLSearchParams(window.location.search).get('e5-screen');
  return <Shell activeTab="contacts" onNavigate={() => undefined} onCompose={() => undefined} email="elena.vargas@miautrix.com" onSignOut={() => undefined} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: () => {}, onMoveMessage: () => {}, onMoveFolder: async () => {}, onCreateFolder: async () => {}, onRenameFolder: async () => {}, onDeleteFolderWithConfirm: () => {} }} folderTitle="Contactos" unreadCount={0} searchQuery="" onSearchQueryChange={() => {}} messageFilter={null} onMessageFilterChange={() => {}} unreadVirtualCount={0} flaggedVirtualCount={0} pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: () => {}, dismiss: () => {} }}>
    <ContactsView contacts={contacts} onContactsChanged={() => undefined} onEmailContact={() => undefined} previewMode={mode === 'create' || mode === 'detail' ? mode : undefined} />
  </Shell>;
}
