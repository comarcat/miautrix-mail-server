export interface MailScreenSeed {
  searchQuery?: string;
  selectedIds?: string[];
  readerOpen?: boolean;
  bulkMoveOpen?: boolean;
  attachmentId?: string | null;
}

let currentSeed: MailScreenSeed | null = null;
const listeners = new Set<(seed: MailScreenSeed) => void>();

export function initializeMailScreen(seed: MailScreenSeed) {
  currentSeed = seed;
  listeners.forEach((listener) => listener(seed));
}

export function subscribeMailScreenSeed(listener: (seed: MailScreenSeed) => void) {
  listeners.add(listener);
  if (currentSeed) listener(currentSeed);
  return () => listeners.delete(listener);
}
