import React from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Building2,
  Factory,
  Package,
  QrCode,
  Truck,
  ShieldAlert,
  Menu,
  X,
} from 'lucide-react';
import { NavSection } from '../types';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  apiOnline: boolean;
  alertsCount: number;
  openClaimsCount: number;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  group: 'commercial' | 'supply';
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Overview', group: 'commercial', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders & EDI', group: 'commercial', icon: ShoppingCart },
  { id: 'clients', label: 'Clients & Chains', group: 'commercial', icon: Building2 },
  { id: 'providers', label: 'Spanish Providers', group: 'supply', icon: Factory },
  { id: 'products', label: 'Product Catalog', group: 'supply', icon: Package },
  { id: 'lots', label: 'Lots & FEFO Trace', group: 'supply', icon: QrCode },
  { id: 'shipments', label: 'Cold-Chain Freight', group: 'supply', icon: Truck },
  { id: 'claims', label: 'Claims & Chargebacks', group: 'supply', icon: ShieldAlert },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  apiOnline,
  alertsCount,
  openClaimsCount,
  mobileOpen,
  setMobileOpen,
}) => {
  const renderNav = () => (
    <div className="flex h-full flex-col bg-[#14231C] text-[#E6EAE7]">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2D6A4F] text-sm font-bold tracking-tight text-white">
            RG
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">
              Rodriguez Group
            </div>
            <div className="text-[11px] text-[#9EB5A8]">
              Iberian Food Trade · DE
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-[#9EB5A8] hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        <div>
          <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#829D8F]">
            Commercial
          </div>
          <div className="space-y-0.5">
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
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2D6A4F] text-white'
                      : 'text-[#C9D6CE] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 opacity-85" />
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#829D8F]">
            Supply Chain & QA
          </div>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((i) => i.group === 'supply').map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              const badge =
                item.id === 'lots' && alertsCount > 0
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
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2D6A4F] text-white'
                      : 'text-[#C9D6CE] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 opacity-85" />
                    {item.label}
                  </span>
                  {badge !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#B45309]/90 text-white'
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
      </nav>

      {/* Footer status */}
      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-[#9EB5A8]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? 'bg-emerald-400' : 'bg-red-400'
              }`}
            />
            {apiOnline ? 'Homedroid SQLite Live' : 'API Offline'}
          </span>
          <span className="font-mono-data text-[10px] text-[#7A9486]">DE / ES</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">{renderNav()}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{renderNav()}</div>
          <div
            className="flex-1 bg-black/40"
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
    className="rounded-md border border-[#E5E2DA] bg-white p-2 text-[#18191A] hover:bg-[#F6F5F0] lg:hidden"
    aria-label="Open menu"
  >
    <Menu className="h-4 w-4" />
  </button>
);
