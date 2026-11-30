import {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { quickPlanFromNote } from '../services/api';
import {
  AIProviderStatus,
  ConnectionStatus,
  MealPlanAPIResponse,
} from '../types/meal';

type VoiceFlowState =
  | 'idle'
  | 'listening'
  | 'typing'
  | 'captured'
  | 'understanding'
  | 'planning'
  | 'error';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface VoiceGreetingHeroProps {
  connectionStatus: ConnectionStatus;
  aiStatus: AIProviderStatus | null;
  onPlanCompleted: (result: MealPlanAPIResponse, transitionBanner: string) => Promise<void>;
  onOpenManualForm: () => void;
}

const EXAMPLE_PROMPTS = [
  'Chicken biryani for 5 in hostel tonight, budget 700 rupees, we have rice, onions, and oil.',
  'Four students, budget 500 rupees, paneer fried rice, already have rice, onions, soy sauce and oil, vegetarian.',
  'Suggest a quick dinner for 4 under 450 rupees using rice, potatoes, eggs, and onions.',
];

function getBrowserSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function VoiceGreetingHero({
  connectionStatus,
  aiStatus,
  onPlanCompleted,
  onOpenManualForm,
}: VoiceGreetingHeroProps) {
  const [flowState, setFlowState] = useState<VoiceFlowState>('idle');
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [browserMicActive, setBrowserMicActive] = useState(false);

  const hiddenInputRef = useRef<HTMLTextAreaElement | null>(null);
  const typingInputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const autoStartTimerRef = useRef<number | null>(null);
  const capsLockSeenRef = useRef(false);
  const transcriptRef = useRef('');
  const cancelledRef = useRef(false);

  const aiUnavailable = aiStatus !== null && !aiStatus.configured;
  const backendOffline = connectionStatus === 'offline';
  const speechSupported = getBrowserSpeechCtor() !== null;

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  const clearTimers = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (autoStartTimerRef.current !== null) {
      window.clearTimeout(autoStartTimerRef.current);
      autoStartTimerRef.current = null;
    }
  }, []);

  const stopBrowserRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore cleanup error
      }
      recognitionRef.current = null;
    }
    setBrowserMicActive(false);
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      stopBrowserRecognition();
    };
  }, [clearTimers, stopBrowserRecognition]);

  const runAutomaticPlanning = useCallback(
    async (rawText: string) => {
      clearTimers();
      stopBrowserRecognition();
      cancelledRef.current = false;

      const cleaned = rawText.trim();
      if (cleaned.length < 4) {
        setErrorMessage("Didn't catch that. Let's try again.");
        setFlowState('error');
        return;
      }

      if (backendOffline) {
        setErrorMessage(
          'Online meal planning is temporarily unavailable because the backend API is offline.',
        );
        setFlowState('error');
        return;
      }

      if (aiUnavailable) {
        setErrorMessage(
          aiStatus?.message ||
            'AI meal planning is unavailable because GROQ_API_KEY is not configured on the backend.',
        );
        setFlowState('error');
        return;
      }

      setErrorMessage(null);
      setFlowState('understanding');

      // Brief tick so the Understanding stage renders cleanly before network call begins
      await new Promise((resolve) => window.setTimeout(resolve, 180));
      if (cancelledRef.current) return;

      setFlowState('planning');
      try {
        const result = await quickPlanFromNote({
          scenario: 'specific_dish',
          natural_language_prompt: cleaned,
        });
        if (cancelledRef.current) return;

        const dish = result.plan.meal_overview.dish_name;
        const count = result.session.people_count;
        const budget = result.session.budget;
        const banner = `Got it! Let's make ${dish} for ${count}${
          budget !== null ? ` within ₹${budget}` : ''
        }. 🍛`;

        setTranscript('');
        setFlowState('idle');
        await onPlanCompleted(result, banner);
      } catch (err) {
        if (cancelledRef.current) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to generate your meal plan right now. Please retry.',
        );
        setFlowState('error');
      }
    },
    [
      aiStatus?.message,
      aiUnavailable,
      backendOffline,
      clearTimers,
      onPlanCompleted,
      stopBrowserRecognition,
    ],
  );

  const finalizeDictation = useCallback(
    (textOverride?: string) => {
      clearTimers();
      stopBrowserRecognition();
      const captured = (textOverride ?? transcriptRef.current).trim();
      if (captured.length < 4) {
        setErrorMessage("Didn't catch that. Let's try again.");
        setFlowState('error');
        return;
      }
      setTranscript(captured);
      setFlowState('captured');
    },
    [clearTimers, stopBrowserRecognition],
  );

  // Auto-start planning shortly after transcript capture unless user clicks Edit/Retry/Cancel
  useEffect(() => {
    if (flowState !== 'captured') return;
    autoStartTimerRef.current = window.setTimeout(() => {
      void runAutomaticPlanning(transcriptRef.current);
    }, 1300);

    return () => {
      if (autoStartTimerRef.current !== null) {
        window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = null;
      }
    };
  }, [flowState, runAutomaticPlanning]);

  const activateVoiceMode = () => {
    clearTimers();
    stopBrowserRecognition();
    cancelledRef.current = false;
    capsLockSeenRef.current = false;
    setErrorMessage(null);
    setTranscript('');
    setFlowState('listening');

    window.requestAnimationFrame(() => {
      hiddenInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    clearTimers();
    stopBrowserRecognition();
    capsLockSeenRef.current = false;
    setTranscript('');
    setErrorMessage(null);
    setFlowState('idle');
  };

  const scheduleSettleCheck = (nextValue: string) => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    if (nextValue.trim().length >= 10) {
      settleTimerRef.current = window.setTimeout(() => {
        finalizeDictation(nextValue);
      }, 1400);
    }
  };

  const handleHiddenInputChange = (value: string) => {
    setTranscript(value);
    transcriptRef.current = value;
    scheduleSettleCheck(value);
  };

  const handleHiddenInputPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (pasted && pasted.trim().length >= 8) {
      window.setTimeout(() => {
        const current = hiddenInputRef.current?.value ?? pasted;
        scheduleSettleCheck(current);
      }, 80);
    }
  };

  const handleHiddenKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (flowState !== 'listening') return;

    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      finalizeDictation();
      return;
    }

    if (event.key === 'CapsLock') {
      const hasText = transcriptRef.current.trim().length >= 4;
      const capsNowOn = event.getModifierState?.('CapsLock');
      // If text has already arrived and user toggles Caps Lock to finish WhisperFlow dictation, submit
      if (hasText && (capsLockSeenRef.current || capsNowOn === false)) {
        window.setTimeout(() => {
          finalizeDictation();
        }, 120);
      } else {
        capsLockSeenRef.current = true;
      }
    }
  };

  const startBrowserSpeechFallback = () => {
    const Ctor = getBrowserSpeechCtor();
    if (!Ctor) return;

    clearTimers();
    stopBrowserRecognition();

    try {
      const recognition = new Ctor();
      recognition.lang = 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        setTranscript(combined.trim());
        transcriptRef.current = combined.trim();
      };

      recognition.onerror = () => {
        setBrowserMicActive(false);
        setErrorMessage(
          'Browser voice recognition could not capture audio. Try WhisperFlow (Caps Lock) or type your meal.',
        );
        setFlowState('error');
      };

      recognition.onend = () => {
        setBrowserMicActive(false);
        if (flowState === 'listening' && transcriptRef.current.trim().length >= 4) {
          finalizeDictation(transcriptRef.current);
        }
      };

      recognitionRef.current = recognition;
      setBrowserMicActive(true);
      recognition.start();
    } catch {
      setBrowserMicActive(false);
    }
  };

  const handleTypedSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runAutomaticPlanning(transcript);
  };

  const openTypingFallback = (prefill?: string) => {
    clearTimers();
    stopBrowserRecognition();
    setErrorMessage(null);
    if (prefill !== undefined) {
      setTranscript(prefill);
    }
    setFlowState('typing');
    window.requestAnimationFrame(() => {
      typingInputRef.current?.focus();
    });
  };

  return (
    <section
      aria-label="Voice-first meal planning assistant"
      className="relative overflow-hidden rounded-3xl border border-border-warm bg-cream-card px-6 py-8 shadow-sm sm:px-10 sm:py-10"
    >
      {/* Subtle warm ambient corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-coral-soft/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-fresh-soft/70 blur-3xl"
      />

      {/* Visually hidden, keyboard-focusable & accessible input for WhisperFlow dictation */}
      {flowState === 'listening' && (
        <textarea
          ref={hiddenInputRef}
          value={transcript}
          onChange={(e) => handleHiddenInputChange(e.target.value)}
          onPaste={handleHiddenInputPaste}
          onKeyDown={handleHiddenKeyDown}
          aria-label="WhisperFlow voice dictation input"
          tabIndex={0}
          className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
        />
      )}

      <div className="relative mx-auto max-w-2xl text-center">
        {/* Tagline pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-[#B7E4C7] bg-fresh-soft px-3.5 py-1 text-xs font-semibold text-forest">
          <Sparkles className="h-3.5 w-3.5 text-coral" />
          <span>Plan together. Shop smarter. Cook happier.</span>
        </div>

        {/* IDLE GREETING SCREEN */}
        {flowState === 'idle' && (
          <div className="mt-5 space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-semibold tracking-wide text-coral sm:text-base">
                Hey, hungry minds! 👋
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-forest sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
                What are we cooking together today?
              </h1>
              <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#4F5D55] sm:text-base">
                Just tell me what you&apos;re craving, who&apos;s eating, and your budget.
                I&apos;ll take care of the planning.
              </p>
            </div>

            {aiUnavailable && (
              <div className="mx-auto max-w-lg rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/80 px-4 py-2.5 text-xs font-medium text-[#78350F]">
                AI planning is currently offline ({aiStatus?.message}). You can still create and
                manage sessions manually below.
              </div>
            )}

            {/* Central Floating Voice Orb */}
            <div className="flex flex-col items-center justify-center py-2">
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="animate-orb-ring absolute h-28 w-28 rounded-full bg-coral/25 sm:h-32 sm:w-32"
                />
                <span
                  aria-hidden="true"
                  className="absolute h-28 w-28 rounded-full bg-fresh-soft/80 blur-md sm:h-32 sm:w-32"
                />
                <button
                  type="button"
                  onClick={activateVoiceMode}
                  aria-label="Activate voice meal planning"
                  className="animate-orb-float group relative flex h-24 w-24 items-center justify-center rounded-full bg-forest text-white shadow-lg ring-4 ring-white/80 transition hover:scale-105 hover:bg-forest-deep focus:outline-none focus:ring-coral/40 sm:h-28 sm:w-28"
                >
                  <Mic className="h-9 w-9 text-[#FAF7F2] transition group-hover:scale-110 sm:h-10 sm:w-10" />
                </button>
              </div>

              <p className="mt-4 text-xs font-semibold text-forest">
                Tap the mic, activate WhisperFlow with Caps Lock, and speak
              </p>
            </div>

            {/* Discreet secondary actions */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs">
              <button
                type="button"
                onClick={() => openTypingFallback('')}
                className="inline-flex items-center gap-1.5 font-semibold text-[#4F5D55] underline decoration-border-warm underline-offset-4 transition hover:text-forest"
              >
                <Keyboard className="h-3.5 w-3.5 text-coral" />
                <span>Prefer typing? Describe your meal.</span>
              </button>
              <span className="text-[#C7BEB0]">•</span>
              <button
                type="button"
                onClick={onOpenManualForm}
                className="inline-flex items-center gap-1 font-medium text-[#5E6B63] transition hover:text-forest"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create session manually</span>
              </button>
            </div>
          </div>
        )}

        {/* LISTENING / WHISPERFLOW DICTATION STATE */}
        {flowState === 'listening' && (
          <div
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button') === null) {
                hiddenInputRef.current?.focus({ preventScroll: true });
              }
            }}
            className="mt-5 space-y-5"
          >
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-coral">
                {browserMicActive ? 'Browser Mic Listening' : 'Voice Input Ready'}
              </p>
              <h2 className="font-display text-2xl font-bold text-forest sm:text-3xl">
                Speak naturally. Tell me what you&apos;d like to cook.
              </h2>
              <p className="text-xs text-[#5E6B63] sm:text-sm">
                Click the mic, activate WhisperFlow with <kbd className="rounded border border-border-warm bg-cream px-1.5 py-0.5 font-mono text-[11px] font-semibold text-forest">Caps Lock</kbd>, and speak.
              </p>
            </div>

            {/* Active Listening Orb + Waveform */}
            <div className="flex flex-col items-center justify-center py-2">
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="animate-orb-ring absolute h-28 w-28 rounded-full bg-coral/35"
                />
                <button
                  type="button"
                  onClick={() => finalizeDictation()}
                  aria-label="Finish speaking and generate meal plan"
                  className="relative flex h-24 w-24 items-center justify-center rounded-full bg-coral text-white shadow-lg ring-4 ring-coral-soft transition hover:scale-105 focus:outline-none"
                >
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {[0, 150, 300, 150, 0].map((delay, idx) => (
                      <span
                        key={idx}
                        className="animate-wave-bar h-7 w-1.5 rounded-full bg-white"
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </div>
                </button>
              </div>

              {transcript.trim() ? (
                <div className="mt-4 max-w-lg rounded-2xl border border-[#B7E4C7] bg-fresh-soft/70 px-4 py-2.5 text-xs text-forest">
                  <span className="font-bold">Captured: </span>
                  <span>&ldquo;{transcript}&rdquo;</span>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#6B7770]">
                  Waiting for WhisperFlow dictation into focused input…
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => finalizeDictation()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-forest px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-deep"
              >
                <CheckCircle2 className="h-4 w-4 text-[#95D5B2]" />
                <span>Done Speaking</span>
              </button>

              {speechSupported && !browserMicActive && (
                <button
                  type="button"
                  onClick={startBrowserSpeechFallback}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#B7E4C7] bg-fresh-soft px-4 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#D2EEDB]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-fresh" />
                  <span>Use Browser Mic</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openTypingFallback(transcript)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-border-warm bg-cream px-4 py-2.5 text-xs font-semibold text-[#34423A] transition hover:bg-cream-muted"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Type Instead</span>
              </button>

              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#6B7770] transition hover:bg-cream-muted hover:text-[#1A241E]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}

        {/* MANUAL TYPED FALLBACK */}
        {flowState === 'typing' && (
          <form onSubmit={handleTypedSubmit} className="mt-5 space-y-4 text-left">
            <div className="text-center">
              <h2 className="font-display text-2xl font-bold text-forest sm:text-3xl">
                Describe your meal in one sentence
              </h2>
              <p className="mt-1 text-xs text-[#5E6B63]">
                Uses the exact same automatic AI extraction and planning pipeline as voice.
              </p>
            </div>

            <textarea
              ref={typingInputRef}
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void runAutomaticPlanning(transcript);
                }
              }}
              placeholder="e.g., We're five people in our hostel tonight, want chicken biryani, budget 700 rupees, already have rice, onions, oil, and spices. Not too spicy."
              className="w-full rounded-2xl border border-border-warm bg-cream px-4 py-3 text-sm text-[#1A241E] placeholder:text-[#8E9A92] focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
            />

            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((example, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTranscript(example)}
                  className="rounded-full border border-border-warm bg-cream px-3 py-1 text-[11px] font-medium text-[#4F5D55] transition hover:border-forest/40 hover:text-forest"
                >
                  Try example {idx + 1}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={activateVoiceMode}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-fresh hover:text-forest"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>Use voice instead</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="text-xs font-semibold text-[#6B7770] hover:text-[#1A241E]"
                >
                  Cancel
                </button>
              </div>

              <button
                type="submit"
                disabled={!transcript.trim()}
                className="inline-flex items-center gap-2 rounded-2xl bg-forest px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-deep disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>Plan This Meal</span>
                <ArrowRight className="h-4 w-4 text-[#95D5B2]" />
              </button>
            </div>
          </form>
        )}

        {/* COMPACT TRANSCRIPT REVIEW BEFORE AUTO-PLANNING */}
        {flowState === 'captured' && (
          <div className="mt-5 space-y-4">
            <div className="mx-auto max-w-xl rounded-2xl border border-[#B7E4C7] bg-fresh-soft/60 p-4 text-left">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-forest">
                <span>Transcript Captured</span>
                <span className="text-[11px] font-medium text-fresh">
                  Starting AI planning automatically…
                </span>
              </div>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#1A241E]">
                &ldquo;{transcript}&rdquo;
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void runAutomaticPlanning(transcript)}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-forest px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-forest-deep"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#95D5B2]" />
                <span>Plan Now</span>
              </button>
              <button
                type="button"
                onClick={() => openTypingFallback(transcript)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-border-warm bg-cream px-4 py-2.5 text-xs font-semibold text-forest transition hover:bg-cream-muted"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={activateVoiceMode}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-border-warm bg-cream px-4 py-2.5 text-xs font-semibold text-[#4F5D55] transition hover:bg-cream-muted"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry Voice</span>
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#6B7770] hover:bg-cream-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* HONEST UNDERSTANDING & PLANNING PROGRESS */}
        {(flowState === 'understanding' || flowState === 'planning') && (
          <div className="mt-5 space-y-5">
            <div className="space-y-1.5">
              <Loader2 className="mx-auto h-9 w-9 animate-spin text-forest" />
              <h2 className="font-display text-2xl font-bold text-forest">
                {flowState === 'understanding'
                  ? 'Understanding your meal request…'
                  : 'Planning your meal, budget & shopping list…'}
              </h2>
              <p className="mx-auto max-w-lg text-xs text-[#5E6B63]">
                &ldquo;{transcript}&rdquo;
              </p>
            </div>

            <div className="mx-auto max-w-md space-y-2 rounded-2xl border border-border-warm bg-cream p-4 text-left text-xs">
              <div className="flex items-center gap-2 font-semibold text-fresh">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Transcript captured</span>
              </div>
              <div
                className={`flex items-center gap-2 font-semibold ${
                  flowState === 'planning' ? 'text-fresh' : 'text-forest'
                }`}
              >
                {flowState === 'planning' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                )}
                <span>Preparing meal request</span>
              </div>
              <div className="flex items-center gap-2 font-semibold text-forest">
                {flowState === 'planning' ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-coral" />
                ) : (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-border-warm" />
                )}
                <span>
                  Extracting servings &amp; budget, checking recipe references &amp; building
                  shopping list with Groq AI…
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCancel}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-[#6B7770] hover:bg-cream-muted"
            >
              Cancel
            </button>
          </div>
        )}

        {/* GRACEFUL ERROR STATE */}
        {flowState === 'error' && (
          <div className="mt-5 space-y-4">
            <div className="mx-auto flex max-w-lg items-start gap-3 rounded-2xl border border-[#F5C2B3] bg-coral-soft p-4 text-left text-xs text-[#7C2D12]">
              <MicOff className="mt-0.5 h-5 w-5 shrink-0 text-coral" />
              <div>
                <p className="font-bold">Could not complete voice planning</p>
                <p className="mt-1 leading-relaxed">{errorMessage}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {transcript.trim().length >= 4 && !aiUnavailable && !backendOffline && (
                <button
                  type="button"
                  onClick={() => void runAutomaticPlanning(transcript)}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-forest px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-forest-deep"
                >
                  <AlertCircle className="h-3.5 w-3.5 text-[#95D5B2]" />
                  <span>Retry Planning</span>
                </button>
              )}
              <button
                type="button"
                onClick={activateVoiceMode}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#B7E4C7] bg-fresh-soft px-4 py-2.5 text-xs font-semibold text-forest transition hover:bg-[#D2EEDB]"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Try Voice Again</span>
              </button>
              <button
                type="button"
                onClick={() => openTypingFallback(transcript)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-border-warm bg-cream px-4 py-2.5 text-xs font-semibold text-forest transition hover:bg-cream-muted"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Type Instead</span>
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-[#6B7770] hover:bg-cream-muted"
              >
                Back to Greeting
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
