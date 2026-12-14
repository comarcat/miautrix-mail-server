import type { MailSignature, SendIdentity } from '../../types';
import { useI18n } from '../../i18n';

interface Account { id: string; address: string; name?: string }
interface Props {
  accounts: Account[]; identities: SendIdentity[]; defaultAccountId: string; selectedAddress: string;
  signatureId: string; signatures: MailSignature[]; signatureByIdentity: Record<string, string>; onIdentity: (value: string) => void;
  onSignature: (value: string) => void;
}

export function ComposeIdentityHeader({ accounts, identities, defaultAccountId, selectedAddress, signatureId, signatures, signatureByIdentity, onIdentity, onSignature }: Props) {
  const { t } = useI18n();
  const defaultSignatureId = signatures.find((signature) => signature.isDefault)?.id ?? signatures[0]?.id ?? '';
  const signatureLabel = (address: string) => signatures.find((signature) => signature.id === (signatureByIdentity[address] ?? defaultSignatureId))?.name ?? t('compose.noSignature');
  const selectedIdentityValue = accounts.find((account) => account.address === selectedAddress)?.id ?? selectedAddress;
  return <div className="compose-identity-header">
    <label className="compose-identity-field"><span>{t('compose.from')}:</span>
      <select className="ui-field" aria-label={t('compose.from')} value={selectedIdentityValue} onChange={(event) => onIdentity(event.target.value)}>
        {accounts.map((account) => <option key={account.id} value={account.id}>
          {account.id === defaultAccountId ? `${t('compose.defaultIdentity')} · ` : ''}{account.name && account.name !== account.address ? `${account.name} <${account.address}>` : account.address} — {t('compose.signatureApplies', { name: signatureLabel(account.address) })}
        </option>)}
        {identities.filter((identity) => !accounts.some((account) => account.address === identity.address)).map((identity) => (
          <option key={identity.address} value={identity.address}>
            {identity.display_name ? `${identity.display_name} <${identity.address}>` : identity.address}
            {' — '}{t('compose.signatureApplies', { name: signatureLabel(identity.address) })}
          </option>
        ))}
      </select>
    </label>
    <label className="compose-identity-field"><span>{t('compose.signature')}:</span>
      <select className="ui-field" aria-label={t('compose.signature')} value={signatureId} onChange={(event) => onSignature(event.target.value)}>
        <option value="">{t('compose.noSignature')}</option>
        {signatures.map((signature) => <option key={signature.id} value={signature.id}>{t('compose.signatureApplies', { name: signature.name })}</option>)}
      </select>
    </label>
  </div>;
}
