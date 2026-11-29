import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

describe('ConfirmDialog', () => {
  it('supports create confirmation', () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Create personal folder" message="Create folder?" confirmLabel="Create"
      onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('supports rename prompt input', () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Rename folder" message="Enter a new name."
      input={{ label: 'Folder name', initialValue: 'Projects' }} confirmLabel="Rename"
      onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    expect(onConfirm).toHaveBeenCalledWith('Projects');
  });

  it('marks destructive deletion with the danger tone', () => {
    render(<ConfirmDialog open title="Delete folder" message="Delete this folder?" tone="danger"
      onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Delete folder');
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveClass('danger');
  });
});
