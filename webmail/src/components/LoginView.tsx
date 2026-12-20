import React, { useState } from "react";
import { webmailClient } from "./WebmailApiClient";
import { QRCodeSVG } from "qrcode.react";
import { brand } from "../brand";
import { useI18n } from "../i18n";
import { PwaSessionExpiredNotice } from "./pwa/PwaSessionExpiredNotice";
import { Select } from "./ui/Select";
import { shellIcons } from "./ui/icons";
import { usePwaRuntime } from "../pwa/usePwaRuntime";

interface LoginViewProps {
  onLoginSuccess: (user: any) => Promise<void> | void;
  sessionExpired?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess, sessionExpired = false }) => {
  const { t, language, setLanguage, theme, setTheme } = useI18n();
  const pwa = usePwaRuntime();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [factorStep, setFactorStep] = useState(false);
  const [code, setCode] = useState("");
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [codesAcknowledged, setCodesAcknowledged] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setLoading(true);
    setError(null);
    try {
      const result = await webmailClient.login(email, password, factorStep ? code : undefined);
      await onLoginSuccess(result.data ?? { email });
    } catch (err: unknown) {
      const authError = err as Error & { code?: string; enrollmentToken?: string };
      if (authError.code === "mfa_required") {
        setFactorStep(true);
        setError(null);
      } else if (authError.code === "mfa_enrollment_required" && authError.enrollmentToken) {
        setEnrollmentToken(authError.enrollmentToken);
        setError(null);
      } else setError(err instanceof Error ? err.message : t("login.loginFailed"));
    } finally { setLoading(false); }
  };

  const beginEnrollment = async () => {
    try {
      setEnrollment(await webmailClient.startMfaEnrollment(enrollmentToken ?? undefined));
      setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : t("login.enrollmentStartFailed")); }
  };
  const confirmEnrollment = async () => {
    try {
      setRecoveryCodes(await webmailClient.confirmMfaEnrollment(code, enrollmentToken ?? undefined));
      setEnrollment(null);
      setEnrollmentToken(null);
      setFactorStep(true);
      setError(t("login.enrolled"));
      setCode("");
    } catch (err) { setError(err instanceof Error ? err.message : t("login.enrollmentInvalid")); }
  };

  const Mail = shellIcons.mail;
  const Lock = shellIcons.security;
  const Eye = passwordVisible ? shellIcons.visibilityOff : shellIcons.visibility;
  const Verified = shellIcons.verified;
  const Bolt = shellIcons.bolt;
  const Layers = shellIcons.layers;
  const LogIn = shellIcons.login;
  const Install = shellIcons.install_desktop;
  const Add = shellIcons.add;
  const Code = shellIcons.key;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface dark:text-dark-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      <header className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md sm:px-gutter-xl sm:py-gutter-lg">
        <div className="flex items-center gap-gutter-sm">
          <span className="inline-block w-2 h-2 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-hidden="true" />
          <span className="font-label text-label-sm sm:hidden text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.mobileStatus")}</span>
          <span className="hidden font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant sm:inline">{t("login.serverStatus")}</span>
        </div>
        <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm">
          {pwa.canInstall && <button type="button" className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:bg-dark-surface-container-low font-label text-label-sm sm:text-label-md dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" onClick={() => void pwa.promptInstall()}>
            <Add className="sm:hidden" size={16} aria-hidden="true" /><Install className="hidden sm:block" size={16} aria-hidden="true" /><span className="sm:hidden">{t("login.installPwaMobile")}</span><span className="hidden sm:inline">{t("login.installPwa")}</span>
          </button>}
          <Select aria-label={t("language")} className="w-auto min-h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={language} onChange={(event) => setLanguage(event.target.value as "es" | "en")}>
            <option value="es">ES</option><option value="en">EN</option>
          </Select>
          <Select aria-label={t("nav.theme")} className="w-auto min-h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" value={theme} onChange={(event) => setTheme(event.target.value as "system" | "light" | "dark")}>
            <option value="system">{t("theme.system")}</option><option value="light">{t("theme.light")}</option><option value="dark">{t("theme.dark")}</option>
          </Select>
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center px-gutter-lg py-gutter-xl">
        <div className="w-full max-w-md bg-light-surface-container-low dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
          <div className="flex flex-col items-center gap-gutter-sm">
            <img className="h-24 sm:h-28 w-auto object-contain" src={`${import.meta.env.BASE_URL}images/StitchLoginLogo.png`} alt={brand.productName} />
          </div>
          {sessionExpired && <PwaSessionExpiredNotice />}
          {error && <div className="rounded border border-light-error bg-light-error-container p-gutter-md text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container" role="alert">{error}</div>}
          {!enrollmentToken && <>
            <div className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:border-dark-outline-variant" role="tablist" aria-label={t("login.authStep")}>
              <button type="button" role="tab" aria-selected={!factorStep} onClick={() => { if (factorStep) { setFactorStep(false); setCode(""); setError(null); } }} className={`py-gutter-xs px-gutter-sm rounded font-label text-label-md transition-colors ${!factorStep ? "bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-primary dark:text-dark-on-surface shadow-sm dark:bg-dark-surface-container-lowest dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{t("login.credentials")}</button>
              <button type="button" role="tab" aria-selected={factorStep} disabled={!factorStep} className={`py-gutter-xs px-gutter-sm rounded font-label text-label-md ${factorStep ? "bg-light-surface-container-low dark:bg-dark-surface-container-lowest text-light-primary dark:text-dark-on-surface shadow-sm dark:bg-dark-surface-container-lowest dark:text-dark-primary" : "text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-60 dark:text-dark-on-surface-variant"}`}>{t("login.mfaStep")}</button>
            </div>
            <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
              <div className="flex flex-col gap-gutter-xs">
                <label className="font-label text-label-lg" htmlFor="email">{t("login.email")}</label>
                <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest focus-within:border-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
                  <Mail size={18} className="text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />
                  <input id="email" className="w-full bg-transparent border-none p-0 font-body text-body-md focus:ring-0" type="email" placeholder={t("login.emailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} required autoComplete="username" />
                </div>
              </div>
              {factorStep && <div className="flex flex-col gap-gutter-xs">
                <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm dark:bg-dark-surface-container-low dark:border-dark-outline-variant"><Verified size={20} className="text-light-secondary shrink-0" aria-hidden="true" /><div><h2 className="font-body text-title-sm">{t("login.mfaTitle")}</h2><p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.mfaDescription")}</p></div></div>
                <label className="font-label text-label-lg" htmlFor="mfa-code">{t("login.mfa")}</label>
                <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest focus-within:border-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><Code size={18} className="text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><input id="mfa-code" className="w-full bg-transparent border-none p-0 font-mono text-title-md tracking-widest focus:ring-0" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" disabled={loading} required /></div>
              </div>}
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-xs"><label className="font-label text-label-lg" htmlFor="password">{t("login.password")}</label><span title={t("login.forgotUnavailable")} className="hidden font-label text-label-md text-light-tertiary-container opacity-60 cursor-not-allowed dark:text-dark-tertiary sm:inline">{t("login.forgotPassword")}</span><span title={t("login.forgotUnavailable")} className="font-label text-label-sm text-light-tertiary-container opacity-60 cursor-not-allowed dark:text-dark-tertiary sm:hidden">{t("login.forgotPasswordMobile")}</span></div>
                <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-lowest focus-within:border-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"><Lock size={18} className="text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" /><input id="password" className="w-full bg-transparent border-none p-0 font-body text-body-md focus:ring-0" type={passwordVisible ? "text" : "password"} placeholder="••••••••••••" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} required autoComplete="current-password" /><button type="button" aria-label={passwordVisible ? t("login.hidePassword") : t("login.showPassword")} onClick={() => setPasswordVisible(!passwordVisible)} className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:text-dark-on-surface"><Eye size={18} aria-hidden="true" /></button></div>
              </div>
              <button className="w-full mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90 disabled:opacity-60 dark:bg-dark-secondary dark:text-dark-on-secondary" type="submit" disabled={loading}>
                {factorStep ? <Verified size={18} aria-hidden="true" /> : <LogIn size={18} aria-hidden="true" />}{loading ? t("login.loading") : factorStep ? t("login.verifyLogin") : t("login.submit")}
              </button>
            </form>
          </>}
          {enrollmentToken && !enrollment && <div className="flex flex-col gap-gutter-md"><p>{t("login.enrollmentRequired")}</p><button className="w-full rounded bg-light-secondary p-gutter-md text-light-on-secondary" onClick={() => void beginEnrollment()}>{t("login.setupMfa")}</button></div>}
          {enrollment && <div className="flex flex-col items-start gap-gutter-md"><p>{t("login.scanQr")}</p><QRCodeSVG value={enrollment.otpauthUri} size={180} /><p className="rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm font-mono text-mono-sm">{enrollment.secret}</p><label htmlFor="enroll-code">{t("login.verificationCode")}</label><input id="enroll-code" className="w-full rounded border p-gutter-md" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /><button className="w-full rounded bg-light-secondary p-gutter-md text-light-on-secondary" onClick={() => void confirmEnrollment()}>{t("login.confirmEnrollment")}</button></div>}
          {recoveryCodes && <div className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md" role="dialog" aria-modal="true"><h2 className="font-headline text-title-md">{t("login.saveRecoveryCodes")}</h2><p>{t("login.codesShownOnce")}</p><pre className="max-h-48 overflow-auto rounded bg-light-surface-container-low dark:bg-dark-surface-container-lowest p-gutter-md font-mono text-mono-sm">{recoveryCodes.join("\n")}</pre><label className="flex items-start gap-gutter-sm"><input type="checkbox" checked={codesAcknowledged} onChange={event => setCodesAcknowledged(event.target.checked)} />{t("mfa.acknowledge")}</label><button className="rounded bg-light-secondary px-gutter-lg py-gutter-sm text-light-on-secondary disabled:opacity-50" disabled={!codesAcknowledged} onClick={() => setRecoveryCodes(null)}>{t("login.done")}</button></div>}
          {!factorStep && !enrollmentToken && <div className="hidden pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant sm:flex items-center justify-between gap-gutter-sm"><span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("login.deviceSetup")}</span><span className="font-label text-label-sm text-light-tertiary-container dark:text-dark-on-surface">{t("login.imapGuide")}</span></div>}
        </div>
      </main>
      <footer className="bg-light-primary-container text-light-on-primary dark:text-dark-on-primary px-gutter-lg py-gutter-md dark:bg-dark-primary-container dark:text-dark-primary">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-gutter-lg sm:gap-gutter-xl"><div className="flex items-center gap-gutter-xs sm:gap-gutter-sm"><Verified size={16} className="text-light-secondary-container" aria-hidden="true" /><span className="hidden font-label text-label-md sm:inline">{t("login.featureSecure")}</span><span className="font-label text-label-sm sm:hidden">{t("login.featureSecureShort")}</span></div><div className="flex items-center gap-gutter-xs sm:gap-gutter-sm"><Bolt size={16} className="text-light-secondary-container" aria-hidden="true" /><span className="hidden font-label text-label-md sm:inline">{t("login.featureReliable")}</span><span className="font-label text-label-sm sm:hidden">{t("login.featureReliableShort")}</span></div><div className="flex items-center gap-gutter-xs sm:gap-gutter-sm"><Layers size={16} className="text-light-secondary-container" aria-hidden="true" /><span className="hidden font-label text-label-md sm:inline">{t("login.featureFlexible")}</span><span className="font-label text-label-sm sm:hidden">{t("login.featureFlexibleShort")}</span></div></div>
      </footer>
    </div>
  );
};
