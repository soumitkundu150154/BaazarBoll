import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Loader2,
  Pencil,
  Plus,
  ShoppingBasket,
  Trash2,
} from 'lucide-react';
import { SHOPPING_CATEGORIES } from '../constants/workflow';
import {
  addShoppingItem,
  deleteShoppingItem,
  getShoppingList,
  updateShoppingItem,
} from '../services/api';
import {
  ShoppingFilter,
  ShoppingItem,
  ShoppingListResponse,
} from '../types/meal';

interface ShoppingListPanelProps {
  sessionId: string;
  onDataChanged?: () => Promise<void> | void;
}

export function ShoppingListPanel({ sessionId, onDataChanged }: ShoppingListPanelProps) {
  const [filter, setFilter] = useState<ShoppingFilter>('all');
  const [data, setData] = useState<ShoppingListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add item form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('kg');
  const [newCost, setNewCost] = useState('');
  const [newCategory, setNewCategory] = useState('Groceries');
  const [newNotes, setNewNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Inline edit state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editEstCost, setEditEstCost] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPurchasedQty, setEditPurchasedQty] = useState('');
  const [editActualCost, setEditActualCost] = useState('');

  // Quick purchase inline prompt when marking an item purchased
  const [purchasingItemId, setPurchasingItemId] = useState<string | null>(null);
  const [purchaseQtyInput, setPurchaseQtyInput] = useState('');
  const [purchaseCostInput, setPurchaseCostInput] = useState('');

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadList = useCallback(
    async (activeFilter: ShoppingFilter = filter) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getShoppingList(sessionId, activeFilter);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load shopping list.');
      } finally {
        setLoading(false);
      }
    },
    [sessionId, filter],
  );

  useEffect(() => {
    void loadList(filter);
  }, [loadList, filter]);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = newName.trim();
    const qty = Number(newQty);
    const cost = newCost.trim() === '' ? 0 : Number(newCost);

    if (!trimmed) {
      setError('Item name is required.');
      return;
    }
    if (Number.isNaN(qty) || qty <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    if (Number.isNaN(cost) || cost < 0) {
      setError('Estimated cost cannot be negative.');
      return;
    }

    setAdding(true);
    try {
      await addShoppingItem(sessionId, {
        name: trimmed,
        quantity: qty,
        unit: newUnit.trim() || 'pcs',
        estimated_cost: cost,
        category: newCategory.trim() || 'Groceries',
        notes: newNotes.trim() || null,
      });
      setNewName('');
      setNewQty('1');
      setNewCost('');
      setNewNotes('');
      setShowAddForm(false);
      await loadList(filter);
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add shopping item.');
    } finally {
      setAdding(false);
    }
  };

  const handleTogglePurchase = async (item: ShoppingItem) => {
    if (!item.is_purchased) {
      // Open inline purchase entry prefilled with planned values
      setPurchasingItemId(item.id);
      setPurchaseQtyInput(String(item.quantity));
      setPurchaseCostInput(String(item.estimated_cost));
      setEditingItemId(null);
      return;
    }

    setError(null);
    setBusyId(item.id);
    try {
      await updateShoppingItem(sessionId, item.id, { is_purchased: false });
      await loadList(filter);
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to uncheck item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPurchase = async (item: ShoppingItem) => {
    setError(null);
    const qty = Number(purchaseQtyInput);
    const cost = Number(purchaseCostInput);
    if (Number.isNaN(qty) || qty < 0) {
      setError('Purchased quantity must be 0 or greater.');
      return;
    }
    if (Number.isNaN(cost) || cost < 0) {
      setError('Actual cost cannot be negative.');
      return;
    }

    setBusyId(item.id);
    try {
      await updateShoppingItem(sessionId, item.id, {
        is_purchased: true,
        purchased_quantity: qty,
        actual_cost: cost,
      });
      setPurchasingItemId(null);
      await loadList(filter);
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark item as purchased.');
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (item: ShoppingItem) => {
    setEditingItemId(item.id);
    setEditName(item.name);
    setEditQty(String(item.quantity));
    setEditUnit(item.unit);
    setEditEstCost(String(item.estimated_cost));
    setEditCategory(item.category);
    setEditPurchasedQty(
      item.purchased_quantity !== null ? String(item.purchased_quantity) : '',
    );
    setEditActualCost(item.actual_cost !== null ? String(item.actual_cost) : '');
    setPurchasingItemId(null);
  };

  const handleSaveEdit = async (item: ShoppingItem) => {
    setError(null);
    const qty = Number(editQty);
    const estCost = Number(editEstCost);
    if (!editName.trim() || Number.isNaN(qty) || qty <= 0 || Number.isNaN(estCost) || estCost < 0) {
      setError('Enter valid item name, quantity (> 0), and estimated cost (>= 0).');
      return;
    }

    const payload: Record<string, unknown> = {
      name: editName.trim(),
      quantity: qty,
      unit: editUnit.trim() || 'pcs',
      estimated_cost: estCost,
      category: editCategory.trim() || 'Groceries',
    };
    if (item.is_purchased) {
      if (editPurchasedQty.trim() !== '') {
        const pq = Number(editPurchasedQty);
        if (Number.isNaN(pq) || pq < 0) {
          setError('Purchased quantity cannot be negative.');
          return;
        }
        payload.purchased_quantity = pq;
      }
      if (editActualCost.trim() !== '') {
        const ac = Number(editActualCost);
        if (Number.isNaN(ac) || ac < 0) {
          setError('Actual cost cannot be negative.');
          return;
        }
        payload.actual_cost = ac;
      }
    }

    setBusyId(item.id);
    try {
      await updateShoppingItem(sessionId, item.id, payload);
      setEditingItemId(null);
      await loadList(filter);
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update shopping item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (itemId: string) => {
    setError(null);
    setBusyId(itemId);
    try {
      await deleteShoppingItem(sessionId, itemId);
      setConfirmDeleteId(null);
      await loadList(filter);
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.');
    } finally {
      setBusyId(null);
    }
  };

  const summary = data?.summary;
  const items = data?.items ?? [];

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

      {/* Progress & Totals Card */}
      {summary && (
        <div className="rounded-2xl border border-border-warm bg-cream p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-forest">
                Shopping Progress
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#1A241E]">
                {summary.purchased_items} of {summary.total_items} items purchased —{' '}
                {summary.progress_percent}% complete
              </p>
            </div>
            <span className="rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
              {summary.pending_items} pending
            </span>
          </div>

          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-cream-muted">
            <div
              className="h-full rounded-full bg-fresh transition-all"
              style={{ width: `${summary.progress_percent}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-cream-card p-2.5 border border-border-warm">
              <span className="text-[#6B7770]">Est. Total</span>
              <p className="mt-0.5 font-bold text-forest">
                ₹{summary.estimated_total_cost.toFixed(2)}
              </p>
            </div>
            <div className="rounded-xl bg-cream-card p-2.5 border border-border-warm">
              <span className="text-[#6B7770]">Actual Bought</span>
              <p className="mt-0.5 font-bold text-fresh">
                ₹{summary.actual_purchased_cost.toFixed(2)}
              </p>
            </div>
            <div className="rounded-xl bg-cream-card p-2.5 border border-border-warm">
              <span className="text-[#6B7770]">Pending Est.</span>
              <p className="mt-0.5 font-bold text-coral">
                ₹{summary.remaining_estimated_cost.toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(['all', 'pending', 'purchased'] as ShoppingFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize transition ${
                filter === f
                  ? 'border-forest bg-forest text-white'
                  : 'border-border-warm bg-cream text-[#4F5D55] hover:bg-cream-muted'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-deep"
        >
          <Plus className="h-3.5 w-3.5 text-[#95D5B2]" />
          <span>{showAddForm ? 'Cancel' : 'Add Custom Item'}</span>
        </button>
      </div>

      {/* Add Custom Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="space-y-3 rounded-2xl border border-[#B7E4C7] bg-fresh-soft/40 p-4 text-xs"
        >
          <p className="font-bold text-forest">Add Custom Grocery Item</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Item name (e.g., Mint leaves)"
              className="sm:col-span-2 rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder="Qty"
              className="rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            />
            <input
              type="text"
              required
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="Unit (kg, g, pcs)"
              className="rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="number"
              step="0.01"
              min="0"
              value={newCost}
              onChange={(e) => setNewCost(e.target.value)}
              placeholder="Est. price ₹ (optional)"
              className="rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            >
              {SHOPPING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-white hover:bg-forest-deep disabled:opacity-60"
            >
              {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Item</span>
            </button>
          </div>
        </form>
      )}

      {/* Shopping Items List */}
      {loading ? (
        <div className="flex items-center justify-center py-8 text-xs text-[#5E6B63]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-forest" />
          Loading shopping list...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-warm bg-cream p-6 text-center text-xs text-[#5E6B63]">
          <ShoppingBasket className="mx-auto h-6 w-6 text-[#8E9A92]" />
          <p className="mt-2 font-semibold text-forest">
            {filter === 'all'
              ? 'No shopping items yet'
              : `No ${filter} items in this shopping list`}
          </p>
          <p className="mt-1">
            Generate an AI meal plan or add custom grocery items above.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const isEditing = editingItemId === item.id;
            const isPurchasing = purchasingItemId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-3.5 text-xs transition ${
                  item.is_purchased
                    ? 'border-[#B7E4C7] bg-fresh-soft/45'
                    : 'border-border-warm bg-cream'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        value={editUnit}
                        onChange={(e) => setEditUnit(e.target.value)}
                        className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editEstCost}
                        onChange={(e) => setEditEstCost(e.target.value)}
                        placeholder="Est ₹"
                        className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="Category"
                        className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                      />
                      {item.is_purchased && (
                        <>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editPurchasedQty}
                            onChange={(e) => setEditPurchasedQty(e.target.value)}
                            placeholder="Bought qty"
                            className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editActualCost}
                            onChange={(e) => setEditActualCost(e.target.value)}
                            placeholder="Actual ₹"
                            className="rounded-lg border border-border-warm bg-cream-card px-2.5 py-1.5"
                          />
                        </>
                      )}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingItemId(null)}
                        className="rounded-lg border border-border-warm bg-cream-card px-3 py-1.5 font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveEdit(item)}
                        className="rounded-lg bg-forest px-3 py-1.5 font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePurchase(item)}
                          aria-label={
                            item.is_purchased
                              ? `Mark ${item.name} pending`
                              : `Mark ${item.name} purchased`
                          }
                          className="mt-0.5 text-forest transition hover:scale-105 disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : item.is_purchased ? (
                            <CheckCircle2 className="h-4 w-4 text-fresh" />
                          ) : (
                            <Circle className="h-4 w-4 text-[#8E9A92]" />
                          )}
                        </button>
                        <div>
                          <p
                            className={`text-sm font-semibold ${
                              item.is_purchased
                                ? 'line-through text-[#5E6B63]'
                                : 'text-[#1A241E]'
                            }`}
                          >
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[#5E6B63]">
                            Required: <strong>{item.quantity} {item.unit}</strong> ·{' '}
                            <span className="capitalize">{item.category}</span> · Est:{' '}
                            <strong>₹{item.estimated_cost.toFixed(2)}</strong>
                          </p>
                          {item.is_purchased && (
                            <p className="mt-0.5 font-semibold text-fresh">
                              Purchased: {item.purchased_quantity ?? item.quantity} {item.unit} ·
                              Actual: ₹{(item.actual_cost ?? item.estimated_cost).toFixed(2)}
                            </p>
                          )}
                          {item.notes && (
                            <p className="mt-0.5 text-[11px] text-[#6B7770]">
                              Note: {item.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className="rounded-lg border border-border-warm bg-cream-card p-1.5 text-[#4F5D55] hover:bg-cream-muted"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="rounded-lg border border-[#F5C2B3] bg-coral-soft/60 p-1.5 text-[#9B3B24] hover:bg-coral-soft"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isPurchasing && (
                      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#B7E4C7] bg-cream-card p-3">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                            Bought Qty ({item.unit})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={purchaseQtyInput}
                            onChange={(e) => setPurchaseQtyInput(e.target.value)}
                            className="mt-1 w-24 rounded-lg border border-border-warm bg-cream px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-[#5E6B63]">
                            Actual Cost (₹)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={purchaseCostInput}
                            onChange={(e) => setPurchaseCostInput(e.target.value)}
                            className="mt-1 w-28 rounded-lg border border-border-warm bg-cream px-2.5 py-1.5"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmPurchase(item)}
                          className="rounded-lg bg-forest px-3 py-1.5 font-semibold text-white hover:bg-forest-deep"
                        >
                          Confirm Purchase
                        </button>
                        <button
                          type="button"
                          onClick={() => setPurchasingItemId(null)}
                          className="rounded-lg border border-border-warm px-3 py-1.5 font-semibold text-[#4F5D55]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {isConfirmingDelete && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3 py-2">
                        <span className="font-semibold text-[#7C2D12]">
                          Remove &ldquo;{item.name}&rdquo;?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item.id)}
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
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
