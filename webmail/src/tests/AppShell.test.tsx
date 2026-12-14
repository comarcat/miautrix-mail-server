import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell } from '../components/AppShell';
import { I18nProvider } from '../i18n';
describe('AppShell responsive navigation',()=>{it('renders the mobile navigation at a narrow viewport',()=>{vi.stubGlobal('innerWidth',390);render(<I18nProvider><AppShell active="mail" onNavigate={vi.fn()} onCompose={vi.fn()} email="a@b.test" onSignOut={vi.fn()}>Content</AppShell></I18nProvider>);expect(screen.getByRole('navigation',{name:'Mobile navigation'})).toBeInTheDocument();expect(within(screen.getByRole('navigation',{name:'Mobile navigation'})).getByRole('button',{name:'Contacts'})).toBeInTheDocument();vi.unstubAllGlobals();});});

