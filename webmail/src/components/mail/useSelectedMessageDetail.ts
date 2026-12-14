import { useEffect, useState } from "react";
import type { EmailMessage } from "../../types";
import { webmailClient } from "../WebmailApiClient";

export function useSelectedMessageDetail(
  selectedMessageId: string,
  currentMessage: EmailMessage | undefined,
) {
  const [result, setResult] = useState<{ key: string; message: EmailMessage } | null>(null);
  const key = currentMessage ? `${currentMessage.mailboxId}:${selectedMessageId}` : "";

  useEffect(() => {
    let cancelled = false;
    if (!selectedMessageId || !currentMessage) return;
    void webmailClient
      .getMessageDetail(currentMessage.mailboxId, selectedMessageId)
      .then((response) => {
        if (!cancelled) setResult({ key, message: response.data });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, message: currentMessage });
      });

    return () => {
      cancelled = true;
    };
  }, [key, selectedMessageId, currentMessage]);

  return {
    detailMessage: result?.key === key ? result.message : null,
    isLoadingDetail: Boolean(key) && result?.key !== key,
  };
}
