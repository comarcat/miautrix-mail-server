import { composeIcons } from '../ui/icons';
import type { EmailAttachment } from '../../types';

interface Props {
  persisted: EmailAttachment[]; pending: File[]; error: string | null;
  formatSize: (size: number) => string; removePersisted: (attachment: EmailAttachment) => void;
  removePending: (index: number) => void; removeLabel: string; errorLabel: string; attachmentsLabel: string;
  showDropzone?: boolean; dropzoneLabel?: string; selectFilesLabel?: string; limitLabel?: string; onChooseFiles?: () => void;
}

export function ComposeAttachments({ persisted, pending, error, formatSize, removePersisted, removePending, removeLabel, errorLabel, attachmentsLabel, showDropzone, dropzoneLabel, selectFilesLabel, limitLabel, onChooseFiles }: Props) {
  const PdfIcon = composeIcons.picture_as_pdf;
  const CloseIcon = composeIcons.close;
  const UploadIcon = composeIcons.upload_file;
  return <section className="px-gutter-lg py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col gap-gutter-md" aria-label={attachmentsLabel}>
    {(persisted.length > 0 || pending.length > 0) && <div className="flex flex-wrap items-center gap-gutter-sm">
      {persisted.map((attachment) => <span key={attachment.id} className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-sm">
        <PdfIcon className="w-4 h-4 text-light-error" aria-hidden="true" /><span>{attachment.name}</span><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{formatSize(attachment.size)}</span><button type="button" aria-label={`${removeLabel}: ${attachment.name}`} className="text-light-on-surface-variant hover:text-light-error" onClick={() => removePersisted(attachment)}><CloseIcon className="w-4 h-4" /></button>
      </span>)}
      {pending.map((file, index) => <span key={`${file.name}-${index}`} className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-sm">
        <PdfIcon className="w-4 h-4 text-light-error" aria-hidden="true" /><span>{file.name}</span><span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{formatSize(file.size)}</span><button type="button" aria-label={`${removeLabel}: ${file.name}`} className="text-light-on-surface-variant hover:text-light-error" onClick={() => removePending(index)}><CloseIcon className="w-4 h-4" /></button>
      </span>)}
    </div>}
    {error && <p role="alert" className="text-light-error">{errorLabel}: {error}</p>}
    {showDropzone && <div className="hidden desk:flex p-gutter-md rounded border border-dashed border-light-outline dark:border-dark-outline bg-light-surface-container-lowest/60 dark:bg-dark-surface-container/60 items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><UploadIcon className="w-6 h-6" aria-hidden="true" /><span className="font-body text-body-sm">{dropzoneLabel}</span><button type="button" className="font-label text-label-sm text-light-secondary dark:text-dark-secondary hover:underline" onClick={onChooseFiles}>{selectFilesLabel}</button></div>
      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">{limitLabel}</span>
    </div>}
  </section>;
}
