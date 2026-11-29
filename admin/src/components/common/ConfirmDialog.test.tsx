import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  const props = {
    open: true,
    title: 'Confirm action',
    message: 'Continue?',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  };

  it('focuses the confirmation action and traps focus', () => {
    render(<ConfirmDialog {...props} />);
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(confirm).toHaveFocus();
    confirm.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(cancel).toHaveFocus();
  });

  it('cancels with Escape', () => {
    render(<ConfirmDialog {...props} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onCancel).toHaveBeenCalledOnce();
  });

  it('requires exact text before confirming', () => {
    render(<ConfirmDialog {...props} requireText="DELETE" />);
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DELETE' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(props.onConfirm).toHaveBeenCalledOnce();
  });
});
