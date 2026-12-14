import { useEffect } from 'react';
import { ComposerView } from '../components/ComposerView';
import { webmailClient } from '../components/WebmailApiClient';
import type { Contact, MailSignature, SendIdentity } from '../types';

const accounts = [
  { id: 'mailbox-demo', mailboxId: 'mailbox-demo', address: 'alex@miautrix.test', name: 'Alex Morgan' },
  { id: 'mailbox-demo:sales', mailboxId: 'mailbox-demo', address: 'sales@miautrix.test', name: 'Sales team' },
];
const contacts: Contact[] = [
  { id: 'c-1', name: 'Jordan Lee', email: 'jordan@northwind.test', organization: 'Northwind', book: 'personal' },
  { id: 'c-2', name: 'Casey Chen', email: 'casey@miautrix.test', organization: 'Miautrix', book: 'directory', kind: 'user' },
];
const signatures: MailSignature[] = [
  { id: 'sig-default', name: 'Alex Morgan', contentText: 'Alex Morgan · Miautrix', isDefault: true },
  { id: 'sig-sales', name: 'Sales team', contentText: 'Miautrix Sales', isDefault: false },
];
const identities: SendIdentity[] = [
  { address: 'alex@miautrix.test', kind: 'mailbox', display_name: 'Alex Morgan' },
  { address: 'sales@miautrix.test', kind: 'alias', display_name: 'Sales team' },
];

if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('mockComposer')) {
  webmailClient.getSignatures = async () => ({ data: signatures });
  webmailClient.getSendIdentities = async () => ({ data: identities });
}

export function ComposerScreenshotMock() {
  useEffect(() => {
    document.body.classList.add('compose-mock-body');
    return () => document.body.classList.remove('compose-mock-body');
  }, []);

  return <ComposerView
    accounts={accounts}
    defaultAccountId="mailbox-demo"
    contacts={contacts}
    initialState={{ mode: 'new', subject: 'Quarterly product update', bodyHtml: '<p>Hello Jordan,</p><p>Here is the latest product update for your team.</p>' }}
    onDiscardClick={() => undefined}
    onSendClick={async () => undefined}
  />;
}
