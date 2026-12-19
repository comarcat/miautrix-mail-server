import type { CalendarEvent, CalendarInvitee } from '../../types';

/** Event-detail state shown in Stitch screen 29. */
export const referenceCalendarDetailEvent: CalendarEvent = {
  id: 'reference-calendar-detail',
  title: 'Revisión trimestral con Acme',
  startTime: '2027-03-18T09:00:00.000Z',
  endTime: '2027-03-18T10:30:00.000Z',
  location: 'Sala Andes',
  organizer: 'carlos.ruiz@miautrix.com',
  status: 'confirmed',
  visibility: 'public',
  showAs: 'busy',
  isOwn: false,
  canEdit: false,
  description: 'Revisión de métricas de entrega del primer trimestre, renovación de SLA y planificación de migración de cuentas para abril.',
  recurrenceFrequency: 'monthly',
  attendees: [
    { id: 'detail-carlos', email: 'carlos.ruiz@miautrix.com', displayName: 'Carlos Ruiz (Organizador)', role: 'required', isExternal: false, responseStatus: 'accepted' },
    { id: 'detail-elena', email: 'elena.vargas@miautrix.com', displayName: 'Elena Vargas', role: 'required', isExternal: false, responseStatus: 'accepted' },
    { id: 'detail-laura', email: 'laura.mendez@norte-sa.es', displayName: 'Laura Méndez', role: 'required', isExternal: true, responseStatus: 'accepted' },
    { id: 'detail-sofia', email: 'sofia.navarro@miautrix.com', displayName: 'Sofía Navarro', role: 'required', isExternal: false, responseStatus: 'needs_action' },
    { id: 'detail-acme', email: 'contacto@acme.es', displayName: 'contacto@acme.es', role: 'required', isExternal: true, responseStatus: 'declined' },
  ],
};

export const referenceCalendarCreateInvitees: CalendarInvitee[] = [
  { email: 'elena.vargas@miautrix.com', displayName: 'Elena Vargas', role: 'required' },
  { email: 'carlos.ruiz@miautrix.com', displayName: 'Carlos Ruiz', role: 'required' },
  { email: 'sofia.navarro@miautrix.com', displayName: 'Sofía Navarro', role: 'required' },
];
