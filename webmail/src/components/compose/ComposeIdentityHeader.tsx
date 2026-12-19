import { useState } from 'react';
import type { MailSignature, SendIdentity } from '../../types';
import { useI18n } from '../../i18n';
import { Select } from '../ui';

interface Account { id: string; address: string; name?: string }
interface Props {
  accounts: Account[]; identities: SendIdentity[]; defaultAccountId: string; selectedAddress: string;
  signatureId: string; signatures: MailSignature[]; signatureByIdentity: Record<string, string>; onIdentity: (value: string) => void;
  onSignature: (value: string) => void;
}

export function ComposeIdentityHeader({ accounts, identities, defaultAccountId, selectedAddress, signatureId, signatures, signatureByIdentity, onIdentity, onSignature }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(true);
  const visualIdentityPicker = import.meta.env.DEV && new URLSearchParams(window.location.search).get('mock') === '1' && window.localStorage.getItem('miautrix_webmail_visual_screen') === '26';
  const selectedIdentityValue = accounts.find((account) => account.address === selectedAddress)?.id ?? selectedAddress;
  const defaultSignatureId = signatures.find((signature) => signature.isDefault)?.id ?? signatures[0]?.id ?? '';
  const signatureLabel = (address: string) => signatures.find((signature) => signature.id === (signatureByIdentity[address] ?? defaultSignatureId))?.name ?? t('compose.noSignature');
  return <div className="compose-identity-header px-gutter-lg py-[10px] border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low grid grid-cols-1 md:grid-cols-[1fr_auto] items-center gap-gutter-md">
    <label className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-gutter-md"><span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('compose.from')}:</span>
      {visualIdentityPicker ? <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex items-center justify-between px-gutter-sm py-gutter-xs rounded border border-light-primary bg-light-surface-container-low text-light-on-surface"><span className="font-body text-body-md">{accounts.find((account) => account.id === selectedIdentityValue)?.name ?? selectedAddress} &lt;{selectedAddress}&gt;</span><span className="material-symbols-outlined text-title-sm" aria-hidden="true">{open ? 'expand_less' : 'expand_more'}</span></button> : <Select className="h-8 min-h-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-0 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary" aria-label={t('compose.from')} value={selectedIdentityValue} onChange={(event) => onIdentity(event.target.value)}>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.id === defaultAccountId ? `${t('compose.defaultIdentity')} · ` : ''}{account.name && account.name !== account.address ? `${account.name} <${account.address}>` : account.address}</option>)}
        {identities.filter((identity) => !accounts.some((account) => account.address === identity.address)).map((identity) => <option key={identity.address} value={identity.address}>{identity.display_name ? `${identity.display_name} <${identity.address}>` : identity.address}</option>)}
      </Select>}
    </label>
    <label className="flex items-center gap-gutter-sm"><span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t('compose.signature')}:</span><Select className="h-8 min-h-0 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-0 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary" aria-label={t('compose.signature')} value={signatureId} onChange={(event) => onSignature(event.target.value)}><option value="">{t('compose.noSignature')}</option>{signatures.map((signature) => <option key={signature.id} value={signature.id}>{signature.name}</option>)}</Select></label>
    {visualIdentityPicker && open && <div role="listbox" aria-label="Seleccionar identidad de envío" className="mt-gutter-xs ml-16 rounded-md border border-light-outline-variant bg-light-surface-container-lowest shadow-xl divide-y divide-light-outline-variant md:col-span-2">
      {identities.map((identity) => <button key={identity.address} type="button" role="option" aria-selected={selectedAddress === identity.address} onClick={() => onIdentity(identity.address)} className={`w-full px-gutter-md py-gutter-sm hover:bg-light-surface-container-low flex items-center justify-between text-left ${selectedAddress === identity.address ? 'bg-light-surface-container-high' : ''}`}><span><span className="block font-body text-body-md text-light-on-surface">{identity.display_name} &lt;{identity.address}&gt; {identity.kind === 'mailbox' && identity.address === accounts.find((account) => account.id === defaultAccountId)?.address && <span className="px-gutter-xs py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">Predeterminada</span>}</span><span className="font-body text-body-sm text-light-on-surface-variant">Firma: {signatureLabel(identity.address)}</span></span>{selectedAddress === identity.address && <span className="material-symbols-outlined text-title-md text-light-secondary" aria-hidden="true">check</span>}</button>)}
    </div>}
  </div>;
}
