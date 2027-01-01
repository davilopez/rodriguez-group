import React, { useEffect, useState } from 'react';
import { Plus, Search, FileCheck2, Trash2, Send, PackageCheck, ReceiptText } from 'lucide-react';
import { Client, ClientProductMapping, Lot, Order, Product } from '../types';
import { api, formatEur, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { OrderStatusBadge } from './OrderStatusBadge';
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

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  clients,
  products,
  lots,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [listError, setListError] = useState('');
  const [createError, setCreateError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [saving, setSaving] = useState(false);
  const [delForm, setDelForm] = useState({ ordered: '120', delivered: '115', producerLs: '', delayDays: '0', notes: '' });
  const [cnForm, setCnForm] = useState({ reason: 'Mengenabweichung / Fehllieferung', amount: '250' });
  const [clientAllowedProducts, setClientAllowedProducts] = useState<ClientProductMapping[]>([]);
  const [onlyAuthorized, setOnlyAuthorized] = useState(true);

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

  useEffect(() => {
    if (!createOpen || !form.client_id) return;
    api
      .get<ClientProductMapping[]>(`/clients/${form.client_id}/products`)
      .then((rows) => {
        const listed = rows.filter((r) => r.listed_status === 'listed');
        setClientAllowedProducts(listed);
        if (listed.length > 0) {
          setLines([{ product_id: listed[0].product_id, lot_id: '', cases_qty: 60 }]);
        }
      })
      .catch(() => setClientAllowedProducts([]));
  }, [createOpen, form.client_id]);

  const selectableProducts =
    onlyAuthorized && clientAllowedProducts.length > 0
      ? products.filter((p) => clientAllowedProducts.some((m) => m.product_id === p.id))
      : products;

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
    setListError('');
    setStatusError('');
    try {
      setSelected(await api.get<Order>(`/orders/${id}`));
    } catch {
      setListError('orders.load_failed');
    }
  };

  const handleStatusChange = async (orderId: string, status: string) => {
    setStatusError('');
    setUpdatingStatus(true);
    try {
      await api.patch(`/orders/${orderId}`, { status });
      setSelected((order) => order?.id === orderId ? { ...order, status } : order);
      onRefresh();
    } catch {
      setStatusError('orders.status_failed');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleToggleDoc = async (field: string, current: number) => {
    if (!selected) return;
    await api.patch(`/orders/${selected.id}`, { [field]: current ? 0 : 1 });
    const full = await api.get<Order>(`/orders/${selected.id}`);
    setSelected(full);
    onRefresh();
  };

  const handleForwardProducer = async () => {
    if (!selected) return;
    const full = await api.post<Order>(`/orders/${selected.id}/forward-producer`, {});
    setSelected(full);
    onRefresh();
  };

  const handleAddDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const full = await api.post<Order>(`/orders/${selected.id}/deliveries`, {
      ordered_cases: Number(delForm.ordered),
      delivered_cases: Number(delForm.delivered),
      producer_delivery_note_ref: delForm.producerLs || undefined,
      delay_days: Number(delForm.delayDays || 0),
      notes: delForm.notes || undefined,
    });
    setSelected(full);
    setDelForm({ ordered: '120', delivered: '120', producerLs: '', delayDays: '0', notes: '' });
    onRefresh();
  };

  const handleAddCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const full = await api.post<Order>(`/orders/${selected.id}/credit-notes`, {
      reason: cnForm.reason,
      amount_eur: Number(cnForm.amount),
    });
    setSelected(full);
    setCnForm({ reason: 'Mengenabweichung / Fehllieferung', amount: '250' });
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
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
    } catch {
      setCreateError('orders.create_failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('orders.search')}
              placeholder={t('orders.search')}
              className="rg-control w-full sm:w-72 border border-[#DCEEE5] bg-white py-2 pl-9 pr-4 text-xs focus:border-[#2E8E63] focus:outline-none"
            />
          </div>
          <select
            aria-label={t('col.status')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rg-control border border-[#DCEEE5] bg-white px-2.5 py-1.5 text-xs focus:border-[#2E8E63] focus:outline-none"
          >
            <option value="all">{t('col.all_statuses')}</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </select>
        </div>

        <span className="text-sm text-[#526761] sm:ml-auto" role="status">{t('orders.count')}: {filtered.length}</span>
        <button
          onClick={() => {
            setForm((f) => ({ ...f, client_id: f.client_id || clients[0]?.id || '' }));
            setLines([{ product_id: products[0]?.id || '', lot_id: '', cases_qty: 60 }]);
            setCreateError('');
            setCreateOpen(true);
          }}
          className="rg-primary inline-flex items-center gap-1.5 px-3.5 py-1.5"
        >
          <Plus className="h-3.5 w-3.5" /> {t('orders.add')}
        </button>
      </div>

      {listError && <p role="alert" className="text-sm text-red-800">{t(listError)}</p>}
      <div className="overflow-hidden rounded-[14px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="orders-table rg-table w-full text-left text-xs">
            <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
              <tr>
                <th className="px-5 py-3">{t('col.order_po')}</th>
                <th className="px-3 py-3">{t('col.client')}</th>
                <th className="px-3 py-3">{t('orders.delivery')}</th>
                <th className="px-3 py-3 text-right">{t('col.pallets')}</th>
                <th className="px-3 py-3 text-right">{t('col.net_total')}</th>
                <th className="px-3 py-3 text-right">{t('col.margin')}</th>
                <th className="px-5 py-3 text-right">{t('col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F3EC]">
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="p-5">{t('orders.empty')}</td></tr>
              )}
              {filtered.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => openOrder(o.id)}
                  className="cursor-pointer hover:bg-[#F8FDFB]"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <button type="button" className="rg-record-link" onClick={(event) => {
                        event.stopPropagation();
                        void openOrder(o.id);
                      }}>{o.order_number}</button>
                      <span
                        className="rounded-md bg-[#E7F6EE] px-2 py-0.5 text-[#1E6B48]"
                      >
                        {t(`model.${o.business_model || 'direct_sale'}`)}
                      </span>
                    </div>
                    <div className="font-mono-data text-[11px] text-[#667D73]">
                      PO {o.edi_po_reference || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#1C2E26]">{o.client_name}</div>
                    <div className="text-[11px] text-[#667D73]">
                      {o.parent_group} · {o.incoterms}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="text-[#1C2E26]">{o.delivery_dc}</div>
                    <div className="font-mono-data text-[11px] text-[#667D73]">
                      {o.requested_delivery_date} · {o.temp_regime}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono-data text-[#1C2E26]">
                    {o.total_pallets}
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#1C2E26] tabular-nums">
                    {formatEur(o.total_eur)}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-semibold text-[#1C2E26]">{o.margin_pct}%</div>
                    <div className="text-[11px] text-[#667D73]">
                      {formatEur(o.margin_eur)}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <OrderStatusBadge status={o.status} />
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
            ? `${t('orders.po')} ${selected.edi_po_reference || '—'} · ${selected.incoterms} · ${t('orders.delivery')} ${selected.requested_delivery_date}`
            : ''
        }
        width="xl"
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <label className="flex flex-wrap items-center gap-3 font-semibold">
              {t('col.status')}
              <select
                className="rg-control bg-white px-3"
                value={selected.status}
                disabled={updatingStatus}
                onChange={(event) => void handleStatusChange(selected.id, event.target.value)}
              >
                {!ORDER_STATUSES.includes(selected.status) && (
                  <option value={selected.status}>{selected.status}</option>
                )}
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>{t(`status.${status}`)}</option>
                ))}
              </select>
            </label>
            {statusError && <p role="alert" className="text-red-800">{t(statusError)}</p>}
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[#DCEEE5] bg-[#F8FDFB] p-4 sm:grid-cols-4">
              <div>
                <div className="text-[#667D73]">{t('orders.subtotal')}</div>
                <div className="mt-0.5 font-semibold tabular-nums">
                  {formatEur(selected.subtotal_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#667D73]">{t('orders.rebate')}</div>
                <div className="mt-0.5 font-semibold text-[#B45309] tabular-nums">
                  -{formatEur(selected.rebate_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#667D73]">{t('orders.invoice_total')}</div>
                <div className="mt-0.5 font-semibold text-[#1C2E26] tabular-nums">
                  {formatEur(selected.total_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#667D73]">{t('orders.net_margin')}</div>
                <div className="mt-0.5 font-semibold text-[#1C2E26] tabular-nums">
                  {formatEur(selected.margin_eur)} ({selected.margin_pct}%)
                </div>
              </div>
            </div>

            {/* 8-Step Dual Business Model Workflow */}
            <div className="rounded-2xl border border-[#E6F3EC] bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#1C2E26]">
                    {selected.business_model === 'commission'
                      ? lang === 'de'
                        ? 'Provisionsgeschäft (Produzent → Endkunde · RG-Provision an Produzent)'
                        : 'Provisionsgeschäft (Productor → Cliente · Comisión RG al Productor)'
                      : lang === 'de'
                        ? 'Warenverkauf (RG ↔ Endkunde & Produzent · RG-Provision bei Ankunft)'
                        : 'Warenverkauf (RG ↔ Cliente y Productor · Comisión RG a la llegada)'}
                  </span>
                  {selected.rg_delivery_note_ref && (
                    <span className="rounded-full bg-[#E7F6EE] px-2 py-0.5 font-mono-data text-[10px]">
                      LS {selected.rg_delivery_note_ref}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleForwardProducer}
                  className="rg-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px]"
                >
                  <Send className="h-3 w-3" />
                  {selected.producer_forwarded_at
                    ? lang === 'de'
                      ? 'An Produzent weitergeleitet ✓'
                      : 'Enviado al productor ✓'
                    : lang === 'de'
                      ? 'An Produzent weiterleiten'
                      : 'Enviar al productor'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(selected.business_model === 'commission'
                  ? [
                      { n: 1, l: lang === 'de' ? '1. Kundenbestellung' : '1. Pedido cliente', done: true },
                      { n: 2, l: lang === 'de' ? '2. Auftragserfassung' : '2. Registro', done: true },
                      { n: 3, l: lang === 'de' ? '3. Weiterleitung ES' : '3. Envío productor', done: Boolean(selected.producer_forwarded_at) },
                      { n: 4, l: lang === 'de' ? '4. Produzent fakturiert Kunde' : '4. Productor factura cliente', done: Boolean(selected.producer_delivery_note_ref) },
                      { n: 5, l: lang === 'de' ? '5. Lieferkontrolle' : '5. Control entrega', done: ['delivered', 'invoiced'].includes(selected.status) },
                      { n: 6, l: lang === 'de' ? '6. Provision berechnet' : '6. Comisión calculada', done: Number(selected.commission_eur || 0) > 0 },
                      { n: 7, l: lang === 'de' ? '7. RG-Provisionsrechnung ES' : '7. Factura comisión ES', done: selected.status === 'invoiced' },
                      { n: 8, l: lang === 'de' ? '8. Zahlungseingang Prov.' : '8. Cobro comisión', done: selected.payment_status === 'paid' },
                    ]
                  : [
                      { n: 1, l: lang === 'de' ? '1. Kundenbestellung' : '1. Pedido cliente', done: true },
                      { n: 2, l: lang === 'de' ? '2. RG-Lieferschein & ES' : '2. Albarán RG y envío ES', done: Boolean(selected.producer_forwarded_at) },
                      { n: 3, l: lang === 'de' ? '3. Wareneingang Endkunde' : '3. Llegada al cliente', done: ['delivered', 'invoiced'].includes(selected.status) },
                      { n: 4, l: lang === 'de' ? '4. RG-Warenrechnung Kunde' : '4. Factura RG al cliente', done: selected.status === 'invoiced' },
                      { n: 5, l: lang === 'de' ? '5. Eingangsrechnung ES' : '5. Factura mercancía ES', done: Boolean(selected.producer_invoice_ref || selected.producer_delivery_note_ref) },
                      { n: 6, l: lang === 'de' ? '6. RG-Provision an ES' : '6. Factura comisión a ES', done: Number(selected.commission_eur || 0) > 0 || ['delivered', 'invoiced'].includes(selected.status) },
                      { n: 7, l: lang === 'de' ? '7. Zahlung Endkunde' : '7. Cobro cliente final', done: selected.payment_status === 'paid' },
                      { n: 8, l: lang === 'de' ? '8. Ausgleich ES-Rechnung' : '8. Pago factura productor', done: selected.payment_status === 'paid' },
                    ]
                ).map((step) => (
                  <div
                    key={step.n}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-medium ${
                      step.done
                        ? 'bg-[#DFF4EA] text-[#1E6B48]'
                        : 'bg-[#EAF7F1] text-[#667D73]'
                    }`}
                  >
                    {step.done ? '✓ ' : '○ '}
                    {step.l}
                  </div>
                ))}
              </div>
            </div>

            {/* Export / Customs Compliance Checklist */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#1C2E26]">
                <FileCheck2 className="h-3.5 w-3.5 text-[#1C2E26]" />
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
                          ? 'border-[#2E8E63] bg-[#2E8E63]/10 text-[#1C2E26]'
                          : 'border-[#DCEEE5] bg-white text-[#667D73]'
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
            <div className="overflow-hidden rounded-md border border-[#DCEEE5]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
                  <tr>
                    <th className="px-4 py-2">Product & Provider</th>
                    <th className="px-3 py-2">Allocated Lot / BBD</th>
                    <th className="px-3 py-2 text-right">Cases / Pal</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-4 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F3EC]">
                  {(selected.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#1C2E26]">{it.product_name}</div>
                        <div className="text-[11px] text-[#667D73]">
                          {it.provider_name} · <span className="font-mono-data">{it.sku}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[11px] text-[#667D73]">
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

            {/* Partial Deliveries / Variances & Credit Notes */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <form
                onSubmit={handleAddDelivery}
                className="space-y-2.5 rounded-2xl border border-[#E6F3EC] bg-white p-4"
              >
                <div className="flex items-center gap-1.5 font-bold text-[#1C2E26]">
                  <PackageCheck className="h-3.5 w-3.5" />
                  {lang === 'de' ? 'Teillieferung / Mengenabweichung erfassen' : 'Registrar Entrega Parcial / Desviación'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Bestellt (cs)"
                    value={delForm.ordered}
                    onChange={(e) => setDelForm({ ...delForm, ordered: e.target.value })}
                    className="rounded-md border border-[#DCEEE5] px-2.5 py-1 tabular-nums"
                  />
                  <input
                    type="number"
                    placeholder="Geliefert (cs)"
                    value={delForm.delivered}
                    onChange={(e) => setDelForm({ ...delForm, delivered: e.target.value })}
                    className="rounded-md border border-[#DCEEE5] px-2.5 py-1 tabular-nums"
                  />
                  <input
                    placeholder="Produzenten-LS Nr."
                    value={delForm.producerLs}
                    onChange={(e) => setDelForm({ ...delForm, producerLs: e.target.value })}
                    className="rounded-md border border-[#DCEEE5] px-2.5 py-1 font-mono-data"
                  />
                  <input
                    type="number"
                    placeholder="Verzug (Tage)"
                    value={delForm.delayDays}
                    onChange={(e) => setDelForm({ ...delForm, delayDays: e.target.value })}
                    className="rounded-md border border-[#DCEEE5] px-2.5 py-1 tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-full bg-[#2E8E63] px-3.5 py-1 text-[11px] font-semibold text-white"
                >
                  {lang === 'de' ? 'Lieferung buchen' : 'Registrar entrega'}
                </button>
                {(selected.deliveries || []).map((d) => (
                  <div key={d.id} className="rounded-xl bg-[#F3FBF7] px-3 py-1.5 text-[11px]">
                    <span className="font-mono-data font-semibold">{d.delivery_number}</span> ·{' '}
                    {d.delivered_cases}/{d.ordered_cases} cs (Abw. {d.variance_cases})
                    {d.producer_delivery_note_ref ? ` · LS ${d.producer_delivery_note_ref}` : ''}
                  </div>
                ))}
              </form>

              <form
                onSubmit={handleAddCreditNote}
                className="space-y-2.5 rounded-2xl border border-[#E6F3EC] bg-white p-4"
              >
                <div className="flex items-center gap-1.5 font-bold text-[#1C2E26]">
                  <ReceiptText className="h-3.5 w-3.5" />
                  {lang === 'de' ? 'Gutschrift / Storno erfassen' : 'Emitir Abono / Cancelación'}
                </div>
                <input
                  value={cnForm.reason}
                  onChange={(e) => setCnForm({ ...cnForm, reason: e.target.value })}
                  className="w-full rounded-md border border-[#DCEEE5] px-2.5 py-1"
                  placeholder="Grund"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={cnForm.amount}
                    onChange={(e) => setCnForm({ ...cnForm, amount: e.target.value })}
                    className="w-32 rounded-md border border-[#DCEEE5] px-2.5 py-1 tabular-nums"
                    placeholder="Betrag €"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#2E8E63] px-3.5 py-1 text-[11px] font-semibold text-white"
                  >
                    {lang === 'de' ? 'Gutschrift anlegen' : 'Emitir abono'}
                  </button>
                </div>
                {(selected.credit_notes || []).map((cn) => (
                  <div key={cn.id} className="rounded-xl bg-[#FDECE9]/60 px-3 py-1.5 text-[11px] text-[#A83B2E]">
                    <span className="font-mono-data font-semibold">{cn.credit_number}</span> ·{' '}
                    -{formatEur(cn.amount_eur)} · {cn.reason}
                  </div>
                ))}
              </form>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => { if (!saving) setCreateOpen(false); }}
        title={t('orders.modal.title')}
        subtitle={t('orders.modal.subtitle')}
        width="xl"
      >
        <form onSubmit={handleCreate} className="rg-order-form space-y-5 text-sm">
          <h3 className="text-base font-semibold">{t('orders.customer_delivery')}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="font-medium text-[#1C2E26]">{t('col.client')} *</span>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.parent_group} — WKZ {c.rebate_pct}%)
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">{t('orders.po')}</span>
              <input
                value={form.edi_po_reference}
                onChange={(e) => setForm({ ...form, edi_po_reference: e.target.value })}
                placeholder="EDK-2027-0019"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">{t('orders.delivery')} *</span>
              <input
                type="date"
                required
                value={form.requested_delivery_date}
                onChange={(e) =>
                  setForm({ ...form, requested_delivery_date: e.target.value })
                }
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Incoterms</span>
              <select
                value={form.incoterms}
                onChange={(e) => setForm({ ...form, incoterms: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              >
                <option value="DDP">DDP</option>
                <option value="DAP">DAP</option>
                <option value="FCA">FCA</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">{t('orders.freight')}</span>
              <input
                type="number"
                value={form.freight_eur}
                onChange={(e) => setForm({ ...form, freight_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#1C2E26]">{t('orders.items')}</span>
                {clientAllowedProducts.length > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#D4F0DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B5E34]">
                    <input
                      type="checkbox"
                      checked={onlyAuthorized}
                      onChange={(e) => setOnlyAuthorized(e.target.checked)}
                      className="h-3 w-3 accent-[#1B5E34]"
                    />
                    {t('orders.authorized')} ({clientAllowedProducts.length})
                  </label>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setLines([
                    ...lines,
                    { product_id: selectableProducts[0]?.id || products[0]?.id || '', lot_id: '', cases_qty: 40 },
                  ])
                }
                className="rg-secondary inline-flex items-center gap-2 px-3"
              >
                <Plus aria-hidden="true" className="h-4 w-4" /> {t('orders.add_line')}
              </button>
            </div>
            {lines.map((line, idx) => {
              const matchingLots = lots.filter(
                (l) => l.product_id === line.product_id && l.status === 'available',
              );
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 items-end gap-2 rounded-md border border-[#DCEEE5] bg-[#F8FDFB] p-2.5 sm:grid-cols-12"
                >
                  <label className="min-w-0 sm:col-span-5">
                    {t('orders.items')}
                    <select
                      value={line.product_id}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], product_id: e.target.value, lot_id: '' };
                        setLines(next);
                      }}
                      className="w-full rounded border border-[#DCEEE5] bg-white px-2 py-1.5"
                    >
                      {selectableProducts.map((p) => {
                        const mapped = clientAllowedProducts.find((m) => m.product_id === p.id);
                        return (
                          <option key={p.id} value={p.id}>
                            {mapped ? '✓ ' : ''}
                            {p.name} ({formatEurExact(mapped?.agreed_price_eur ?? p.wholesale_price_eur)})
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <label className="min-w-0 sm:col-span-4">
                    {t('orders.lot')}
                    <select
                      value={line.lot_id}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], lot_id: e.target.value };
                        setLines(next);
                      }}
                      className="w-full rounded border border-[#DCEEE5] bg-white px-2 py-1.5 font-mono-data text-[11px]"
                    >
                      <option value="">{t('orders.auto_lot')}</option>
                      {matchingLots.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.lot_number} ({l.remaining_shelf_life_pct}% MHD)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-0 sm:col-span-2">
                    {t('orders.cases')}
                    <input
                      type="number"
                      min={1}
                      value={line.cases_qty}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...next[idx], cases_qty: Number(e.target.value) };
                        setLines(next);
                      }}
                      className="w-full rounded border border-[#DCEEE5] bg-white px-2 py-1.5 text-right tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    aria-label={t('orders.remove_line')}
                    disabled={lines.length === 1}
                    className="rg-secondary flex items-center justify-center px-2 text-red-800 disabled:opacity-30 sm:col-span-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <p className="text-[#526761]">{t('orders.fefo_help')}</p>
          {createError && <p role="alert" className="text-red-800">{t(createError)}</p>}
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCEEE5] bg-white py-3">
            <span className="font-semibold">{t('orders.cases')}: {lines.reduce((sum, line) => sum + line.cases_qty, 0)}</span>
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                disabled={saving}
                className="rg-secondary px-4"
              >
                {t('action.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rg-primary px-4 py-1.5"
              >
                {t(saving ? 'orders.creating' : 'orders.create')}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
