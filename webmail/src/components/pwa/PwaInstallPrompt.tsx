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
}: {
  installPrompt: BeforeInstallPromptEvent | null;
  ios: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  const Download = shellIcons.install_desktop;
  const Plus = shellIcons.add;
  const Share = shellIcons.share;
  const Bell = shellIcons.notifications;
  const CloudOff = shellIcons.cloudOff;
  const Verified = shellIcons.verified;
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  if (!installPrompt && !ios) return null;

  return (
    <>
      <Dialog open title={t("pwa.installTitle")} ariaLabel={t("pwa.installTitle")} hideHeader onClose={onDismiss} className="ui-bottom-sheet-dialog max-sm:-translate-y-[10px]" backdropClassName="max-sm:bg-transparent max-sm:before:absolute max-sm:before:inset-x-0 max-sm:before:bottom-[274px] max-sm:before:h-10 max-sm:before:bg-light-primary/40 max-sm:before:content-['']" initialFocus="first-control">
        <div className="flex flex-col gap-gutter-lg px-gutter-sm pb-12">
          <div className="mx-auto h-1 w-10 rounded-full bg-light-outline-variant" />
          <div className="flex items-center gap-gutter-md">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-md bg-light-primary-container text-light-on-primary"><Verified size={30} className="text-dark-secondary" aria-hidden="true" /></div>
            <div><h3 className="font-headline text-title-md text-light-primary">{t("pwa.installSheetTitle")}</h3><p className="font-mono text-mono-sm text-light-on-surface-variant">mail.miautrix.com · PWA</p></div>
          </div>
          <ul className="flex flex-col gap-gutter-sm text-light-on-surface">
            <li className="flex items-center gap-gutter-sm"><Plus size={18} className="text-light-secondary" aria-hidden="true" />{t("pwa.installBenefitHome")}</li>
            <li className="flex items-center gap-gutter-sm"><CloudOff size={18} className="text-light-secondary" aria-hidden="true" />{t("pwa.installBenefitOffline")}</li>
            <li className="flex items-center gap-gutter-sm"><Bell size={18} className="text-light-secondary" aria-hidden="true" />{t("pwa.installBenefitNotifications")}</li>
          </ul>
          <div className="grid grid-cols-2 gap-gutter-sm">
          {ios ? (
            <Button data-pwa-install variant="secondary" className="h-9 min-h-9 py-0" onClick={() => setInstructionsOpen(true)}>{t("pwa.installInstructions")}</Button>
          ) : (
            <Button data-pwa-install className="h-9 min-h-9 py-0" onClick={onInstall}><Download size={16} aria-hidden="true" />{t("pwa.install")}</Button>
          )}
          <Button variant="secondary" className="h-9 min-h-9 py-0" onClick={onDismiss}>{t("pwa.notNow")}</Button>
          </div>
        </div>
      </Dialog>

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
