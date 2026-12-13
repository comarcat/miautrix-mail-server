import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { webmailClient } from './WebmailApiClient';

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
export function DeviceSettings({ username }: { username: string }) {
  const [devices, setDevices] = useState<Device[]>([]); const [name, setName] = useState('');
  const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [token, setToken] = useState(''); const [error, setError] = useState('');
  const refresh = () => webmailClient.listDevices().then(setDevices).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unable to load devices.'));
  useEffect(() => { void refresh(); }, []);
  const create = async () => { try { const result = await webmailClient.createDevice(name, password, code); setToken(result.token); setPassword(''); setCode(''); setName(''); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to connect device.'); } };
  const revoke = async (id: string) => { try { await webmailClient.revokeDevice(id); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to revoke device.'); } };
  const qr = `caldav:https://${window.location.host}/dav/\nusername:${username}\npassword:${token}`;
  return <section className="card" aria-labelledby="device-settings-title">
    <h2 id="device-settings-title">Settings · Devices</h2><p>Connect calendar and mail apps with revocable device credentials.</p>
    {error && <div role="alert" className="alert alert-error">{error}</div>}
    <ul>{devices.map(device => <li key={device.id}>{device.name} · Created {new Date(device.createdAt).toLocaleDateString()} · Last used {device.lastUsedAt ? new Date(device.lastUsedAt).toLocaleString() : 'Never'} <button type="button" className="btn btn-secondary" onClick={() => void revoke(device.id)}>Revoke</button></li>)}</ul>
    <h3>Connect a device</h3><label>Device name<input className="input-base" value={name} onChange={e => setName(e.target.value)} /></label>
    <label>Confirm password<input className="input-base" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
    <label>MFA code, if enabled<input className="input-base" value={code} onChange={e => setCode(e.target.value)} autoComplete="one-time-code" /></label>
    <button type="button" className="btn btn-primary" onClick={() => void create()} disabled={!name || !password}>Connect a device</button>
    {token && <div role="dialog" aria-modal="true"><h3>Save this device token</h3><p>This token is shown once. Copy it into DAVx⁵, Thunderbird, or your mail app.</p><code>{token}</code><button type="button" onClick={() => void navigator.clipboard.writeText(token)}>Copy token</button><QRCodeSVG value={qr} size={190} /><button type="button" onClick={() => void webmailClient.downloadDeviceProfile(token)}>Download Apple profile</button><button type="button" onClick={() => setToken('')}>Done</button></div>}
  </section>;
}
