import { Bold, Italic, Underline, List, ListOrdered, Link, Paperclip, Image } from 'lucide-react';
import { Button } from '../ui';
import { useI18n } from '../../i18n';

interface Props {
  plainMode: boolean; onTogglePlain: () => void; onCommand: (command: string) => void;
  onItalic: () => void; onLink: () => void; onAttach: () => void; onImage: () => void;
}

export function ComposeToolbar({ plainMode, onTogglePlain, onCommand, onItalic, onLink, onAttach, onImage }: Props) {
  const { t } = useI18n();
  return <div className="compose-toolbar flex items-center gap-gutter-xs px-gutter-md py-gutter-sm border-y border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-x-auto" role="toolbar" aria-label={t('compose.formatting')}>
    <Button className="hidden" type="button" variant="ghost" aria-pressed={plainMode} onClick={onTogglePlain}>{plainMode ? t('compose.richText') : t('compose.plainText')}</Button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.bold')} aria-label={t('compose.bold')}
      onMouseDown={(event) => { event.preventDefault(); onCommand('bold'); }}>
      <Bold aria-hidden="true" />
    </button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.italic')} aria-label={t('compose.italic')} onMouseDown={(event) => { event.preventDefault(); onItalic(); }}><Italic aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.underline')} aria-label={t('compose.underline')} onMouseDown={(event) => { event.preventDefault(); onCommand('underline'); }}><Underline aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.bulletedList')} aria-label={t('compose.bulletedList')} onMouseDown={(event) => { event.preventDefault(); onCommand('insertUnorderedList'); }}><List aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.numberedList')} aria-label={t('compose.numberedList')} onMouseDown={(event) => { event.preventDefault(); onCommand('insertOrderedList'); }}><ListOrdered aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.link')} aria-label={t('compose.link')} onClick={onLink}><Link aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" title={t('compose.attach')} aria-label={t('compose.attach')} onClick={onAttach}><Paperclip aria-hidden="true" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.insertImage')} aria-label={t('compose.insertImage')} onClick={onImage}><Image aria-hidden="true" /></button>
  </div>;
}
