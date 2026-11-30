import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Menu,
  Plus,
  Users,
  Clock,
  ShoppingBasket,
  ArrowUpRight,
  IndianRupee,
  ChefHat,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Play,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { BrandMark } from './components/BrandMark';
import { ConnectionBadge } from './components/ConnectionBadge';
import { WorkflowPipeline } from './components/WorkflowPipeline';
import { SessionDetailModal } from './components/SessionDetailModal';
import { SessionFormModal } from './components/SessionFormModal';
import { AIPlannerWorkspace } from './components/AIPlannerWorkspace';
import { ShoppingListPanel } from './components/ShoppingListPanel';
import { ExpensesPanel } from './components/ExpensesPanel';
import { SettlementPanel } from './components/SettlementPanel';
import { SESSION_STATUS_OPTIONS, WORKFLOW_STAGES } from './constants/workflow';
import {
  createSession,
  deleteSession,
  fetchBackendHealth,
  getAIStatus,
  getHealthEndpointDisplay,
  getSession,
  getSessionStats,
  getSessions,
  resumeSession,
  updateSession,
  updateSessionStatus,
} from './services/api';
import {
  AIProviderStatus,
  BackendHealth,
  ConnectionStatus,
  MealSession,
  NavSectionId,
  SessionCreatePayload,
  SessionStats,
  SessionStatus,
  SessionUpdatePayload,
  WorkflowStageId,
} from './types/meal';

const SECTION_TO_STAGE: Record<Exclude<NavSectionId, 'overview'>, WorkflowStageId> = {
  planner: 'PLAN',
  shopping: 'SHOP',
  expenses: 'TRACK',
  cook: 'COOK',
  summary: 'SUMMARY',
};

const STATUS_TO_STAGE: Record<SessionStatus, WorkflowStageId> = {
  planning: 'PLAN',
  shopping: 'SHOP',
  cooking: 'COOK',
  completed: 'SUMMARY',
};

const EMPTY_STATS: SessionStats = {
  total_sessions: 0,
  active_sessions: 0,
  completed_sessions: 0,
  total_budget: 0,
  status_breakdown: {
    planning: 0,
    shopping: 0,
    cooking: 0,
    completed: 0,
  },
};

