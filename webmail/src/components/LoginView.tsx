import React, { useState } from "react";
import { webmailClient } from "./WebmailApiClient";
import { QRCodeSVG } from "qrcode.react";
import { brand } from "../brand";
import { useI18n } from "../i18n";
import { PwaSessionExpiredNotice } from "./pwa/PwaSessionExpiredNotice";

interface LoginViewProps {
  onLoginSuccess: (user: any) => Promise<void> | void;
  sessionExpired?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess, sessionExpired = false }) => {
  const { t, language, setLanguage, theme, setTheme } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [factorStep, setFactorStep] = useState(false);
  const [code, setCode] = useState("");
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<{
    secret: string;
    otpauthUri: string;
  } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [codesAcknowledged, setCodesAcknowledged] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setError(null);

    try {
      const result = await webmailClient.login(
        email,
        password,
        factorStep ? code : undefined,
      );
      await onLoginSuccess(result.data ?? { email });
    } catch (err: unknown) {
      const authError = err as Error & {
        code?: string;
        enrollmentToken?: string;
      };
      if (authError.code === "mfa_required") {
        setFactorStep(true);
        setError(null);
      } else if (
        authError.code === "mfa_enrollment_required" &&
        authError.enrollmentToken
      ) {
        setEnrollmentToken(authError.enrollmentToken);
        setError(null);
      } else
        setError(err instanceof Error ? err.message : t("login.loginFailed"));
    } finally {
      setLoading(false);
    }
  };

  const beginEnrollment = async () => {
    try {
      setEnrollment(
        await webmailClient.startMfaEnrollment(enrollmentToken ?? undefined),
      );
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("login.enrollmentStartFailed"),
      );
    }
  };
  const confirmEnrollment = async () => {
    try {
      setRecoveryCodes(
        await webmailClient.confirmMfaEnrollment(
          code,
          enrollmentToken ?? undefined,
        ),
      );
      setEnrollment(null);
      setEnrollmentToken(null);
      setFactorStep(true);
      setError(t("login.enrolled"));
      setCode("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("login.enrollmentInvalid"),
      );
    }
  };

  return (
    <div className="login-shell flex min-h-screen flex-col justify-between bg-light-surface px-gutter-md py-gutter-lg text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface sm:px-gutter-xl sm:py-gutter-xl">
      <header className="flex w-full items-center justify-between gap-gutter-md">
        <div className="flex min-w-0 items-center gap-gutter-sm font-label text-label-lg text-light-primary dark:text-dark-primary">
          <span className="size-2 shrink-0 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-hidden="true" />
          <span className="truncate">{brand.name}</span>
        </div>
      <div className="login-preferences flex shrink-0 justify-end gap-gutter-sm" aria-label={t("settings.preferences")}>
        <label>
          {t("language")}
          <select
            aria-label={t("language")}
            value={language}
            onChange={(event) => setLanguage(event.target.value as "es" | "en")}
          >
            <option value="es">{t("language.es")}</option>
            <option value="en">{t("language.en")}</option>
          </select>
        </label>
        <label>
          {t("nav.theme")}
          <select
            aria-label={t("nav.theme")}
            value={theme}
            onChange={(event) =>
              setTheme(event.target.value as "system" | "light" | "dark")
            }
          >
            <option value="system">{t("theme.system")}</option>
            <option value="light">{t("theme.light")}</option>
            <option value="dark">{t("theme.dark")}</option>
          </select>
        </label>
      </div>
      </header>
      <main className="flex flex-1 items-center justify-center py-gutter-xl">
      <div className="auth-card mx-auto flex w-full max-w-md flex-col gap-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest sm:p-gutter-xl">
        <div className="auth-header mb-0 text-center">
          <img className="mx-auto mb-gutter-md h-20 max-w-full object-contain" src={brand.logo} alt={brand.name} />
          <h1 className="mb-gutter-xs font-headline text-headline-md text-light-primary dark:text-dark-primary">{brand.productName}</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.title")}</p>
        </div>

        {sessionExpired && <PwaSessionExpiredNotice />}

        {error && (
          <div
            className="mb-gutter-md rounded border border-light-error bg-light-error-container p-gutter-md text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container"
            role="alert"
          >
            {error}
          </div>
        )}

        {!enrollmentToken && (
          <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface" htmlFor="email">{t("login.email")}</label>
              <input
                id="email"
                className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
                type="email"
                placeholder={t("login.emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            {factorStep && (
              <div className="form-group">
                <label className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface" htmlFor="mfa-code">
                  {t("login.mfa")}
                </label>
                <input
                  id="mfa-code"
                  className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="one-time-code"
                  disabled={loading}
                  required
                />
              </div>
            )}

            <div className="form-group">
              <div className="flex items-center justify-between">
                <label className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface" htmlFor="password">
                  {t("login.password")}
                </label>
              </div>
              <input
                id="password"
                className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
                type="password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"
              type="submit"
              disabled={loading}
            >
              {loading ? t("login.loading") : t("login.submit")}
            </button>
          </form>
        )}
        {enrollmentToken && !enrollment && (
          <div className="flex flex-col gap-gutter-md">
            <p>{t("login.enrollmentRequired")}</p>
            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"
              onClick={() => void beginEnrollment()}
            >
              {t("login.setupMfa")}
            </button>
          </div>
        )}
        {enrollment && (
          <div className="flex flex-col items-start gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.scanQr")}</p>
            <QRCodeSVG value={enrollment.otpauthUri} size={180} />
            <p className="rounded bg-light-surface-container-low p-gutter-sm font-mono text-mono-sm dark:bg-dark-surface-container-low">{enrollment.secret}</p>
            <label className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface" htmlFor="enroll-code">{t("login.verificationCode")}</label>
            <input
              id="enroll-code"
              className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="one-time-code"
            />
            <button
              className="inline-flex min-h-11 w-full items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary hover:opacity-90 dark:bg-dark-secondary dark:text-dark-on-secondary"
              onClick={() => void confirmEnrollment()}
            >
              {t("login.confirmEnrollment")}
            </button>
          </div>
        )}
        {recoveryCodes && (
          <div className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low" role="dialog" aria-modal="true">
            <h2 className="font-headline text-title-md text-light-primary dark:text-dark-primary">{t("login.saveRecoveryCodes")}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.codesShownOnce")}</p>
            <pre className="max-h-48 overflow-auto rounded bg-light-surface-container-lowest p-gutter-md font-mono text-mono-sm dark:bg-dark-surface-container-lowest">{recoveryCodes.join("\n")}</pre>
            <label className="flex items-start gap-gutter-sm font-body text-body-sm"><input type="checkbox" checked={codesAcknowledged} onChange={event => setCodesAcknowledged(event.target.checked)} />{t("mfa.acknowledge")}</label>
            <button
              className="inline-flex min-h-11 items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-md text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary"
              disabled={!codesAcknowledged}
              onClick={() => setRecoveryCodes(null)}
            >
              {t("login.done")}
            </button>
          </div>
        )}

      </div>
      </main>
      <footer className="pt-gutter-md text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {t("login.protected")}
      </footer>
    </div>
  );
};
