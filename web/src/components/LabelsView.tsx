import React, { useState } from 'react';
import { Plus, AlertTriangle, Printer, MinusCircle, FileCheck2 } from 'lucide-react';
import { Client, LabelItem, Product, Provider } from '../types';
import { api } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface LabelsViewProps {
  labels: LabelItem[];
  providers: Provider[];
  clients: Client[];
  products: Product[];
  onRefresh: () => void;
}

const COUNTRIES = ['all', 'DE', 'PL', 'BG', 'AT', 'CH'];

export const LabelsView: React.FC<LabelsViewProps> = ({
  labels,
  providers,
  clients,
  products,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [countryFilter, setCountryFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [reorderLabel, setReorderLabel] = useState<LabelItem | null>(null);
  const [reorderQty, setReorderQty] = useState('15000');
  const [printer, setPrinter] = useState('Etikettendruckerei Nord GmbH');

  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    client_id: clients[0]?.id || '',
    product_id: products[0]?.id || '',
    country_code: 'DE',
    label_code: '',
    version: 'v1.0',
    artwork_filename: '',
    approval_status: 'approved',
    stock_qty: '10000',
    min_stock_qty: '5000',
    lead_time_days: '14',
    notes: '',
  });

  const filtered = labels.filter((l) =>
    countryFilter === 'all' ? true : l.country_code === countryFilter,
  );

  const handleDeduct = async (label: LabelItem) => {
    await api.post(`/labels/${label.id}/deduct`, { qty: 1000, reason: 'Auslieferung' });
    onRefresh();
  };

  const handleReorder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reorderLabel) return;
    await api.post(`/labels/${reorderLabel.id}/orders`, {
      order_qty: Number(reorderQty),
      printer_supplier: printer,
    });
    setReorderLabel(null);
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/labels', {
      ...form,
      provider_id: form.provider_id || providers[0]?.id,
      client_id: form.client_id || clients[0]?.id,
      product_id: form.product_id || products[0]?.id,
      stock_qty: Number(form.stock_qty),
      min_stock_qty: Number(form.min_stock_qty),
      lead_time_days: Number(form.lead_time_days),
    });
    setCreateOpen(false);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {COUNTRIES.map((c) => (
            <button
              key={c}
              onClick={() => setCountryFilter(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                countryFilter === c
                  ? 'bg-[#2E8E63] text-white'
                  : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-white'
              }`}
            >
              {c === 'all' ? (lang === 'de' ? 'Alle Länder' : 'Todos los países') : c}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            setForm((f) => ({
              ...f,
              provider_id: f.provider_id || providers[0]?.id || '',
              client_id: f.client_id || clients[0]?.id || '',
              product_id: f.product_id || products[0]?.id || '',
            }));
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#247550]"
        >
          <Plus className="h-3.5 w-3.5" />
          {lang === 'de' ? 'Neues Länder-Etikett' : 'Nueva Etiqueta País'}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6F3EC] bg-[#F3FBF7] text-[11px] font-semibold text-[#667D73]">
              <tr>
                <th className="px-5 py-3">
                  {lang === 'de' ? 'Etikett & Land' : 'Etiqueta y País'}
                </th>
                <th className="px-3 py-3">
                  {lang === 'de' ? 'Produzent · Kunde · Artikel' : 'Productor · Cliente · Artículo'}
                </th>
                <th className="px-3 py-3">
                  {lang === 'de' ? 'Druckdatei & Freigabe' : 'Arte Final y Aprobación'}
                </th>
                <th className="px-3 py-3 text-right">
                  {lang === 'de' ? 'Bestand / Min.' : 'Stock / Mín.'}
                </th>
                <th className="px-5 py-3 text-right">
                  {lang === 'de' ? 'Aktionen' : 'Acciones'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F3EC]">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-white">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#54B88A] px-2.5 py-0.5 font-mono-data text-[11px] font-bold text-[#1E5E7A]">
                        {l.country_code}
                      </span>
                      <span className="font-mono-data font-bold text-[#1C2E26]">
                        {l.label_code}
                      </span>
                      <span className="rounded-full bg-[#E7F6EE] px-2 py-0.5 font-mono-data text-[10px] font-semibold text-[#4E665C]">
                        {l.version}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-semibold text-[#1C2E26]">
                      {l.product_name} → {l.client_name}
                    </div>
                    <div className="text-[11px] text-[#667D73]">
                      {l.provider_name} · {lang === 'de' ? 'Lieferzeit' : 'Plazo'} {l.lead_time_days}d
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-[#1C2E26]" />
                      <span className="font-mono-data text-[11px] text-[#4E665C]">
                        {l.artwork_filename || '—'}
                      </span>
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        l.approval_status === 'approved'
                          ? 'bg-[#DFF4EA] text-[#1E6B48]'
                          : 'bg-[#FDF1D6] text-[#8A6014]'
                      }`}
                    >
                      {l.approval_status}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="inline-flex items-center gap-1.5 font-bold">
                      {l.is_low_stock && (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#B91C1C]" />
                      )}
                      <span className={l.is_low_stock ? 'text-[#B91C1C]' : 'text-[#1C2E26]'}>
                        {l.stock_qty.toLocaleString('de-DE')}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#667D73]">
                      Min {l.min_stock_qty.toLocaleString('de-DE')}
                      {Number(l.open_print_orders || 0) > 0 && (
                        <span className="ml-1.5 rounded-full bg-[#DFF4EA] px-1.5 py-0.2 text-[10px] font-semibold text-[#1E6B48]">
                          +{l.open_print_orders} Druck
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleDeduct(l)}
                        title={lang === 'de' ? '-1.000 Stk abbuchen' : 'Descontar 1.000 uds'}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4E665C] hover:bg-[#EAF7F1]"
                      >
                        <MinusCircle className="h-3 w-3" /> -1k
                      </button>
                      <button
                        onClick={() => setReorderLabel(l)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#2E8E63] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#247550]"
                      >
                        <Printer className="h-3 w-3" />
                        {lang === 'de' ? 'Druckauftrag' : 'Reimprimir'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print Reorder Modal */}
      <Modal
        open={!!reorderLabel}
        onClose={() => setReorderLabel(null)}
        title={
          reorderLabel
            ? `${lang === 'de' ? 'Druckauftrag auslösen' : 'Orden de Impresión'} · ${reorderLabel.label_code} (${reorderLabel.country_code})`
            : ''
        }
      >
        <form onSubmit={handleReorder} className="space-y-3.5 text-xs">
          <label className="block">
            <span className="font-semibold">
              {lang === 'de' ? 'Auflage (Stück)' : 'Cantidad (unidades)'}
            </span>
            <input
              type="number"
              required
              value={reorderQty}
              onChange={(e) => setReorderQty(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
            />
          </label>
          <label className="block">
            <span className="font-semibold">
              {lang === 'de' ? 'Druckerei' : 'Imprenta'}
            </span>
            <input
              required
              value={printer}
              onChange={(e) => setPrinter(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReorderLabel(null)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white"
            >
              {lang === 'de' ? 'Druckauftrag senden' : 'Enviar a imprenta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Label Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={lang === 'de' ? 'Neues Länder-Etikett anlegen' : 'Crear Etiqueta por País'}
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold">Land / País</span>
              <select
                value={form.country_code}
                onChange={(e) => setForm({ ...form, country_code: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {COUNTRIES.filter((c) => c !== 'all').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Etikett-Code *</span>
              <input
                required
                value={form.label_code}
                onChange={(e) => setForm({ ...form, label_code: e.target.value })}
                placeholder="LBL-KFL-RO-PUL"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Produzent</span>
              <select
                value={form.provider_id}
                onChange={(e) => setForm({ ...form, provider_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Handelskunde</span>
              <select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Artikel</span>
              <select
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Version & Druckdatei</span>
              <input
                value={form.artwork_filename}
                onChange={(e) => setForm({ ...form, artwork_filename: e.target.value })}
                placeholder="Kaufland_RO_Pulpo_v1.0.pdf"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Bestand (Stk)</span>
              <input
                type="number"
                value={form.stock_qty}
                onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Mindestbestand (Stk)</span>
              <input
                type="number"
                value={form.min_stock_qty}
                onChange={(e) => setForm({ ...form, min_stock_qty: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
