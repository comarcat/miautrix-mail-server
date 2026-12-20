export type MailboxSelection = { mailboxId: string; folderId: string };

export function createMailboxRefreshGate<T>(
  applyMessages: (messages: T[]) => void,
) {
  let latestRequest = 0;
  return {
    begin: () => ++latestRequest,
    invalidate: () => ++latestRequest,
    isLatest: (request: number) => request === latestRequest,
    apply: (request: number, selection: MailboxSelection, mailboxId: string, folderId: string, messages: T[]) => {
      if (request !== latestRequest || selection.mailboxId !== mailboxId || selection.folderId !== folderId) return false;
      applyMessages(messages);
      return true;
    },
  };
}

export function createCoalescedRefresh(refresh: () => Promise<void> | void, canRefresh: () => boolean = () => true) {
  let running = false;
  let queued = false;
  const run = () => {
    if (!canRefresh()) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    void Promise.resolve().then(refresh).catch(() => undefined).finally(() => {
      running = false;
      if (queued) {
        queued = false;
        run();
      }
    });
  };
  return run;
}
