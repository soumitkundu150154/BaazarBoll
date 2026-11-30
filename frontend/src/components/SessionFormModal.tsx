import { FormEvent, KeyboardEvent, useEffect, useState } from 'react';
import { X, Plus, Loader2, AlertCircle } from 'lucide-react';
import { MEAL_TYPE_OPTIONS } from '../constants/workflow';
import {
  MealSession,
  SessionCreatePayload,
  SessionUpdatePayload,
} from '../types/meal';

interface SessionFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialSession?: MealSession | null;
  onClose: () => void;
  onSubmitCreate: (payload: SessionCreatePayload) => Promise<void>;
  onSubmitEdit: (sessionId: string, payload: SessionUpdatePayload) => Promise<void>;
}

export function SessionFormModal({
  isOpen,
  mode,
  initialSession,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: SessionFormModalProps) {
  const [title, setTitle] = useState('');
  const [dishName, setDishName] = useState('');
  const [mealType, setMealType] = useState('dinner');
  const [peopleCount, setPeopleCount] = useState('4');
  const [budget, setBudget] = useState('');
  const [ingredientInput, setIngredientInput] = useState('');
  const [ingredients, setIngredients] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (mode === 'edit' && initialSession) {
      setTitle(initialSession.title);
      setDishName(initialSession.dish_name ?? '');
      setMealType(initialSession.meal_type ?? 'dinner');
      setPeopleCount(String(initialSession.people_count));
      setBudget(initialSession.budget !== null ? String(initialSession.budget) : '');
      setIngredients(initialSession.available_ingredients ?? []);
      setIngredientInput('');
    } else {
      setTitle('');
      setDishName('');
      setMealType('dinner');
      setPeopleCount('4');
      setBudget('');
      setIngredients([]);
      setIngredientInput('');
    }
  }, [isOpen, mode, initialSession]);

  if (!isOpen) return null;

  const addIngredientsFromInput = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setIngredients((prev) => {
      const existingLower = new Set(prev.map((item) => item.toLowerCase()));
      const next = [...prev];
      for (const item of parts) {
        if (!existingLower.has(item.toLowerCase())) {
          existingLower.add(item.toLowerCase());
          next.push(item);
        }
      }
      return next;
    });
    setIngredientInput('');
  };

  const handleIngredientKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addIngredientsFromInput(ingredientInput);
    }
  };

  const removeIngredient = (target: string) => {
    setIngredients((prev) => prev.filter((item) => item !== target));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a meal or session title.');
      return;
    }

    const parsedPeople = Number(peopleCount);
    if (!Number.isInteger(parsedPeople) || parsedPeople < 1) {
      setError('Number of people must be a whole number of at least 1.');
      return;
    }

    let parsedBudget: number | null = null;
    if (budget.trim() !== '') {
      const num = Number(budget);
      if (Number.isNaN(num) || num < 0) {
        setError('Budget must be 0 or a positive amount in ₹.');
        return;
      }
      parsedBudget = Math.round(num * 100) / 100;
    }

    // Include any unsubmitted ingredient typed in the box
    const pendingExtras = ingredientInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const finalIngredients = [...ingredients];
    const existingLower = new Set(finalIngredients.map((i) => i.toLowerCase()));
    for (const extra of pendingExtras) {
      if (!existingLower.has(extra.toLowerCase())) {
        existingLower.add(extra.toLowerCase());
        finalIngredients.push(extra);
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        title: trimmedTitle,
        dish_name: dishName.trim() || null,
        meal_type: mealType || null,
        people_count: parsedPeople,
        budget: parsedBudget,
        available_ingredients: finalIngredients,
      };

      if (mode === 'edit' && initialSession) {
        await onSubmitEdit(initialSession.id, payload);
      } else {
        await onSubmitCreate(payload);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save meal session.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A241E]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-form-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-border-warm bg-cream-card p-6 shadow-xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Close form"
          className="absolute right-5 top-5 rounded-full p-2 text-[#5E6B63] transition hover:bg-cream-muted hover:text-forest disabled:opacity-50"
        >
          <X className="h-5 w-5" />
        </button>

        <span className="inline-flex items-center rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
          {mode === 'edit' ? 'Edit Meal Session' : 'New Meal Session'}
        </span>
        <h2
          id="session-form-title"
          className="mt-2.5 font-display text-2xl font-bold text-forest"
        >
          {mode === 'edit' ? 'Update Meal Details' : 'Start a New Meal'}
        </h2>
        <p className="mt-1 text-sm text-[#5E6B63]">
          {mode === 'edit'
            ? 'Changes are saved directly to your BazaarBol SQLite database.'
            : 'Plan a shared hostel, PG, or roommate meal and persist it right away.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-[#9B3B24]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="meal-title"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
            >
              Session Title <span className="text-coral">*</span>
            </label>
            <input
              id="meal-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Sunday Hostel Dinner"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="dish-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                Dish Name
              </label>
              <input
                id="dish-name"
                type="text"
                maxLength={200}
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="e.g., Chicken Biryani"
                className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              />
            </div>

            <div>
              <label
                htmlFor="meal-type"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                Meal Type
              </label>
              <select
                id="meal-type"
                value={mealType}
                onChange={(e) => setMealType(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              >
                {MEAL_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="people-count"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                People Count <span className="text-coral">*</span>
              </label>
              <input
                id="people-count"
                type="number"
                min={1}
                max={500}
                required
                value={peopleCount}
                onChange={(e) => setPeopleCount(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              />
            </div>

            <div>
              <label
                htmlFor="meal-budget"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                Budget (₹)
              </label>
              <input
                id="meal-budget"
                type="number"
                min={0}
                step="0.01"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="e.g., 600"
                className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="available-ingredients"
              className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
            >
              Available Pantry Ingredients
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="available-ingredients"
                type="text"
                value={ingredientInput}
                onChange={(e) => setIngredientInput(e.target.value)}
                onKeyDown={handleIngredientKeyDown}
                placeholder="Type item (e.g., Rice, Onion, Oil) and press Enter"
                className="flex-1 rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              />
              <button
                type="button"
                onClick={() => addIngredientsFromInput(ingredientInput)}
                className="inline-flex items-center gap-1 rounded-xl border border-border-warm bg-cream-muted px-3.5 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#E7DFD1]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {ingredients.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ingredients.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#B7E4C7] bg-fresh-soft px-3 py-1 text-xs font-medium text-forest"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => removeIngredient(item)}
                      aria-label={`Remove ${item}`}
                      className="rounded-full p-0.5 text-fresh hover:bg-white/60 hover:text-forest"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-warm pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-border-warm px-4 py-2.5 text-sm font-semibold text-[#34423A] transition hover:bg-cream-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-forest-deep disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {submitting
                  ? 'Saving...'
                  : mode === 'edit'
                    ? 'Save Changes'
                    : 'Create Meal Session'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
