import React, { useState } from 'react';
import { webmailClient } from './WebmailApiClient';
import { QRCodeSVG } from 'qrcode.react';

interface LoginViewProps {
  onLoginSuccess: (user: any) => Promise<void> | void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [factorStep, setFactorStep] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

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
      if (authError.code === 'mfa_required') { setFactorStep(true); setError(null); }
      else if (authError.code === 'mfa_enrollment_required' && authError.enrollmentToken) { setEnrollmentToken(authError.enrollmentToken); setError(null); }
      else setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const beginEnrollment = async () => {
    try { setEnrollment(await webmailClient.startMfaEnrollment(enrollmentToken ?? undefined)); setError(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to start enrollment.'); }
  };
  const confirmEnrollment = async () => {
    try {
      setRecoveryCodes(await webmailClient.confirmMfaEnrollment(code, enrollmentToken ?? undefined));
      setEnrollment(null); setEnrollmentToken(null); setFactorStep(true); setError('MFA enrolled. Sign in with a fresh authenticator code.'); setCode('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Invalid verification code.'); }
  };

  return (
    <div className="auth-wrapper">
      <div className="card auth-card">
        <div className="auth-header">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '20px' }}>
            <img
              src="/images/LogoIcon.png"
              alt="Miautrix Webmail Logo"
              style={{ height: '64px', objectFit: 'contain' }}
            />
          </div>
          <h1>Miautrix Webmail</h1>
          <p>Sign in to your mailbox</p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '16px' }} role="alert">
            {error}
          </div>
        )}

        {!enrollmentToken && <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email address or username</label>
            <input
              id="email"
              className="input-base"
              type="text"
              placeholder="user@yourdomain.com or username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          {factorStep && <div className="form-group"><label htmlFor="mfa-code">{useRecovery ? 'Recovery code' : 'Authenticator code'}</label><input id="mfa-code" className="input-base" value={code} onChange={(e) => setCode(e.target.value)} autoComplete={useRecovery ? 'off' : 'one-time-code'} disabled={loading} required /><button type="button" className="btn btn-secondary" onClick={() => setUseRecovery((current) => !current)}>{useRecovery ? 'Use authenticator code' : 'Use a recovery code'}</button></div>}

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label htmlFor="password" style={{ marginBottom: 0 }}>Password</label>
              <a href="#forgot" style={{ color: 'var(--iris-violet)', fontSize: '13px', textDecoration: 'none', fontWeight: 500 }}>
                Forgot password?
              </a>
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
            style={{ padding: '12px', marginTop: '8px', fontSize: '16px' }}
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>}
        {enrollmentToken && !enrollment && <div><p>Your domain requires two-factor authentication. Set up an authenticator to continue.</p><button className="btn btn-primary w-full" onClick={() => void beginEnrollment()}>Set up MFA</button></div>}
        {enrollment && <div><p>Scan this QR code or enter the secret in your authenticator app: <strong>{enrollment.secret}</strong></p><QRCodeSVG value={enrollment.otpauthUri} size={180} /><label htmlFor="enroll-code">Verification code</label><input id="enroll-code" className="input-base" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /><button className="btn btn-primary w-full" onClick={() => void confirmEnrollment()}>Confirm enrollment</button></div>}
        {recoveryCodes && <div role="dialog" aria-modal="true"><h2>Save your recovery codes</h2><p>These codes are shown once.</p><pre>{recoveryCodes.join('\n')}</pre><button className="btn btn-primary" onClick={() => setRecoveryCodes(null)}>Done</button></div>}

        <div className="auth-footer">
          <span>Protected by Miautrix Security · Argon2id & TOTP</span>
        </div>
      </div>
    </div>
  );
};
