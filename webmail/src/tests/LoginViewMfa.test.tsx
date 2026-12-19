import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginView } from '../components/LoginView';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));
vi.mock('../components/WebmailApiClient', () => ({ webmailClient: { login } }));

describe('LoginView MFA step', () => {
  beforeEach(() => login.mockReset());

  it('shows the MFA code step only after the server requires it', async () => {
    login.mockRejectedValueOnce(Object.assign(new Error('MFA required'), { code: 'mfa_required' }));
    login.mockResolvedValueOnce({ data: { id: 'user-1' } });
    const onLoginSuccess = vi.fn();
    render(<LoginView onLoginSuccess={onLoginSuccess} />);
    expect(screen.queryByLabelText('Authenticator code')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'person@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByLabelText('Authenticator code')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use a recovery code' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and sign in' }));
    await waitFor(() => expect(login).toHaveBeenLastCalledWith('person@example.test', 'password', '123456'));
    await waitFor(() => expect(onLoginSuccess).toHaveBeenCalled());
  });
});
