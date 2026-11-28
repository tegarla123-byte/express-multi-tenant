import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { OrgSwitcher } from '../components/OrgSwitcher';
import { ProblemBanner } from '../components/ProblemBanner';
import { AuditLogsPage } from '../features/audit/AuditLogsPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { ErrorBoundary } from './ErrorBoundary';
import { createAppQueryClient } from './query-client';
import { TenantProvider, useTenant } from './tenant-provider';

type ActiveTab = 'tasks' | 'audit';

function PortalShell() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('tasks');
  const { currentOrganization, isLoadingContext, contextError, hasPermission } = useTenant();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <h1>Multi-Tenant Admin Portal</h1>
          <p>
            {currentOrganization
              ? `${currentOrganization.name} (${currentOrganization.slug}) · SSO: ${currentOrganization.ssoMode}`
              : isLoadingContext
                ? 'Loading organization context...'
                : 'Select an organization'}
          </p>
        </div>

        <OrgSwitcher />
      </header>

      <ProblemBanner error={contextError} />

      <nav className="tabs" aria-label="Portal Navigation">
        <button
          type="button"
          className={`tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          Tasks
        </button>
        <button
          type="button"
          className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          Audit Logs {!hasPermission('audit:read') ? '(Restricted)' : ''}
        </button>
      </nav>

      <main>{activeTab === 'tasks' ? <TasksPage /> : <AuditLogsPage />}</main>
    </div>
  );
}

export function App() {
  const [queryClient] = useState(() => createAppQueryClient());

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TenantProvider>
          <PortalShell />
        </TenantProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
