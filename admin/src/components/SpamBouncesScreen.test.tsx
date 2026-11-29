import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { SpamBouncesScreen } from './SpamBouncesScreen';

const heldItem = {
  id: 'held-1', sender: 'bad@example.test', recipient: 'user@example.test',
  subject: 'Review me', reason: 'spam', score: 9, quarantined_at: '2026-11-28T10:00:00Z',
  status: 'Quarantined',
};

describe('SpamBouncesScreen', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(apiClient, 'acknowledgeMailReview').mockResolvedValue();
    vi.spyOn(apiClient, 'getMailReviewHeld').mockResolvedValue({ data: [heldItem] });
    vi.spyOn(apiClient, 'getMailReviewBounces').mockResolvedValue({ data: [] });
    vi.spyOn(apiClient, 'getMailReviewRejections').mockResolvedValue({ data: [] });
    vi.spyOn(apiClient, 'releaseMailReviewHeld').mockResolvedValue();
    vi.spyOn(apiClient, 'deleteMailReviewMany').mockResolvedValue({ data: [] });
    vi.spyOn(apiClient, 'deleteMailReviewHeld').mockResolvedValue();
    vi.spyOn(apiClient, 'retryMailReviewBounce').mockResolvedValue();
    vi.spyOn(apiClient, 'deleteMailReviewBounce').mockResolvedValue();
    vi.spyOn(apiClient, 'getMailReviewHeldDetail').mockResolvedValue({ data: {
      headers: { From: 'bad@example.test' }, preview: 'plain text only', attachments: [],
    } });
  });

  it('holds loading behind a once per session warning and exposes three tabs', async () => {
    render(<SpamBouncesScreen onBack={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Mail review warning' })).toBeInTheDocument();
    expect(apiClient.getMailReviewHeld).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(apiClient.acknowledgeMailReview).toHaveBeenCalledOnce());
    expect(await screen.findByTestId('mail-review-tab-held')).toBeInTheDocument();
    expect(screen.getByTestId('mail-review-tab-bounces')).toBeInTheDocument();
    expect(screen.getByTestId('mail-review-tab-rejections')).toBeInTheDocument();
    expect(await screen.findByText('Review me')).toBeInTheDocument();
  });

  it('confirms release and bulk delete, requiring DELETE for bulk deletion', async () => {
    sessionStorage.setItem('mail-review-warning-ack', 'yes');
    render(<SpamBouncesScreen onBack={vi.fn()} />);
    await screen.findByText('Review me');
    fireEvent.click(screen.getByRole('button', { name: 'Release' }));
    const releaseDialog = screen.getByRole('dialog', { name: 'Confirm mail review action' });
    expect(releaseDialog).toBeInTheDocument();
    fireEvent.click(within(releaseDialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(apiClient.releaseMailReviewHeld).toHaveBeenCalledWith('held-1'));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select held-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));
    const deleteDialog = screen.getByRole('dialog', { name: 'Confirm mail review action' });
    const confirm = within(deleteDialog).getByRole('button', { name: 'Confirm' });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(deleteDialog).getByRole('textbox'), { target: { value: 'DELETE' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(apiClient.deleteMailReviewMany)
      .toHaveBeenCalledWith(['held-1'], 'DELETE'));
  });

  it('uses text-only preview and loads rejection tab rows', async () => {
    sessionStorage.setItem('mail-review-warning-ack', 'yes');
    render(<SpamBouncesScreen onBack={vi.fn()} />);
    await screen.findByText('Review me');
    fireEvent.click(screen.getByRole('button', { name: 'Review me' }));
    expect(await screen.findByText('plain text only')).toBeInTheDocument();
    expect(screen.getAllByText('bad@example.test').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('mail-review-tab-rejections'));
    await waitFor(() => expect(apiClient.getMailReviewRejections).toHaveBeenCalled());
  });

  it('confirms hard bounce retry and deletion', async () => {
    sessionStorage.setItem('mail-review-warning-ack', 'yes');
    vi.mocked(apiClient.getMailReviewBounces).mockResolvedValue({ data: [{
      id: 'bounce-1', sender: 'me@example.test', recipient: 'remote@example.test',
      attempts: 3, last_error: '550 rejected',
    }] });
    render(<SpamBouncesScreen onBack={vi.fn()} />);
    fireEvent.click(screen.getByTestId('mail-review-tab-bounces'));
    await screen.findByText('remote@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const retryDialog = screen.getByRole('dialog', { name: 'Confirm mail review action' });
    fireEvent.click(within(retryDialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(apiClient.retryMailReviewBounce)
      .toHaveBeenCalledWith('bounce-1'));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const deleteDialog = screen.getByRole('dialog', { name: 'Confirm mail review action' });
    fireEvent.click(within(deleteDialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(apiClient.deleteMailReviewBounce)
      .toHaveBeenCalledWith('bounce-1'));
  });
});
