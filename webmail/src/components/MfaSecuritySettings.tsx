import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { webmailClient } from './WebmailApiClient';

export function MfaSecuritySettings() {
  const [status, setStatus] = useState<{ enabled: boolean; enabledAt: string | null; recoveryCodesRemaining: number } | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [code, setCode] = useState(''); const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null); const [error, setError] = useState('');
  const refresh = () => webmailClient.getMfaStatus().then(setStatus).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load MFA status.'));
  useEffect(() => { void refresh(); }, []);
  const begin = async () => { try { setSetup(await webmailClient.startMfaEnrollment()); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to start enrollment.'); } };
  const confirmEnrollment = async () => { try { setRecoveryCodes(await webmailClient.confirmMfaEnrollment(code)); setSetup(null); setCode(''); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Invalid verification code.'); } };
  const disable = async () => { try { await webmailClient.disableMfa(password, code); setPassword(''); setCode(''); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to disable MFA.'); } };
  const regenerate = async () => { try { setRecoveryCodes(await webmailClient.regenerateMfaRecoveryCodes(code)); setCode(''); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Invalid verification code.'); } };
  return <section className="card" style={{ marginBottom: 24 }} aria-labelledby="security-mfa-title">
    <h2 id="security-mfa-title">Security · Two-factor authentication</h2>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <p>{status?.enabled ? 'Authenticator app enabled.' : 'Authenticator app not enabled.'}</p>
    {setup ? <div><p>Scan this QR code in your authenticator app, or enter the secret: <strong>{setup.secret}</strong></p><QRCodeSVG value={setup.otpauthUri} size={180} /><label>Verification code<input className="input-base" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></label><button className="btn btn-primary" onClick={() => void confirmEnrollment()}>Confirm and show recovery codes</button></div>
      : status?.enabled ? <div><label>Current authenticator code<input className="input-base" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></label><label>Password to disable<input className="input-base" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="btn btn-secondary" onClick={() => void disable()}>Disable MFA</button><button className="btn btn-secondary" onClick={() => void regenerate()}>Regenerate recovery codes</button><p>{status.recoveryCodesRemaining} recovery codes remaining.</p></div>
        : <button className="btn btn-primary" onClick={() => void begin()}>Set up authenticator</button>}
    {recoveryCodes && <div role="dialog" aria-modal="true"><h3>Save these recovery codes</h3><p>They are shown once. Store them somewhere safe.</p><pre>{recoveryCodes.join('\n')}</pre><button className="btn btn-primary" onClick={() => setRecoveryCodes(null)}>Done</button></div>}
  </section>;
}
