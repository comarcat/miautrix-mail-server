export const notificationDismissalKey = (userId: string) =>
  userId.trim() ? `miautrix.pwa.notifications-dismissed.${userId.trim()}` : null;

export function shouldShowNotificationPrompt(permission: NotificationPermission, dismissed: string | null): boolean {
  return permission === "default" && dismissed !== "1";
}

export function requestNotificationPermissionCompat(): Promise<NotificationPermission> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (permission: NotificationPermission) => {
      if (settled) return;
      settled = true;
      resolve(permission);
    };
    try {
      const result = Notification.requestPermission(finish);
      if (result && typeof result.then === "function") {
        void result.then(finish, reject);
      }
    } catch (error) {
      reject(error);
    }
  });
}
