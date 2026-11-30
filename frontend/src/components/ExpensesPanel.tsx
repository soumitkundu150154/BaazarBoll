import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  Users,
} from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../constants/workflow';
import {
  addExpense,
  autoSetupParticipants,
  deleteExpense,
  getExpenses,
  getExpenseSummary,
  getParticipants,
  getShoppingList,
  updateExpense,
} from '../services/api';
import {
  ExpenseRecord,
  ExpenseSummaryResponse,
  SessionParticipant,
  ShoppingItem,
} from '../types/meal';

interface ExpensesPanelProps {
  sessionId: string;
  peopleCount: number;
  onDataChanged?: () => Promise<void> | void;
}

export function ExpensesPanel({
  sessionId,
  peopleCount,
  onDataChanged,
}: ExpensesPanelProps) {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState<ExpenseSummaryResponse | null>(null);
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add / Edit form
  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [payerId, setPayerId] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [description, setDescription] = useState('');
  const [shoppingItemId, setShoppingItemId] = useState('');

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expRes, sumRes, partRes, shopRes] = await Promise.all([
        getExpenses(sessionId),
        getExpenseSummary(sessionId),
        getParticipants(sessionId),
        getShoppingList(sessionId, 'all'),
      ]);
      setExpenses(expRes.items);
      setSummary(sumRes);
      setParticipants(partRes.items);
      setShoppingItems(shopRes.items);
      if (partRes.items.length > 0 && !payerId) {
        setPayerId(partRes.items[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [sessionId, payerId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAutoSetupParticipants = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await autoSetupParticipants(sessionId);
      setParticipants(res.items);
      if (res.items.length > 0) {
        setPayerId(res.items[0].id);
      }
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set up participants.');
    } finally {
      setBusy(false);
    }
  };

  const openAddForm = () => {
    setEditingExpense(null);
    setPayerId(participants[0]?.id ?? '');
    setAmount('');
    setCategory('Groceries');
    setDescription('');
    setShoppingItemId('');
    setShowForm(true);
  };

  const openEditForm = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setPayerId(exp.payer_participant_id);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setDescription(exp.description);
    setShoppingItemId(exp.shopping_item_id ?? '');
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount);
    if (!payerId) {
      setError('Please select who paid for this expense.');
      return;
    }
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Expense amount must be greater than ₹0.');
      return;
    }
    if (!description.trim()) {
      setError('Please enter a short description for this expense.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        payer_participant_id: payerId,
        amount: Math.round(parsedAmount * 100) / 100,
        category: category.trim() || 'Groceries',
        description: description.trim(),
        shopping_item_id: shoppingItemId || null,
      };
      if (editingExpense) {
        await updateExpense(sessionId, editingExpense.id, payload);
      } else {
        await addExpense(sessionId, payload);
      }
      setShowForm(false);
      setEditingExpense(null);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (expenseId: string) => {
    setError(null);
    setBusy(true);
    try {
      await deleteExpense(sessionId, expenseId);
      setConfirmDeleteId(null);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-xs text-[#5E6B63]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-forest" />
        Loading expenses &amp; budget summary...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-[#9B3B24]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Strip */}
      {summary && (
        <div className="rounded-2xl border border-border-warm bg-cream p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-border-warm bg-cream-card p-3">
              <span className="text-[#6B7770]">Total Actual Spend</span>
              <p className="mt-0.5 text-base font-bold text-forest">
                ₹{summary.total_actual_spending.toFixed(2)}
              </p>
            </div>
            <div className="rounded-xl border border-border-warm bg-cream-card p-3">
              <span className="text-[#6B7770]">AI Estimate</span>
              <p className="mt-0.5 text-base font-bold text-[#34423A]">
                {summary.ai_estimated_cost !== null
                  ? `₹${summary.ai_estimated_cost.toFixed(2)}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border-warm bg-cream-card p-3">
              <span className="text-[#6B7770]">vs Estimate</span>
              <p
                className={`mt-0.5 text-base font-bold ${
                  summary.spending_vs_estimate_diff !== null &&
                  summary.spending_vs_estimate_diff > 0
                    ? 'text-coral'
                    : 'text-fresh'
                }`}
              >
                {summary.spending_vs_estimate_diff !== null
                  ? `${summary.spending_vs_estimate_diff >= 0 ? '+' : '-'}₹${Math.abs(
                      summary.spending_vs_estimate_diff,
                    ).toFixed(2)}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border-warm bg-cream-card p-3">
              <span className="text-[#6B7770]">Remaining Budget</span>
              <p
                className={`mt-0.5 text-base font-bold ${
                  summary.is_over_budget ? 'text-coral' : 'text-fresh'
                }`}
              >
                {summary.remaining_budget !== null
                  ? summary.is_over_budget
                    ? `-₹${Math.abs(summary.remaining_budget).toFixed(2)} (Over)`
                    : `₹${summary.remaining_budget.toFixed(2)}`
                  : 'No budget'}
              </p>
            </div>
          </div>

          {summary.by_category.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {summary.by_category.map((cat) => (
                <span
                  key={cat.category}
                  className="rounded-full border border-border-warm bg-cream-card px-2.5 py-0.5 font-medium text-[#34423A]"
                >
                  {cat.category}: <strong>₹{cat.total.toFixed(2)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Participant check before adding expenses */}
      {participants.length === 0 ? (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/70 p-4 text-xs text-[#78350F]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
              <div>
                <p className="font-bold">Set up participants before recording expenses</p>
                <p className="mt-0.5">
                  Auto-create {peopleCount} initial member(s) now, or add custom names in the
                  Split Bill tab.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAutoSetupParticipants()}
              className="rounded-xl bg-forest px-3.5 py-2 font-semibold text-white hover:bg-forest-deep"
            >
              Auto-Setup {peopleCount} Member{peopleCount === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[#5E6B63]">
            {expenses.length} recorded {expenses.length === 1 ? 'expense' : 'expenses'}
          </p>
          <button
            type="button"
            onClick={() => (showForm ? setShowForm(false) : openAddForm())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-deep"
          >
            <Plus className="h-3.5 w-3.5 text-[#95D5B2]" />
            <span>{showForm ? 'Cancel' : 'Add Expense'}</span>
          </button>
        </div>
      )}

      {/* Add / Edit Expense Form */}
      {showForm && participants.length > 0 && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-[#B7E4C7] bg-fresh-soft/40 p-4 text-xs"
        >
          <p className="font-bold text-forest">
            {editingExpense ? 'Edit Expense' : 'Record New Expense'}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 280.50"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream-card px-3 py-2 focus:border-forest focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                Paid By *
              </label>
              <select
                value={payerId}
                onChange={(e) => setPayerId(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream-card px-3 py-2 focus:border-forest focus:outline-none"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream-card px-3 py-2 focus:border-forest focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                Description *
              </label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Chicken 1kg from local market"
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream-card px-3 py-2 focus:border-forest focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                Link Shopping Item (Optional)
              </label>
              <select
                value={shoppingItemId}
                onChange={(e) => setShoppingItemId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-warm bg-cream-card px-3 py-2 focus:border-forest focus:outline-none"
              >
                <option value="">None</option>
                {shoppingItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.quantity} {item.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 font-semibold text-white hover:bg-forest-deep disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{editingExpense ? 'Save Changes' : 'Save Expense'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Expenses History List */}
      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-warm bg-cream p-6 text-center text-xs text-[#5E6B63]">
          <ReceiptText className="mx-auto h-6 w-6 text-[#8E9A92]" />
          <p className="mt-2 font-semibold text-forest">No actual expenses recorded yet</p>
          <p className="mt-1">
            Record market receipts and cash payouts here to compare against your budget.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {expenses.map((exp) => (
            <li
              key={exp.id}
              className="rounded-2xl border border-border-warm bg-cream p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1A241E]">{exp.description}</p>
                  <p className="mt-0.5 text-[#5E6B63]">
                    Paid by <strong className="text-forest">{exp.payer_name}</strong> ·{' '}
                    <span>{exp.category}</span> ·{' '}
                    <span>{new Date(exp.created_at).toLocaleDateString()}</span>
                  </p>
                  {exp.shopping_item_name && (
                    <span className="mt-1 inline-block rounded-md bg-fresh-soft px-2 py-0.5 text-[10px] font-semibold text-forest">
                      Linked item: {exp.shopping_item_name}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-bold text-coral">
                    ₹{exp.amount.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditForm(exp)}
                    aria-label={`Edit ${exp.description}`}
                    className="rounded-lg border border-border-warm bg-cream-card p-1.5 text-[#4F5D55] hover:bg-cream-muted"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(exp.id)}
                    aria-label={`Delete ${exp.description}`}
                    className="rounded-lg border border-[#F5C2B3] bg-coral-soft/60 p-1.5 text-[#9B3B24] hover:bg-coral-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {confirmDeleteId === exp.id && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3 py-2">
                  <span className="font-semibold text-[#7C2D12]">
                    Delete this ₹{exp.amount.toFixed(2)} expense?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(exp.id)}
                      className="rounded-lg bg-coral px-2.5 py-1 font-semibold text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#7C2D12]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
