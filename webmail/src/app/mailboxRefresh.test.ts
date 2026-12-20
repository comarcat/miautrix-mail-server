import { describe, expect, it, vi } from "vitest";
import { createMailboxRefreshGate } from "./mailboxRefresh";

describe("mailbox background refresh gate", () => {
  it("ignores a stale response for a folder that is no longer selected", () => {
    let selection = { mailboxId: "mailbox-a", folderId: "inbox" };
    const apply = vi.fn();
    const gate = createMailboxRefreshGate(apply);
    const older = gate.begin();
    selection = { mailboxId: "mailbox-a", folderId: "archive" };
    expect(gate.apply(older, selection, "mailbox-a", "inbox", [{ id: "old" }])).toBe(false);
    const latest = gate.begin();
    expect(gate.apply(latest, selection, "mailbox-a", "archive", [{ id: "new" }])).toBe(true);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith([{ id: "new" }]);
  });

  it("does not reintroduce a deleted message when an older refresh resolves late", () => {
    let selection = { mailboxId: "mailbox-a", folderId: "inbox" };
    const apply = vi.fn();
    const gate = createMailboxRefreshGate(apply);
    const older = gate.begin();
    gate.invalidate();
    const postDelete = gate.begin();
    expect(gate.apply(older, selection, "mailbox-a", "inbox", [{ id: "deleted" }])).toBe(false);
    expect(gate.apply(postDelete, selection, "mailbox-a", "inbox", [{ id: "remaining" }])).toBe(true);
    expect(apply).toHaveBeenCalledWith([{ id: "remaining" }]);
  });

  it("applies a message refresh without changing selection or the open message", () => {
    const selection = { mailboxId: "mailbox-a", folderId: "inbox" };
    const openMessageId = "message-2";
    const apply = vi.fn();
    const gate = createMailboxRefreshGate(apply);
    const request = gate.begin();
    expect(gate.apply(request, selection, selection.mailboxId, selection.folderId, [{ id: "message-1" }, { id: "message-2" }])).toBe(true);
    expect(selection).toEqual({ mailboxId: "mailbox-a", folderId: "inbox" });
    expect(openMessageId).toBe("message-2");
    expect(apply).toHaveBeenCalledOnce();
  });
});
