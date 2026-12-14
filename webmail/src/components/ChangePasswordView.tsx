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
      <div className={required ? "card auth-card" : "card"}>
        <div className="auth-header">
          <h1>{t("password.title")}</h1>
          <p>{required ? t("password.requiredDescription") : t("password.description")}</p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '16px' }} role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="currentPassword">{t("password.current")}</label>
            <input
              id="currentPassword"
              className="input-base"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="newPassword">{t("password.new")}</label>
            <input
              id="newPassword"
              className="input-base"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="confirmPassword">{t("password.confirm")}</label>
            <input id="confirmPassword" className="input-base" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={loading} required />
            <small>{t("password.strength", { strength: newPassword.length >= 14 ? t("password.strong") : newPassword.length >= 9 ? t("password.medium") : t("password.weak") })}</small>
            {confirmPassword && confirmPassword !== newPassword && <small role="alert">{t("password.mismatch")}</small>}
          </div>

          <button
            className="btn btn-primary w-full"
            type="submit"
            style={{ padding: '12px', marginTop: '8px', fontSize: '16px' }}
            disabled={loading || newPassword !== confirmPassword}
          >
            {loading ? t("password.updating") : t("password.update")}
          </button>
        </form>
      </div>
    </div>
  );
};
