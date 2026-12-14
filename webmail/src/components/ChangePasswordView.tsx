import React, { useState } from 'react';
import { webmailClient } from './WebmailApiClient';
import { useI18n } from '../i18n';

interface ChangePasswordViewProps {
  onChanged: () => Promise<void>;
  required?: boolean;
}

export const ChangePasswordView: React.FC<ChangePasswordViewProps> = ({ onChanged, required = true }) => {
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
    <div className={required ? "auth-wrapper" : "settings-password"}>
      <div className={required ? "auth-card mx-auto w-full max-w-xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest" : "settings-password rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest"}>
        <div className="auth-header mb-gutter-lg">
          <h1 className="font-headline text-headline-md text-light-primary dark:text-dark-primary">{t("password.title")}</h1>
          <p className="mt-gutter-xs font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{required ? t("password.requiredDescription") : t("password.description")}</p>
        </div>

        {error && (
          <div className="mb-gutter-md rounded border border-light-error bg-light-error-container p-gutter-md text-light-on-error-container dark:border-dark-error dark:bg-dark-error-container dark:text-dark-on-error-container" role="alert">
            {error}
          </div>
        )}

        <form className="flex flex-col gap-gutter-md" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="currentPassword">{t("password.current")}</label>
            <input
              id="currentPassword"
              className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="newPassword">{t("password.new")}</label>
            <input
              id="newPassword"
              className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <div className="form-group">
            <label className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface" htmlFor="confirmPassword">{t("password.confirm")}</label>
            <input id="confirmPassword" className="min-h-11 w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={loading} required />
            <small className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{t("password.strength", { strength: newPassword.length >= 14 ? t("password.strong") : newPassword.length >= 9 ? t("password.medium") : t("password.weak") })}</small>
            {confirmPassword && confirmPassword !== newPassword && <small className="text-light-error dark:text-dark-error" role="alert">{t("password.mismatch")}</small>}
          </div>

          <button
            className="inline-flex min-h-11 w-full items-center justify-center rounded bg-light-secondary px-gutter-lg font-label text-label-lg text-light-on-secondary disabled:opacity-50 dark:bg-dark-secondary dark:text-dark-on-secondary"
            type="submit"
            disabled={loading || newPassword !== confirmPassword}
          >
            {loading ? t("password.updating") : t("password.update")}
          </button>
        </form>
      </div>
    </div>
  );
};
