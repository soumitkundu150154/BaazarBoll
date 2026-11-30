import {
  LayoutDashboard,
  UtensilsCrossed,
  ShoppingBasket,
  Wallet,
  ChefHat,
  ReceiptText,
  X,
  Database,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ConnectionStatus, NavSectionId } from '../types/meal';

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  connectionStatus: ConnectionStatus;
  totalSessions: number;
}

const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  badge?: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Kitchen Overview', Icon: LayoutDashboard },
  { id: 'planner', label: 'AI Meal Planner', badge: 'Live', Icon: UtensilsCrossed },
  { id: 'shopping', label: 'Shopping List', badge: 'Live', Icon: ShoppingBasket },
  { id: 'expenses', label: 'Expense Tracker', badge: 'Live', Icon: Wallet },
  { id: 'summary', label: 'Split Bill', badge: 'Live', Icon: ReceiptText },
  { id: 'cook', label: 'Cook Assistant', badge: 'Next', Icon: ChefHat },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  connectionStatus,
  totalSessions,
}: SidebarProps) {
  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-border-warm bg-cream-card px-4 py-6">
      <div className="space-y-8">
        <div className="flex items-center justify-between px-2">
          <BrandMark />
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#5E6B63] hover:bg-cream-muted lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1.5">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#7A867E]">
            Kitchen Workspace
          </p>
          {NAV_ITEMS.map(({ id, label, badge, Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-forest text-white shadow-sm'
                    : 'text-[#34423A] hover:bg-cream-muted hover:text-forest'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? 'text-[#95D5B2]' : 'text-[#5E6B63]'
                    }`}
                  />
                  <span>{label}</span>
                </span>
                {badge && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      isActive
                        ? 'bg-white/15 text-white'
                        : badge === 'Live'
                          ? 'bg-fresh-soft text-fresh'
                          : 'bg-cream-muted text-[#6B7770]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3">
        <div className="rounded-2xl border border-border-warm bg-cream p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-forest">
            <Database className="h-3.5 w-3.5 text-fresh" />
            <span>SQLite Session Store</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5E6B63]">
            {connectionStatus === 'connected'
              ? `${totalSessions} saved ${totalSessions === 1 ? 'session' : 'sessions'} persisted in SQLite.`
              : connectionStatus === 'connecting'
                ? 'Connecting to BazaarBol API...'
                : 'Backend offline — start FastAPI to load saved sessions.'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-72 shrink-0 lg:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1A241E]/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
