import React, { useState, useEffect } from 'react';
import { Layout, ScreenId } from './components/Layout';
import { DashboardScreen } from './components/DashboardScreen';
import { QueueScreen } from './components/QueueScreen';
import { RuleDesignerScreen } from './components/RuleDesignerScreen';
import { MailFlowScreen } from './components/MailFlowScreen';
import { UsersScreen } from './components/UsersScreen';
import { SharedMailboxesScreen } from './components/SharedMailboxesScreen';
import { AliasesScreen } from './components/AliasesScreen';
import { DomainsScreen } from './components/DomainsScreen';
import { IdentityScreen } from './components/IdentityScreen';
import { SecurityScreen } from './components/SecurityScreen';
import { AntiSpamScreen } from './components/AntiSpamScreen';
import { AntiMalwareScreen } from './components/AntiMalwareScreen';
import { QuarantineScreen } from './components/QuarantineScreen';
import { SpamBouncesScreen } from './components/SpamBouncesScreen';
import { LogsScreen } from './components/LogsScreen';
import { ReportsScreen } from './components/ReportsScreen';
import { BackupScreen } from './components/BackupScreen';
import { SystemScreen } from './components/SystemScreen';
import { LicensingScreen } from './components/LicensingScreen';
import { LoginScreen } from './components/LoginScreen';
import { ChangePasswordView } from './components/ChangePasswordView';
import { apiClient } from './api/client';
import { ALL_DOMAINS } from './utils/domainFilter';
import { MailFlowRuleItem } from './types';
import { VersionReloadBanner } from './components/common/VersionReloadBanner';

export const App: React.FC = () => {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>(
    'admin@internal.domain',
  );
  const [mustChangePassword, setMustChangePassword] = useState<boolean>(false);
  const [domains, setDomains] = useState<string[]>([]);
  const [selectedDomain, setSelectedDomain] = useState<string>(ALL_DOMAINS);
  const [editingRule, setEditingRule] = useState<MailFlowRuleItem | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);

  const loadDomains = React.useCallback(async () => {
    try {
      const res = await apiClient.getDomains();
      setDomains((res.data || []).map((d) => d.name));
    } catch {
      setDomains([]);
    }
  }, []);

  useEffect(() => {
    const readMustChangePassword = (data: any) =>
      !!(data?.must_change_password ?? data?.mustChangePassword);

    const initAuth = async () => {
      const token = apiClient.getToken();
      if (!token) {
        setIsAuthenticated(false);
        setMustChangePassword(false);
        setIsInitializing(false);
        return;
      }

      try {
        const res = await apiClient.me();
        if (res.data?.email) {
          setCurrentUserEmail(res.data.email);
        }
        setPermissions((res.data as any)?.permissions ?? []);
        setMustChangePassword(readMustChangePassword(res.data));
        setIsAuthenticated(true);
        loadDomains();
      } catch (err) {
        // me() throws on 401, which also clears the token in apiClient
        setIsAuthenticated(false);
        setMustChangePassword(false);
      } finally {
        setIsInitializing(false);
      }
    };

    initAuth();

    const handleAuthExpired = () => {
      setIsAuthenticated(false);
      setMustChangePassword(false);
    };

    window.addEventListener('miautrix:auth:expired', handleAuthExpired);
    return () => {
      window.removeEventListener('miautrix:auth:expired', handleAuthExpired);
    };
  }, []);

  const handleLogout = async () => {
    await apiClient.logout();
    setIsAuthenticated(false);
    setMustChangePassword(false);
  };

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <DashboardScreen />;
      case 'queue':
        return <QueueScreen domainFilter={selectedDomain} />;
      case 'rule-designer':
        return (
          <RuleDesignerScreen
            rule={editingRule}
            domainFilter={selectedDomain}
            onBack={() => setActiveScreen('mail-flow')}
          />
        );
      case 'mail-flow':
        return (
          <MailFlowScreen
            domainFilter={selectedDomain}
            onOpenDesigner={(rule) => {
              setEditingRule(rule ?? null);
              setActiveScreen('rule-designer');
            }}
          />
        );
      case 'users':
        return <UsersScreen domainFilter={selectedDomain} />;
      case 'shared-mailboxes':
        return <SharedMailboxesScreen domainFilter={selectedDomain} />;
      case 'aliases':
        return <AliasesScreen domainFilter={selectedDomain} />;
      case 'domains':
        return <DomainsScreen />;
      case 'identity':
        return <IdentityScreen />;
      case 'security':
        return <SecurityScreen selectedDomain={selectedDomain} />;
      case 'anti-spam':
        return <AntiSpamScreen selectedDomain={selectedDomain} />;
      case 'anti-malware':
        return <AntiMalwareScreen selectedDomain={selectedDomain} />;
      case 'quarantine':
        return <QuarantineScreen domainFilter={selectedDomain} />;
      case 'mail-review':
        return <SpamBouncesScreen onBack={() => setActiveScreen('dashboard')} />;
      case 'logs':
        return <LogsScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'backup':
        return <BackupScreen />;
      case 'system':
        return <SystemScreen />;
      case 'licensing':
        return <LicensingScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  if (isInitializing) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: 'var(--page)',
          color: 'var(--text)',
        }}
      >
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        onLoginSuccess={async (email) => {
          if (email) setCurrentUserEmail(email);
          try {
            const res = await apiClient.me();
            setMustChangePassword(
              !!(
                (res.data as any)?.must_change_password ??
                (res.data as any)?.mustChangePassword
              ),
            );
            setPermissions((res.data as any)?.permissions ?? []);
            setIsAuthenticated(true);
            loadDomains();
          } catch {
            setIsAuthenticated(false);
            setMustChangePassword(false);
          }
        }}
      />
    );
  }

  if (mustChangePassword) {
    return (
      <ChangePasswordView
        onChanged={async () => {
          try {
            const res = await apiClient.me();
            setMustChangePassword(
              !!(
                (res.data as any)?.must_change_password ??
                (res.data as any)?.mustChangePassword
              ),
            );
          } catch {
            setMustChangePassword(false);
          }
        }}
      />
    );
  }

  return (
    <Layout
      activeScreen={activeScreen}
      onNavigate={setActiveScreen}
      userEmail={currentUserEmail}
      onLogout={handleLogout}
      domains={domains}
      selectedDomain={selectedDomain}
      onDomainChange={setSelectedDomain}
      permissions={permissions}
    >
      <VersionReloadBanner buildId={import.meta.env.VITE_BUILD_ID} />
      {renderScreen()}
    </Layout>
  );
};
