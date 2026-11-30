export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

export interface BackendHealth {
  status: string;
  app: string;
  version: string;
}

export type SessionStatus = 'planning' | 'shopping' | 'cooking' | 'completed';

export type WorkflowStageId = 'PLAN' | 'SHOP' | 'TRACK' | 'COOK' | 'SUMMARY';

export interface WorkflowStageInfo {
  id: WorkflowStageId;
  label: string;
  shortTitle: string;
  description: string;
  mappedStatus?: SessionStatus;
  milestone: string;
}

export type NavSectionId =
  | 'overview'
  | 'planner'
  | 'shopping'
  | 'expenses'
  | 'cook'
  | 'summary';

export interface AIProviderStatus {
  configured: boolean;
  provider: string;
  model: string;
  message: string;
}

export interface MealPlanRequestPayload {
  scenario: 'specific_dish' | 'recommend_dish';
  natural_language_prompt?: string | null;
  dish_name?: string | null;
  selected_recommendation?: string | null;
  meal_type?: string | null;
  people_count?: number | null;
  budget?: number | null;
  available_ingredients?: string[] | null;
  dietary_preferences?: string[];
  dietary_restrictions?: string[];
  allergies?: string[];
  cooking_equipment?: string[];
  max_cooking_time_minutes?: number | null;
  cuisine_preference?: string | null;
  additional_instructions?: string | null;
}

export interface DishClassification {
  dish_name: string;
  normalized_dish_name: string;
  meal_category: string;
  cuisine: string;
  dietary_classification: 'vegetarian' | 'non-vegetarian' | 'vegan' | 'eggetarian' | 'other';
  cooking_methods: string[];
  estimated_prep_time_minutes: number;
  estimated_cook_time_minutes: number;
  difficulty_level: 'easy' | 'medium' | 'hard';
  main_ingredients: string[];
  suitable_serving_size: number;
  dietary_characteristics: string[];
  budget_feasibility: 'feasible' | 'tight' | 'infeasible';
  budget_feasibility_reason: string;
}

export interface MealOverview {
  dish_name: string;
  description: string;
  cuisine: string;
  meal_category: string;
  servings: number;
  difficulty: 'easy' | 'medium' | 'hard';
  prep_time_minutes: number;
  cook_time_minutes: number;
  total_estimated_time_minutes: number;
}

export interface PlanIngredient {
  name: string;
  required_quantity: number;
  unit: string;
  estimated_price: number;
  already_available: boolean;
  available_quantity: number | null;
  quantity_needed: number;
  must_purchase: boolean;
  optional_substitution: string | null;
}

export interface BudgetAnalysis {
  user_budget: number | null;
  total_estimated_ingredient_cost: number;
  estimated_available_ingredients_value: number;
  estimated_purchase_cost: number;
  remaining_budget: number | null;
  estimated_cost_per_person: number;
  budget_feasible: boolean;
  budget_status: 'under_budget' | 'on_budget' | 'over_budget' | 'no_budget_set';
  budget_notes: string;
  price_estimate_disclaimer: string;
}

export interface AvailableIngredientsAnalysis {
  completely_available: string[];
  partially_available: string[];
  missing: string[];
  requiring_additional_purchase: string[];
  pantry_assumptions: string[];
}

export interface ShoppingListItem {
  ingredient: string;
  purchase_quantity: number;
  unit: string;
  estimated_cost: number;
  category: string;
  priority: 'essential' | 'recommended' | 'optional';
}

export interface CookingStep {
  step_number: number;
  title: string;
  instruction: string;
  estimated_minutes: number;
  equipment: string | null;
  parallel_tip: string | null;
}

export interface CookingStrategy {
  summary: string;
  prep_order: string[];
  cooking_steps: CookingStep[];
  equipment_tips: string[];
  time_saving_tips: string[];
  waste_reduction_tips: string[];
}

export interface DishAlternative {
  dish_name: string;
  cuisine: string | null;
  estimated_cost: number;
  estimated_cost_per_person: number;
  estimated_time_minutes: number | null;
  reason: string;
  uses_available_ingredients: string[];
}

export interface AIRecommendations {
  lower_cost_alternatives: string[];
  alternative_dishes: DishAlternative[];
  pantry_utilization_tips: string[];
  quantity_adjustments: string[];
  batch_cooking_suggestions: string[];
  prep_shortcuts: string[];
  waste_reduction_ideas: string[];
  budget_saving_recommendations: string[];
}

export interface OnlineReferenceItem {
  source: string;
  title: string;
  category: string | null;
  cuisine: string | null;
  url: string | null;
  reference_ingredients: string[];
  instruction_excerpt: string | null;
}

export interface OnlineResearchSummary {
  checked: boolean;
  sources_checked: string[];
  matched_references: OnlineReferenceItem[];
  summary: string;
}

export interface StructuredMealPlan {
  classification: DishClassification;
  meal_overview: MealOverview;
  ingredients: PlanIngredient[];
  budget_analysis: BudgetAnalysis;
  available_ingredients_analysis: AvailableIngredientsAnalysis;
  shopping_list: ShoppingListItem[];
  cooking_strategy: CookingStrategy;
  recommendations: AIRecommendations;
  online_research?: OnlineResearchSummary | null;
  warnings: string[];
  assumptions: string[];
}

export interface DishRecommendationResponse {
  recommendations: DishAlternative[];
  budget_notes: string;
  available_ingredients_considered: string[];
  assumptions: string[];
  warnings: string[];
  price_estimate_disclaimer: string;
  ai_metadata: Record<string, unknown>;
}

