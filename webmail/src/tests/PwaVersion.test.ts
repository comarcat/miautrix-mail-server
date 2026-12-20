import { describe, expect, it } from "vitest";
import { dismissedVersionKey, hasNewWebmailVersion } from "../pwa/version";
import { notificationDismissalKey, shouldShowNotificationPrompt } from "../pwa/notifications";

describe("webmail deployed version banner", () => {
  it("stays hidden when the deployed bundle matches the running bundle", () => {
    expect(hasNewWebmailVersion("a1b2c3", "a1b2c3", null)).toBe(false);
  });

  it("shows a banner for a different deployed bundle and hides it after dismissal for that id", () => {
    expect(hasNewWebmailVersion("a1b2c3", "d4e5f6", null)).toBe(true);
    const key = dismissedVersionKey("a1b2c3");
    localStorage.setItem(key, "a1b2c3");
    expect(hasNewWebmailVersion("a1b2c3", "d4e5f6", localStorage.getItem(key))).toBe(false);
    localStorage.removeItem(key);
  });
});

describe("notification prompt persistence", () => {
  it("shows only for default permission until this user dismisses on this device", () => {
    const key = notificationDismissalKey("user-7", "alex@example.test");
    localStorage.removeItem(key);
    expect(shouldShowNotificationPrompt("default", localStorage.getItem(key))).toBe(true);
    localStorage.setItem(key, "1");
    expect(shouldShowNotificationPrompt("default", localStorage.getItem(key))).toBe(false);
    expect(shouldShowNotificationPrompt("granted", null)).toBe(false);
    localStorage.removeItem(key);
  });
});
