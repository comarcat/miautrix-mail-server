export const dismissedVersionKey = (buildId: string) => `miautrix.webmail.version-dismissed.${buildId}`;

export function hasNewWebmailVersion(runningId: string, deployedId: string, dismissedId: string | null): boolean {
  return Boolean(runningId && deployedId && runningId !== deployedId && dismissedId !== deployedId);
}
