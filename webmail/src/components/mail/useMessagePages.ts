import { useCallback, useEffect, useRef, useState } from "react";
import type { EmailMessage } from "../../types";
import { webmailClient } from "../WebmailApiClient";

const PAGE_SIZE = 50;
const EMPTY_MESSAGES: EmailMessage[] = [];

export function useMessagePages(mailboxId: string, folderId: string, initialMessages: EmailMessage[] = EMPTY_MESSAGES, search = "") {
  const [messages, setMessages] = useState<EmailMessage[]>(initialMessages);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const latestRequest = useRef(0);
  const initialMessagesRef = useRef(initialMessages);

  const loadFirst = useCallback(async (query = search) => {
    if (!mailboxId || !folderId) return;
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(false);
    try {
      const page = await webmailClient.getMessages(mailboxId, folderId, { limit: PAGE_SIZE, search: query || undefined });
      if (requestId !== latestRequest.current) return;
      setMessages(page.data);
      setNextCursor(page.meta?.nextCursor ?? null);
      setHasMore(Boolean(page.meta?.hasMore));
    } catch {
      if (requestId !== latestRequest.current) return;
      setError(true);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [mailboxId, folderId, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadFirst(search); }, 250);
    return () => {
      window.clearTimeout(timer);
      latestRequest.current += 1;
    };
  }, [loadFirst, search]);

  useEffect(() => {
    if (initialMessagesRef.current === initialMessages) return;
    initialMessagesRef.current = initialMessages;
    // Synchronize with mailbox actions and refreshes performed by App.tsx.
    // oxlint-disable-next-line react(set-state-in-effect)
    setMessages(initialMessages);
  }, [initialMessages]);

  const loadMore = useCallback(async () => {
    if (!mailboxId || !folderId || !hasMore || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await webmailClient.getMessages(mailboxId, folderId, { limit: PAGE_SIZE, cursor: nextCursor, search: search || undefined });
      setMessages((current) => [...current, ...page.data.filter((item) => !current.some((old) => old.id === item.id))]);
      setNextCursor(page.meta?.nextCursor ?? null);
      setHasMore(Boolean(page.meta?.hasMore));
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [mailboxId, folderId, hasMore, nextCursor, loadingMore, search]);

  return { messages, loading, loadingMore, error, hasMore, loadMore, reload: loadFirst };
}
