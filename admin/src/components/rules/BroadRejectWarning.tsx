import React from 'react';

interface BroadRejectWarningProps {
  visible: boolean;
}

export const BroadRejectWarning: React.FC<BroadRejectWarningProps> = ({
  visible,
}) => {
  if (!visible) return null;
  return (
    <div
      className="alert alert-warning"
      role="note"
      data-testid="broad-reject-warning"
    >
      This reject rule is broad and may match all external mail. Saving or
      enabling it requires confirmation.
    </div>
  );
};

export function confirmBroadReject(): boolean {
  return window.confirm(
    'This reject rule is broad and may match all external mail. Continue?',
  );
}
