import App from "../../App";
import { SecurityPreviewProvider } from "../../components/settings/security/SecurityPreviewContext";
import { deviceTokenFixture, mfaEnrollFixture, rulesEditorFixture } from "../fixtures/security";

const securityPreviewByScreen = {
  "16": {
    activeSection: "security",
    mfaSetup: mfaEnrollFixture.setup,
    recoveryCodes: mfaEnrollFixture.recoveryCodes,
  },
  "18": {
    activeSection: "devices",
    deviceToken: deviceTokenFixture.token,
    deviceName: deviceTokenFixture.name,
  },
  "21": { activeSection: "rules", initialRule: rulesEditorFixture[0] },
  "31": { activeSection: "security", showPasswordSessions: true },
} as const;

export function SecurityScreenshotScreen() {
  const screen = new URLSearchParams(window.location.search).get("screen") as keyof typeof securityPreviewByScreen;
  return <SecurityPreviewProvider value={securityPreviewByScreen[screen]}><App /></SecurityPreviewProvider>;
}
