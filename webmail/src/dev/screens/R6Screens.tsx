import { I18nProvider } from "../../i18n";
import { LoginView } from "../../components/LoginView";

/** R6 visual route for the logged-out desktop and mobile MFA references. */
export function R6Screen() {
  return <I18nProvider><LoginView onLoginSuccess={() => undefined} /></I18nProvider>;
}
