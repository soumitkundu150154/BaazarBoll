import { SessionStatus, WorkflowStageInfo } from '../types/meal';

export const WORKFLOW_STAGES: WorkflowStageInfo[] = [
  {
    id: 'PLAN',
    label: 'Plan',
    shortTitle: 'Dish, people & budget',
    description:
      'Set the dish, headcount, budget ceiling, and pantry items already in your hostel or flat.',
    mappedStatus: 'planning',
    milestone: 'Milestone 2 (Live)',
  },
  {
    id: 'SHOP',
    label: 'Shop',
    shortTitle: 'Market checklist',
    description:
      'Track ingredients to pick up from the local market or kirana store.',
    mappedStatus: 'shopping',
    milestone: 'Milestone 3',
  },
  {
    id: 'TRACK',
    label: 'Track',
    shortTitle: 'Grocery spend',
    description:
      'Record market receipts and cash payouts to stay under the meal budget.',
    milestone: 'Milestone 3',
  },
  {
    id: 'COOK',
    label: 'Cook',
    shortTitle: 'Step-by-step assistant',
    description:
      'Follow scaled prep and cooking guidance with active kitchen timers.',
    mappedStatus: 'cooking',
    milestone: 'Milestone 4',
  },
  {
    id: 'SUMMARY',
    label: 'Summary',
    shortTitle: 'Final cost & split',
    description:
      'Review final meal spend and calculate exact per-person shares.',
    mappedStatus: 'completed',
    milestone: 'Milestone 4',
  },
];

export const SESSION_STATUS_OPTIONS: Array<{
  value: SessionStatus;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'planning',
    label: 'Planning',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  {
    value: 'shopping',
    label: 'Shopping',
    badgeClass: 'bg-coral-soft text-[#9B3B24] border-[#F5C2B3]',
  },
  {
    value: 'cooking',
    label: 'Cooking',
    badgeClass: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
  },
  {
    value: 'completed',
    label: 'Completed',
    badgeClass: 'bg-fresh-soft text-forest border-[#B7E4C7]',
  },
];

export const MEAL_TYPE_OPTIONS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'brunch', label: 'Brunch' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'snack', label: 'Snack / Chai' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'other', label: 'Other' },
];

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Vegetables',
  'Meat',
  'Dairy',
  'Spices',
  'Cooking supplies',
  'Other',
];

export const SHOPPING_CATEGORIES = [
  'vegetables',
  'grains',
  'meat',
  'dairy',
  'spices',
  'oils',
  'pulses',
  'Groceries',
  'Other',
];
