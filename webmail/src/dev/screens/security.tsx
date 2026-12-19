import App from "../../App";
import { SecurityPreviewProvider } from "../../components/settings/security/SecurityPreviewContext";
import { deviceTokenFixture, mfaEnrollFixture, rulesEditorFixture } from "../fixtures/security";

const securityPreviewByScreen = {
  "16": {
    mfaSetup: mfaEnrollFixture.setup,
    recoveryCodes: mfaEnrollFixture.recoveryCodes,
  },
  "18": {
    deviceToken: deviceTokenFixture.token,
    deviceName: deviceTokenFixture.name,
  },
  "21": { initialRule: rulesEditorFixture[0] },
  "31": {},
} as const;

export function SecurityScreenshotScreen() {
  const screen = new URLSearchParams(window.location.search).get("screen") as keyof typeof securityPreviewByScreen;
  const section = screen === "21" ? "rules" : screen === "18" ? "devices" : "security";
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#settings-${section}`);
  return <SecurityPreviewProvider value={securityPreviewByScreen[screen]}><App /></SecurityPreviewProvider>;
}
