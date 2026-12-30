import React, { useState } from 'react';
import { QrCode, Search, ShieldAlert, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
import { Lot, LotTrace, Product } from '../types';
import { api, formatEur } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface LotsViewProps {
  lots: Lot[];
  products: Product[];
  onRefresh: () => void;
}

export const LotsView: React.FC<LotsViewProps> = ({ lots, products, onRefresh }) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [traceData, setTraceData] = useState<LotTrace | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    product_id: products[0]?.id || '',
    lot_number: '',
    production_date: new Date().toISOString().slice(0, 10),
    bbd_date: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    initial_cases: '240',
    warehouse_location: 'Düsseldorf Ambient DC',
    recorded_temp_c: '18.0',
    notes: '',
  });

  const filtered = lots.filter((l) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      l.lot_number.toLowerCase().includes(q) ||
      (l.product_name || '').toLowerCase().includes(q) ||
      (l.provider_name || '').toLowerCase().includes(q) ||
      l.warehouse_location.toLowerCase().includes(q)
    );
  });

  const runMockRecall = async (lotId: string) => {
    const res = await api.get<LotTrace>(`/lots/${lotId}/trace`);
    setTraceData(res);
  };

  const toggleQuarantine = async (lot: Lot) => {
    const nextStatus = lot.status === 'quarantine' ? 'available' : 'quarantine';
    await api.patch(`/lots/${lot.id}`, { status: nextStatus });
    onRefresh();
    if (traceData?.lot.id === lot.id) {
      const res = await api.get<LotTrace>(`/lots/${lot.id}/trace`);
      setTraceData(res);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/lots', {
      ...form,
      product_id: form.product_id || products[0]?.id,
      initial_cases: Number(form.initial_cases),
      recorded_temp_c: Number(form.recorded_temp_c),
    });
    setCreateOpen(false);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5D62]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('lots.search')}
            className="w-72 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] py-2 pl-9 pr-4 text-xs focus:border-[#151515] focus:outline-none"
          />
        </div>
        <button
          onClick={() => {
            setForm((f) => ({ ...f, product_id: f.product_id || products[0]?.id || '' }));
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('lots.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
              <tr>
                <th className="px-5 py-3">{t('lots.col.lot')}</th>
                <th className="px-3 py-3">{t('lots.col.hub')}</th>
                <th className="px-3 py-3">{t('lots.col.bbd')}</th>
                <th className="px-3 py-3 text-right">{t('lots.col.stock')}</th>
                <th className="px-3 py-3 text-right">{t('lots.col.temp')}</th>
                <th className="px-5 py-3 text-right">{t('lots.col.trace')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <QrCode className="h-3.5 w-3.5 text-[#151515]" />
                      <span className="font-mono-data font-semibold text-[#18191A]">
                        {l.lot_number}
                      </span>
                      {l.status === 'quarantine' && (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                          QUARANTINE
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5A5D62]">
                      {l.product_name} · {l.provider_name}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[#5A5D62]">{l.warehouse_location}</td>
                  <td className="px-3 py-3.5 tabular-nums">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data font-medium text-[#18191A]">
                        {l.bbd_date}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          l.remaining_shelf_life_pct >= 75
                            ? 'bg-emerald-50 text-[#15803D]'
                            : 'bg-amber-50 text-[#B45309]'
                        }`}
                      >
                        {l.remaining_shelf_life_pct >= 75 ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {l.remaining_shelf_life_pct}%
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5A5D62]">
                      {l.days_until_bbd} days left
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#18191A] tabular-nums">
                    {l.available_cases} / {l.initial_cases}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-data">
                    <span
                      className={
                        l.temp_status !== 'ok' ? 'font-semibold text-[#B91C1C]' : 'text-[#18191A]'
                      }
                    >
                      {l.recorded_temp_c}°C
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => runMockRecall(l.id)}
                        className="rounded-md border border-[#151515]/30 bg-[#151515]/5 px-2.5 py-1 text-[11px] font-medium text-[#151515] hover:bg-[#151515]/15"
                      >
                        {t('lots.mock_recall')}
                      </button>
                      <button
                        onClick={() => toggleQuarantine(l)}
                        className="rounded-md border border-[#E5E2DA] px-2 py-1 text-[11px] text-[#5A5D62] hover:bg-red-50 hover:text-[#B91C1C]"
                      >
                        {l.status === 'quarantine' ? t('lots.release') : t('lots.hold')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* One-Click Mock Recall Modal */}
      <Modal
        open={!!traceData}
        onClose={() => setTraceData(null)}
        title={traceData ? `EU 178/2002 Traceability Report · ${traceData.lot.lot_number}` : ''}
        subtitle="Instant backward (Spanish producer) & forward (German supermarket deliveries) recall trace."
        width="xl"
      >
        {traceData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-4 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-4 sm:grid-cols-3">
              <div>
                <div className="text-[#5A5D62]">Step Up — Spanish Producer</div>
                <div className="mt-1 font-semibold text-[#18191A]">
                  {traceData.lot.provider_name}
                </div>
                <div className="text-[11px] text-[#5A5D62]">
                  {traceData.lot.provider_region} · {traceData.lot.provider_email}
                </div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Batch & Remaining Shelf Life</div>
                <div className="mt-1 font-semibold text-[#18191A]">
                  {traceData.lot.product_name}
                </div>
                <div className="font-mono-data text-[11px] text-[#5A5D62]">
                  Prod {traceData.lot.production_date} → BBD {traceData.lot.bbd_date} (
                  {traceData.lot.remaining_shelf_life_pct}%)
                </div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Step Down — Retail Exposure</div>
                <div className="mt-1 font-semibold text-[#B91C1C] tabular-nums">
                  {traceData.affected_clients_count} chain(s) · {traceData.total_shipped_cases} cases shipped
                </div>
                <div className="text-[11px] text-[#5A5D62] tabular-nums">
                  {traceData.lot.available_cases} cases still in warehouse
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#18191A]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#B91C1C]" />
                Affected German Supermarket Orders
              </div>
              {traceData.affected_orders.length === 0 ? (
                <div className="rounded border border-[#E5E2DA] px-4 py-6 text-center text-[#5A5D62]">
                  No outbound supermarket orders have shipped from this lot yet.
                </div>
              ) : (
                <div className="overflow-hidden rounded-md border border-[#E5E2DA]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
                      <tr>
                        <th className="px-4 py-2">Order / EDI PO</th>
                        <th className="px-3 py-2">Client & Emergency QA Contact</th>
                        <th className="px-3 py-2 text-right">Cases Shipped</th>
                        <th className="px-4 py-2 text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                      {traceData.affected_orders.map((o) => (
                        <tr key={o.id}>
                          <td className="px-4 py-2.5 font-mono-data">
                            <div className="font-semibold text-[#18191A]">{o.order_number}</div>
                            <div className="text-[11px] text-[#5A5D62]">{o.edi_po_reference}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-[#18191A]">{o.client_name}</div>
                            <div className="text-[11px] text-[#5A5D62]">
                              {o.contact_name} · {o.contact_email} · {o.contact_phone}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {o.cases_qty} cs
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatEur(o.line_total_eur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Receive Lot Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Receive Inbound Lot / Batch"
        subtitle="Log incoming Spanish goods into German cold-chain or ambient DC inventory."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="font-medium text-[#18191A]">Product *</span>
              <select
                required
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.provider_name})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Lot Number *</span>
              <input
                required
                value={form.lot_number}
                onChange={(e) => setForm({ ...form, lot_number: e.target.value })}
                placeholder="e.g. LOT-JAEN-270104"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Cases Received *</span>
              <input
                type="number"
                required
                value={form.initial_cases}
                onChange={(e) => setForm({ ...form, initial_cases: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Production Date *</span>
              <input
                type="date"
                required
                value={form.production_date}
                onChange={(e) => setForm({ ...form, production_date: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Best Before Date (MHD) *</span>
              <input
                type="date"
                required
                value={form.bbd_date}
                onChange={(e) => setForm({ ...form, bbd_date: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Warehouse Location</span>
              <input
                value={form.warehouse_location}
                onChange={(e) => setForm({ ...form, warehouse_location: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Arrival Temp (°C)</span>
              <input
                type="number"
                step="0.1"
                value={form.recorded_temp_c}
                onChange={(e) => setForm({ ...form, recorded_temp_c: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-[#E5E2DA] px-3.5 py-1.5 font-medium text-[#5A5D62]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#151515] px-4 py-1.5 font-medium text-white hover:bg-[#2A2A2A]"
            >
              Save Lot
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
