import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CalendarEventDialog } from './CalendarEventDialog';
import type { CalendarEvent } from '../types';

const event: CalendarEvent = {
  id: 'event-1', title: 'Weekly sync', startTime: '2027-03-15T14:00:00Z', endTime: '2027-03-15T15:00:00Z',
  organizer: 'owner@example.test', status: 'confirmed', externallyEdited: true,
};

describe('CalendarEventDialog', () => {
  it('marks externally edited events and hides write actions', () => {
    render(<CalendarEventDialog event={event} canEdit detailsVisible currentUserEmail="owner@example.test"
      onClose={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onResend={vi.fn()}
      onAcceptProposal={vi.fn()} onDeclineProposal={vi.fn()} onOpenRsvp={vi.fn()} />);
    expect(screen.getByText('Editado en un cliente externo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend invitations' })).not.toBeInTheDocument();
  });
});
