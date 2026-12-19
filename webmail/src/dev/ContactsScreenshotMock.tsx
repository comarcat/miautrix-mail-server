import { Shell } from '../app/Shell';
import { ContactsView } from '../components/ContactsView';
import { referenceClock } from './fixtures';
import { contactScreenshotFixtures } from './fixtures/contacts';

export function ContactsScreenshotMock() {
  void referenceClock;
  const mode = new URLSearchParams(window.location.search).get('e5-screen');
  return <Shell activeTab="contacts" onNavigate={() => undefined} onCompose={() => undefined} email="elena.vargas@miautrix.com" onSignOut={() => undefined} folders={{ mailboxes: [], sharedMailboxGroups: [], currentMailboxId: "", currentFolderId: "", canWriteCurrentMailbox: false, canManagePersonalFolders: false, onSelectFolder: () => {}, onMoveMessage: () => {}, onMoveFolder: async () => {}, onCreateFolder: async () => {}, onRenameFolder: async () => {}, onDeleteFolderWithConfirm: () => {} }} folderTitle="Contactos" unreadCount={0} searchQuery="" onSearchQueryChange={() => {}} messageFilter={null} onMessageFilterChange={() => {}} unreadVirtualCount={0} flaggedVirtualCount={0} pwa={{ show: false, prompt: null, ios: false, standalone: false, isOnline: true, install: () => {}, dismiss: () => {} }}>
    <ContactsView contacts={contactScreenshotFixtures} onContactsChanged={() => undefined} onEmailContact={() => undefined} previewMode={mode === 'create' || mode === 'detail' ? mode : 'list'} />
  </Shell>;
}
