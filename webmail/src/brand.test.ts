import { describe, expect, it } from "vitest";
import { normalizeBaseUrl } from "./brand";

describe("normalizeBaseUrl", () => {
  it.each([
    ["/", "/"],
    ["./", "./"],
    ["/webmail", "/webmail/"],
    ["/webmail/", "/webmail/"],
  ])("normalizes %s to %s", (input, expected) => {
    expect(normalizeBaseUrl(input)).toBe(expected);
  });
});
