export const notificationDismissalKey = (userId: string, email: string) =>
  `miautrix.pwa.notifications-dismissed.${userId || email}`;

export function shouldShowNotificationPrompt(permission: NotificationPermission, dismissed: string | null): boolean {
  return permission === "default" && dismissed !== "1";
}
