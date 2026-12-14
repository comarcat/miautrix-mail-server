import { describe, expect, it } from "vitest";
import { isPreviewableAttachment } from "./attachmentTypes";
import type { EmailAttachment } from "../../types";

const attachment = (contentType: string) => ({ id: contentType, name: "file", size: 1, contentType }) as EmailAttachment;

describe("attachment preview gating", () => {
  it("allows only PDF and image content types", () => {
    expect(isPreviewableAttachment(attachment("application/pdf"))).toBe(true);
    expect(isPreviewableAttachment(attachment("image/jpeg"))).toBe(true);
    expect(isPreviewableAttachment(attachment("text/html"))).toBe(false);
    expect(isPreviewableAttachment(attachment("application/zip"))).toBe(false);
  });
});
