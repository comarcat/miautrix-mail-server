import { useRef, useState } from 'react';
import type { ComposeInitialState } from '../ComposerView';
import type { EmailAttachment } from '../../types';

export function useComposerDraft(initialState?: ComposeInitialState) {
  const [draftId, setDraftId] = useState<string | null>(initialState?.draftId ?? null);
  const [persistedAttachments, setPersistedAttachments] = useState<EmailAttachment[]>(initialState?.attachments ?? []);
  const [pendingAttachments, setPendingAttachments] = useState<File[]>([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadGeneration, setUploadGeneration] = useState(0);
  const pendingAttachmentsRef = useRef<File[]>([]);

  return {
    draftId, setDraftId,
    persistedAttachments, setPersistedAttachments,
    pendingAttachments, setPendingAttachments,
    pendingAttachmentsRef,
    isUploadingAttachments, setIsUploadingAttachments,
    uploadError, setUploadError,
    uploadGeneration, setUploadGeneration,
  };
}
