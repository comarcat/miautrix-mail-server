import type { Contact } from '../../types';

export const contactScreenshotFixtures: Contact[] = [
  { id: 'dev-c1', name: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', organization: 'Miautrix', department: 'Operaciones', role: 'Responsable de Operaciones', phone: '+34 612 340 891', birthday: '18 de mayo', address: 'Paseo de la Castellana 120, Madrid, España', book: 'personal' },
  { id: 'dev-c2', name: 'Laura Méndez', email: 'laura.mendez@norte-sa.es', organization: 'Norte S.A.', department: 'Compras', phone: '+34 611 284 112', book: 'personal' },
  { id: 'dev-c3', name: 'Sofía Navarro', email: 'sofia.navarro@miautrix.com', organization: 'Miautrix', department: 'Seguridad', phone: '+34 610 775 209', book: 'personal' },
  { id: 'dev-c4', name: 'Carlos Ruiz', email: 'carlos.ruiz@miautrix.com', organization: 'Miautrix', department: 'Operaciones', phone: '+34 612 340 891', book: 'directory', kind: 'user', canEdit: false },
  { id: 'dev-c5', name: 'Laura Méndez', email: 'laura.mendez@norte-sa.es', organization: 'Norte S.A.', department: 'Compras', phone: '+34 611 284 112', book: 'directory', kind: 'user', canEdit: false },
];
