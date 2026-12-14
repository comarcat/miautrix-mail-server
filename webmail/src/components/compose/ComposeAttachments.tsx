import { Chip, IconButton } from '../ui';
import type { EmailAttachment } from '../../types';

interface Props {
  persisted: EmailAttachment[]; pending: File[]; error: string | null;
  formatSize: (size: number) => string; removePersisted: (attachment: EmailAttachment) => void;
  removePending: (index: number) => void; removeLabel: string; errorLabel: string; attachmentsLabel: string;
}

export function ComposeAttachments({ persisted, pending, error, formatSize, removePersisted, removePending, removeLabel, errorLabel, attachmentsLabel }: Props) {
  if (!persisted.length && !pending.length && !error) return null;
  return <section className="compose-attachments" aria-label={attachmentsLabel}>
    {persisted.map((attachment) => <Chip key={attachment.id} className="compose-attachment-chip">
      {attachment.name} · {formatSize(attachment.size)}
      <IconButton type="button" aria-label={`${removeLabel}: ${attachment.name}`} onClick={() => removePersisted(attachment)}>×</IconButton>
    </Chip>)}
    {pending.map((file, index) => <Chip key={`${file.name}-${index}`} className="compose-attachment-chip">
      {file.name} · {formatSize(file.size)}
      <IconButton type="button" aria-label={`${removeLabel}: ${file.name}`} onClick={() => removePending(index)}>×</IconButton>
    </Chip>)}
    {error && <p role="alert" className="compose-attachment-error">{errorLabel}: {error}</p>}
  </section>;
}
