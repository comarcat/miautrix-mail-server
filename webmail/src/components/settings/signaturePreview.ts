import DOMPurify from "dompurify";

export function sanitizeSignatureHtml(html: string): string {
  return DOMPurify.sanitize(html);
}
