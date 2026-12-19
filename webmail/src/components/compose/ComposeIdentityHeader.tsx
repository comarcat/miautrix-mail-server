import { useState } from 'react';
import type { MailSignature, SendIdentity } from '../../types';
import { useI18n } from '../../i18n';
import { Select } from '../ui';
import { shellIcons } from '../ui/icons';

interface Account { id: string; address: string; name?: string }
interface Props {
  accounts: Account[]; identities: SendIdentity[]; defaultAccountId: string; selectedAddress: string;
  signatureId: string; signatures: MailSignature[]; signatureByIdentity: Record<string, string>; onIdentity: (value: string) => void;
  onSignature: (value: string) => void; initiallyOpen?: boolean;
}

export function ComposeIdentityHeader({ accounts, identities, defaultAccountId, selectedAddress, signatureId, signatures, signatureByIdentity, onIdentity, onSignature, initiallyOpen = false }: Props) {
  const { t } = useI18n();
  const mockPickerState = import.meta.env.DEV
    ? (window.history.state as { settingsFixture?: { screen?: string } } | null)?.settingsFixture?.screen === 'mailbox-identity'
    : false;
  const [open, setOpen] = useState(initiallyOpen || mockPickerState);
  const selectedIdentityValue = accounts.find((account) => account.address === selectedAddress)?.id ?? selectedAddress;
  const selectedAccount = accounts.find((account) => account.id === selectedIdentityValue);
  const defaultSignatureId = signatures.find((signature) => signature.isDefault)?.id ?? signatures[0]?.id ?? '';
  const identitySignatureName = (address: string) => signatures.find((signature) => signature.id === (signatureByIdentity[address] ?? defaultSignatureId))?.name ?? t('compose.noSignature');
  const ExpandIcon = shellIcons.expand_more;
  const CheckIcon = shellIcons.check;
  const allIdentities = [
    ...accounts.map((account) => ({ address: account.address, name: account.name ?? account.address, kind: 'mailbox' as const })),
    ...identities.filter((identity) => !accounts.some((account) => account.address === identity.address)).map((identity) => ({ address: identity.address, name: identity.display_name ?? identity.address, kind: identity.kind })),
  ];
  return <div className="compose-identity-header grid grid-cols-1 items-start gap-gutter-md border-b border-light-outline-variant bg-light-surface-container-low px-gutter-lg py-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low md:grid-cols-[minmax(0,1fr)_auto]">
    <div className="grid min-w-0 grid-cols-[56px_minmax(0,1fr)] items-center gap-gutter-md">
      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('compose.from')}:</span>
      <button type="button" aria-label={t('compose.from')} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex min-h-10 min-w-0 items-center justify-between gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-left font-mono text-mono-sm text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface">
        <span className="truncate">{selectedAccount?.name && selectedAccount.name !== selectedAccount.address ? `${selectedAccount.name} <${selectedAddress}>` : selectedAddress}</span><ExpandIcon className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div role="listbox" aria-label={t('compose.identityPickerLabel')} className="col-span-2 ml-[72px] w-full max-w-[492px] overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest shadow-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
        {allIdentities.map((identity) => { const selected = selectedAddress === identity.address; const isDefault = identity.address === accounts.find((account) => account.id === defaultAccountId)?.address; return <button key={identity.address} type="button" role="option" aria-selected={selected} onClick={() => { onIdentity(identity.address); setOpen(false); }} className={`flex w-full items-center justify-between gap-gutter-md border-b border-light-outline-variant px-gutter-md py-gutter-md text-left last:border-b-0 hover:bg-light-surface-container-low dark:border-dark-outline-variant ${selected ? 'bg-light-surface-container-high' : ''}`}>
          <span className="min-w-0"><span className="block truncate font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{identity.name} &lt;{identity.address}&gt; {isDefault && <span className="rounded bg-light-secondary-container px-gutter-xs py-0.5 font-label text-label-sm text-light-on-secondary-container">{t('compose.defaultIdentity')}</span>}</span><span className="block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('compose.signatureForIdentity', { name: identitySignatureName(identity.address) })}</span></span>{selected && <CheckIcon className="size-5 shrink-0 text-light-secondary" aria-hidden="true" />}
        </button>; })}
      </div>}
    </div>
    <label className="flex items-center gap-gutter-sm"><span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('compose.signature')}:</span><Select className="h-8 min-h-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-0 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary" aria-label={t('compose.signature')} value={signatureId} onChange={(event) => onSignature(event.target.value)}><option value="">{t('compose.noSignature')}</option>{signatures.map((signature) => <option key={signature.id} value={signature.id}>{signature.name}</option>)}</Select></label>
  </div>;
}
