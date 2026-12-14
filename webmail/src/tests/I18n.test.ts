import { describe, expect, it } from 'vitest';
import { detectLanguage, translate } from '../i18n';
describe('locale helpers', () => {
  it('selects Spanish for Spanish browser locales and English otherwise', () => { expect(detectLanguage('es-MX')).toBe('es'); expect(detectLanguage('fr-CA')).toBe('en'); });
  it('resolves translated catalog keys', () => { expect(translate('es', 'nav.mail')).toBe('Correo'); expect(translate('en', 'nav.mail')).toBe('Inbox'); });
});
