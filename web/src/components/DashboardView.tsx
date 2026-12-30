import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
import { DashboardData, NavSection } from '../types';
import { formatEur } from '../api/client';

interface DashboardViewProps {
  data: DashboardData | null;
  onNavigate: (section: NavSection) => void;
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700',
  confirmed: 'bg-blue-50 text-blue-800',
  picking: 'bg-amber-50 text-amber-800',
  in_transit: 'bg-indigo-50 text-indigo-800',
  delivered: 'bg-emerald-50 text-emerald-800',
  invoiced: 'bg-emerald-100 text-emerald-900',
  cancelled: 'bg-red-50 text-red-700',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
}) => {
  if (!data) {
    return (
      <div className="py-16 text-center text-sm text-[#5A5D62]">
        Loading Rodriguez Group operational telemetry...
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
      {/* Compact high-signal operational strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E5E2DA] rounded-lg border border-[#E5E2DA] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#5A5D62]">
            Booked Order Volume
          </div>
          <div className="mt-1 text-2xl font-semibold tracking-tight text-[#18191A] tabular-nums">
            {formatEur(kpis.revenue_eur)}
          </div>
          <div className="mt-1 text-xs text-[#1B4332] tabular-nums">
            Gross margin {formatEur(kpis.margin_eur)} ({kpis.avg_margin_pct}%)
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#5A5D62]">
            Active Retail Orders
          </div>
          <div className="mt-1 text-2xl font-semibold tracking-tight text-[#18191A] tabular-nums">
            {kpis.active_orders}
            <span className="ml-1.5 text-sm font-normal text-[#5A5D62]">
              / {kpis.total_orders} total
            </span>
          </div>
          <div className="mt-1 text-xs text-[#5A5D62] tabular-nums">
            {kpis.total_pallets} Euro-pallets allocated
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#5A5D62]">
            Retail Chains & Suppliers
          </div>
          <div className="mt-1 text-2xl font-semibold tracking-tight text-[#18191A] tabular-nums">
            {kpis.clients_active}
            <span className="mx-1.5 text-sm font-normal text-[#5A5D62]">
              chains ·
            </span>
            {kpis.providers_active}
            <span className="ml-1 text-sm font-normal text-[#5A5D62]">ES</span>
          </div>
          <div className="mt-1 text-xs text-[#5A5D62] tabular-nums">
            {kpis.clients_pipeline} in listing negotiation · {kpis.products_active} SKUs
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#5A5D62]">
            QA & Cold-Chain Risk
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                kpis.open_claims > 0 || kpis.temp_alerts > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#15803D]'
              }`}
            >
              {formatEur(kpis.open_exposure_eur)}
            </span>
          </div>
          <div className="mt-1 text-xs text-[#5A5D62] tabular-nums">
            {kpis.open_claims} open claims · {kpis.temp_alerts} temp alert(s)
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Revenue & Margin by German Supermarket Chain */}
        <section className="rounded-lg border border-[#E5E2DA] bg-white xl:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#18191A]">
              Revenue & Margin by Supermarket Group
            </h2>
            <button
              onClick={() => onNavigate('clients')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline"
            >
              All chains <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#F0EDE6] px-5">
            {revenue_by_chain.map((row) => {
              const pct = Math.max(6, Math.round((row.revenue_eur / maxChainRev) * 100));
              const marginPct =
                row.revenue_eur > 0
                  ? ((row.margin_eur / row.revenue_eur) * 100).toFixed(1)
                  : '0.0';
              return (
                <div key={row.chain} className="py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#18191A]">{row.chain}</span>
                    <div className="flex items-center gap-4 tabular-nums">
                      <span className="text-[#5A5D62]">
                        {row.pallets} pal · {row.orders_count} ord
                      </span>
                      <span className="font-semibold text-[#18191A]">
                        {formatEur(row.revenue_eur)}
                      </span>
                      <span className="w-14 text-right font-medium text-[#1B4332]">
                        {marginPct}% GM
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F0EDE6]">
                    <div
                      className="h-full rounded-full bg-[#1B4332]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FEFO Shelf-Life & Cold-Chain Alerts */}
        <section className="rounded-lg border border-[#E5E2DA] bg-white xl:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#18191A]">
              FEFO Shelf-Life & Quarantine Alerts
            </h2>
            <button
              onClick={() => onNavigate('lots')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline"
            >
              Trace lots <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {lot_alerts.length === 0 ? (
            <div className="flex items-center gap-2 px-5 py-8 text-xs text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" />
              All active lots exceed 75% EDEKA/REWE shelf-life threshold.
            </div>
          ) : (
            <div className="divide-y divide-[#F0EDE6]">
              {lot_alerts.map((lot) => (
                <div key={lot.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 shrink-0 ${
                            lot.status === 'quarantine'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[#18191A]">
                          {lot.product_name}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#5A5D62]">
                        <span className="font-mono-data">{lot.lot_number}</span>
                        <span>·</span>
                        <span>BBD {lot.bbd_date}</span>
                        <span>·</span>
                        <span className="tabular-nums">{lot.available_cases} cases</span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        lot.status === 'quarantine'
                          ? 'bg-red-50 text-[#B91C1C]'
                          : 'bg-amber-50 text-[#B45309]'
                      }`}
                    >
                      {lot.status === 'quarantine'
                        ? 'QUARANTINE'
                        : `${lot.remaining_shelf_life_pct}% MHD`}
                    </span>
                  </div>
                  {lot.notes && (
                    <p className="mt-1.5 text-[11px] text-[#5A5D62]">{lot.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom 2-column grid: Recent Orders + Active Spain->Germany Shipments */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-lg border border-[#E5E2DA] bg-white xl:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#18191A]">
              Recent Supermarket Orders
            </h2>
            <button
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline"
            >
              Manage orders <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
                <tr>
                  <th className="px-5 py-2.5">Order / EDI PO</th>
                  <th className="px-3 py-2.5">Client</th>
                  <th className="px-3 py-2.5">Fixtermin</th>
                  <th className="px-3 py-2.5 text-right">Net Total</th>
                  <th className="px-5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {recent_orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-5 py-3">
                      <div className="font-mono-data font-medium text-[#18191A]">
                        {o.order_number}
                      </div>
                      <div className="font-mono-data text-[11px] text-[#5A5D62]">
                        {o.edi_po_reference}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-[#18191A]">{o.client_name}</div>
                      <div className="text-[11px] text-[#5A5D62]">
                        {o.incoterms} · {o.total_pallets} pal
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono-data text-[#5A5D62]">
                      {o.requested_delivery_date}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <div className="font-semibold text-[#18191A]">
                        {formatEur(o.total_eur)}
                      </div>
                      <div className="text-[11px] text-[#1B4332]">
                        {o.margin_pct}% GM
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                          STATUS_STYLE[o.status] || 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {o.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-[#E5E2DA] bg-white xl:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#18191A]">
              Active Spain → Germany Freight
            </h2>
            <button
              onClick={() => onNavigate('shipments')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline"
            >
              All shipments <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#F0EDE6]">
            {active_shipments.slice(0, 5).map((s) => (
              <div key={s.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#18191A]">
                    <Truck className="h-3.5 w-3.5 text-[#1B4332]" />
                    <span>{s.origin_hub}</span>
                    <span className="text-[#9CA3AF]">→</span>
                    <span>{s.destination_dc}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-data text-[11px] font-medium ${
                      s.temp_alert
                        ? 'bg-red-50 text-[#B91C1C]'
                        : 'bg-[#F6F5F0] text-[#18191A]'
                    }`}
                  >
                    <ThermometerSnowflake className="h-3 w-3" />
                    {s.temp_recorded_c}°C
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#5A5D62]">
                  <span>
                    {s.carrier} · <span className="font-mono-data">{s.cmr_number}</span>
                  </span>
                  <span className="font-mono-data">ETA {s.eta_date}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
