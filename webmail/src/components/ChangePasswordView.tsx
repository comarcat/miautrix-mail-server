import React, { useState } from 'react';
import { webmailClient } from './WebmailApiClient';
import { useI18n } from '../i18n';

interface ChangePasswordViewProps {
  onChanged: () => Promise<void>;
  required?: boolean;
  showDescription?: boolean;
  previewStrong?: boolean;
}

export const ChangePasswordView: React.FC<ChangePasswordViewProps> = ({ onChanged, required = true, showDescription = true, previewStrong = false }) => {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || newPassword !== confirmPassword) return;

    setLoading(true);
    setError(null);

    try {
      await webmailClient.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={required ? "auth-wrapper" : "settings-password w-full rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-low"}>
      <div className={required ? "auth-card mx-auto w-full max-w-xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" : "w-full"}>
        <div className={required ? "auth-header mb-gutter-lg" : showDescription ? "mb-gutter-lg" : "mb-gutter-sm"}>
          <h1 className={`font-headline ${required ? "text-headline-md" : "text-title-md"} text-light-primary dark:text-dark-primary`}>{t("password.title")}</h1>
          {showDescription && <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{required ? t("password.requiredDescription") : t("password.description")}</p>}
        </div>

        {error && (
          <div className="mb-gutter-md rounded border border-light-error bg-light-error-container p-gutter-md text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container" role="alert">
            {error}
          </div>
        )}

        <form className={required ? "flex flex-col gap-gutter-md" : "grid grid-cols-1 gap-gutter-md desk:grid-cols-3"} onSubmit={handleSubmit}>
          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="currentPassword">{t("password.current")}</label>
            <input
              id="currentPassword"
              className={`${required ? "min-h-11" : "min-h-8 py-gutter-xs"} w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface`}
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="newPassword">{t("password.new")}</label>
            <input
              id="newPassword"
              className={`${required ? "min-h-11" : "min-h-8 py-gutter-xs"} w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface`}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="confirmPassword">{t("password.confirm")}</label>
            <input id="confirmPassword" className={`${required ? "min-h-11" : "min-h-8 py-gutter-xs"} w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface`} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={loading} required />
            {confirmPassword && confirmPassword !== newPassword && <small className="text-light-error dark:text-dark-error" role="alert">{t("password.mismatch")}</small>}
          </div>
          {!required && <div className="flex flex-col gap-gutter-sm desk:col-span-3"><div className="flex max-w-md items-center justify-between"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.security")}</span><span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">{t("password.strength", { strength: previewStrong ? t("password.strong") : newPassword.length >= 14 ? t("password.strong") : newPassword.length >= 9 ? t("password.medium") : t("password.weak") })}</span></div><div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest"><div className={`h-full rounded-full bg-light-secondary transition-all dark:bg-dark-secondary ${previewStrong || newPassword.length >= 14 ? "w-11/12" : newPassword.length >= 9 ? "w-2/3" : newPassword.length ? "w-1/3" : "w-0"}`} /></div><ul className="flex flex-wrap gap-gutter-lg pt-gutter-xs font-body text-body-sm text-light-secondary dark:text-dark-secondary"><li>{previewStrong || newPassword.length >= 12 ? "✓" : "○"} {t("password.minimumLength")}</li><li className="text-light-on-surface-variant dark:text-dark-on-surface-variant">○ {t("password.reuseUnknown")}</li></ul></div>}
          {!required && <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-sm dark:border-dark-outline-variant desk:col-span-3"><span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.otherSessionsClosed")}</span><button className="inline-flex min-h-11 items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" type="submit" disabled={loading || newPassword !== confirmPassword}>{loading ? t("password.updating") : t("password.update")}</button></div>}
          {required && <button className="inline-flex min-h-11 w-full items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary" type="submit" disabled={loading || newPassword !== confirmPassword}>{loading ? t("password.updating") : t("password.update")}</button>}
        </form>
      </div>
    </div>
  );
};
