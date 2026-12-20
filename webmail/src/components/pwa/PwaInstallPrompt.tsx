import { useState } from "react";
import { useI18n } from "../../i18n";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { shellIcons } from "../ui/icons";
import type { BeforeInstallPromptEvent } from "../../pwa/types";

export function PwaInstallPrompt({
  installPrompt,
  ios,
  onInstall,
  onDismiss,
  presentation = "inline",
  showInstructions = false,
}: {
  installPrompt: BeforeInstallPromptEvent | null;
  ios: boolean;
  onInstall: () => void;
  onDismiss: () => void;
  presentation?: "inline" | "sheet";
  showInstructions?: boolean;
}) {
  const { t } = useI18n();
  const Download = shellIcons.install_desktop;
  const Plus = shellIcons.add;
  const Share = shellIcons.share;
  const Bell = shellIcons.notifications;
  const CloudOff = shellIcons.cloudOff;
  const Verified = shellIcons.verified;
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  if (!installPrompt && !ios && !showInstructions) return null;

  const card = (
    <div className={`flex flex-col text-light-on-surface dark:text-dark-on-surface ${presentation === "sheet" ? "gap-gutter-md p-gutter-sm" : "gap-gutter-lg p-gutter-md"}`}>
          <div className="mx-auto h-1 w-10 rounded-full bg-light-outline-variant" />
          <div className="flex items-center gap-gutter-md">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-md bg-light-primary-container text-light-on-primary"><Verified size={30} className="text-dark-secondary" aria-hidden="true" /></div>
            <div><h3 className="font-headline text-title-md text-light-primary dark:text-dark-on-surface">{t("pwa.installSheetTitle")}</h3><p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">mail.miautrix.com · PWA</p></div>
          </div>
          <ul className="flex flex-col gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
            <li className="flex items-center gap-gutter-sm"><Plus size={18} className="text-light-secondary dark:text-dark-on-secondary" aria-hidden="true" />{t("pwa.installBenefitHome")}</li>
            <li className="flex items-center gap-gutter-sm"><CloudOff size={18} className="text-light-secondary dark:text-dark-on-secondary" aria-hidden="true" />{t("pwa.installBenefitOffline")}</li>
            <li className="flex items-center gap-gutter-sm"><Bell size={18} className="text-light-secondary dark:text-dark-on-secondary" aria-hidden="true" />{t("pwa.installBenefitNotifications")}</li>
          </ul>
          <div className="grid grid-cols-2 gap-gutter-sm">
          <Button variant="secondary" className="h-9 min-h-9 py-0" onClick={onDismiss}>{t("pwa.notNow")}</Button>
          {ios || !installPrompt ? (
            <Button data-pwa-install variant="secondary" className="h-9 min-h-9 py-0" onClick={() => setInstructionsOpen(true)}>{t("pwa.installInstructions")}</Button>
          ) : (
            <Button data-pwa-install className="h-9 min-h-9 py-0" onClick={onInstall}><Download size={16} aria-hidden="true" />{t("pwa.install")}</Button>
          )}
          </div>
    </div>
  );

  return (
    <>
      {presentation === "sheet" ? (
        <Dialog
          open
          title={t("pwa.installTitle")}
          ariaLabel={t("pwa.installTitle")}
          hideHeader
          onClose={onDismiss}
          className="ui-bottom-sheet-dialog max-w-lg"
          initialFocus="first-control"
        >
          <section className="rounded-t-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
            {card}
          </section>
        </Dialog>
      ) : (
        <section aria-label={t("pwa.installTitle")} className="flex flex-col rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">
          {card}
        </section>
      )}

      <Dialog
        open={instructionsOpen}
        title={t("pwa.iosInstructionsTitle")}
        onClose={() => setInstructionsOpen(false)}
        className="ui-bottom-sheet-dialog"
        initialFocus="first-control"
      >
        <ol className="my-gutter-lg grid gap-gutter-lg p-0 list-none font-body text-body-md">
          <li className="flex items-start gap-gutter-md"><Share size={18} className="shrink-0 text-light-secondary" aria-hidden="true" /><span>{t("pwa.iosStepShare")}</span></li>
          <li className="flex items-start gap-gutter-md"><Plus size={18} className="shrink-0 text-light-secondary" aria-hidden="true" /><span>{t("pwa.iosStepAdd")}</span></li>
          <li className="flex items-start gap-gutter-md"><Download size={18} className="shrink-0 text-light-secondary" aria-hidden="true" /><span>{t("pwa.iosStepConfirm")}</span></li>
        </ol>
        <div className="ui-dialog-actions">
          <Button onClick={() => setInstructionsOpen(false)}>{t("common.close")}</Button>
        </div>
      </Dialog>
    </>
  );
}
