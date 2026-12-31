import React from 'react';
import {
  LayoutGrid,
  Inbox,
  ShoppingCart,
  Target,
  Handshake,
  Building2,
  Factory,
  Package,
  Tags,
  QrCode,
  Truck,
  ShieldAlert,
  Users,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { AuthUser, NavSection } from '../types';
import { useI18n } from '../i18n/I18nContext';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  apiOnline: boolean;
  inboxPendingCount?: number;
  overdueOppsCount?: number;
  lowLabelsCount?: number;
  alertsCount: number;
  openClaimsCount: number;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
  user: AuthUser;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  labelKey: string;
  group: 'commercial' | 'supply';
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', labelKey: 'nav.dashboard', group: 'commercial', icon: LayoutGrid },
  { id: 'inbox', labelKey: 'nav.inbox', group: 'commercial', icon: Inbox },
  { id: 'orders', labelKey: 'nav.orders', group: 'commercial', icon: ShoppingCart },
  { id: 'pipeline', labelKey: 'nav.pipeline', group: 'commercial', icon: Target },
  { id: 'agreements', labelKey: 'nav.agreements', group: 'commercial', icon: Handshake },
  { id: 'clients', labelKey: 'nav.clients', group: 'commercial', icon: Building2 },
  { id: 'providers', labelKey: 'nav.providers', group: 'supply', icon: Factory },
  { id: 'products', labelKey: 'nav.products', group: 'supply', icon: Package },
  { id: 'labels', labelKey: 'nav.labels', group: 'supply', icon: Tags },
  { id: 'lots', labelKey: 'nav.lots', group: 'supply', icon: QrCode },
  { id: 'shipments', labelKey: 'nav.shipments', group: 'supply', icon: Truck },
  { id: 'claims', labelKey: 'nav.claims', group: 'supply', icon: ShieldAlert },
  { id: 'team', labelKey: 'nav.team', group: 'supply', icon: Users },
];

const TEAM_AVATARS = [
  { initials: 'MR', name: 'Manuel Rodríguez', bg: 'bg-[#CBB2F9]', meta: 'Admin · DE' },
  { initials: 'NW', name: 'Nadine Weber', bg: 'bg-[#F8B69B]', meta: 'Backoffice · DE' },
  { initials: 'SR', name: 'Sascha Richter', bg: 'bg-[#B3C7F9]', meta: 'Vertrieb · DE' },
  { initials: 'IN', name: 'Ignacio Navarro', bg: 'bg-[#D4F0DC]', meta: 'Vertrieb · ES' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  apiOnline,
  inboxPendingCount = 0,
  overdueOppsCount = 0,
  lowLabelsCount = 0,
  alertsCount,
  openClaimsCount,
  mobileOpen,
  setMobileOpen,
  user,
  onLogout,
}) => {
  const { t } = useI18n();

  const renderNav = () => (
    <div className="flex h-full flex-col rounded-[24px] border border-[#E8E2D4] bg-[#FCFBF7] text-[#151515] shadow-[0_6px_24px_rgba(21,21,21,0.04)]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <div>
          <div className="text-[19px] font-bold tracking-tight text-[#151515]">
            Rodriguez
          </div>
          <div className="text-[11px] font-medium text-[#7A766C]">
            {t('brand.subtitle')}
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-full p-1.5 text-[#66635B] hover:bg-[#F2ECE0] lg:hidden"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        <div>
          <div className="px-3 pb-2 text-[11px] font-semibold text-[#8A857A]">
            {t('nav.group.commercial')}
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'commercial').map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelect(item.id);
                    setMobileOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-full px-3.5 py-2 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#151515] text-white shadow-sm'
                      : 'text-[#4B4841] hover:bg-[#F2ECE0] hover:text-[#151515]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {t(item.labelKey)}
                  </span>
                  {item.id === 'inbox' && inboxPendingCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#CBB2F9] text-[#151515]'
                          : 'bg-[#E5D6FC] text-[#4E2A8E]'
                      }`}
                    >
                      {inboxPendingCount}
                    </span>
                  )}
                  {item.id === 'pipeline' && overdueOppsCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#F8B69B] text-[#151515]'
                          : 'bg-[#FCE0D3] text-[#8A2C12]'
                      }`}
                    >
                      {overdueOppsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-3 pb-2 text-[11px] font-semibold text-[#8A857A]">
            {t('nav.group.supply')}
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'supply').map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              const badge =
                item.id === 'labels' && lowLabelsCount > 0
                  ? lowLabelsCount
                  : item.id === 'lots' && alertsCount > 0
                    ? alertsCount
                    : item.id === 'claims' && openClaimsCount > 0
                      ? openClaimsCount
                      : null;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelect(item.id);
                    setMobileOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-full px-3.5 py-2 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#151515] text-white shadow-sm'
                      : 'text-[#4B4841] hover:bg-[#F2ECE0] hover:text-[#151515]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#F8B69B] text-[#151515]'
                          : 'bg-[#FCE0D3] text-[#8A3B1B]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Team Members section (inspired by Clarity reference) */}
        <div className="border-t border-[#ECE6D9] pt-4">
          <div className="px-3 pb-2 text-[11px] font-semibold text-[#8A857A]">
            Team
          </div>
          <div className="space-y-2 px-2">
            {TEAM_AVATARS.map((m) => {
              const isMe = user.full_name === m.name;
              return (
                <div
                  key={m.name}
                  className={`flex items-center gap-2.5 rounded-2xl px-2 py-1.5 ${
                    isMe ? 'bg-[#F3EDE0]' : ''
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[#151515] ${m.bg}`}
                  >
                    {m.initials}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#151515]">
                      {m.name}
                    </div>
                    <div className="truncate text-[10px] text-[#7A766C]">{m.meta}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Footer Logout + Live Status */}
      <div className="border-t border-[#ECE6D9] px-4 py-3.5">
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-xs font-semibold text-[#4B4841] transition-colors hover:bg-[#F2ECE0] hover:text-[#151515]"
        >
          <LogOut className="h-4 w-4" />
          {t('auth.logout')}
        </button>

        <div className="mt-2 flex items-center justify-between px-3 text-[11px] text-[#7A766C]">
          <span className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            {apiOnline ? t('nav.api_online') : t('nav.api_offline')}
          </span>
          <span className="rounded-full bg-[#ECE6D9] px-2 py-0.5 font-mono-data text-[10px] font-semibold uppercase text-[#151515]">
            {user.preferred_language}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 p-3.5 pr-0 lg:block">{renderNav()}</aside>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex p-3 lg:hidden"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
        >
          <div className="w-64 shrink-0">{renderNav()}</div>
          <div
            className="flex-1 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}
    </>
  );
};

export const MobileMenuButton: React.FC<{ onClick: () => void }> = ({
  onClick,
}) => (
  <button
    onClick={onClick}
    className="rounded-full border border-[#E6DFD0] bg-[#FCFBF7] p-2 text-[#151515] hover:bg-white lg:hidden"
    aria-label="Open menu"
  >
    <Menu className="h-4 w-4" />
  </button>
);
