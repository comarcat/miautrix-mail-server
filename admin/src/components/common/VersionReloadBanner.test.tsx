import { render, screen, waitFor } from '@testing-library/react';
import { AdminApiClient } from '../../api/client';
import { VersionReloadBanner } from './VersionReloadBanner';

const createClient = (gitSha: string) => ({
  getSystemVersion: vi.fn().mockResolvedValue({ data: { git_sha: gitSha } }),
}) as unknown as AdminApiClient;

describe('VersionReloadBanner', () => {
  it('appears when the API SHA differs from the bundle build id', async () => {
    render(<VersionReloadBanner buildId="abc1234" client={createClient('def5678')} />);
    expect(await screen.findByText('Reload')).toBeInTheDocument();
  });

  it('stays hidden when the SHA matches or either build is dev', async () => {
    const { rerender } = render(<VersionReloadBanner buildId="abc1234" client={createClient('abc1234')} />);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    rerender(<VersionReloadBanner buildId="dev" client={createClient('def5678')} />);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    rerender(<VersionReloadBanner buildId="abc1234" client={createClient('dev')} />);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});
