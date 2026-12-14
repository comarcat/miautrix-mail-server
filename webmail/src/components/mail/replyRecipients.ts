import type { EmailMessage } from "../../types";

export function getReplyAllRecipients(message: EmailMessage, ownAddresses: string[]) {
  const own = new Set(ownAddresses.map((address) => address.trim().toLowerCase()).filter(Boolean));
  const to: string[] = [];
  const cc: string[] = [];
  const seen = new Set<string>();
  const add = (target: string[], address: string) => {
    const clean = address.trim();
    const key = clean.toLowerCase();
    if (!clean || own.has(key) || seen.has(key)) return;
    seen.add(key);
    target.push(clean);
  };
  add(to, message.from.email);
  for (const recipient of message.to) add(to, recipient.email);
  for (const recipient of message.cc ?? []) add(cc, recipient.email);
  return { to, cc };
}
