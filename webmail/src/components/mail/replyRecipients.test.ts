import { describe, expect, it } from "vitest";
import { getReplyAllRecipients } from "./replyRecipients";
import type { EmailMessage } from "../../types";

describe("reply all recipients", () => {
  it("excludes own addresses and aliases while retaining other To and Cc recipients", () => {
    const message = {
      from: { name: "Sender", email: "sender@example.com" },
      to: [{ name: "Me", email: "me@example.com" }, { name: "Colleague", email: "colleague@example.com" }],
      cc: [{ name: "Alias", email: "alias@example.com" }, { name: "Observer", email: "observer@example.com" }],
    } as EmailMessage;
    expect(getReplyAllRecipients(message, ["me@example.com", "alias@example.com"])).toEqual({
      to: ["sender@example.com", "colleague@example.com"],
      cc: ["observer@example.com"],
    });
  });
});
