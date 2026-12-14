import { describe, expect, it } from "vitest";
import type { EmailMessage } from "../../types";
import { groupMessagesByDate } from "./helpers";

const message = (id: string, receivedAt: string) => ({ id, receivedAt }) as EmailMessage;

describe("groupMessagesByDate", () => {
  it("uses translated relative labels and the selected language for older dates", () => {
    const now = new Date("2026-12-14T17:00:00-05:00");
    const groups = groupMessagesByDate([
      message("today", "2026-12-14T09:00:00-05:00"),
      message("yesterday", "2026-12-13T11:00:00-05:00"),
      message("older", "2026-12-01T11:00:00-05:00"),
    ], "es", "Hoy", "Ayer", now);

    expect(groups.map(({ label }) => label)).toEqual(["Hoy", "Ayer", "01 dic 2026"]);
  });

  it("keeps adjacent same-day messages together and isolates invalid dates", () => {
    const groups = groupMessagesByDate([
      message("one", "2026-12-14T09:00:00-05:00"),
      message("two", "2026-12-14T11:00:00-05:00"),
      message("invalid", "not a date"),
    ], "en", "Today", "Yesterday", new Date("2026-12-14T17:00:00-05:00"));

    expect(groups).toHaveLength(2);
    expect(groups[0].items.map(({ id }) => id)).toEqual(["one", "two"]);
    expect(groups[1]).toMatchObject({ key: "", label: "" });
  });
});
