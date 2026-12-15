import { useState } from "react";
import { Download, Plus, Share } from "lucide-react";
import { useI18n } from "../../i18n";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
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
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  if (!installPrompt && !ios) return null;

  return (
    <>
      <section className="pwa-install-card" aria-label={t("pwa.installTitle")}>
        <div className="pwa-install-icon" aria-hidden="true"><Download size={22} /></div>
        <div className="pwa-install-copy">
          <h2>{t("pwa.installTitle")}</h2>
          <p>{t(ios ? "pwa.installIosDescription" : "pwa.installDescription")}</p>
        </div>
        <div className="pwa-install-actions">
          {ios ? (
            <Button variant="secondary" onClick={() => setInstructionsOpen(true)}>{t("pwa.installInstructions")}</Button>
          ) : (
            <Button onClick={onInstall}>{t("pwa.install")}</Button>
          )}
          <Button variant="ghost" onClick={onDismiss}>{t("pwa.notNow")}</Button>
        </div>
      </section>

      <Dialog
        open={instructionsOpen}
        title={t("pwa.iosInstructionsTitle")}
        onClose={() => setInstructionsOpen(false)}
        className="ui-bottom-sheet-dialog"
        initialFocus="first-control"
      >
        <ol className="pwa-ios-steps">
          <li><Share size={18} aria-hidden="true" /><span>{t("pwa.iosStepShare")}</span></li>
          <li><Plus size={18} aria-hidden="true" /><span>{t("pwa.iosStepAdd")}</span></li>
          <li><Download size={18} aria-hidden="true" /><span>{t("pwa.iosStepConfirm")}</span></li>
        </ol>
        <div className="ui-dialog-actions">
          <Button onClick={() => setInstructionsOpen(false)}>{t("common.close")}</Button>
        </div>
      </Dialog>
    </>
  );
}
