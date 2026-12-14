import { beforeEach, describe, expect, it, vi } from "vitest";
import { WebmailApiClient } from "../WebmailApiClient";

describe("settings API calls", () => {
  beforeEach(() => { vi.restoreAllMocks(); localStorage.clear(); });
  it("uses the existing folder create, rename, move, and delete routes", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 200, ok: true, json: async () => ({ data: { id: "f1", name: "Projects", role: "custom", unreadEmails: 0, totalEmails: 0 } }) } as Response);
    const client = new WebmailApiClient("/api/v1");
    await client.createFolder("mb1", "Projects", null);
    await client.renameFolder("mb1", "f1", "Work");
    await client.updateFolderParent("mb1", "f1", "f2");
    await client.deleteFolder("mb1", "f1");
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/v1/mailboxes/mb1/folders", "POST"],
      ["/api/v1/mailboxes/mb1/folders/f1/name", "PATCH"],
      ["/api/v1/mailboxes/mb1/folders/f1/parent", "PATCH"],
      ["/api/v1/mailboxes/mb1/folders/f1", "DELETE"],
    ]);
  });
  it("saves an edited rule with PUT to the existing rules endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 200, ok: true, json: async () => ({ data: { id: "r1", name: "Edited", field: "subject", comparator: "contains", value: "invoice", action: "fileinto", target_folder: "f1", active: true } }) } as Response);
    const client = new WebmailApiClient("/api/v1");
    await client.updateSieveRule("mb1", "r1", { name: "Edited", field: "subject", comparator: "contains", value: "invoice", action: "fileinto", targetFolder: "f1", active: true });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/mail/rules/r1?mailboxId=mb1");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PUT");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ target_folder: "f1" });
  });
});
