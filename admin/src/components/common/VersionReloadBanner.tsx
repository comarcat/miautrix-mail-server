import React, { useEffect, useState } from 'react';
import { AdminApiClient, apiClient } from '../../api/client';

type VersionReloadBannerProps = {
  buildId: string;
  client?: AdminApiClient;
};

export const VersionReloadBanner: React.FC<VersionReloadBannerProps> = ({
  buildId,
  client = apiClient,
}) => {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    const checkVersion = async () => {
      try {
        const response = await client.getSystemVersion();
        const apiSha = response.data.git_sha;
        if (active) {
          setAvailable(buildId !== 'dev' && apiSha !== 'dev' && apiSha !== buildId);
        }
      } catch {
        if (active) setAvailable(false);
      }
    };
    const onFocus = () => void checkVersion();
    onFocus();
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(onFocus, 10 * 60 * 1000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [buildId, client]);

  if (!available) return null;
  return (
    <div className="alert alert-info reload-banner" role="status">
      A new version is available —{' '}
      <button className="btn-link" onClick={() => location.reload()}>Reload</button>
    </div>
  );
};
