import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AdminLogin } from './components/AdminLogin';
import { AdminLayout } from './components/layout/AdminLayout';
import type { TabType } from './components/layout/AdminSidebar';
import { clearAdminToken, getAdminToken, setAdminToken } from './adminToken';
import { adminApi } from './adminApi';
import { adminNotify } from './components/ui/adminNotify';
import type { AdminTimeRange } from './adminTypes';

const VALID_TABS: readonly TabType[] = [
  'dashboard',
  'telemetry',
  'monitoring',
  'dossiers',
  'users',
  'echoes',
  'mailbox',
  'banks',
  'tasks',
  'prompts',
  'interrogation',
  'dicts',
  'security',
  'llm_logs',
];

const FULL_HEIGHT_TABS: ReadonlySet<TabType> = new Set<TabType>([
  'dossiers',
  'banks',
  'dicts',
  'mailbox',
  'prompts',
  'interrogation',
]);

function readInitialTab(): TabType {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as TabType;
  return VALID_TABS.includes(raw) ? raw : 'dashboard';
}

const Dashboard = lazy(() => import('./components/Dashboard').then((m) => ({ default: m.Dashboard })));
const DossierList = lazy(() => import('./components/DossierList').then((m) => ({ default: m.DossierList })));
const UserWorkbench = lazy(() => import('./components/UserWorkbench').then((m) => ({ default: m.UserWorkbench })));
const PromptWorkbench = lazy(() => import('./components/PromptWorkbench').then((m) => ({ default: m.PromptWorkbench })));
const DictWorkbench = lazy(() => import('./components/DictWorkbench').then((m) => ({ default: m.DictWorkbench })));
const TelemetryStats = lazy(() => import('./components/TelemetryStats').then((m) => ({ default: m.TelemetryStats })));
const TaskList = lazy(() => import('./components/TaskList').then((m) => ({ default: m.TaskList })));
const BankWorkbench = lazy(() => import('./components/BankWorkbench').then((m) => ({ default: m.BankWorkbench })));
const EchoWorkbench = lazy(() => import('./components/EchoWorkbench').then((m) => ({ default: m.EchoWorkbench })));
const SecurityEvents = lazy(() => import('./components/SecurityEvents').then((m) => ({ default: m.SecurityEvents })));
const LlmLogsWorkbench = lazy(() => import('./components/LlmLogsWorkbench').then((m) => ({ default: m.LlmLogsWorkbench })));
const WhisperMailboxWorkbench = lazy(() => import('./components/WhisperMailboxWorkbench').then((m) => ({ default: m.WhisperMailboxWorkbench })));
const InterrogationWorkbench = lazy(() => import('./components/InterrogationWorkbench').then((m) => ({ default: m.InterrogationWorkbench })));
const SystemMonitoringWorkbench = lazy(() => import('./components/monitoring/SystemMonitoringWorkbench').then((m) => ({ default: m.SystemMonitoringWorkbench })));

const WorkbenchFallback: React.FC = () => (
  <div className="flex min-h-[240px] items-center justify-center text-sm text-muted-foreground">
    正在加载工作台模块…
  </div>
);

