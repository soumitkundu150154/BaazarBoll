import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  IndianRupee,
  Info,
  Lightbulb,
  ShoppingBasket,
  Sparkles,
  Utensils,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { StructuredMealPlan } from '../types/meal';

interface AIPlanViewerProps {
  plan: StructuredMealPlan;
  aiMetadata?: Record<string, unknown> | null;
}

export function AIPlanViewer({ plan, aiMetadata }: AIPlanViewerProps) {
  const {
    classification,
    meal_overview: overview,
    ingredients,
    budget_analysis: budget,
    available_ingredients_analysis: avail,
    shopping_list: shoppingList,
    cooking_strategy: strategy,
    recommendations,
    online_research: onlineResearch,
    warnings,
    assumptions,
  } = plan;

  const feasibilityBadge = {
    feasible: 'border-[#B7E4C7] bg-fresh-soft text-forest',
    tight: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
    infeasible: 'border-[#F5C2B3] bg-coral-soft text-[#9B3B24]',
  }[classification.budget_feasibility];

  const generatedModel =
    aiMetadata && typeof aiMetadata.model === 'string' ? aiMetadata.model : null;

  return (
    <div className="space-y-6">
      {/* Estimate disclaimer + Warnings */}
      <div className="space-y-3">
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/70 px-4 py-3 text-xs text-[#78350F]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <div>
            <span className="font-semibold">Approximate Estimates: </span>
            {budget.price_estimate_disclaimer}
            {generatedModel && (
              <span className="ml-2 text-[#92400E]">
                (Planned with Groq · {generatedModel})
              </span>
            )}
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="rounded-2xl border border-[#F5C2B3] bg-coral-soft px-4 py-3 text-xs text-[#7C2D12]">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4 w-4 text-coral" />
              <span>Safety &amp; Allergy Warnings</span>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Classification + Meal Overview */}
      <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-[#95D5B2]" />
              AI Classification
            </span>
            <span className="rounded-full bg-cream-muted px-2.5 py-0.5 text-xs font-semibold capitalize text-forest">
              {classification.cuisine}
            </span>
            <span className="rounded-full bg-cream-muted px-2.5 py-0.5 text-xs font-semibold capitalize text-[#4F5D55]">
              {classification.dietary_classification}
            </span>
            <span className="rounded-full bg-cream-muted px-2.5 py-0.5 text-xs font-semibold capitalize text-[#4F5D55]">
              {overview.difficulty}
            </span>
          </div>

          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${feasibilityBadge}`}
          >
            Budget: {classification.budget_feasibility}
          </span>
        </div>

        <h3 className="mt-3 font-display text-2xl font-bold text-forest">
          {overview.dish_name}
        </h3>
        <p className="mt-1 text-xs text-[#6B7770]">
          Normalized: <span className="font-medium">{classification.normalized_dish_name}</span> ·{' '}
          Category: <span className="capitalize font-medium">{overview.meal_category}</span>
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#34423A]">{overview.description}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-cream p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
              Servings
            </p>
            <p className="mt-1 text-base font-bold text-forest">{overview.servings} people</p>
          </div>
          <div className="rounded-xl bg-cream p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
              Prep Time
            </p>
            <p className="mt-1 flex items-center gap-1 text-base font-bold text-forest">
              <Clock className="h-4 w-4 text-fresh" />
              {overview.prep_time_minutes} min
            </p>
          </div>
          <div className="rounded-xl bg-cream p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
              Cook Time
            </p>
            <p className="mt-1 flex items-center gap-1 text-base font-bold text-forest">
              <Flame className="h-4 w-4 text-coral" />
              {overview.cook_time_minutes} min
            </p>
          </div>
          <div className="rounded-xl bg-cream p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7770]">
              Total Time
            </p>
            <p className="mt-1 text-base font-bold text-forest">
              {overview.total_estimated_time_minutes} min
            </p>
          </div>
        </div>

        <p className="mt-3 rounded-xl bg-cream px-3.5 py-2.5 text-xs text-[#4F5D55]">
          <strong className="text-forest">Classification note:</strong>{' '}
          {classification.budget_feasibility_reason}
          {classification.cooking_methods.length > 0 &&
            ` · Methods: ${classification.cooking_methods.join(', ')}`}
        </p>

        {onlineResearch && (
          <div className="mt-3 rounded-xl border border-[#B7E4C7] bg-fresh-soft/60 px-4 py-3 text-xs text-[#1A241E]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-forest">
                <Globe className="h-3.5 w-3.5 text-fresh" />
                <span>
                  Online Culinary Lookup (
                  {onlineResearch.sources_checked.join(', ') || 'TheMealDB'})
                </span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  onlineResearch.checked
                    ? 'bg-fresh text-white'
                    : 'bg-cream-muted text-[#5E6B63]'
                }`}
              >
                {onlineResearch.checked ? 'Verified Online' : 'Offline Fallback'}
              </span>
            </div>
            <p className="mt-1.5 text-[#34423A]">{onlineResearch.summary}</p>
            {onlineResearch.matched_references.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {onlineResearch.matched_references.map((ref) =>
                  ref.url ? (
                    <a
                      key={ref.title}
                      href={ref.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#95D5B2] bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-forest hover:bg-white"
                    >
                      <span>{ref.title}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span
                      key={ref.title}
                      className="rounded-lg border border-[#95D5B2] bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-forest"
                    >
                      {ref.title}
                    </span>
                  ),
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Budget Analysis + Available Ingredients Analysis */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
              <IndianRupee className="h-4 w-4 text-coral" />
              <span>Budget Analysis (Est.)</span>
            </h4>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                budget.budget_feasible
                  ? 'bg-fresh-soft text-forest'
                  : 'bg-coral-soft text-[#9B3B24]'
              }`}
            >
              {budget.budget_status.replace(/_/g, ' ')}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-cream p-3">
              <dt className="text-[#6B7770]">Est. Purchase Cost (Missing)</dt>
              <dd className="mt-1 text-lg font-bold text-coral">
                ₹{budget.estimated_purchase_cost}
              </dd>
            </div>
            <div className="rounded-xl bg-cream p-3">
              <dt className="text-[#6B7770]">Est. Cost / Person</dt>
              <dd className="mt-1 text-lg font-bold text-forest">
                ₹{budget.estimated_cost_per_person}
              </dd>
            </div>
            <div className="rounded-xl bg-cream p-3">
              <dt className="text-[#6B7770]">Total Recipe Value</dt>
              <dd className="mt-1 text-sm font-bold text-forest">
                ₹{budget.total_estimated_ingredient_cost}
              </dd>
            </div>
            <div className="rounded-xl bg-cream p-3">
              <dt className="text-[#6B7770]">Remaining Budget</dt>
              <dd
                className={`mt-1 text-sm font-bold ${
                  budget.remaining_budget !== null && budget.remaining_budget < 0
                    ? 'text-coral'
                    : 'text-fresh'
                }`}
              >
                {budget.remaining_budget !== null ? `₹${budget.remaining_budget}` : 'No cap'}
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-xs leading-relaxed text-[#4F5D55]">
            {budget.budget_notes}
          </p>
        </section>

        <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
          <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
            <CheckCircle2 className="h-4 w-4 text-fresh" />
            <span>Pantry &amp; Availability Analysis</span>
          </h4>

          <div className="mt-4 space-y-2.5 text-xs">
            <div>
              <span className="font-semibold text-fresh">Completely Available: </span>
              <span className="text-[#34423A]">
                {avail.completely_available.length > 0
                  ? avail.completely_available.join(', ')
                  : 'None'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-[#D97706]">Partially Available: </span>
              <span className="text-[#34423A]">
                {avail.partially_available.length > 0
                  ? avail.partially_available.join(', ')
                  : 'None'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-coral">Missing / Need to Buy: </span>
              <span className="text-[#34423A]">
                {avail.requiring_additional_purchase.length > 0
                  ? avail.requiring_additional_purchase.join(', ')
                  : avail.missing.join(', ') || 'None'}
              </span>
            </div>
            {(avail.pantry_assumptions.length > 0 || assumptions.length > 0) && (
              <div className="rounded-xl bg-cream p-3 text-[#5E6B63]">
                <p className="font-semibold text-forest">Assumptions:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {[...avail.pantry_assumptions, ...assumptions].map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Scaled Ingredients Table */}
      <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
        <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
          <Utensils className="h-4 w-4 text-fresh" />
          <span>Scaled Ingredients ({overview.servings} servings)</span>
        </h4>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-border-warm text-[11px] uppercase tracking-wider text-[#6B7770]">
                <th className="pb-2.5 pr-3">Ingredient</th>
                <th className="pb-2.5 pr-3">Required</th>
                <th className="pb-2.5 pr-3">In Pantry</th>
                <th className="pb-2.5 pr-3">To Buy</th>
                <th className="pb-2.5 pr-3">Est. Price</th>
                <th className="pb-2.5">Status / Sub</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm/70">
              {ingredients.map((ing) => (
                <tr key={ing.name} className="align-top">
                  <td className="py-2.5 pr-3 font-semibold text-[#1A241E]">{ing.name}</td>
                  <td className="py-2.5 pr-3 text-[#34423A]">
                    {ing.required_quantity} {ing.unit}
                  </td>
                  <td className="py-2.5 pr-3 text-[#5E6B63]">
                    {ing.already_available
                      ? ing.available_quantity !== null
                        ? `${ing.available_quantity} ${ing.unit}`
                        : 'Yes'
                      : '0'}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-forest">
                    {ing.quantity_needed} {ing.unit}
                  </td>
                  <td className="py-2.5 pr-3 text-[#34423A]">~₹{ing.estimated_price}</td>
                  <td className="py-2.5">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        ing.must_purchase
                          ? 'bg-coral-soft text-[#9B3B24]'
                          : 'bg-fresh-soft text-forest'
                      }`}
                    >
                      {ing.must_purchase ? 'Buy' : 'Available'}
                    </span>
                    {ing.optional_substitution && (
                      <p className="mt-1 text-[11px] text-[#6B7770]">
                        Alt: {ing.optional_substitution}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Missing-only Shopping List */}
      <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
            <ShoppingBasket className="h-4 w-4 text-coral" />
            <span>Shopping List (Missing Quantities Only)</span>
          </h4>
          <span className="text-xs font-semibold text-[#5E6B63]">
            {shoppingList.length} item{shoppingList.length === 1 ? '' : 's'}
          </span>
        </div>

        {shoppingList.length === 0 ? (
          <p className="mt-3 rounded-xl bg-fresh-soft px-4 py-3 text-xs font-medium text-forest">
            All required ingredients are already available in your pantry!
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {shoppingList.map((item) => (
              <div
                key={item.ingredient}
                className="flex items-center justify-between gap-3 rounded-xl border border-border-warm bg-cream px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-forest">{item.ingredient}</p>
                  <p className="mt-0.5 text-[11px] text-[#5E6B63]">
                    {item.purchase_quantity} {item.unit} ·{' '}
                    <span className="capitalize">{item.category}</span> ·{' '}
                    <span className="capitalize font-medium text-coral">
                      {item.priority}
                    </span>
                  </p>
                </div>
                <span className="font-bold text-forest">~₹{item.estimated_cost}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cooking Strategy & Steps */}
      <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
        <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
          <Flame className="h-4 w-4 text-coral" />
          <span>Cooking Strategy &amp; Steps</span>
        </h4>
        <p className="mt-2 text-sm text-[#34423A]">{strategy.summary}</p>

        {strategy.prep_order.length > 0 && (
          <div className="mt-3 rounded-xl bg-cream px-4 py-3 text-xs">
            <span className="font-bold text-forest">Prep Order: </span>
            <span className="text-[#4F5D55]">{strategy.prep_order.join(' → ')}</span>
          </div>
        )}

        <ol className="mt-4 space-y-3">
          {strategy.cooking_steps.map((step) => (
            <li
              key={step.step_number}
              className="rounded-xl border border-border-warm bg-cream p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-forest">
                  Step {step.step_number}: {step.title}
                </span>
                <div className="flex items-center gap-2 text-[11px] text-[#5E6B63]">
                  {step.equipment && (
                    <span className="rounded bg-cream-card px-2 py-0.5 border border-border-warm">
                      {step.equipment}
                    </span>
                  )}
                  <span className="font-semibold text-coral">
                    {step.estimated_minutes} min
                  </span>
                </div>
              </div>
              <p className="mt-1.5 leading-relaxed text-[#34423A]">{step.instruction}</p>
              {step.parallel_tip && (
                <p className="mt-1.5 text-[11px] font-medium text-fresh">
                  Parallel tip: {step.parallel_tip}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      {/* AI Recommendations & Alternatives */}
      <section className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6">
        <h4 className="flex items-center gap-2 font-display text-lg font-bold text-forest">
          <Lightbulb className="h-4 w-4 text-[#D97706]" />
          <span>AI Recommendations &amp; Alternatives</span>
        </h4>

        {recommendations.alternative_dishes.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {recommendations.alternative_dishes.map((alt) => (
              <div
                key={alt.dish_name}
                className="rounded-xl border border-border-warm bg-cream p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-forest">{alt.dish_name}</span>
                  <span className="font-semibold text-coral">
                    ~₹{alt.estimated_cost} (₹{alt.estimated_cost_per_person}/hd)
                  </span>
                </div>
                <p className="mt-1 text-[#4F5D55]">{alt.reason}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
          {[
            { title: 'Lower-Cost Alternatives', items: recommendations.lower_cost_alternatives },
            { title: 'Budget-Saving Tips', items: recommendations.budget_saving_recommendations },
            { title: 'Quantity & Pantry Tips', items: [...recommendations.quantity_adjustments, ...recommendations.pantry_utilization_tips] },
            { title: 'Prep Shortcuts & Waste Reduction', items: [...recommendations.prep_shortcuts, ...recommendations.waste_reduction_ideas] },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <div key={group.title} className="rounded-xl bg-cream p-3.5">
                <p className="font-bold text-forest">{group.title}</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#4F5D55]">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
