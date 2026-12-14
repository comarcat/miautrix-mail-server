import { Button } from '../ui';
import { useI18n } from '../../i18n';

interface Props {
  plainMode: boolean; onTogglePlain: () => void; onCommand: (command: string) => void;
  onItalic: () => void; onLink: () => void; onAttach: () => void; onImage: () => void;
}

export function ComposeToolbar({ plainMode, onTogglePlain, onCommand, onItalic, onLink, onAttach, onImage }: Props) {
  const { t } = useI18n();
  return <div className="compose-toolbar" role="toolbar" aria-label={t('compose.formatting')}>
    <Button type="button" variant="ghost" aria-pressed={plainMode} onClick={onTogglePlain}>{plainMode ? t('compose.richText') : t('compose.plainText')}</Button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.bold')} aria-label={t('compose.bold')}
      onMouseDown={(event) => { event.preventDefault(); onCommand('bold'); }}>
      <img src="/images/icons/webmail/bold.png" alt="" />
    </button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.italic')} aria-label={t('compose.italic')} onMouseDown={(event) => { event.preventDefault(); onItalic(); }}><img src="/images/icons/webmail/italic.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.underline')} aria-label={t('compose.underline')} onMouseDown={(event) => { event.preventDefault(); onCommand('underline'); }}><img src="/images/icons/webmail/underline.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.bulletedList')} aria-label={t('compose.bulletedList')} onMouseDown={(event) => { event.preventDefault(); onCommand('insertUnorderedList'); }}><img src="/images/icons/webmail/unordered-list.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.numberedList')} aria-label={t('compose.numberedList')} onMouseDown={(event) => { event.preventDefault(); onCommand('insertOrderedList'); }}><img src="/images/icons/webmail/ordered-list.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.link')} aria-label={t('compose.link')} onClick={onLink}><img src="/images/icons/webmail/link.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" title={t('compose.attach')} aria-label={t('compose.attach')} onClick={onAttach}><img src="/images/icons/webmail/attach-file.png" alt="" /></button>
    <button type="button" className="wm-tool-btn" disabled={plainMode} title={t('compose.insertImage')} aria-label={t('compose.insertImage')} onClick={onImage}><img src="/images/icons/webmail/insert-image.png" alt="" /></button>
  </div>;
}
