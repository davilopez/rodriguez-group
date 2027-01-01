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
  users: AuthUser[];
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

const AVATAR_PALETTE = [
  'bg-[#DFF4EA] text-[#1E6B48]',
  'bg-[#FDECE9] text-[#A83B2E]',
  'bg-[#E3F3FB] text-[#1E5E7A]',
  'bg-[#E8F7E8] text-[#226B3B]',
  'bg-[#FDF1D6] text-[#8A6014]',
  'bg-[#EFE9F8] text-[#5B3D8F]',
];

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getRoleLabel(role: string, lang: string): string {
  if (role === 'admin') return 'Admin';
  if (role === 'commercial_admin') return 'Backoffice';
  if (role === 'field_sales') return lang === 'es' ? 'Comercial' : 'Vertrieb';
  return role;
}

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
  users,
  onLogout,
}) => {
  const { lang, t } = useI18n();
  const teamMembers = (users.length > 0 ? users : [user]).filter(
    (m) => m.is_active !== false,
  );

  const renderNav = () => (
    <div className="flex h-full flex-col rounded-[14px] border border-[#DCEEE5] bg-white text-[#1C2E26] shadow-[0_8px_28px_rgba(38,126,86,0.06)]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="min-w-0">
          <img
            src="/logo.png"
            alt="Rodriguez Group"
            className="h-11 w-auto object-contain"
          />
          <div className="mt-1 pl-0.5 text-[10px] font-medium text-[#667D73]">
            {t('brand.subtitle')}
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-full p-1.5 text-[#667D73] hover:bg-[#EAF7F1] lg:hidden"
          aria-label={t('action.close')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        <div>
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#526761]">
            {t('nav.group.commercial')}
          </div>
          <div className="space-y-1">
            {NAV_ITEMS.filter((i) => i.group === 'commercial').map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onSelect(item.id);
                    setMobileOpen(false);
                  }}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#DCF3E9] font-semibold text-[#07563F]'
                      : 'text-[#5A7066] hover:bg-[#F3FBF7] hover:text-[#1C2E26]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2E8E63]" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#2E8E63]' : 'text-[#7C9489]'}`} />
                    {t(item.labelKey)}
                  </span>
                  {item.id === 'inbox' && inboxPendingCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#2E8E63] text-white'
                          : 'bg-[#DFF4EA] text-[#1E6B48]'
                      }`}
                    >
                      {inboxPendingCount}
                    </span>
                  )}
                  {item.id === 'pipeline' && overdueOppsCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#E4695A] text-white'
                          : 'bg-[#FDECE9] text-[#A83B2E]'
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
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#526761]">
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
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onSelect(item.id);
                    setMobileOpen(false);
                  }}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#DCF3E9] font-semibold text-[#07563F]'
                      : 'text-[#5A7066] hover:bg-[#F3FBF7] hover:text-[#1C2E26]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#2E8E63]" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#2E8E63]' : 'text-[#7C9489]'}`} />
                    <span className="min-w-0 text-left">{t(item.labelKey)}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-[#E4695A] text-white'
                          : 'bg-[#FDECE9] text-[#A83B2E]'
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

        {/* Team Members section */}
        <div className="border-t border-[#E6F3EC] pt-4">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#526761]">
            {lang === 'es' ? 'Equipo' : 'Team'}
          </div>
          <div className="space-y-1.5 px-1.5">
            {teamMembers.map((m, idx) => {
              const isMe = user.id === m.id;
              const badgeBg = AVATAR_PALETTE[idx % AVATAR_PALETTE.length];
              const meta = `${getRoleLabel(m.role, lang)} · ${(m.preferred_language || 'de').toUpperCase()}`;
              return (
                <div
                  key={m.id}
                  className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${
                    isMe ? 'bg-[#EBF8F2]' : ''
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${badgeBg}`}
                  >
                    {getInitials(m.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#1C2E26]">
                      {m.full_name}
                    </div>
                    <div className="truncate text-[10px] text-[#667D73]">{meta}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Footer Logout + Live Status */}
      <div className="border-t border-[#E6F3EC] px-4 py-3.5">
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#5A7066] transition-colors hover:bg-[#F3FBF7] hover:text-[#1C2E26]"
        >
          <LogOut className="h-4 w-4 text-[#7C9489]" />
          {t('auth.logout')}
        </button>

        <div className="mt-2 flex items-center justify-between px-3 text-[11px] text-[#667D73]">
          <span className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? 'bg-[#2E8E63]' : 'bg-[#E4695A]'
              }`}
            />
            {apiOnline ? t('nav.api_online') : t('nav.api_offline')}
          </span>
          <span className="rounded-full bg-[#E7F6EE] px-2 py-0.5 font-mono-data text-[10px] font-semibold uppercase text-[#1E6B48]">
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

export const MobileMenuButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="rg-secondary grid size-11 shrink-0 place-items-center text-[#1C2E26] lg:hidden"
      aria-label={t('nav.open_menu')}
    >
      <Menu aria-hidden="true" className="h-5 w-5" />
    </button>
  );
};
