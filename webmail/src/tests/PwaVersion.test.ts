import { describe, expect, it, vi } from "vitest";
import { dismissedVersionKey, hasNewWebmailVersion } from "../pwa/version";
import { notificationDismissalKey, shouldShowNotificationPrompt } from "../pwa/notifications";

describe("webmail deployed version banner", () => {
  it("stays hidden when the deployed bundle matches the running bundle", () => {
    expect(hasNewWebmailVersion("a1b2c3", "a1b2c3", null)).toBe(false);
  });

  it("shows a banner for a different deployed bundle and hides it after dismissal for that id", () => {
    expect(hasNewWebmailVersion("a1b2c3", "d4e5f6", null)).toBe(true);
    const key = dismissedVersionKey("d4e5f6");
    localStorage.setItem(key, "d4e5f6");
    expect(localStorage.getItem(key)).toBe("d4e5f6");
    expect(hasNewWebmailVersion("a1b2c3", "d4e5f6", localStorage.getItem(key))).toBe(false);
    expect(hasNewWebmailVersion("a1b2c3", "g7h8i9", localStorage.getItem(key))).toBe(true);
    localStorage.removeItem(key);
  });
});

describe("notification prompt persistence", () => {
  it("shows only for default permission until this user dismisses on this device", () => {
    const key = notificationDismissalKey("user-7");
    expect(notificationDismissalKey("")).toBeNull();
    if (!key) throw new Error("Expected a user-scoped notification key");
    localStorage.removeItem(key);
    expect(shouldShowNotificationPrompt("default", localStorage.getItem(key))).toBe(true);
    localStorage.setItem(key, "1");
    expect(shouldShowNotificationPrompt("default", localStorage.getItem(key))).toBe(false);
    expect(shouldShowNotificationPrompt("granted", null)).toBe(false);
    localStorage.removeItem(key);
  });
});

describe("notification permission compatibility", () => {
  it("supports the callback-style Safari API returning undefined", async () => {
    const requestPermission = vi.fn((callback?: (permission: NotificationPermission) => void) => {
      callback?.("granted");
      return undefined;
    });
    vi.stubGlobal("Notification", { requestPermission });
    const { requestNotificationPermissionCompat } = await import("../pwa/notifications");
    await expect(requestNotificationPermissionCompat()).resolves.toBe("granted");
    vi.unstubAllGlobals();
  });

  it("rejects when the modern permission promise rejects", async () => {
    vi.stubGlobal("Notification", { requestPermission: () => Promise.reject(new Error("denied by browser")) });
    const { requestNotificationPermissionCompat } = await import("../pwa/notifications");
    await expect(requestNotificationPermissionCompat()).rejects.toThrow("denied by browser");
    vi.unstubAllGlobals();
  });
});
