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
  return <section className="absolute z-10 top-3 right-3 grid gap-2 w-[min(320px,calc(100%-24px))] p-3 border border-light-outline-variant rounded-lg bg-light-surface-container-lowest shadow-lg" aria-label={t('compose.resizeImage')}>
    <strong>{t('compose.resizeImage')}</strong>
    <div className="flex flex-wrap gap-2">
      {[25, 50, 100].map((percent) => <Button type="button" variant="secondary" key={percent} onClick={() => onApply(percent)}>{percent}%</Button>)}
      <Button type="button" variant="secondary" onClick={onAuto}>{t('compose.auto')}</Button>
    </div>
    <label className="flex items-center gap-2"><span>{t('compose.customPercent')}</span>
      <TextField type="number" min="1" max="100" value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applyValue(); }} />
    </label>
    {error && <p className="text-light-error" role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="primary" onClick={applyValue}>{t('compose.apply')}</Button>
      <Button type="button" variant="ghost" onClick={onClose}>{t('compose.close')}</Button>
    </div>
  </section>;
}
