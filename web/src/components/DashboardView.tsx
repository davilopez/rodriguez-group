import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Euro,
  Package,
  ShieldAlert,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
import { DashboardData, NavSection } from '../types';
import { formatEur } from '../api/client';
import { useI18n } from '../i18n/I18nContext';

interface DashboardViewProps {
  data: DashboardData | null;
  onNavigate: (section: NavSection) => void;
}

const TAG_STYLE: Record<string, string> = {
  draft: 'bg-[#EEF6F2] text-[#4E665C]',
  confirmed: 'bg-[#E3F3FB] text-[#1E5E7A]',
  picking: 'bg-[#FDF1D6] text-[#8A6014]',
  in_transit: 'bg-[#DFF4EA] text-[#1E6B48]',
  delivered: 'bg-[#D6F3E5] text-[#1E6B48]',
  invoiced: 'bg-[#2E8E63] text-white',
  cancelled: 'bg-[#FDECE9] text-[#A83B2E]',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
}) => {
  const { t } = useI18n();

  if (!data) {
    return (
      <div className="py-16 text-center text-sm text-[#667D73]">
        {t('dash.loading')}
      </div>
    );
  }

  const { kpis, revenue_by_chain, recent_orders, lot_alerts, active_shipments } = data;
  const maxChainRev = Math.max(
    1,
    ...revenue_by_chain.map((r) => Number(r.revenue_eur || 0)),
  );

  return (
    <div className="space-y-6">
      {/* Mint & Emerald 3 KPI cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Soft Mint Highlight — Revenue / Earnings */}
        <div className="rounded-[22px] border border-[#CDE9DB] bg-gradient-to-br from-[#E2F6EC] to-[#D4F0E2] p-5 text-[#1C2E26] shadow-[0_8px_24px_rgba(46,142,99,0.08)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E8E63] text-white shadow-[0_4px_12px_rgba(46,142,99,0.28)]">
              <Euro className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-[#1E6B48]">{t('dash.direct_rev')}</span>
          </div>
          <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight text-[#17573A] tabular-nums">
              {formatEur(kpis.direct_revenue_eur ?? kpis.revenue_eur)}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-[#2E6B4F] tabular-nums">
            {t('dash.brokered_gmv')}: {formatEur(kpis.brokered_volume_eur ?? 0)} ·{' '}
            {t('dash.commission_rev')}: {formatEur(kpis.commission_revenue_eur ?? 0)}
          </div>
        </div>

        {/* Card 2: Crisp White + Emerald Accent — Active Orders */}
        <div className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 text-[#1C2E26] shadow-[0_8px_24px_rgba(38,126,86,0.05)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F6EE] text-[#2E8E63]">
              <Package className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-[#4E665C]">{t('dash.kpi.active_orders')}</span>
          </div>
          <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight text-[#1C2E26] tabular-nums">
              {kpis.active_orders}
            </span>
            <span className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 text-xs font-semibold text-[#1E6B48] tabular-nums">
              / {kpis.total_orders} {t('dash.kpi.total')} · {kpis.total_pallets} pal
            </span>
          </div>
        </div>

        {/* Card 3: Crisp White + Coral Accent — Chains & Suppliers */}
        <div className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 text-[#1C2E26] shadow-[0_8px_24px_rgba(38,126,86,0.05)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDECE9] text-[#E4695A]">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-[#4E665C]">
              {t('dash.kpi.chains_suppliers')}
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight text-[#1C2E26] tabular-nums">
              {kpis.clients_active} / {kpis.providers_active}
            </span>
            <span className="rounded-full bg-[#FDECE9] px-2.5 py-0.5 text-xs font-semibold text-[#A83B2E] tabular-nums">
              {kpis.products_active} SKUs · {kpis.open_claims} {t('dash.kpi.open_claims')}
            </span>
          </div>
        </div>
      </div>

      {/* Board-style Recent Supermarket Orders */}
      <section>
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[#1C2E26]">
            {t('dash.recent_orders')} ({recent_orders.length})
          </h2>
          <button
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2E8E63] shadow-[0_2px_10px_rgba(38,126,86,0.05)] hover:bg-[#F3FBF7]"
          >
            {t('dash.manage_orders')} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {recent_orders.map((o) => (
            <div
              key={o.id}
              onClick={() => onNavigate('orders')}
              className="cursor-pointer rounded-[20px] border border-[#DCEEE5] bg-white p-4 shadow-[0_6px_20px_rgba(38,126,86,0.04)] transition-all hover:-translate-y-0.5 hover:border-[#BFE3D2] hover:shadow-[0_12px_28px_rgba(38,126,86,0.09)]"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    TAG_STYLE[o.status] || 'bg-[#EEF6F2] text-[#1C2E26]'
                  }`}
                >
                  {t(`status.${o.status}`)}
                </span>
                <span className="rounded-full bg-[#F3FBF7] px-2.5 py-0.5 text-[11px] font-semibold text-[#4E665C]">
                  {o.incoterms} · {o.total_pallets} pal
                </span>
              </div>

              <div className="mt-3 text-sm font-bold text-[#1C2E26]">
                {o.client_name}
              </div>
              <div className="mt-0.5 font-mono-data text-[11px] text-[#667D73]">
                {o.order_number} · PO {o.edi_po_reference}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#EBF5F0] pt-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEEE5] bg-[#F7FCF9] px-2.5 py-1 font-mono-data text-[11px] text-[#4E665C]">
                  <Calendar className="h-3 w-3 text-[#2E8E63]" />
                  {o.requested_delivery_date}
                </span>
                <div className="text-right tabular-nums">
                  <div className="text-sm font-bold text-[#1C2E26]">
                    {formatEur(o.total_eur)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#2E8E63]">
                    {o.margin_pct}% GM
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom 2-column grid: Revenue by Chain + FEFO Alerts & Freight */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_8px_24px_rgba(38,126,86,0.05)] xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C2E26]">
              {t('dash.revenue_by_chain')}
            </h2>
            <button
              onClick={() => onNavigate('clients')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E8E63] hover:underline"
            >
              {t('dash.all_chains')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3.5">
            {revenue_by_chain.map((row, idx) => {
              const pct = Math.max(8, Math.round((row.revenue_eur / maxChainRev) * 100));
              const barColor =
                idx % 3 === 0
                  ? 'bg-[#2E8E63]'
                  : idx % 3 === 1
                    ? 'bg-[#E4695A]'
                    : 'bg-[#54B88A]';
              return (
                <div key={row.chain}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1C2E26]">{row.chain}</span>
                    <span className="font-bold text-[#1C2E26] tabular-nums">
                      {formatEur(row.revenue_eur)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EAF7F1]">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_8px_24px_rgba(38,126,86,0.05)] xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C2E26]">
              {t('dash.fefo_alerts')} & {t('dash.active_freight')}
            </h2>
            <button
              onClick={() => onNavigate('lots')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E8E63] hover:underline"
            >
              {t('dash.trace_lots')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {lot_alerts.length === 0 ? (
              <div className="flex items-center gap-2 rounded-2xl bg-[#E7F6EE] px-4 py-3 text-xs font-medium text-[#1E6B48]">
                <CheckCircle2 className="h-4 w-4 text-[#2E8E63]" />
                {t('dash.all_lots_ok')}
              </div>
            ) : (
              lot_alerts.map((lot) => (
                <div
                  key={lot.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6F3EC] bg-[#F8FDFB] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C2E26]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#E4695A]" />
                      <span className="truncate">{lot.product_name}</span>
                    </div>
                    <div className="mt-0.5 font-mono-data text-[11px] text-[#667D73]">
                      {lot.lot_number} · MHD {lot.bbd_date} · {lot.available_cases} {t('col.cases')}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      lot.status === 'quarantine'
                        ? 'bg-[#FDECE9] text-[#A83B2E]'
                        : 'bg-[#FDF1D6] text-[#8A6014]'
                    }`}
                  >
                    {lot.status === 'quarantine'
                      ? 'QUARANTINE'
                      : `${lot.remaining_shelf_life_pct}% MHD`}
                  </span>
                </div>
              ))
            )}

            {active_shipments.slice(0, 3).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6F3EC] bg-[#F8FDFB] px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C2E26]">
                    <Truck className="h-3.5 w-3.5 shrink-0 text-[#2E8E63]" />
                    <span className="truncate">
                      {s.origin_hub} → {s.destination_dc}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#667D73]">
                    {s.carrier} · ETA {s.eta_date}
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-data text-[11px] font-semibold ${
                    s.temp_alert
                      ? 'bg-[#FDECE9] text-[#A83B2E]'
                      : 'bg-[#DFF4EA] text-[#1E6B48]'
                  }`}
                >
                  <ThermometerSnowflake className="h-3 w-3" />
                  {s.temp_recorded_c}°C
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
