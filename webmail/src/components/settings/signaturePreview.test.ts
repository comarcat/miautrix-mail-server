import { describe, expect, it } from "vitest";
import { sanitizeSignatureHtml } from "./signaturePreview";

describe("signature preview sanitization", () => {
  it("removes active markup while preserving safe formatting", () => {
    const result = sanitizeSignatureHtml('<p>Hello</p><img src=x onerror="bad()"><script>bad()</script>');
    expect(result).toContain("<p>Hello</p>");
    expect(result).not.toContain("onerror");
    expect(result).not.toContain("<script");
  });
});
