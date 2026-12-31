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
  draft: 'bg-[#ECE6D9] text-[#4B4841]',
  confirmed: 'bg-[#D6E2FC] text-[#1D3E84]',
  picking: 'bg-[#F9E8B8] text-[#7C5A12]',
  in_transit: 'bg-[#E5D6FC] text-[#4E2A8E]',
  delivered: 'bg-[#D4F0DC] text-[#1B5E34]',
  invoiced: 'bg-[#151515] text-white',
  cancelled: 'bg-[#FCE0D3] text-[#8A2C12]',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
}) => {
  const { t } = useI18n();

  if (!data) {
    return (
      <div className="py-16 text-center text-sm text-[#66635B]">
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
      {/* Clarity-style 3 signature pastel KPI cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Pastel Lavender — Dual Revenue Split */}
        <div className="rounded-[24px] bg-[#CBB2F9] p-5 text-[#151515] shadow-[0_6px_20px_rgba(203,178,249,0.28)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#151515] text-white">
              <Euro className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">{t('dash.direct_rev')}</span>
          </div>
          <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {formatEur(kpis.direct_revenue_eur ?? kpis.revenue_eur)}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-[#2A1D42] tabular-nums">
            {t('dash.brokered_gmv')}: {formatEur(kpis.brokered_volume_eur ?? 0)} ·{' '}
            {t('dash.commission_rev')}: {formatEur(kpis.commission_revenue_eur ?? 0)}
          </div>
        </div>

        {/* Card 2: Pastel Peach */}
        <div className="rounded-[24px] bg-[#F8B69B] p-5 text-[#151515] shadow-[0_6px_20px_rgba(248,182,155,0.28)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#151515] text-white">
              <Package className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">{t('dash.kpi.active_orders')}</span>
          </div>
          <div className="mt-6 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {kpis.active_orders}
            </span>
            <span className="text-xs font-medium text-[#4A2213] tabular-nums">
              / {kpis.total_orders} {t('dash.kpi.total')} · {kpis.total_pallets} pal
            </span>
          </div>
        </div>

        {/* Card 3: Pastel Sky Blue */}
        <div className="rounded-[24px] bg-[#B3C7F9] p-5 text-[#151515] shadow-[0_6px_20px_rgba(179,199,249,0.28)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#151515] text-white">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">
              {t('dash.kpi.chains_suppliers')}
            </span>
          </div>
          <div className="mt-6 flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {kpis.clients_active} / {kpis.providers_active}
            </span>
            <span className="text-xs font-medium text-[#182E5C] tabular-nums">
              {kpis.products_active} SKUs · {kpis.open_claims} {t('dash.kpi.open_claims')}
            </span>
          </div>
        </div>
      </div>

      {/* Board-style Recent Supermarket Orders */}
      <section>
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-[#151515]">
            {t('dash.recent_orders')} ({recent_orders.length})
          </h2>
          <button
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1 rounded-full bg-[#FCFBF7] px-3 py-1 text-xs font-semibold text-[#151515] border border-[#E6DFD0] hover:bg-white"
          >
            {t('dash.manage_orders')} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {recent_orders.map((o) => (
            <div
              key={o.id}
              onClick={() => onNavigate('orders')}
              className="cursor-pointer rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] p-4 transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_10px_24px_rgba(21,21,21,0.06)]"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    TAG_STYLE[o.status] || 'bg-[#ECE6D9] text-[#151515]'
                  }`}
                >
                  {t(`status.${o.status}`)}
                </span>
                <span className="rounded-full bg-[#F9E8B8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E4F0E]">
                  {o.incoterms} · {o.total_pallets} pal
                </span>
              </div>

              <div className="mt-3 text-sm font-bold text-[#151515]">
                {o.client_name}
              </div>
              <div className="mt-0.5 font-mono-data text-[11px] text-[#66635B]">
                {o.order_number} · PO {o.edi_po_reference}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#EFE9DC] pt-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD0] bg-white px-2.5 py-1 font-mono-data text-[11px] text-[#4B4841]">
                  <Calendar className="h-3 w-3" />
                  {o.requested_delivery_date}
                </span>
                <div className="text-right tabular-nums">
                  <div className="text-sm font-bold text-[#151515]">
                    {formatEur(o.total_eur)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5B3896]">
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
        <section className="rounded-[24px] border border-[#E8E2D4] bg-[#FCFBF7] p-5 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#151515]">
              {t('dash.revenue_by_chain')}
            </h2>
            <button
              onClick={() => onNavigate('clients')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#151515] hover:underline"
            >
              {t('dash.all_chains')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3.5">
            {revenue_by_chain.map((row, idx) => {
              const pct = Math.max(8, Math.round((row.revenue_eur / maxChainRev) * 100));
              const barColor =
                idx % 3 === 0
                  ? 'bg-[#CBB2F9]'
                  : idx % 3 === 1
                    ? 'bg-[#F8B69B]'
                    : 'bg-[#B3C7F9]';
              return (
                <div key={row.chain}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#151515]">{row.chain}</span>
                    <span className="font-bold text-[#151515] tabular-nums">
                      {formatEur(row.revenue_eur)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DC]">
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

        <section className="rounded-[24px] border border-[#E8E2D4] bg-[#FCFBF7] p-5 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#151515]">
              {t('dash.fefo_alerts')} & {t('dash.active_freight')}
            </h2>
            <button
              onClick={() => onNavigate('lots')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#151515] hover:underline"
            >
              {t('dash.trace_lots')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {lot_alerts.length === 0 ? (
              <div className="flex items-center gap-2 rounded-2xl bg-[#D4F0DC]/60 px-4 py-3 text-xs font-medium text-[#1B5E34]">
                <CheckCircle2 className="h-4 w-4" />
                {t('dash.all_lots_ok')}
              </div>
            ) : (
              lot_alerts.map((lot) => (
                <div
                  key={lot.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 border border-[#EFE9DC]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#151515]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                      <span className="truncate">{lot.product_name}</span>
                    </div>
                    <div className="mt-0.5 font-mono-data text-[11px] text-[#66635B]">
                      {lot.lot_number} · MHD {lot.bbd_date} · {lot.available_cases} {t('col.cases')}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      lot.status === 'quarantine'
                        ? 'bg-[#FCE0D3] text-[#8A2C12]'
                        : 'bg-[#F9E8B8] text-[#7C5A12]'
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
                className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 border border-[#EFE9DC]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#151515]">
                    <Truck className="h-3.5 w-3.5 shrink-0 text-[#151515]" />
                    <span className="truncate">
                      {s.origin_hub} → {s.destination_dc}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#66635B]">
                    {s.carrier} · ETA {s.eta_date}
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-data text-[11px] font-semibold ${
                    s.temp_alert
                      ? 'bg-[#FCE0D3] text-[#8A2C12]'
                      : 'bg-[#D6E2FC] text-[#1D3E84]'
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
