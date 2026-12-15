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
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<{
    secret: string;
    otpauthUri: string;
  } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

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
    <div className="auth-wrapper login-shell">
      <div className="login-preferences" aria-label={t("settings.preferences")}>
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
      <div className="card auth-card">
        <div className="auth-header">
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: "20px",
            }}
          >
            <img
              src={brand.logo}
              alt={brand.name}
              style={{ height: "64px", objectFit: "contain" }}
            />
          </div>
          <h1>{brand.productName}</h1>
          <p>{t("login.title")}</p>
        </div>

        {sessionExpired && <PwaSessionExpiredNotice />}

        {error && (
          <div
            className="alert alert-error"
            style={{ marginBottom: "16px" }}
            role="alert"
          >
            {error}
          </div>
        )}

        {!enrollmentToken && (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">{t("login.email")}</label>
              <input
                id="email"
                className="input-base"
                type="email"
                placeholder="user@yourdomain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            {factorStep && (
              <div className="form-group">
                <label htmlFor="mfa-code">
                  {useRecovery ? t("login.recovery") : t("login.mfa")}
                </label>
                <input
                  id="mfa-code"
                  className="input-base"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete={useRecovery ? "off" : "one-time-code"}
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setUseRecovery((current) => !current)}
                >
                  {useRecovery
                    ? t("login.useAuthenticator")
                    : t("login.useRecovery")}
                </button>
              </div>
            )}

            <div className="form-group">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "8px",
                }}
              >
                <label htmlFor="password" style={{ marginBottom: 0 }}>
                  {t("login.password")}
                </label>
              </div>
              <input
                id="password"
                className="input-base"
                type="password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            <button
              className="btn btn-primary w-full"
              type="submit"
              style={{ padding: "12px", marginTop: "8px", fontSize: "16px" }}
              disabled={loading}
            >
              {loading ? t("login.loading") : t("login.submit")}
            </button>
          </form>
        )}
        {enrollmentToken && !enrollment && (
          <div>
            <p>{t("login.enrollmentRequired")}</p>
            <button
              className="btn btn-primary w-full"
              onClick={() => void beginEnrollment()}
            >
              {t("login.setupMfa")}
            </button>
          </div>
        )}
        {enrollment && (
          <div>
            <p>
              {t("login.scanQr")} <strong>{enrollment.secret}</strong>
            </p>
            <QRCodeSVG value={enrollment.otpauthUri} size={180} />
            <label htmlFor="enroll-code">{t("login.verificationCode")}</label>
            <input
              id="enroll-code"
              className="input-base"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="one-time-code"
            />
            <button
              className="btn btn-primary w-full"
              onClick={() => void confirmEnrollment()}
            >
              {t("login.confirmEnrollment")}
            </button>
          </div>
        )}
        {recoveryCodes && (
          <div role="dialog" aria-modal="true">
            <h2>{t("login.saveRecoveryCodes")}</h2>
            <p>{t("login.codesShownOnce")}</p>
            <pre>{recoveryCodes.join("\n")}</pre>
            <button
              className="btn btn-primary"
              onClick={() => setRecoveryCodes(null)}
            >
              {t("login.done")}
            </button>
          </div>
        )}

        <div className="auth-footer">
          <span>{t("login.protected")}</span>
        </div>
      </div>
    </div>
  );
};
