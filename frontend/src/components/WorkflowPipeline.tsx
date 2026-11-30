import {
  ClipboardList,
  ShoppingBag,
  IndianRupee,
  Flame,
  PieChart,
  ChevronRight,
} from 'lucide-react';
import { WORKFLOW_STAGES } from '../constants/workflow';
import { MealSession, SessionStatus, WorkflowStageId } from '../types/meal';

interface WorkflowPipelineProps {
  activeSession: MealSession | null;
  selectedStage: WorkflowStageId;
  onSelectStage: (stage: WorkflowStageId) => void;
  onUpdateActiveStatus?: (sessionId: string, status: SessionStatus) => Promise<void>;
}

const STAGE_ICONS: Record<WorkflowStageId, typeof ClipboardList> = {
  PLAN: ClipboardList,
  SHOP: ShoppingBag,
  TRACK: IndianRupee,
  COOK: Flame,
  SUMMARY: PieChart,
};

const STATUS_TO_STAGE: Record<SessionStatus, WorkflowStageId> = {
  planning: 'PLAN',
  shopping: 'SHOP',
  cooking: 'COOK',
  completed: 'SUMMARY',
};

export function WorkflowPipeline({
  activeSession,
  selectedStage,
  onSelectStage,
  onUpdateActiveStatus,
}: WorkflowPipelineProps) {
  const activeMealStage: WorkflowStageId = activeSession
    ? STATUS_TO_STAGE[activeSession.status]
    : 'PLAN';

  const currentStageIndex = WORKFLOW_STAGES.findIndex((s) => s.id === activeMealStage);
  const selectedInfo =
    WORKFLOW_STAGES.find((s) => s.id === selectedStage) ?? WORKFLOW_STAGES[0];

  return (
    <section
      aria-label="Meal workflow stages"
      className="rounded-2xl border border-border-warm bg-cream-card p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-forest sm:text-xl">
            Meal Workflow
          </h2>
          <p className="text-xs text-[#5E6B63] sm:text-sm">
            {activeSession
              ? `Tracking "${activeSession.title}" across BazaarBol's five kitchen stages.`
              : 'Click any stage to see how BazaarBol guides a shared meal from plan to split.'}
          </p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-coral-soft px-3 py-1 text-xs font-semibold text-coral">
          {activeSession
            ? `Active Stage: ${activeMealStage} (${activeSession.status})`
            : 'Ready to Plan'}
        </span>
      </div>

      {/* Horizontal stepper on desktop/tablet, stacked grid on mobile */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-5 sm:gap-2">
        {WORKFLOW_STAGES.map((stage, index) => {
          const Icon = STAGE_ICONS[stage.id];
          const isSelected = selectedStage === stage.id;
          const isCurrentActive = activeSession !== null && activeMealStage === stage.id;
          const isCompleted = activeSession !== null && index < currentStageIndex;

          return (
            <div key={stage.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectStage(stage.id)}
                className={`group relative flex w-full flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  isSelected
                    ? 'border-forest bg-forest text-white shadow-sm'
                    : isCurrentActive
                      ? 'border-coral/50 bg-coral-soft/50 text-forest hover:border-coral'
                      : isCompleted
                        ? 'border-[#B7E4C7] bg-fresh-soft/60 text-forest hover:border-fresh'
                        : 'border-border-warm bg-cream text-[#34423A] hover:border-forest/30 hover:bg-cream-muted/60'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      isSelected
                        ? 'bg-white/15 text-[#95D5B2]'
                        : isCurrentActive
                          ? 'bg-coral text-white'
                          : isCompleted
                            ? 'bg-fresh text-white'
                            : 'bg-cream-card text-forest'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isSelected
                        ? 'text-[#B7E4C7]'
                        : isCurrentActive
                          ? 'text-coral'
                          : 'text-[#7A867E]'
                    }`}
                  >
                    {stage.id}
                  </span>
                </div>
                <span className="mt-2.5 text-sm font-semibold">{stage.label}</span>
                <span
                  className={`mt-0.5 line-clamp-1 text-[11px] ${
                    isSelected ? 'text-white/80' : 'text-[#5E6B63]'
                  }`}
                >
                  {stage.shortTitle}
                </span>
              </button>

              {index < WORKFLOW_STAGES.length - 1 && (
                <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#9CA69F] sm:block" />
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Stage Interactive Context */}
      <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-border-warm bg-cream px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-forest">
              {selectedInfo.id} · {selectedInfo.shortTitle}
            </span>
            <span className="rounded-md bg-cream-muted px-2 py-0.5 text-[10px] font-semibold text-[#5E6B63]">
              {selectedInfo.milestone}
            </span>
          </div>
          <p className="text-sm text-[#34423A]">{selectedInfo.description}</p>
        </div>

        {activeSession &&
          selectedInfo.mappedStatus &&
          selectedInfo.mappedStatus !== activeSession.status &&
          onUpdateActiveStatus && (
            <button
              type="button"
              onClick={() =>
                void onUpdateActiveStatus(activeSession.id, selectedInfo.mappedStatus!)
              }
              className="w-fit shrink-0 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-deep"
            >
              Move &ldquo;{activeSession.title}&rdquo; to {selectedInfo.label}
            </button>
          )}
      </div>
    </section>
  );
}
