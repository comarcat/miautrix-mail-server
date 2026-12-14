import type { EmailMessage, Mailbox } from "../../types";
import { webmailClient } from "../WebmailApiClient";

export const FLAG_COLORS = [
  "red",
  "blue",
  "green",
  "orange",
  "purple",
] as const;
export type FlagColor = (typeof FLAG_COLORS)[number];
export const FLAG_LABELS: Record<FlagColor, string> = {
  red: "Red",
  blue: "Blue",
  green: "Green",
  orange: "Orange",
  purple: "Purple",
};

export const LIST_WIDTH_KEY = "miautrix_webmail_list_width";
export const LIST_WIDTH_DEFAULT = 380;
export const LIST_WIDTH_MIN = 260;

export function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function clampSnippet(text: string, max = 120) {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = value >= 10 || unitIndex === 0 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

export function formatReceivedAt(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function statusIconSrc(isUnread: boolean) {
  return isUnread
    ? "/images/icons/webmail/inbox.png"
    : "/images/icons/webmail/relaxed-view.png";
}

export function buildBodyFallbackHtml(text?: string) {
  const safe = text
    ? text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>")
    : "";
  return `<div style="color:var(--neutral-label); font-size:15px; line-height:1.6">${safe}</div>`;
}

export async function hydrateMessageDetail(message: EmailMessage) {
  if (message.bodyText?.trim() || message.bodyHtml?.trim()) return message;
  return webmailClient
    .getMessageDetail(message.mailboxId, message.id)
    .then((response) => response.data)
    .catch(() => message);
}

export function maxListWidth() {
  return Math.max(
    LIST_WIDTH_MIN,
    Math.min(900, Math.round(window.innerWidth * 0.7)),
  );
}

export function readStoredListWidth() {
  if (typeof window === "undefined") return LIST_WIDTH_DEFAULT;
  const raw = window.localStorage.getItem(LIST_WIDTH_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(parsed)
    ? clamp(parsed, LIST_WIDTH_MIN, maxListWidth())
    : LIST_WIDTH_DEFAULT;
}

const SYSTEM_FOLDER_ORDER = [
  "inbox",
  "sent",
  "drafts",
  "archive",
  "junk",
  "trash",
];

export function compareMailboxLabels(left: string, right: string) {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function compareSystemFolders(left: Mailbox, right: Mailbox) {
  const leftIndex = SYSTEM_FOLDER_ORDER.indexOf(left.role);
  const rightIndex = SYSTEM_FOLDER_ORDER.indexOf(right.role);
  const leftKnown = leftIndex >= 0;
  const rightKnown = rightIndex >= 0;
  if (leftKnown && rightKnown) return leftIndex - rightIndex;
  if (leftKnown) return -1;
  if (rightKnown) return 1;
  return compareMailboxLabels(left.name, right.name);
}

export function sortSystemFolders(folders: Mailbox[]) {
  return [...folders].sort(compareSystemFolders);
}

export function sortCustomFolders(folders: Mailbox[]) {
  return [...folders].sort((left, right) =>
    compareMailboxLabels(left.name, right.name),
  );
}
