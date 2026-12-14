import { Button, TextField } from '../ui';
import { useI18n } from '../../i18n';

interface Props {
  open: boolean; value: string; error: string | null;
  onChange: (value: string) => void; onApply: (percent: number) => void; onAuto: () => void; onClose: () => void;
}

export function ComposeImageTools({ open, value, error, onChange, onApply, onAuto, onClose }: Props) {
  const { t } = useI18n();
  if (!open) return null;
  const applyValue = () => {
    const percent = Number.parseFloat(value);
    if (!Number.isFinite(percent) || percent < 1 || percent > 100) return;
    onApply(percent);
  };
  return <section className="compose-image-tools" aria-label={t('compose.resizeImage')}>
    <strong>{t('compose.resizeImage')}</strong>
    <div className="compose-image-presets">
      {[25, 50, 100].map((percent) => <Button type="button" variant="secondary" key={percent} onClick={() => onApply(percent)}>{percent}%</Button>)}
      <Button type="button" variant="secondary" onClick={onAuto}>{t('compose.auto')}</Button>
    </div>
    <label className="compose-image-custom"><span>{t('compose.customPercent')}</span>
      <TextField type="number" min="1" max="100" value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applyValue(); }} />
    </label>
    {error && <p className="compose-image-error" role="alert">{error}</p>}
    <div className="compose-image-actions">
      <Button type="button" variant="primary" onClick={applyValue}>{t('compose.apply')}</Button>
      <Button type="button" variant="ghost" onClick={onClose}>{t('compose.close')}</Button>
    </div>
  </section>;
}
