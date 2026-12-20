import { describe, expect, it } from "vitest";
import type { EmailMessage } from "../../types";
import { formatInboxTimestamp, groupMessagesByDate, maxListWidth } from "./helpers";

const message = (id: string, receivedAt: string) => ({ id, receivedAt }) as EmailMessage;

describe("maxListWidth", () => {
  it("keeps the reader at least 420px wide and caps the list at 900px", () => {
    expect(maxListWidth(900)).toBe(476);
    expect(maxListWidth(500)).toBe(260);
    expect(maxListWidth(1600)).toBe(900);
  });
});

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

describe("formatInboxTimestamp", () => {
  it("uses a time for today and a localized day/month for older messages", () => {
    const now = new Date("2026-12-14T17:00:00-05:00");
    expect(formatInboxTimestamp("2026-12-14T14:20:00-05:00", "en", now)).toBe(new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(new Date("2026-12-14T14:20:00-05:00")));
    expect(formatInboxTimestamp("2026-12-12T14:20:00-05:00", "es", now)).toBe(new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" }).format(new Date("2026-12-12T14:20:00-05:00")));
    expect(formatInboxTimestamp("invalid", "en", now)).toBe("");
  });
});
