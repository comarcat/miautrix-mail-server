import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { webmailClient } from "../WebmailApiClient";
import { useMessagePages } from "./useMessagePages";

afterEach(() => vi.restoreAllMocks());

describe("useMessagePages", () => {
  it("requests the next API cursor and appends the next page", async () => {
    const getMessages = vi.spyOn(webmailClient, "getMessages")
      .mockResolvedValueOnce({ data: [{ id: "m1" } as never], meta: { nextCursor: "next", hasMore: true } })
      .mockResolvedValueOnce({ data: [{ id: "m2" } as never], meta: { nextCursor: null, hasMore: false } });
    const { result } = renderHook(() => useMessagePages("mailbox", "inbox"));
    await waitFor(() => expect(result.current.messages.map((message) => message.id)).toEqual(["m1"]));
    await act(async () => { await result.current.loadMore(); });
    expect(getMessages).toHaveBeenNthCalledWith(1, "mailbox", "inbox", { limit: 50, search: undefined });
    expect(getMessages).toHaveBeenNthCalledWith(2, "mailbox", "inbox", { limit: 50, cursor: "next", search: undefined });
    expect(result.current.messages.map((message) => message.id)).toEqual(["m1", "m2"]);
    expect(result.current.hasMore).toBe(false);
  });
});