export const AdminApp: React.FC = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(getAdminToken()));
  const [activeTab, setActiveTab] = useState<TabType>(readInitialTab);
  const [globalRange, setGlobalRange] = useState<AdminTimeRange>('today');
  const [globalCustomDate] = useState<string>(() => {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  });
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingCounts, setPendingCounts] = useState<{
    banks: number;
    echoes: number;
    mailbox: number;
    llmErrors24h: number;
  }>({
    banks: 0,
    echoes: 0,
    mailbox: 0,
    llmErrors24h: 0,
  });
  const [runtimeEnv, setRuntimeEnv] = useState<string | null>(null);

  const fetchPendingCounts = useCallback(async () => {
    if (!getAdminToken()) return;
    try {
      const res = await adminApi.getPendingCounts();
      if (res.success && res.pendingCounts) {
        setPendingCounts({
          banks: res.pendingCounts.banks || 0,
          echoes: res.pendingCounts.echoes || 0,
          mailbox: res.pendingCounts.mailbox || 0,
          llmErrors24h: res.pendingCounts.llmErrors24h || 0,
        });
      }
    } catch {
      // 忽略瞬时网络抖动
    }
  }, []);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) return;
    let cancelled = false;
    fetch('/api/admin/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify({}),
    })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          clearAdminToken();
          setIsLoggedIn(false);
          return;
        }
        try {
          const data = (await response.json()) as { env?: string };
          if (!cancelled && typeof data.env === 'string' && data.env.trim()) {
            setRuntimeEnv(data.env.trim());
          }
        } catch {
          // 忽略非 JSON 响应
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearAdminToken();
          setIsLoggedIn(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveTab(readInitialTab());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      void fetchPendingCounts();
      const timer = setInterval(fetchPendingCounts, 20000);
      return () => clearInterval(timer);
    }
  }, [isLoggedIn, fetchPendingCounts, refreshTrigger]);

  const navigate = (tab: TabType) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.location.hash !== `#/${tab}`) {
      window.location.hash = `#/${tab}`;
    }
  };

  const logout = () => {
    clearAdminToken();
    setIsLoggedIn(false);
  };

  const handleManualRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshTrigger((prev) => prev + 1);
    adminNotify.success('运营数据已同步刷新');
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      setIsRefreshing(false);
    }, 600);
  };

  if (!isLoggedIn) {
    return (
      <AdminLogin
        onLoginSuccess={(token: string) => {
          setAdminToken(token);
          setIsLoggedIn(true);
        }}
      />
    );
  }

  let content: React.ReactNode = null;
  if (activeTab === 'dashboard') {
    content = (
      <Dashboard
        range={globalRange}
        customDate={globalCustomDate}
        onRangeChange={setGlobalRange}
        refreshTrigger={refreshTrigger}
        onNavigateToUsers={() => navigate('users')}
        onNavigateToDossiers={() => navigate('dossiers')}
        onNavigateToLlmLogs={() => navigate('llm_logs')}
        onNavigateToTab={(tab) => navigate(tab)}
      />
    );
  } else if (activeTab === 'dossiers') {
    content = (
      <DossierList
        refreshTrigger={refreshTrigger}
        onNavigateToUsers={() => navigate('users')}
        onNavigateToLlmLogs={() => navigate('llm_logs')}
      />
    );
  } else if (activeTab === 'users') {
    content = (
      <UserWorkbench
        refreshTrigger={refreshTrigger}
        onNavigateToLlmLogs={() => navigate('llm_logs')}
      />
    );
  } else if (activeTab === 'banks') {
    content = (
      <BankWorkbench
        refreshTrigger={refreshTrigger}
        onStatusChanged={fetchPendingCounts}
      />
    );
  } else if (activeTab === 'echoes') {
    content = (
      <EchoWorkbench
        refreshTrigger={refreshTrigger}
        onStatusChanged={fetchPendingCounts}
      />
    );
  } else if (activeTab === 'mailbox') {
    content = (
      <WhisperMailboxWorkbench
        refreshTrigger={refreshTrigger}
        onStatusChanged={fetchPendingCounts}
      />
    );
  } else if (activeTab === 'telemetry') {
    content = (
      <TelemetryStats
        range={globalRange}
        customDate={globalCustomDate}
        onRangeChange={setGlobalRange}
        refreshTrigger={refreshTrigger}
      />
    );
  } else if (activeTab === 'monitoring') {
    content = <SystemMonitoringWorkbench />;
  } else if (activeTab === 'prompts') {
    content = <PromptWorkbench />;
  } else if (activeTab === 'dicts') {
    content = <DictWorkbench />;
  } else if (activeTab === 'tasks') {
    content = <TaskList refreshTrigger={refreshTrigger} />;
  } else if (activeTab === 'security') {
    content = <SecurityEvents refreshTrigger={refreshTrigger} />;
  } else if (activeTab === 'llm_logs') {
    content = <LlmLogsWorkbench refreshTrigger={refreshTrigger} />;
  } else if (activeTab === 'interrogation') {
    content = <InterrogationWorkbench />;
  }

  return (
    <AdminLayout
      activeTab={activeTab}
      onSelectTab={navigate}
      onLogout={logout}
      onRefresh={handleManualRefresh}
      isRefreshing={isRefreshing}
      pendingCounts={pendingCounts}
      runtimeEnv={runtimeEnv}
      fullHeight={FULL_HEIGHT_TABS.has(activeTab)}
    >
      <Suspense fallback={<WorkbenchFallback />}>
        {content}
      </Suspense>
    </AdminLayout>
  );
};

export default AdminApp;
