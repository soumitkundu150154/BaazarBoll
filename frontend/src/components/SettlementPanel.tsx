import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addParticipant,
  autoSetupParticipants,
  deleteParticipant,
  getParticipants,
  getSettlement,
  updateParticipant,
} from '../services/api';
import { SessionParticipant, SettlementResponse } from '../types/meal';

interface SettlementPanelProps {
  sessionId: string;
  peopleCount: number;
  onDataChanged?: () => Promise<void> | void;
}

export function SettlementPanel({
  sessionId,
  peopleCount,
  onDataChanged,
}: SettlementPanelProps) {
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [settlement, setSettlement] = useState<SettlementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [partRes, setRes] = await Promise.all([
        getParticipants(sessionId),
        getSettlement(sessionId),
      ]);
      setParticipants(partRes.items);
      setSettlement(setRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settlement details.');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddParticipant = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Participant name cannot be empty.');
      return;
    }
    setBusy(true);
    try {
      await addParticipant(sessionId, trimmed);
      setNewName('');
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add participant.');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoSetup = async () => {
    setError(null);
    setBusy(true);
    try {
      await autoSetupParticipants(sessionId);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to auto-setup participants.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (participantId: string) => {
    setError(null);
    const trimmed = editName.trim();
    if (!trimmed) {
      setError('Participant name cannot be empty.');
      return;
    }
    setBusy(true);
    try {
      await updateParticipant(sessionId, participantId, trimmed);
      setEditingId(null);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename participant.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteParticipant = async (participantId: string) => {
    setError(null);
    setBusy(true);
    try {
      await deleteParticipant(sessionId, participantId);
      await loadAll();
      await onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove participant.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-xs text-[#5E6B63]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-forest" />
        Calculating balances &amp; settlement transfers...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#F5C2B3] bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-[#9B3B24]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
          <span>{error}</span>
        </div>
      )}

      {/* Participant Management */}
      <section className="rounded-2xl border border-border-warm bg-cream p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-forest">
            <Users className="h-4 w-4 text-fresh" />
            <span>Session Participants ({participants.length})</span>
          </div>

          {participants.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAutoSetup()}
              className="rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-deep"
            >
              Auto-Setup {peopleCount} Member{peopleCount === 1 ? '' : 's'}
            </button>
          )}
        </div>

        <form onSubmit={handleAddParticipant} className="flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Add participant name (e.g., Soumit, Aarav, Priya)"
            className="flex-1 rounded-xl border border-border-warm bg-cream-card px-3 py-2 text-xs focus:border-forest focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-xl bg-forest px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-deep disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5 text-[#95D5B2]" />
            <span>Add</span>
          </button>
        </form>

        {participants.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {participants.map((p) =>
              editingId === p.id ? (
                <div
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-forest bg-cream-card px-2.5 py-1 text-xs"
                >
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-28 bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveRename(p.id)}
                    className="font-semibold text-fresh"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="text-[#6B7770]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div
                  key={p.id}
                  className="inline-flex items-center gap-2 rounded-full border border-[#B7E4C7] bg-fresh-soft px-3 py-1 text-xs font-medium text-forest"
                >
                  <span>{p.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(p.id);
                      setEditName(p.name);
                    }}
                    aria-label={`Rename ${p.name}`}
                    className="text-fresh hover:text-forest"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteParticipant(p.id)}
                    aria-label={`Remove ${p.name}`}
                    className="text-[#9B3B24] hover:text-coral"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ),
            )}
          </div>
        )}
      </section>

      {/* Settlement Overview & Net Balances */}
      {settlement && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
              <span className="text-[#6B7770]">Total Expenses</span>
              <p className="mt-1 text-lg font-bold text-forest">
                ₹{settlement.total_expenses.toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
              <span className="text-[#6B7770]">Equal Fair Share</span>
              <p className="mt-1 text-lg font-bold text-coral">
                ₹{settlement.equal_share_per_person.toFixed(2)}
              </p>
            </div>
            <div className="col-span-2 rounded-2xl border border-border-warm bg-cream p-3.5 sm:col-span-1">
              <span className="text-[#6B7770]">Status</span>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-forest">
                <CheckCircle2 className="h-4 w-4 text-fresh" />
                {settlement.is_settled ? 'All Settled' : `${settlement.transfers.length} transfer(s)`}
              </p>
            </div>
          </div>

          {settlement.balances.length > 0 && (
            <section className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5E6B63]">
                Member Balances
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {settlement.balances.map((b) => {
                  const badgeStyle =
                    b.status === 'gets_back'
                      ? 'border-[#B7E4C7] bg-fresh-soft text-forest'
                      : b.status === 'owes'
                        ? 'border-[#F5C2B3] bg-coral-soft text-[#9B3B24]'
                        : 'border-border-warm bg-cream-muted text-[#4F5D55]';

                  return (
                    <div
                      key={b.participant_id}
                      className="flex items-center justify-between rounded-2xl border border-border-warm bg-cream p-3.5 text-xs"
                    >
                      <div>
                        <p className="text-sm font-bold text-forest">{b.name}</p>
                        <p className="mt-0.5 text-[#5E6B63]">
                          Paid ₹{b.total_paid.toFixed(2)} · Share ₹{b.fair_share.toFixed(2)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badgeStyle}`}
                      >
                        {b.status_label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Suggested Transfers */}
          <section className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E6B63]">
              Suggested Settlement Transfers
            </p>
            {settlement.transfers.length === 0 ? (
              <div className="rounded-2xl border border-border-warm bg-cream p-4 text-xs text-[#5E6B63]">
                {settlement.note}
              </div>
            ) : (
              <div className="space-y-2">
                {settlement.transfers.map((tr, idx) => (
                  <div
                    key={`${tr.from_participant_id}-${tr.to_participant_id}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#B7E4C7] bg-fresh-soft/60 px-4 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-forest">
                      <span className="text-[#9B3B24]">{tr.from_name}</span>
                      <ArrowRight className="h-4 w-4 text-fresh" />
                      <span>{tr.to_name}</span>
                    </div>
                    <span className="text-sm font-bold text-forest">
                      ₹{tr.amount.toFixed(2)}
                    </span>
                  </div>
                ))}
                <p className="text-[11px] text-[#6B7770]">{settlement.note}</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
