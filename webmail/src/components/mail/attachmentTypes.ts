import type { EmailAttachment } from "../../types";

export function isPreviewableAttachment(attachment: EmailAttachment) {
  const type = attachment.contentType.toLowerCase();
  return type.startsWith("image/") || type === "application/pdf";
}
