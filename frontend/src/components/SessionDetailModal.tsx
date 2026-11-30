import { useEffect, useState } from 'react';
import {
  X,
  Users,
  IndianRupee,
  Calendar,
  Play,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  ShoppingBasket,
  ReceiptText,
  UtensilsCrossed,
  Sparkles,
  Scale,
} from 'lucide-react';
import { SESSION_STATUS_OPTIONS } from '../constants/workflow';
import { MealSession, SessionStatus } from '../types/meal';
import { ShoppingListPanel } from './ShoppingListPanel';
import { ExpensesPanel } from './ExpensesPanel';
import { SettlementPanel } from './SettlementPanel';

type DetailTab = 'plan' | 'shopping' | 'expenses' | 'settlement';

interface SessionDetailModalProps {
  session: MealSession | null;
  loading?: boolean;
  resumedNotice?: string | null;
  initialTab?: DetailTab;
  onClose: () => void;
  onEdit: (session: MealSession) => void;
  onOpenPlanner: (session: MealSession) => void;
  onResume: (sessionId: string) => Promise<void>;
  onChangeStatus: (sessionId: string, status: SessionStatus) => Promise<void>;
  onDelete: (sessionId: string) => Promise<void>;
  onRefreshSession?: (sessionId: string) => Promise<void>;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function SessionDetailModal({
  session,
  loading = false,
  resumedNotice,
  initialTab = 'plan',
  onClose,
  onEdit,
  onOpenPlanner,
  onResume,
  onChangeStatus,
  onDelete,
  onRefreshSession,
}: SessionDetailModalProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<'resume' | 'status' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDelete(false);
    setActionError(null);
    setBusyAction(null);
    setActiveTab(initialTab);
  }, [session?.id, initialTab]);

  if (!session && !loading) return null;

  const statusMeta = session
    ? SESSION_STATUS_OPTIONS.find((opt) => opt.value === session.status) ??
      SESSION_STATUS_OPTIONS[0]
    : null;

  const perPersonBudget =
    session && session.budget !== null && session.people_count > 0
      ? Math.round((session.budget / session.people_count) * 100) / 100
      : null;

  const handleResume = async () => {
    if (!session) return;
    setActionError(null);
    setBusyAction('resume');
    try {
      await onResume(session.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to resume session.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (nextStatus: SessionStatus) => {
    if (!session || nextStatus === session.status) return;
    setActionError(null);
    setBusyAction('status');
    try {
      await onChangeStatus(session.id, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!session) return;
    setActionError(null);
    setBusyAction('delete');
    try {
      await onDelete(session.id);
      setConfirmDelete(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleChildDataChanged = async () => {
    if (session && onRefreshSession) {
      await onRefreshSession(session.id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-detail-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-border-warm bg-cream-card p-6 shadow-xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close session details"
          className="absolute right-5 top-5 rounded-full p-2 text-[#5E6B63] transition hover:bg-cream-muted hover:text-forest"
        >
          <X className="h-5 w-5" />
        </button>

        {loading || !session ? (
          <div className="flex flex-col items-center justify-center py-12 text-sm text-[#5E6B63]">
            <Loader2 className="h-7 w-7 animate-spin text-forest" />
            <p className="mt-3 font-medium">Loading saved meal session...</p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Header */}
            <div className="pr-10">
              <div className="flex flex-wrap items-center gap-2">
                {statusMeta && (
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                )}
                {session.meal_type && (
                  <span className="rounded-full bg-cream-muted px-2.5 py-0.5 text-xs font-medium capitalize text-[#4F5D55]">
                    {session.meal_type}
                  </span>
                )}
              </div>

              <h2
                id="session-detail-title"
                className="mt-2 font-display text-2xl font-bold text-forest sm:text-3xl"
              >
                {session.title}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-[#5E6B63]">
                <UtensilsCrossed className="h-4 w-4 text-fresh" />
                <span>{session.dish_name || 'Dish not specified yet'}</span>
              </p>
            </div>

            {/* Session Workspace Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-border-warm pb-3">
              {[
                { id: 'plan' as DetailTab, label: 'Meal Plan', Icon: BookOpen },
                {
                  id: 'shopping' as DetailTab,
                  label: `Shopping (${session.shopping_list.length})`,
                  Icon: ShoppingBasket,
                },
                {
                  id: 'expenses' as DetailTab,
                  label: `Expenses (${session.expenses.length})`,
                  Icon: ReceiptText,
                },
                { id: 'settlement' as DetailTab, label: 'Split Bill', Icon: Scale },
              ].map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-forest text-white shadow-sm'
                        : 'bg-cream text-[#4F5D55] hover:bg-cream-muted hover:text-forest'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#95D5B2]' : ''}`} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {resumedNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-[#B7E4C7] bg-fresh-soft px-3.5 py-2.5 text-xs font-semibold text-forest">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-fresh" />
                <span>{resumedNotice}</span>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-[#9B3B24]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
                <span>{actionError}</span>
              </div>
            )}

            {activeTab === 'plan' && (
              <div className="space-y-5">
                {/* Key stats grid */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
                    <div className="flex items-center gap-1.5 text-xs text-[#5E6B63]">
                      <Users className="h-3.5 w-3.5 text-fresh" />
                      <span>People Count</span>
                    </div>
                    <p className="mt-1 text-lg font-bold text-forest">
                      {session.people_count} {session.people_count === 1 ? 'person' : 'people'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
                    <div className="flex items-center gap-1.5 text-xs text-[#5E6B63]">
                      <IndianRupee className="h-3.5 w-3.5 text-coral" />
                      <span>Planned Budget</span>
                    </div>
                    <p className="mt-1 text-lg font-bold text-forest">
                      {session.budget !== null ? `₹${session.budget}` : 'Not set'}
                      {perPersonBudget !== null && (
                        <span className="ml-1.5 text-xs font-medium text-coral">
                          (₹{perPersonBudget}/hd)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
                    <div className="flex items-center gap-1.5 text-xs text-[#5E6B63]">
                      <Calendar className="h-3.5 w-3.5 text-fresh" />
                      <span>Created</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-forest">
                      {formatTimestamp(session.created_at)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B7770]">
                      Updated {formatTimestamp(session.updated_at)}
                    </p>
                  </div>
                </div>

                {/* Workflow Status Management */}
                <div className="rounded-2xl border border-border-warm bg-cream p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-forest">
                      Workflow Status
                    </p>
                    {busyAction === 'status' && (
                      <span className="inline-flex items-center gap-1 text-xs text-fresh">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Updating...
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SESSION_STATUS_OPTIONS.map((opt) => {
                      const isCurrent = session.status === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleStatusChange(opt.value)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            isCurrent
                              ? 'border-forest bg-forest text-white shadow-sm'
                              : 'border-border-warm bg-cream-card text-[#34423A] hover:border-forest/35 hover:bg-cream-muted'
                          } disabled:cursor-not-allowed disabled:opacity-60`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Available Ingredients */}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5E6B63]">
                    Available Pantry Ingredients ({session.available_ingredients.length})
                  </p>
                  {session.available_ingredients.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {session.available_ingredients.map((item) => (
                        <span
                          key={item}
                          className="rounded-full border border-[#B7E4C7] bg-fresh-soft px-3 py-1 text-xs font-medium text-forest"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 rounded-xl border border-dashed border-border-warm bg-cream px-4 py-3 text-xs text-[#6B7770]">
                      No pantry ingredients listed for this session yet. Click Edit to add
                      items already in your kitchen.
                    </p>
                  )}
                </div>

                {/* Persisted Summary Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-border-warm bg-cream p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest">
                      <BookOpen className="h-3.5 w-3.5 text-fresh" />
                      <span>AI Recipe &amp; Plan</span>
                    </div>
                    {session.ai_plan ? (
                      <div className="mt-2 space-y-1 text-xs text-[#34423A]">
                        <p className="font-semibold text-forest">
                          {session.ai_plan.meal_overview.dish_name}
                        </p>
                        <p className="text-[#5E6B63]">
                          {session.ai_plan.ingredients.length} ingredients ·{' '}
                          {session.ai_plan.cooking_strategy.cooking_steps.length} steps
                        </p>
                        <p className="font-semibold text-coral">
                          Est. ₹{session.ai_plan.budget_analysis.estimated_purchase_cost} to buy
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs leading-relaxed text-[#6B7770]">
                        No AI plan generated yet. Open AI Meal Planner to classify &amp; plan.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('shopping')}
                    className="rounded-2xl border border-border-warm bg-cream p-4 text-left transition hover:border-forest/35"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest">
                      <ShoppingBasket className="h-3.5 w-3.5 text-coral" />
                      <span>Shopping List</span>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-forest">
                      {session.shopping_list.length} item(s)
                    </p>
                    <p className="mt-1 text-[11px] text-fresh">Open interactive checklist →</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('expenses')}
                    className="rounded-2xl border border-border-warm bg-cream p-4 text-left transition hover:border-forest/35"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest">
                      <ReceiptText className="h-3.5 w-3.5 text-fresh" />
                      <span>Expenses &amp; Split</span>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-forest">
                      {session.expenses.length} recorded expense(s)
                    </p>
                    <p className="mt-1 text-[11px] text-fresh">Track spend &amp; split →</p>
                  </button>
                </div>

                {/* Delete Confirmation Box */}
                {confirmDelete && (
                  <div className="rounded-2xl border border-[#F5C2B3] bg-coral-soft p-4">
                    <p className="text-sm font-semibold text-[#7C2D12]">
                      Delete &ldquo;{session.title}&rdquo;?
                    </p>
                    <p className="mt-1 text-xs text-[#9B3B24]">
                      This permanently removes the session, participants, and expenses from
                      SQLite.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDeleteConfirm()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-coral px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                      >
                        {busyAction === 'delete' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Confirm Delete</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-xl border border-[#F5C2B3] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C2D12] transition hover:bg-cream"
                      >
                        Keep Session
                      </button>
                    </div>
                  </div>
                )}

                {/* Footer Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-warm pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onEdit(session)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-xs font-semibold text-forest transition hover:bg-cream-muted disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {!confirmDelete && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2B3] bg-coral-soft/60 px-3.5 py-2.5 text-xs font-semibold text-[#9B3B24] transition hover:bg-coral-soft disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenPlanner(session)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#B7E4C7] bg-fresh-soft px-3.5 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#D2EEDB]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-fresh" />
                      <span>{session.ai_plan ? 'View AI Plan' : 'Plan with AI'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-border-warm px-4 py-2.5 text-xs font-semibold text-[#34423A] transition hover:bg-cream-muted"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleResume()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-forest-deep disabled:opacity-60"
                    >
                      {busyAction === 'resume' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#95D5B2]" />
                      )}
                      <span>Resume Session</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'shopping' && (
              <ShoppingListPanel
                sessionId={session.id}
                onDataChanged={handleChildDataChanged}
              />
            )}

            {activeTab === 'expenses' && (
              <ExpensesPanel
                sessionId={session.id}
                peopleCount={session.people_count}
                onDataChanged={handleChildDataChanged}
              />
            )}

            {activeTab === 'settlement' && (
              <SettlementPanel
                sessionId={session.id}
                peopleCount={session.people_count}
                onDataChanged={handleChildDataChanged}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
