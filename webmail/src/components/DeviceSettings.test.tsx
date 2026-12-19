import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceSettings } from './DeviceSettings';
import { webmailClient } from './WebmailApiClient';

describe('DeviceSettings', () => {
  beforeEach(() => {
    vi.spyOn(webmailClient, 'listDevices').mockResolvedValue([]);
    vi.spyOn(webmailClient, 'createDevice').mockResolvedValue({ id: 'device-1', token: 'mdv_device_secret' });
    vi.spyOn(webmailClient, 'revokeDevice').mockResolvedValue();
  });
  it('creates and displays a one-time token with setup QR', async () => {
    render(<DeviceSettings username="person@example.test" />);
    fireEvent.change(screen.getByLabelText('Device name'), { target: { value: 'Phone' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect device' }));
    expect(await screen.findByText('mdv_device_secret')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download Apple profile' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /server address only/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /server address only/i }).outerHTML).not.toContain('mdv_device_secret');
    await waitFor(() => expect(webmailClient.createDevice).toHaveBeenCalledWith('Phone', 'password', ''));
  });
  it('revokes a listed device', async () => {
    vi.spyOn(webmailClient, 'listDevices').mockResolvedValue([{ id: 'device-1', name: 'Phone', createdAt: new Date().toISOString(), lastUsedAt: null }]);
    render(<DeviceSettings username="person@example.test" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(webmailClient.revokeDevice).toHaveBeenCalledWith('device-1'));
  });
  it('hides the one-time token after the token dialog is closed', async () => {
    render(<DeviceSettings username="person@example.test" initialToken="fixture-once-token" initialDeviceName="Phone" />);
    expect(screen.getByText('fixture-once-token')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText('fixture-once-token')).not.toBeInTheDocument();
  });
});
