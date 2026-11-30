import { ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { MEAL_TYPE_OPTIONS } from '../constants/workflow';
import {
  generateMealPlan,
  quickPlanFromNote,
  recommendDishes,
} from '../services/api';
import {
  AIProviderStatus,
  DishRecommendationResponse,
  MealPlanRequestPayload,
  MealSession,
} from '../types/meal';
import { AIPlanViewer } from './AIPlanViewer';

interface AIPlannerWorkspaceProps {
  sessions: MealSession[];
  selectedSession: MealSession | null;
  aiStatus: AIProviderStatus | null;
  transitionBanner?: string | null;
  onSelectSession: (sessionId: string) => void;
  onOpenCreateSession: () => void;
  onPlanPersisted: (updatedSession: MealSession) => Promise<void>;
}

function splitTags(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AIPlannerWorkspace({
  sessions,
  selectedSession,
  aiStatus,
  transitionBanner,
  onSelectSession,
  onOpenCreateSession,
  onPlanPersisted,
}: AIPlannerWorkspaceProps) {
  const [quickNote, setQuickNote] = useState('');
  const [autoPlanOnPaste, setAutoPlanOnPaste] = useState(true);

  const [scenario, setScenario] = useState<'specific_dish' | 'recommend_dish'>(
    'specific_dish',
  );
  const [dishName, setDishName] = useState('');
  const [mealType, setMealType] = useState('dinner');
  const [peopleCount, setPeopleCount] = useState('4');
  const [budget, setBudget] = useState('');
  const [ingredientInput, setIngredientInput] = useState('');
  const [availableIngredients, setAvailableIngredients] = useState<string[]>([]);
  const [dietaryPreferences, setDietaryPreferences] = useState('');
  const [dietaryRestrictions, setDietaryRestrictions] = useState('');
  const [allergies, setAllergies] = useState('');
  const [cookingEquipment, setCookingEquipment] = useState('');
  const [maxCookingTime, setMaxCookingTime] = useState('');
  const [cuisinePreference, setCuisinePreference] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const [loadingMode, setLoadingMode] = useState<'quick' | 'recommend' | 'plan' | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recommendations, setRecommendations] =
    useState<DishRecommendationResponse | null>(null);
  const [lastAction, setLastAction] = useState<{
    mode: 'quick' | 'recommend' | 'plan';
    payload: MealPlanRequestPayload;
  } | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedSession) return;
    setDishName(selectedSession.dish_name ?? '');
    setMealType(selectedSession.meal_type ?? 'dinner');
    setPeopleCount(String(selectedSession.people_count));
    setBudget(selectedSession.budget !== null ? String(selectedSession.budget) : '');
    setAvailableIngredients(selectedSession.available_ingredients ?? []);
    setErrorMessage(null);
    setSuccessBanner(null);
    setRecommendations(null);
  }, [selectedSession?.id]);

  const aiUnavailable = aiStatus !== null && !aiStatus.configured;

  const addIngredientsFromInput = (raw: string) => {
    const parts = splitTags(raw);
    if (parts.length === 0) return;
    setAvailableIngredients((prev) => {
      const existing = new Set(prev.map((i) => i.toLowerCase()));
      const next = [...prev];
      for (const item of parts) {
        if (!existing.has(item.toLowerCase())) {
          existing.add(item.toLowerCase());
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

  const syncFormFromSession = (session: MealSession) => {
    setDishName(session.dish_name ?? '');
    setMealType(session.meal_type ?? 'dinner');
    setPeopleCount(String(session.people_count));
    setBudget(session.budget !== null ? String(session.budget) : '');
    setAvailableIngredients(session.available_ingredients ?? []);
  };

  const runQuickPlan = async (noteText: string) => {
    const trimmed = noteText.trim();
    if (!trimmed) {
      setErrorMessage('Please paste what you are cooking or planning first.');
      return;
    }
    if (aiUnavailable) {
      setErrorMessage(
        'AI planning is unavailable because GROQ_API_KEY is not configured on the backend.',
      );
      return;
    }

    const payload: MealPlanRequestPayload = {
      scenario: 'specific_dish',
      natural_language_prompt: trimmed,
    };
    setErrorMessage(null);
    setSuccessBanner(null);
    setRecommendations(null);
    setLastAction({ mode: 'quick', payload });
    setLoadingMode('quick');

    try {
      const result = selectedSession
        ? await generateMealPlan(selectedSession.id, payload)
        : await quickPlanFromNote(payload);
      syncFormFromSession(result.session);
      await onPlanPersisted(result.session);
      setSuccessBanner(
        `Checked online culinary data & saved "${result.plan.meal_overview.dish_name}" summary + step-by-step plan.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Quick AI planning failed.',
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const handleQuickPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!autoPlanOnPaste || loadingMode !== null || aiUnavailable) return;
    const pastedText = event.clipboardData.getData('text');
    if (pastedText && pastedText.trim().length >= 8) {
      // Allow textarea value to update, then trigger direct planning immediately
      window.setTimeout(() => {
        void runQuickPlan(pastedText);
      }, 60);
    }
  };

  const buildPayload = (
    overrideDish?: string,
    overrideScenario?: 'specific_dish' | 'recommend_dish',
  ): MealPlanRequestPayload | null => {
    const effectiveScenario = overrideScenario ?? scenario;
    const parsedPeople = Number(peopleCount);
    if (!Number.isInteger(parsedPeople) || parsedPeople < 1) {
      setErrorMessage('Number of people must be a whole number of at least 1.');
      return null;
    }

    let parsedBudget: number | null = null;
    if (budget.trim() !== '') {
      const num = Number(budget);
      if (Number.isNaN(num) || num < 0) {
        setErrorMessage('Budget must be 0 or a positive number in ₹.');
        return null;
      }
      parsedBudget = Math.round(num * 100) / 100;
    }

    let parsedMaxTime: number | null = null;
    if (maxCookingTime.trim() !== '') {
      const t = Number(maxCookingTime);
      if (!Number.isInteger(t) || t < 5 || t > 600) {
        setErrorMessage('Max cooking time must be between 5 and 600 minutes.');
        return null;
      }
      parsedMaxTime = t;
    }

    const pendingExtras = splitTags(ingredientInput);
    const mergedIngredients = [...availableIngredients];
    const seen = new Set(mergedIngredients.map((i) => i.toLowerCase()));
    for (const item of pendingExtras) {
      if (!seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        mergedIngredients.push(item);
      }
    }

    if (effectiveScenario === 'specific_dish' && !overrideDish && !dishName.trim()) {
      setErrorMessage('Please enter a dish name or switch to "Suggest dishes for me".');
      return null;
    }

    return {
      scenario: effectiveScenario,
      dish_name: overrideDish ?? (dishName.trim() || null),
      selected_recommendation: overrideDish ?? null,
      meal_type: mealType || null,
      people_count: parsedPeople,
      budget: parsedBudget,
      available_ingredients: mergedIngredients,
      dietary_preferences: splitTags(dietaryPreferences),
      dietary_restrictions: splitTags(dietaryRestrictions),
      allergies: splitTags(allergies),
      cooking_equipment: splitTags(cookingEquipment),
      max_cooking_time_minutes: parsedMaxTime,
      cuisine_preference: cuisinePreference.trim() || null,
      additional_instructions: additionalInstructions.trim() || null,
    };
  };

  const runPlanningAction = async (
    mode: 'recommend' | 'plan',
    payload: MealPlanRequestPayload,
  ) => {
    if (!selectedSession) return;
    setErrorMessage(null);
    setSuccessBanner(null);
    setLastAction({ mode, payload });
    setLoadingMode(mode);

    try {
      if (mode === 'recommend') {
        const recResult = await recommendDishes(selectedSession.id, payload);
        setRecommendations(recResult);
      } else {
        const planResult = await generateMealPlan(selectedSession.id, payload);
        setRecommendations(null);
        syncFormFromSession(planResult.session);
        await onPlanPersisted(planResult.session);
        setSuccessBanner(
          `AI meal plan for "${planResult.plan.meal_overview.dish_name}" generated with online lookup and saved to SQLite.`,
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'AI planning request failed.',
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedSession) return;
    const mode = scenario === 'recommend_dish' ? 'recommend' : 'plan';
    const payload = buildPayload();
    if (!payload) return;
    await runPlanningAction(mode, payload);
  };

  const handleRetry = async () => {
    if (!lastAction) return;
    if (lastAction.mode === 'quick') {
      await runQuickPlan(lastAction.payload.natural_language_prompt ?? quickNote);
    } else {
      await runPlanningAction(lastAction.mode, lastAction.payload);
    }
  };

  return (
    <div className="space-y-6">
      {transitionBanner && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[#B7E4C7] bg-fresh-soft px-5 py-4 text-sm font-semibold text-forest shadow-sm"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-fresh" />
          <span>{transitionBanner}</span>
        </div>
      )}

      {/* AI Provider Availability Banner */}
      {aiUnavailable && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-[#F5C2B3] bg-coral-soft px-4 py-3.5 text-sm text-[#7C2D12]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-coral" />
          <div>
            <p className="font-semibold">
              AI Meal Planning Unavailable (GROQ_API_KEY not configured)
            </p>
            <p className="mt-0.5 text-xs">
              {aiStatus.message} Existing sessions and saved plans continue to work normally.
            </p>
          </div>
        </div>
      )}

      {/* Direct Paste-and-Plan Card (works even before creating a session!) */}
      <section className="rounded-3xl border border-[#B7E4C7] bg-cream-card p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-fresh-soft px-3 py-1 text-xs font-semibold text-forest">
            <Zap className="h-3.5 w-3.5 text-coral" />
            <span>Paste &amp; Auto-Plan Directly</span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4F5D55]">
            <input
              type="checkbox"
              checked={autoPlanOnPaste}
              onChange={(e) => setAutoPlanOnPaste(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-forest"
            />
            <span>Auto-start planning as soon as I paste</span>
          </label>
        </div>

        <h1 className="mt-2.5 font-display text-2xl font-bold text-forest sm:text-3xl">
          Paste what you&apos;re cooking &amp; get an instant plan
        </h1>
        <p className="mt-1 text-xs text-[#5E6B63] sm:text-sm">
          Paste a message or note (e.g.,{' '}
          <em>
            &ldquo;Making chicken biryani for 5 hostel roommates, budget ₹700, we already have
            basmati rice, onions and oil&rdquo;
          </em>
          ). BazaarBol will check online recipe references, summarize the plan, and generate
          step-by-step instructions.
        </p>

        <div className="mt-4 space-y-3">
          <textarea
            rows={3}
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            onPaste={handleQuickPaste}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void runQuickPlan(quickNote);
              }
            }}
            placeholder="Paste your meal plan note here... (Ctrl+Enter or paste to start immediately)"
            className="w-full rounded-2xl border border-border-warm bg-cream px-4 py-3 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#6B7770]">
              {selectedSession
                ? `Saves plan directly into "${selectedSession.title}"`
                : 'Automatically creates a new SQLite meal session for you'}
            </span>
            <button
              type="button"
              disabled={loadingMode !== null || aiUnavailable || !quickNote.trim()}
              onClick={() => void runQuickPlan(quickNote)}
              className="inline-flex items-center gap-2 rounded-2xl bg-forest px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingMode === 'quick' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 text-[#95D5B2]" />
              )}
              <span>
                {loadingMode === 'quick'
                  ? 'Checking online & planning...'
                  : 'Plan Recipe from Note'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F5C2B3] bg-coral-soft px-4 py-3 text-xs text-[#9B3B24] sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
            <span>{errorMessage}</span>
          </div>
          {lastAction && !aiUnavailable && (
            <button
              type="button"
              onClick={() => void handleRetry()}
              disabled={loadingMode !== null}
              className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-xl bg-coral px-3 py-1.5 font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {successBanner && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#B7E4C7] bg-fresh-soft px-4 py-3 text-xs font-semibold text-forest">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-fresh" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Honest Loading State (never shows fake plans) */}
      {loadingMode !== null && (
        <section className="rounded-2xl border border-border-warm bg-cream-card p-8 text-center shadow-sm">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-forest" />
          <h3 className="mt-3 font-display text-lg font-bold text-forest">
            {loadingMode === 'recommend'
              ? 'Checking online culinary data & budget for dish ideas...'
              : 'Checking online recipe references, classifying dish & building step-by-step plan...'}
          </h3>
          <p className="mt-1 text-xs text-[#5E6B63]">
            Powered by Groq AI + live online culinary reference lookup.
          </p>
        </section>
      )}

      {/* Persisted Structured Plan Viewer */}
      {loadingMode === null && selectedSession?.ai_plan && (
        <AIPlanViewer
          plan={selectedSession.ai_plan}
          aiMetadata={selectedSession.ai_metadata}
        />
      )}

      {/* Structured Planning Form (for fine-grained tuning or Scenario B) */}
      {sessions.length > 0 && selectedSession ? (
        <section className="rounded-3xl border border-border-warm bg-cream-card p-6 shadow-sm sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-forest">
                Customize Parameters &amp; Preferences
              </h2>
              <p className="text-xs text-[#5E6B63]">
                Fine-tune servings, budget, allergies, restrictions, or ask Groq to suggest
                dishes.
              </p>
            </div>

            <div className="w-full sm:w-72">
              <label
                htmlFor="planner-session-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]"
              >
                Target Session
              </label>
              <select
                id="planner-session-select"
                value={selectedSession.id}
                onChange={(e) => onSelectSession(e.target.value)}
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

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setScenario('specific_dish');
                setRecommendations(null);
              }}
              className={`rounded-2xl border p-3.5 text-left transition ${
                scenario === 'specific_dish'
                  ? 'border-forest bg-forest text-white shadow-sm'
                  : 'border-border-warm bg-cream text-[#34423A] hover:bg-cream-muted'
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wider opacity-80">
                Scenario A
              </p>
              <p className="mt-0.5 text-sm font-semibold">I know what dish I want</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setScenario('recommend_dish');
                setRecommendations(null);
              }}
              className={`rounded-2xl border p-3.5 text-left transition ${
                scenario === 'recommend_dish'
                  ? 'border-forest bg-forest text-white shadow-sm'
                  : 'border-border-warm bg-cream text-[#34423A] hover:bg-cream-muted'
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wider opacity-80">
                Scenario B
              </p>
              <p className="mt-0.5 text-sm font-semibold">Suggest dishes for me</p>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="ai-dish-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  {scenario === 'specific_dish'
                    ? 'Dish Name *'
                    : 'Meal Idea / Craving (Optional)'}
                </label>
                <input
                  id="ai-dish-name"
                  type="text"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder={
                    scenario === 'specific_dish'
                      ? 'e.g., Chicken Biryani'
                      : 'e.g., High-protein comforting dinner'
                  }
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-people"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  People *
                </label>
                <input
                  id="ai-people"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-budget"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Total Budget (₹)
                </label>
                <input
                  id="ai-budget"
                  type="number"
                  min={0}
                  step="0.01"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g., 700"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ai-meal-type"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Meal Type
                </label>
                <select
                  id="ai-meal-type"
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                >
                  {MEAL_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-cuisine"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Cuisine Preference
                </label>
                <input
                  id="ai-cuisine"
                  type="text"
                  value={cuisinePreference}
                  onChange={(e) => setCuisinePreference(e.target.value)}
                  placeholder="e.g., South Indian, North Indian"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-max-time"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Max Cooking Time (min)
                </label>
                <input
                  id="ai-max-time"
                  type="number"
                  min={5}
                  max={600}
                  value={maxCookingTime}
                  onChange={(e) => setMaxCookingTime(e.target.value)}
                  placeholder="e.g., 45"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-ingredients"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                Available Ingredients
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="ai-ingredients"
                  type="text"
                  value={ingredientInput}
                  onChange={(e) => setIngredientInput(e.target.value)}
                  onKeyDown={handleIngredientKeyDown}
                  placeholder="Add available items (e.g., Rice, Onions, Oil) and press Enter"
                  className="flex-1 rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-sm focus:border-forest focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addIngredientsFromInput(ingredientInput)}
                  className="rounded-xl border border-border-warm bg-cream-muted px-3.5 py-2 text-xs font-semibold text-forest hover:bg-[#E7DFD1]"
                >
                  Add
                </button>
              </div>
              {availableIngredients.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {availableIngredients.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 rounded-full border border-[#B7E4C7] bg-fresh-soft px-3 py-1 text-xs font-medium text-forest"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAvailableIngredients((prev) => prev.filter((x) => x !== item))
                        }
                        aria-label={`Remove ${item}`}
                        className="rounded-full p-0.5 hover:bg-white/60"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ai-preferences"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Dietary Preferences (comma-separated)
                </label>
                <input
                  id="ai-preferences"
                  type="text"
                  value={dietaryPreferences}
                  onChange={(e) => setDietaryPreferences(e.target.value)}
                  placeholder="e.g., High-protein, Less oily"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-restrictions"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Dietary Restrictions (comma-separated)
                </label>
                <input
                  id="ai-restrictions"
                  type="text"
                  value={dietaryRestrictions}
                  onChange={(e) => setDietaryRestrictions(e.target.value)}
                  placeholder="e.g., Vegetarian, Halal, Jain"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-allergies"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Allergies (comma-separated)
                </label>
                <input
                  id="ai-allergies"
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g., Peanut, Dairy, Shellfish"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-equipment"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
                >
                  Available Equipment (comma-separated)
                </label>
                <input
                  id="ai-equipment"
                  type="text"
                  value={cookingEquipment}
                  onChange={(e) => setCookingEquipment(e.target.value)}
                  placeholder="e.g., Induction stove, Pressure cooker"
                  className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-notes"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4F5D55]"
              >
                Additional Instructions (Optional)
              </label>
              <input
                id="ai-notes"
                type="text"
                maxLength={1000}
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                placeholder="e.g., Keep spice medium; hostel kitchen has 1 burner"
                className="mt-1.5 w-full rounded-xl border border-border-warm bg-cream px-3.5 py-2 text-sm focus:border-forest focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-warm pt-4">
              <button
                type="submit"
                disabled={loadingMode !== null || aiUnavailable}
                className="inline-flex items-center gap-2 rounded-2xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-deep disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingMode !== null ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4 text-[#95D5B2]" />
                )}
                <span>
                  {scenario === 'recommend_dish'
                    ? 'Get AI Dish Recommendations'
                    : 'Generate & Save AI Meal Plan'}
                </span>
              </button>
            </div>
          </form>

          {/* Scenario B Recommendations Picker */}
          {loadingMode === null && recommendations && (
            <div className="mt-6 border-t border-border-warm pt-6">
              <h3 className="font-display text-xl font-bold text-forest">
                AI Dish Recommendations
              </h3>
              <p className="mt-1 text-xs text-[#5E6B63]">
                {recommendations.budget_notes} · {recommendations.price_estimate_disclaimer}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {recommendations.recommendations.map((rec) => (
                  <div
                    key={rec.dish_name}
                    className="flex flex-col justify-between rounded-2xl border border-border-warm bg-cream p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display text-lg font-bold text-forest">
                          {rec.dish_name}
                        </h4>
                        <span className="shrink-0 rounded-full bg-coral-soft px-2.5 py-0.5 text-xs font-semibold text-coral">
                          ~₹{rec.estimated_cost} (₹{rec.estimated_cost_per_person}/hd)
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4F5D55]">{rec.reason}</p>
                      {rec.uses_available_ingredients.length > 0 && (
                        <p className="mt-2 text-[11px] font-medium text-fresh">
                          Uses pantry: {rec.uses_available_ingredients.join(', ')}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={loadingMode !== null || aiUnavailable}
                      onClick={() => {
                        const payload = buildPayload(rec.dish_name, 'specific_dish');
                        if (payload) {
                          void runPlanningAction('plan', payload);
                        }
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-white transition hover:bg-forest-deep"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#95D5B2]" />
                      <span>Select &amp; Generate Full Plan</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-border-warm bg-cream-card p-6 text-center text-sm text-[#5E6B63]">
          Or{' '}
          <button
            type="button"
            onClick={onOpenCreateSession}
            className="font-semibold text-forest underline underline-offset-2 hover:text-fresh"
          >
            create a structured meal session manually
          </button>{' '}
          to customize every parameter before planning.
        </section>
      )}
    </div>
  );
}