function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getStatusMeta(status: SessionStatus) {
  return (
    SESSION_STATUS_OPTIONS.find((opt) => opt.value === status) ??
    SESSION_STATUS_OPTIONS[0]
  );
}

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [healthData, setHealthData] = useState<BackendHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  const [sessions, setSessions] = useState<MealSession[]>([]);
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const [statusFilter, setStatusFilter] = useState<SessionStatus | 'all'>('all');
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [resumedSessionId, setResumedSessionId] = useState<string | null>(null);
  const [plannerSessionId, setPlannerSessionId] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIProviderStatus | null>(null);
  const [selectedStage, setSelectedStage] = useState<WorkflowStageId>('PLAN');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingSession, setEditingSession] = useState<MealSession | null>(null);

  const [detailSession, setDetailSession] = useState<MealSession | null>(null);
  const [detailTab, setDetailTab] = useState<'plan' | 'shopping' | 'expenses' | 'settlement'>('plan');
  const [detailLoading, setDetailLoading] = useState(false);
  const [resumedNotice, setResumedNotice] = useState<string | null>(null);

  const checkHealth = useCallback(async (signal?: AbortSignal) => {
    setConnectionStatus('connecting');
    try {
      const result = await fetchBackendHealth(signal);
      if (signal?.aborted) return;
      setHealthData(result);
      setHealthError(null);
      setConnectionStatus('connected');
      setLastChecked(new Date());
    } catch (err) {
      if (signal?.aborted) return;
      setHealthData(null);
      setConnectionStatus('offline');
      setLastChecked(new Date());
      setHealthError(
        err instanceof Error ? err.message : 'Unable to reach BazaarBol API',
      );
    }
  }, []);

  const loadDashboardData = useCallback(
    async (filter: SessionStatus | 'all' = statusFilter) => {
      setDataLoading(true);
      setDataError(null);
      try {
        const [listRes, statsRes, aiStatusRes] = await Promise.all([
          getSessions(filter === 'all' ? undefined : { status: filter }),
          getSessionStats(),
          getAIStatus().catch(() => null),
        ]);
        setSessions(listRes.items);
        setStats(statsRes);
        if (aiStatusRes) {
          setAiStatus(aiStatusRes);
        }
      } catch (err) {
        setDataError(
          err instanceof Error
            ? err.message
            : 'Failed to load meal sessions from backend.',
        );
      } finally {
        setDataLoading(false);
      }
    },
    [statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal);

    const intervalId = window.setInterval(() => {
      void checkHealth();
    }, 15000);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [checkHealth]);

  useEffect(() => {
    void loadDashboardData(statusFilter);
  }, [loadDashboardData, statusFilter]);

  const activeSession = useMemo(() => {
    if (sessions.length === 0) return null;
    if (resumedSessionId) {
      const match = sessions.find((s) => s.id === resumedSessionId);
      if (match) return match;
    }
    return sessions.find((s) => s.status !== 'completed') ?? sessions[0];
  }, [sessions, resumedSessionId]);

  const selectedPlannerSession = useMemo(() => {
    if (sessions.length === 0) return null;
    if (plannerSessionId) {
      const match = sessions.find((s) => s.id === plannerSessionId);
      if (match) return match;
    }
    return activeSession;
  }, [sessions, plannerSessionId, activeSession]);

  const openPlannerForSession = (session: MealSession) => {
    setPlannerSessionId(session.id);
    setDetailSession(null);
    setActiveSection('planner');
  };

  useEffect(() => {
    if (activeSession) {
      setSelectedStage(STATUS_TO_STAGE[activeSession.status]);
    }
  }, [activeSession]);

  const handleOpenCreate = () => {
    setFormMode('create');
    setEditingSession(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (session: MealSession) => {
    setFormMode('edit');
    setEditingSession(session);
    setFormModalOpen(true);
  };

  const handleOpenSessionDetails = async (
    sessionId: string,
    tab: 'plan' | 'shopping' | 'expenses' | 'settlement' = 'plan',
  ) => {
    setResumedNotice(null);
    setDetailTab(tab);
    setDetailLoading(true);
    setDetailSession(null);
    try {
      const fresh = await getSession(sessionId);
      setDetailSession(fresh);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to fetch session details.',
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRefreshSession = async (sessionId: string) => {
    try {
      const fresh = await getSession(sessionId);
      if (detailSession?.id === sessionId) {
        setDetailSession(fresh);
      }
      await loadDashboardData(statusFilter);
    } catch {
      // Keep UI responsive; individual panels already display errors if needed
    }
  };

  const handleCreateSession = async (payload: SessionCreatePayload) => {
    const created = await createSession(payload);
    setResumedSessionId(created.id);
    setSelectedStage(STATUS_TO_STAGE[created.status]);
    if (statusFilter !== 'all' && statusFilter !== created.status) {
      setStatusFilter('all');
    } else {
      await loadDashboardData(statusFilter);
    }
    setResumedNotice('Meal session created and saved to SQLite.');
    setDetailSession(created);
  };

  const handleEditSession = async (
    sessionId: string,
    payload: SessionUpdatePayload,
  ) => {
    const updated = await updateSession(sessionId, payload);
    if (detailSession?.id === sessionId) {
      setDetailSession(updated);
    }
    await loadDashboardData(statusFilter);
  };

  const handleChangeStatus = async (sessionId: string, status: SessionStatus) => {
    const updated = await updateSessionStatus(sessionId, status);
    if (detailSession?.id === sessionId) {
      setDetailSession(updated);
    }
    if (activeSession?.id === sessionId) {
      setSelectedStage(STATUS_TO_STAGE[updated.status]);
    }
    await loadDashboardData(statusFilter);
  };

  const handleResumeSession = async (sessionId: string) => {
    const result = await resumeSession(sessionId);
    setResumedSessionId(result.session.id);
    setSelectedStage(STATUS_TO_STAGE[result.session.status]);
    setResumedNotice(result.message);
    setDetailSession(result.session);
    await loadDashboardData(statusFilter);
  };

  const handleDeleteSession = async (sessionId: string) => {
    await deleteSession(sessionId);
    if (resumedSessionId === sessionId) {
      setResumedSessionId(null);
    }
    setDetailSession(null);
    setResumedNotice(null);
    await loadDashboardData(statusFilter);
  };

  const upcomingStageInfo =
    activeSection === 'cook'
      ? WORKFLOW_STAGES.find((s) => s.id === SECTION_TO_STAGE[activeSection])
      : null;

  const renderSessionsGrid = () => {
    if (dataLoading) {
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="h-40 animate-pulse rounded-2xl border border-border-warm bg-cream-card p-5"
            >
              <div className="h-4 w-24 rounded bg-cream-muted" />
              <div className="mt-3 h-6 w-2/3 rounded bg-cream-muted" />
              <div className="mt-2 h-4 w-1/2 rounded bg-cream-muted" />
            </div>
          ))}
        </div>
      );
    }

    if (sessions.length === 0) {
      return (
        <div className="rounded-3xl border border-dashed border-border-warm bg-cream-card px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-fresh-soft text-forest">
            <ChefHat className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-xl font-bold text-forest">
            {statusFilter === 'all'
              ? 'No meal sessions saved yet'
              : `No "${statusFilter}" meal sessions found`}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#5E6B63]">
            {statusFilter === 'all'
              ? 'Start your first shared meal to save dish details, headcount, budget, and pantry ingredients in SQLite.'
              : 'Try switching the status filter or create a new meal session.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 rounded-2xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-deep"
            >
              <Plus className="h-4 w-4 text-[#95D5B2]" />
              <span>Start a new meal</span>
            </button>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="rounded-2xl border border-border-warm bg-cream px-4 py-3 text-sm font-semibold text-forest transition hover:bg-cream-muted"
              >
                Show All Sessions
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sessions.map((meal) => {
          const meta = getStatusMeta(meal.status);
          const perPerson =
            meal.budget !== null && meal.people_count > 0
              ? Math.round(meal.budget / meal.people_count)
              : null;
          const isActiveSpotlight = activeSession?.id === meal.id;

          return (
            <div
              key={meal.id}
              className={`flex flex-col justify-between rounded-2xl border bg-cream-card p-5 shadow-sm transition ${
                isActiveSpotlight
                  ? 'border-forest/45 ring-1 ring-forest/10'
                  : 'border-border-warm hover:border-forest/35'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {meal.meal_type && (
                      <span className="text-xs font-medium capitalize text-[#6B7770]">
                        {meal.meal_type}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#6B7770]">
                    {formatDateShort(meal.created_at)}
                  </span>
                </div>

                <h3 className="mt-2.5 font-display text-lg font-bold text-forest">
                  {meal.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#5E6B63]">
                  {meal.dish_name || 'Dish not specified'}
                  {meal.available_ingredients.length > 0 &&
                    ` · ${meal.available_ingredients.length} pantry item${
                      meal.available_ingredients.length === 1 ? '' : 's'
                    }`}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-warm pt-3.5 text-xs">
                <div className="flex items-center gap-3 text-[#4F5D55]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-fresh" />
                    {meal.people_count} {meal.people_count === 1 ? 'person' : 'people'}
                  </span>
                  <span className="font-semibold text-forest">
                    {meal.budget !== null ? `₹${meal.budget}` : 'No budget cap'}
                    {perPerson !== null && (
                      <span className="ml-1 font-medium text-coral">
                        (₹{perPerson}/hd)
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPlannerForSession(meal)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#B7E4C7] bg-fresh-soft/70 px-2.5 py-1.5 font-semibold text-forest transition hover:bg-fresh-soft"
                  >
                    <Sparkles className="h-3 w-3 text-fresh" />
                    <span>{meal.ai_plan ? 'AI Plan' : 'Plan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResumeSession(meal.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-fresh-soft px-2.5 py-1.5 font-semibold text-forest transition hover:bg-[#D2EEDB]"
                  >
                    <Play className="h-3 w-3" />
                    <span>Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenSessionDetails(meal.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-border-warm bg-cream px-2.5 py-1.5 font-semibold text-forest transition hover:bg-cream-muted"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-cream text-[#1A241E]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(section) => {
          setActiveSection(section);
          if (section !== 'overview') {
            setSelectedStage(SECTION_TO_STAGE[section]);
          }
        }}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        connectionStatus={connectionStatus}
        totalSessions={stats.total_sessions}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-border-warm bg-cream/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-border-warm bg-cream-card p-2 text-forest transition hover:bg-cream-muted lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <BrandMark compact />
              </div>
              <div className="hidden lg:block">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7770]">
                  Hostel &amp; Roommate Kitchen Hub
                </p>
                <p className="text-sm font-medium text-forest">
                  Plan together. Shop smarter. Cook happier.
                </p>
              </div>
            </div>

            <ConnectionBadge
              status={connectionStatus}
              health={healthData}
              errorMessage={healthError}
              lastChecked={lastChecked}
              onRefresh={() => {
                void checkHealth();
                void loadDashboardData(statusFilter);
              }}
            />
          </div>
        </header>

        {/* Main content */}
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Honest offline API banner */}
          {connectionStatus === 'offline' && (
            <div
              role="status"
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F5C2B3] bg-coral-soft px-4 py-3.5 text-sm text-[#7C2D12] sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5 sm:items-center">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral sm:mt-0" />
                <span>
                  Backend API is currently unreachable at{' '}
                  <code className="rounded bg-white/70 px-1.5 py-0.5 text-xs font-semibold">
                    {getHealthEndpointDisplay()}
                  </code>
                  . Start the FastAPI server to manage persistent sessions.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void checkHealth();
                  void loadDashboardData(statusFilter);
                }}
                className="w-fit shrink-0 rounded-lg bg-coral px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
              >
                Retry Connection
              </button>
            </div>
          )}

          {/* Data fetch error banner */}
          {dataError && connectionStatus !== 'offline' && (
            <div
              role="alert"
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F5C2B3] bg-coral-soft px-4 py-3 text-sm text-[#7C2D12] sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
                <span>{dataError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadDashboardData(statusFilter)}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-coral px-3 py-1.5 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload
              </button>
            </div>
          )}

          {activeSection === 'planner' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setActiveSection('overview')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-fresh hover:text-forest"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Kitchen Overview
              </button>
              <AIPlannerWorkspace
                sessions={sessions}
                selectedSession={selectedPlannerSession}
                aiStatus={aiStatus}
                onSelectSession={(id) => setPlannerSessionId(id)}
                onOpenCreateSession={handleOpenCreate}
                onPlanPersisted={async (updated) => {
                  setResumedSessionId(updated.id);
                  setPlannerSessionId(updated.id);
                  await loadDashboardData(statusFilter);
                }}
              />
            </div>
          ) : activeSection === 'shopping' ||
            activeSection === 'expenses' ||
            activeSection === 'summary' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setActiveSection('overview')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-fresh hover:text-forest"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Kitchen Overview
              </button>

              {selectedPlannerSession ? (
                <section className="rounded-3xl border border-border-warm bg-cream-card p-6 shadow-sm sm:p-7 space-y-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <span className="rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
                        {activeSection === 'shopping'
                          ? 'Interactive Shopping List'
                          : activeSection === 'expenses'
                            ? 'Actual Expense Tracker'
                            : 'Group Settlement & Split Bill'}
                      </span>
                      <h1 className="mt-2 font-display text-2xl font-bold text-forest sm:text-3xl">
                        {selectedPlannerSession.title}
                      </h1>
                    </div>

                    <div className="w-full sm:w-72">
                      <label
                        htmlFor="workspace-session-select"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]"
                      >
                        Selected Session
                      </label>
                      <select
                        id="workspace-session-select"
                        value={selectedPlannerSession.id}
                        onChange={(e) => setPlannerSessionId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-border-warm bg-cream px-3 py-2 text-xs font-semibold text-forest focus:border-forest focus:outline-none"
                      >
                        {sessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.people_count}p
                            {s.budget !== null ? ` · ₹${s.budget}` : ''})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {activeSection === 'shopping' && (
                    <ShoppingListPanel
                      sessionId={selectedPlannerSession.id}
                      onDataChanged={() => handleRefreshSession(selectedPlannerSession.id)}
                    />
                  )}
                  {activeSection === 'expenses' && (
                    <ExpensesPanel
                      sessionId={selectedPlannerSession.id}
                      peopleCount={selectedPlannerSession.people_count}
                      onDataChanged={() => handleRefreshSession(selectedPlannerSession.id)}
                    />
                  )}
                  {activeSection === 'summary' && (
                    <SettlementPanel
                      sessionId={selectedPlannerSession.id}
                      peopleCount={selectedPlannerSession.people_count}
                      onDataChanged={() => handleRefreshSession(selectedPlannerSession.id)}
                    />
                  )}
                </section>
              ) : (
                <section className="rounded-3xl border border-dashed border-border-warm bg-cream-card p-8 text-center">
                  <h2 className="font-display text-xl font-bold text-forest">
                    No Meal Session Selected
                  </h2>
                  <p className="mt-1.5 text-sm text-[#5E6B63]">
                    Create a meal session first to manage its shopping list, expenses, and
                    settlement split.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4 text-[#95D5B2]" />
                    <span>Start a new meal</span>
                  </button>
                </section>
              )}
            </div>
          ) : upcomingStageInfo ? (
            <section className="rounded-3xl border border-border-warm bg-cream-card p-6 shadow-sm sm:p-8">
              <button
                type="button"
                onClick={() => setActiveSection('overview')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-fresh hover:text-forest"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Kitchen Overview
              </button>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-coral-soft px-3 py-1 text-xs font-semibold text-coral">
                  {upcomingStageInfo.milestone}
                </span>
                <span className="rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
                  Workflow Stage: {upcomingStageInfo.id}
                </span>
              </div>
              <h1 className="mt-3 font-display text-2xl font-bold text-forest sm:text-3xl">
                {upcomingStageInfo.label} Module — {upcomingStageInfo.shortTitle}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4F5D55] sm:text-base">
                {upcomingStageInfo.description}
              </p>
              <div className="mt-6 rounded-2xl border border-border-warm bg-cream p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-forest">
                  {activeSession
                    ? `Current Session: ${activeSession.title}`
                    : 'No active session selected'}
                </p>
                <p className="mt-1.5 text-sm text-[#4F5D55]">
                  {activeSession
                    ? `Status: ${activeSession.status} · ${activeSession.people_count} people · ${
                        activeSession.budget !== null
                          ? `₹${activeSession.budget} budget`
                          : 'No budget cap'
                      }`
                    : 'Create or open a meal session from the overview to inspect persisted fields.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {activeSession ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenSessionDetails(activeSession.id)}
                      className="rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-deep"
                    >
                      Inspect Active Session
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenCreate}
                      className="rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-deep"
                    >
                      Start a New Meal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveSection('overview')}
                    className="rounded-xl border border-border-warm bg-cream-card px-4 py-2.5 text-sm font-semibold text-[#34423A] transition hover:bg-cream-muted"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* Welcome Hero + Start a New Meal CTA */}
              {activeSection === 'overview' && (
                <section className="rounded-3xl border border-border-warm bg-cream-card p-6 shadow-sm sm:p-8">
                  <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                    <div className="max-w-2xl space-y-2.5">
                      <div className="inline-flex items-center gap-2 rounded-full border border-[#B7E4C7] bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
                        <ChefHat className="h-3.5 w-3.5 text-fresh" />
                        <span>Shared Kitchen Workspace · SQLite Persistence Active</span>
                      </div>
                      <h1 className="font-display text-3xl font-bold tracking-tight text-forest sm:text-4xl">
                        Cook together without the grocery chaos.
                      </h1>
                      <p className="text-sm leading-relaxed text-[#4F5D55] sm:text-base">
                        Create persistent meal sessions for your hostel, PG, or flat — save
                        headcount, budgets, and pantry ingredients, then resume anytime.
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row md:flex-col">
                      <button
                        type="button"
                        onClick={handleOpenCreate}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-forest px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-deep"
                      >
                        <Plus className="h-4 w-4 text-[#95D5B2]" />
                        <span>Start a new meal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection('planner')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#B7E4C7] bg-fresh-soft px-5 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#D2EEDB]"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-fresh" />
                        <span>Paste Note &amp; AI Plan</span>
                      </button>
                      {activeSession && (
                        <button
                          type="button"
                          onClick={() => void handleResumeSession(activeSession.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-border-warm bg-cream px-5 py-2.5 text-xs font-semibold text-forest transition hover:bg-cream-muted"
                        >
                          <Play className="h-3.5 w-3.5 text-fresh" />
                          <span>Resume latest session</span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Quick Statistics Cards (100% from GET /api/v1/sessions/stats) */}
              <section aria-label="Kitchen statistics">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7770]">
                        Total Sessions
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-forest text-[#95D5B2]">
                        <Layers className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-forest">
                      {dataLoading ? '—' : stats.total_sessions}
                    </p>
                    <p className="mt-1 text-xs text-[#5E6B63]">
                      Saved permanently in SQLite
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7770]">
                        Active Sessions
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-coral-soft text-coral">
                        <Clock className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-forest">
                      {dataLoading ? '—' : stats.active_sessions}
                    </p>
                    <p className="mt-1 text-xs text-[#5E6B63]">
                      Planning, shopping, or cooking
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7770]">
                        Completed Meals
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-fresh-soft text-fresh">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-forest">
                      {dataLoading ? '—' : stats.completed_sessions}
                    </p>
                    <p className="mt-1 text-xs text-[#5E6B63]">
                      Marked completed in workflow
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7770]">
                        Planned Budget
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-fresh-soft text-fresh">
                        <IndianRupee className="h-4 w-4" />
                      </span>
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-forest">
                      {dataLoading
                        ? '—'
                        : `₹${stats.total_budget.toLocaleString('en-IN')}`}
                    </p>
                    <p className="mt-1 text-xs text-[#5E6B63]">
                      Sum across budgeted sessions
                    </p>
                  </div>
                </div>
              </section>

              {/* Active Meal Session Spotlight + System Telemetry */}
              {activeSection === 'overview' && (
                <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <div className="rounded-2xl border border-border-warm bg-cream-card p-6 shadow-sm lg:col-span-2">
                    {dataLoading ? (
                      <div className="flex h-48 items-center justify-center text-sm text-[#5E6B63]">
                        <Loader2 className="mr-2 h-5 w-5 animate-spin text-forest" />
                        Loading active meal session...
                      </div>
                    ) : activeSession ? (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-coral-soft px-3 py-1 text-xs font-semibold text-coral">
                                <span className="h-1.5 w-1.5 rounded-full bg-coral" />
                                {resumedSessionId === activeSession.id
                                  ? 'Resumed Meal Session'
                                  : 'Active Meal Session'}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                  getStatusMeta(activeSession.status).badgeClass
                                }`}
                              >
                                {getStatusMeta(activeSession.status).label}
                              </span>
                            </div>
                            <h2 className="mt-2.5 font-display text-2xl font-bold text-forest">
                              {activeSession.title}
                            </h2>
                            <p className="mt-0.5 text-sm text-[#5E6B63]">
                              {activeSession.dish_name || 'Dish not specified yet'}
                              {activeSession.meal_type
                                ? ` · ${activeSession.meal_type}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openPlannerForSession(activeSession)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E4C7] bg-fresh-soft px-3.5 py-2 text-xs font-semibold text-forest transition hover:bg-[#D2EEDB]"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-fresh" />
                              <span>
                                {activeSession.ai_plan ? 'View AI Plan' : 'Plan with AI'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResumeSession(activeSession.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-deep"
                            >
                              <Play className="h-3.5 w-3.5 text-[#95D5B2]" />
                              <span>Resume</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenSessionDetails(activeSession.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-xs font-semibold text-forest transition hover:border-forest/30 hover:bg-cream-muted"
                            >
                              <span>Open Details</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                          <div className="rounded-xl bg-cream p-3.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
                              Eating
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-base font-bold text-forest">
                              <Users className="h-4 w-4 text-fresh" />
                              {activeSession.people_count}{' '}
                              {activeSession.people_count === 1 ? 'person' : 'people'}
                            </p>
                          </div>

                          <div className="rounded-xl bg-cream p-3.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
                              Budget Cap
                            </p>
                            <p className="mt-1 text-base font-bold text-forest">
                              {activeSession.budget !== null
                                ? `₹${activeSession.budget}`
                                : 'Not set'}
                              {activeSession.budget !== null &&
                                activeSession.people_count > 0 && (
                                  <span className="ml-1 text-xs font-normal text-[#5E6B63]">
                                    (₹
                                    {Math.round(
                                      activeSession.budget / activeSession.people_count,
                                    )}
                                    /hd)
                                  </span>
                                )}
                            </p>
                          </div>

                          <div className="col-span-2 rounded-xl bg-cream p-3.5 sm:col-span-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
                              Pantry Ready
                            </p>
                            <p className="mt-1 text-base font-bold text-coral">
                              {activeSession.available_ingredients.length} item
                              {activeSession.available_ingredients.length === 1
                                ? ''
                                : 's'}
                            </p>
                          </div>
                        </div>

                        {activeSession.available_ingredients.length > 0 && (
                          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-warm pt-4">
                            <span className="text-xs font-semibold text-[#5E6B63]">
                              Available ingredients:
                            </span>
                            {activeSession.available_ingredients.map((item) => (
                              <span
                                key={item}
                                className="rounded-full border border-[#B7E4C7] bg-fresh-soft px-2.5 py-0.5 text-xs font-medium text-forest"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex h-full flex-col items-start justify-center py-4">
                        <span className="rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
                          Ready to Start
                        </span>
                        <h2 className="mt-3 font-display text-2xl font-bold text-forest">
                          No Active Meal Session
                        </h2>
                        <p className="mt-1.5 max-w-lg text-sm text-[#5E6B63]">
                          Create your first meal session to track dish details, headcount,
                          budget, and workflow stage in SQLite.
                        </p>
                        <button
                          type="button"
                          onClick={handleOpenCreate}
                          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-forest-deep"
                        >
                          <Plus className="h-4 w-4 text-[#95D5B2]" />
                          <span>Start a new meal</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Live Backend Telemetry Card */}
                  <aside className="flex flex-col justify-between rounded-2xl border border-border-warm bg-forest p-6 text-white shadow-sm">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#B7E4C7]">
                          System Telemetry
                        </span>
                        <ShoppingBasket className="h-5 w-5 text-[#95D5B2]" />
                      </div>
                      <h3 className="mt-4 font-display text-xl font-bold">
                        SQLite &amp; FastAPI Live
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-white/80">
                        Sessions persist to SQLite via FastAPI under{' '}
                        <code className="rounded bg-white/10 px-1.5 py-0.5 text-[#D8F3DC]">
                          /api/v1/sessions
                        </code>
                        .
                      </p>

                      <dl className="mt-5 space-y-2.5 rounded-xl bg-white/10 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <dt className="text-white/70">Connection</dt>
                          <dd className="font-semibold capitalize text-[#D8F3DC]">
                            {connectionStatus}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-white/70">Service</dt>
                          <dd className="font-semibold">
                            {healthData ? healthData.app : 'BazaarBol'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-white/70">Saved Sessions</dt>
                          <dd className="font-semibold">{stats.total_sessions}</dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void checkHealth();
                        void loadDashboardData(statusFilter);
                      }}
                      className="mt-5 w-full rounded-xl bg-[#FAF7F2] px-4 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#EAE3D5]"
                    >
                      Refresh API &amp; Sessions
                    </button>
                  </aside>
                </section>
              )}

              {/* Meal Workflow Visualization */}
              {activeSection === 'overview' && (
                <WorkflowPipeline
                  activeSession={activeSession}
                  selectedStage={selectedStage}
                  onSelectStage={setSelectedStage}
                  onUpdateActiveStatus={handleChangeStatus}
                />
              )}

              {/* Saved Meal Sessions Section */}
              <section aria-label="Meal sessions" className="space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <h2 className="font-display text-xl font-bold text-forest sm:text-2xl">
                      Saved Meal Sessions
                    </h2>
                    <p className="text-xs text-[#5E6B63] sm:text-sm">
                      Persisted in SQLite — open any session to view, edit, resume, update
                      status, or delete.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('all')}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        statusFilter === 'all'
                          ? 'border-forest bg-forest text-white'
                          : 'border-border-warm bg-cream-card text-[#4F5D55] hover:bg-cream-muted'
                      }`}
                    >
                      All ({stats.total_sessions})
                    </button>
                    {SESSION_STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStatusFilter(opt.value)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          statusFilter === opt.value
                            ? 'border-forest bg-forest text-white'
                            : 'border-border-warm bg-cream-card text-[#4F5D55] hover:bg-cream-muted'
                        }`}
                      >
                        {opt.label} ({stats.status_breakdown[opt.value] ?? 0})
                      </button>
                    ))}
                  </div>
                </div>

                {renderSessionsGrid()}
              </section>
            </>
          )}
        </main>
      </div>

      <SessionFormModal
        isOpen={formModalOpen}
        mode={formMode}
        initialSession={editingSession}
        onClose={() => setFormModalOpen(false)}
        onSubmitCreate={handleCreateSession}
        onSubmitEdit={handleEditSession}
      />

      <SessionDetailModal
        session={detailSession}
        loading={detailLoading}
        resumedNotice={resumedNotice}
        initialTab={detailTab}
        onClose={() => {
          setDetailSession(null);
          setDetailLoading(false);
          setResumedNotice(null);
        }}
        onEdit={handleOpenEdit}
        onOpenPlanner={openPlannerForSession}
        onResume={handleResumeSession}
        onChangeStatus={handleChangeStatus}
        onDelete={handleDeleteSession}
        onRefreshSession={handleRefreshSession}
      />
    </div>
  );
}

export default App;