export interface MealPlanAPIResponse {
  session: MealSession;
  plan: StructuredMealPlan;
  ai_metadata: Record<string, unknown>;
}

export interface MealSession {
  id: string;
  title: string;
  dish_name: string | null;
  meal_type: string | null;
  people_count: number;
  budget: number | null;
  status: SessionStatus;
  available_ingredients: string[];
  recipe: Record<string, unknown> | unknown[] | null;
  shopping_list: Record<string, unknown>[];
  expenses: Record<string, unknown>[];
  classification: DishClassification | null;
  ai_plan: StructuredMealPlan | null;
  ai_metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface SessionCreatePayload {
  title: string;
  dish_name?: string | null;
  meal_type?: string | null;
  people_count: number;
  budget?: number | null;
  available_ingredients: string[];
}

export interface SessionUpdatePayload {
  title?: string;
  dish_name?: string | null;
  meal_type?: string | null;
  people_count?: number;
  budget?: number | null;
  available_ingredients?: string[];
}

export interface SessionListResponse {
  items: MealSession[];
  total: number;
  limit: number;
  offset: number;
}

export interface SessionResumeResponse {
  resumed: boolean;
  message: string;
  session: MealSession;
}

export interface SessionDeleteResponse {
  deleted: boolean;
  id: string;
  message: string;
}

export interface SessionStats {
  total_sessions: number;
  active_sessions: number;
  completed_sessions: number;
  total_budget: number;
  status_breakdown: Record<SessionStatus, number>;
}

// --- Milestone 4: Interactive Shopping, Participants, Expenses & Settlement ---

export type ShoppingFilter = 'all' | 'pending' | 'purchased';

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  estimated_cost: number;
  category: string;
  priority: string;
  is_purchased: boolean;
  purchased_quantity: number | null;
  actual_cost: number | null;
  notes: string | null;
  ingredient?: string | null;
  purchase_quantity?: number | null;
  optional_substitution?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShoppingItemCreatePayload {
  name: string;
  quantity: number;
  unit: string;
  estimated_cost?: number;
  category: string;
  priority?: 'essential' | 'recommended' | 'optional';
  notes?: string | null;
}

export interface ShoppingItemUpdatePayload {
  name?: string;
  quantity?: number;
  unit?: string;
  estimated_cost?: number;
  category?: string;
  priority?: 'essential' | 'recommended' | 'optional';
  is_purchased?: boolean;
  purchased_quantity?: number | null;
  actual_cost?: number | null;
  notes?: string | null;
}

export interface ShoppingProgressSummary {
  total_items: number;
  purchased_items: number;
  pending_items: number;
  progress_percent: number;
  estimated_total_cost: number;
  actual_purchased_cost: number;
  remaining_estimated_cost: number;
}

export interface ShoppingListResponse {
  session_id: string;
  items: ShoppingItem[];
  summary: ShoppingProgressSummary;
}

export interface ShoppingItemDeleteResponse {
  deleted: boolean;
  id: string;
  message: string;
}

export interface SessionParticipant {
  id: string;
  session_id: string;
  name: string;
  created_at: string;
}

export interface ParticipantListResponse {
  session_id: string;
  items: SessionParticipant[];
  total: number;
}

export interface ParticipantDeleteResponse {
  deleted: boolean;
  id: string;
  message: string;
}

export interface ExpenseRecord {
  id: string;
  session_id: string;
  payer_participant_id: string;
  payer_name: string;
  amount: number;
  category: string;
  description: string;
  shopping_item_id: string | null;
  shopping_item_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCreatePayload {
  payer_participant_id: string;
  amount: number;
  category: string;
  description: string;
  shopping_item_id?: string | null;
}

export interface ExpenseUpdatePayload {
  payer_participant_id?: string;
  amount?: number;
  category?: string;
  description?: string;
  shopping_item_id?: string | null;
}

export interface ExpenseListResponse {
  session_id: string;
  items: ExpenseRecord[];
  total_count: number;
  total_amount: number;
}

export interface ExpenseDeleteResponse {
  deleted: boolean;
  id: string;
  message: string;
}

export interface CategorySpendItem {
  category: string;
  total: number;
  count: number;
}

export interface ParticipantSpendItem {
  participant_id: string;
  name: string;
  total_paid: number;
  expense_count: number;
}

export interface ExpenseSummaryResponse {
  session_id: string;
  total_actual_spending: number;
  expense_count: number;
  by_category: CategorySpendItem[];
  by_participant: ParticipantSpendItem[];
  ai_estimated_cost: number | null;
  spending_vs_estimate_diff: number | null;
  session_budget: number | null;
  remaining_budget: number | null;
  is_over_budget: boolean;
}

export interface SettlementBalanceItem {
  participant_id: string;
  name: string;
  total_paid: number;
  fair_share: number;
  net_balance: number;
  status: 'gets_back' | 'owes' | 'settled';
  status_label: string;
}

export interface SettlementTransferItem {
  from_participant_id: string;
  from_name: string;
  to_participant_id: string;
  to_name: string;
  amount: number;
}

export interface SettlementResponse {
  session_id: string;
  participant_count: number;
  total_expenses: number;
  equal_share_per_person: number;
  balances: SettlementBalanceItem[];
  transfers: SettlementTransferItem[];
  is_settled: boolean;
  note: string;
}
