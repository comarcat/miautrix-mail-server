import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginView } from '../components/LoginView';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));
vi.mock('../components/WebmailApiClient', () => ({ webmailClient: { login } }));

describe('LoginView MFA step', () => {
  beforeEach(() => login.mockReset());

  it('asks for a TOTP code and allows switching to a recovery code', async () => {
    login.mockRejectedValueOnce(Object.assign(new Error('MFA required'), { code: 'mfa_required' }));
    login.mockResolvedValueOnce({ data: { id: 'user-1' } });
    const onLoginSuccess = vi.fn();
    render(<LoginView onLoginSuccess={onLoginSuccess} />);
    fireEvent.change(screen.getByLabelText('Email address or username'), { target: { value: 'person@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByLabelText('Authenticator code')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use a recovery code' }));
    expect(screen.getByLabelText('Recovery code')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: 'recovery-code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => expect(login).toHaveBeenLastCalledWith('person@example.test', 'password', 'recovery-code'));
    await waitFor(() => expect(onLoginSuccess).toHaveBeenCalled());
  });
});
