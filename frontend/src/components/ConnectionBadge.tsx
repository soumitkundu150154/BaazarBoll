import { RefreshCw, Wifi, WifiOff, Loader2 } from 'lucide-react';
import { BackendHealth, ConnectionStatus } from '../types/meal';
import { getHealthEndpointDisplay } from '../services/api';

interface ConnectionBadgeProps {
  status: ConnectionStatus;
  health: BackendHealth | null;
  errorMessage: string | null;
  lastChecked: Date | null;
  onRefresh: () => void;
}

export function ConnectionBadge({
  status,
  health,
  errorMessage,
  lastChecked,
  onRefresh,
}: ConnectionBadgeProps) {
  const statusConfig = {
    connected: {
      label: 'Connected',
      dotClass: 'bg-fresh',
      pillClass: 'border-[#B7E4C7] bg-fresh-soft text-forest',
      Icon: Wifi,
    },
    connecting: {
      label: 'Connecting',
      dotClass: 'bg-amber-warm animate-pulse',
      pillClass: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
      Icon: Loader2,
    },
    offline: {
      label: 'Offline',
      dotClass: 'bg-coral',
      pillClass: 'border-[#F5C2B3] bg-coral-soft text-[#9B3B24]',
      Icon: WifiOff,
    },
  }[status];

  const { Icon } = statusConfig;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${statusConfig.pillClass}`}
        title={
          status === 'connected' && health
            ? `${health.app} API v${health.version} (${getHealthEndpointDisplay()})`
            : errorMessage || `Checking ${getHealthEndpointDisplay()}`
        }
      >
        <span className={`h-2 w-2 rounded-full ${statusConfig.dotClass}`} />
        <Icon
          className={`h-3.5 w-3.5 ${status === 'connecting' ? 'animate-spin' : ''}`}
        />
        <span>API: {statusConfig.label}</span>
        {status === 'connected' && health && (
          <span className="hidden border-l border-[#95D5B2] pl-2 font-medium text-fresh sm:inline">
            v{health.version}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={status === 'connecting'}
        aria-label="Check backend connection"
        className="inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-cream-card px-3 py-1.5 text-xs font-medium text-[#3D4A42] transition hover:border-forest/30 hover:bg-cream-muted disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${status === 'connecting' ? 'animate-spin' : ''}`}
        />
        <span className="hidden sm:inline">
          {lastChecked ? 'Recheck' : 'Check'}
        </span>
      </button>
    </div>
  );
}
