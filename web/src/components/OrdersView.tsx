import React, { useState } from 'react';
import { Plus, Search, FileCheck2, Trash2 } from 'lucide-react';
import { Client, Lot, Order, Product } from '../types';
import { api, formatEur, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface OrdersViewProps {
  orders: Order[];
  clients: Client[];
  products: Product[];
  lots: Lot[];
  onRefresh: () => void;
}

const ORDER_STATUSES = [
  'draft',
  'confirmed',
  'picking',
  'in_transit',
  'delivered',
  'invoiced',
  'cancelled',
];

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700',
  confirmed: 'bg-blue-50 text-blue-800',
  picking: 'bg-amber-50 text-amber-800',
  in_transit: 'bg-indigo-50 text-indigo-800',
  delivered: 'bg-emerald-50 text-emerald-800',
  invoiced: 'bg-[#151515] text-white',
  cancelled: 'bg-red-50 text-red-700',
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  clients,
  products,
  lots,
  onRefresh,
}) => {
  const { t } = useI18n();
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    client_id: clients[0]?.id || '',
    edi_po_reference: '',
    incoterms: 'DDP',
    requested_delivery_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    temp_regime: 'ambient',
    freight_eur: '1250',
    notes: '',
  });
  const [lines, setLines] = useState<
    Array<{ product_id: string; lot_id: string; cases_qty: number }>
  >([
    {
      product_id: products[0]?.id || '',
      lot_id: '',
      cases_qty: 60,
    },
  ]);

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.edi_po_reference || '').toLowerCase().includes(q) ||
        (o.client_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openOrder = async (id: string) => {
    const full = await api.get<Order>(`/orders/${id}`);
    setSelected(full);
  };

  const handleStatusChange = async (orderId: string, status: string) => {
    await api.patch(`/orders/${orderId}`, { status });
    onRefresh();
    if (selected?.id === orderId) {
      const full = await api.get<Order>(`/orders/${orderId}`);
      setSelected(full);
    }
  };

  const handleToggleDoc = async (field: string, current: number) => {
    if (!selected) return;
    await api.patch(`/orders/${selected.id}`, { [field]: current ? 0 : 1 });
    const full = await api.get<Order>(`/orders/${selected.id}`);
    setSelected(full);
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/orders', {
        ...form,
        client_id: form.client_id || clients[0]?.id,
        freight_eur: Number(form.freight_eur),
        items: lines
          .filter((l) => l.product_id)
          .map((l) => ({
            product_id: l.product_id,
            lot_id: l.lot_id || null,
            cases_qty: Number(l.cases_qty),
          })),
      });
      setCreateOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5D62]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('orders.search')}
              className="w-60 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] py-2 pl-9 pr-4 text-xs focus:border-[#151515] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs focus:border-[#151515] focus:outline-none"
          >
            <option value="all">{t('col.all_statuses')}</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => {
            setForm((f) => ({ ...f, client_id: f.client_id || clients[0]?.id || '' }));
            setLines([{ product_id: products[0]?.id || '', lot_id: '', cases_qty: 60 }]);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('orders.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
              <tr>
                <th className="px-5 py-3">{t('col.order_po')}</th>
                <th className="px-3 py-3">{t('col.client')}</th>
                <th className="px-3 py-3">{t('orders.col.dc')}</th>
                <th className="px-3 py-3 text-right">{t('col.pallets')}</th>
                <th className="px-3 py-3 text-right">{t('col.net_total')}</th>
                <th className="px-3 py-3 text-right">{t('col.margin')}</th>
                <th className="px-5 py-3 text-right">{t('col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filtered.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => openOrder(o.id)}
                  className="cursor-pointer hover:bg-[#FAF9F6]"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data font-semibold text-[#18191A]">
                        {o.order_number}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          o.business_model === 'commission'
                            ? 'bg-[#E5D6FC] text-[#4E2A8E]'
                            : 'bg-[#D4F0DC] text-[#1B5E34]'
                        }`}
                      >
                        {t(`model.${o.business_model || 'direct_sale'}`)}
                      </span>
                    </div>
                    <div className="font-mono-data text-[11px] text-[#5A5D62]">
                      PO {o.edi_po_reference || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#18191A]">{o.client_name}</div>
                    <div className="text-[11px] text-[#5A5D62]">
                      {o.parent_group} · {o.incoterms}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="text-[#18191A]">{o.delivery_dc}</div>
                    <div className="font-mono-data text-[11px] text-[#5A5D62]">
                      Due {o.requested_delivery_date} · {o.temp_regime}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-data text-[#18191A]">
                    {o.total_pallets}
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#18191A] tabular-nums">
                    {formatEur(o.total_eur)}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-semibold text-[#151515]">{o.margin_pct}%</div>
                    <div className="text-[11px] text-[#5A5D62]">
                      {formatEur(o.margin_eur)}
                    </div>
                  </td>
                  <td
                    className="px-5 py-3.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={o.status}
                      onChange={(e) => handleStatusChange(o.id, e.target.value)}
                      className={`rounded px-2 py-1 text-[11px] font-medium capitalize focus:outline-none ${
                        STATUS_BADGE[o.status] || 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s} className="bg-white text-[#18191A]">
                          {t(`status.${s}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.order_number} · ${selected.client_name}` : ''}
        subtitle={
          selected
            ? `EDI PO ${selected.edi_po_reference || 'N/A'} · ${selected.incoterms} · Fixtermin ${selected.requested_delivery_date}`
            : ''
        }
        width="xl"
      >
        {selected && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-4 sm:grid-cols-4">
              <div>
                <div className="text-[#5A5D62]">Subtotal</div>
                <div className="mt-0.5 font-semibold tabular-nums">
                  {formatEur(selected.subtotal_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#5A5D62]">WKZ Rebate</div>
                <div className="mt-0.5 font-semibold text-[#B45309] tabular-nums">
                  -{formatEur(selected.rebate_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Net Invoice Total</div>
                <div className="mt-0.5 font-semibold text-[#18191A] tabular-nums">
                  {formatEur(selected.total_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Net Margin (after freight)</div>
                <div className="mt-0.5 font-semibold text-[#151515] tabular-nums">
                  {formatEur(selected.margin_eur)} ({selected.margin_pct}%)
                </div>
              </div>
            </div>

            {/* Export / Customs Compliance Checklist */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#18191A]">
                <FileCheck2 className="h-3.5 w-3.5 text-[#151515]" />
                {t('orders.docs_title')}
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'docs_cmr', label: 'CMR Waybill' },
                  { key: 'docs_invoice', label: 'Commercial Invoice (EDI INVOIC)' },
                  { key: 'docs_packing_list', label: 'Packing List & SSCC' },
                  { key: 'docs_sanitary', label: 'Sanitary / Veterinary Cert' },
                ].map((doc) => {
                  const checked = Boolean((selected as any)[doc.key]);
                  return (
                    <button
                      key={doc.key}
                      onClick={() => handleToggleDoc(doc.key, checked ? 1 : 0)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        checked
                          ? 'border-[#151515] bg-[#151515]/10 text-[#151515]'
                          : 'border-[#E5E2DA] bg-white text-[#5A5D62]'
                      }`}
                    >
                      {checked ? '✓ ' : '○ '}
                      {doc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Line Items */}
            <div className="overflow-hidden rounded-md border border-[#E5E2DA]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
                  <tr>
                    <th className="px-4 py-2">Product & Provider</th>
                    <th className="px-3 py-2">Allocated Lot / BBD</th>
                    <th className="px-3 py-2 text-right">Cases / Pal</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-4 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {(selected.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#18191A]">{it.product_name}</div>
                        <div className="text-[11px] text-[#5A5D62]">
                          {it.provider_name} · <span className="font-mono-data">{it.sku}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[11px] text-[#5A5D62]">
                        {it.lot_number ? `${it.lot_number} (BBD ${it.bbd_date})` : 'FEFO auto-pick'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {it.cases_qty} cs · {it.pallets} pal
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatEurExact(it.unit_price_eur)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {formatEur(it.line_total_eur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('orders.modal.title')}
        subtitle={t('orders.modal.subtitle')}
        width="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="font-medium text-[#18191A]">Retail Client *</span>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.parent_group} — WKZ {c.rebate_pct}%)
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">EDI PO Reference</span>
              <input
                value={form.edi_po_reference}
                onChange={(e) => setForm({ ...form, edi_po_reference: e.target.value })}
                placeholder="e.g. EDK-2027-0019"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Requested Fixtermin *</span>
              <input
                type="date"
                required
                value={form.requested_delivery_date}
                onChange={(e) =>
                  setForm({ ...form, requested_delivery_date: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Incoterms</span>
              <select
                value={form.incoterms}
                onChange={(e) => setForm({ ...form, incoterms: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                <option value="DDP">DDP (Delivered Duty Paid DE)</option>
                <option value="DAP">DAP (Delivered at Place)</option>
                <option value="FCA">FCA (Free Carrier ES)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Est. Freight Cost (€)</span>
              <input
                type="number"
                value={form.freight_eur}
                onChange={(e) => setForm({ ...form, freight_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#18191A]">Order Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setLines([
                    ...lines,
                    { product_id: products[0]?.id || '', lot_id: '', cases_qty: 40 },
                  ])
                }
                className="text-xs font-medium text-[#151515] hover:underline"
              >
                + Add Line
              </button>
            </div>
            {lines.map((line, idx) => {
              const matchingLots = lots.filter(
                (l) => l.product_id === line.product_id && l.status === 'available',
              );
              return (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-2.5"
                >
                  <select
                    value={line.product_id}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...next[idx], product_id: e.target.value, lot_id: '' };
                      setLines(next);
                    }}
                    className="col-span-5 rounded border border-[#E5E2DA] bg-white px-2 py-1.5"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatEurExact(p.wholesale_price_eur)})
                      </option>
                    ))}
                  </select>
                  <select
                    value={line.lot_id}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...next[idx], lot_id: e.target.value };
                      setLines(next);
                    }}
                    className="col-span-4 rounded border border-[#E5E2DA] bg-white px-2 py-1.5 font-mono-data text-[11px]"
                  >
                    <option value="">Auto FEFO Lot</option>
                    {matchingLots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lot_number} ({l.remaining_shelf_life_pct}% MHD)
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.cases_qty}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx] = { ...next[idx], cases_qty: Number(e.target.value) };
                      setLines(next);
                    }}
                    className="col-span-2 rounded border border-[#E5E2DA] bg-white px-2 py-1.5 text-right tabular-nums"
                    placeholder="Cases"
                  />
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    disabled={lines.length === 1}
                    className="col-span-1 flex justify-center text-[#5A5D62] hover:text-[#B91C1C] disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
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
              disabled={saving}
              className="rounded-full bg-[#151515] px-4 py-1.5 font-medium text-white hover:bg-[#2A2A2A]"
            >
              {saving ? 'Creating...' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
