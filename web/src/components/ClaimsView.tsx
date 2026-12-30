import React, { useState } from 'react';
import { Plus, ShieldAlert } from 'lucide-react';
import { Claim, Client, Lot, Order } from '../types';
import { api, formatEur } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ClaimsViewProps {
  claims: Claim[];
  clients: Client[];
  orders: Order[];
  lots: Lot[];
  onRefresh: () => void;
}

const CLAIM_STATUSES = ['open', 'investigating', 'provider_debit', 'resolved', 'rejected'];

const SEVERITY_STYLE: Record<string, string> = {
  high: 'bg-red-50 text-[#B91C1C]',
  medium: 'bg-amber-50 text-[#B45309]',
  low: 'bg-stone-100 text-stone-700',
};

export const ClaimsView: React.FC<ClaimsViewProps> = ({
  claims,
  clients,
  orders,
  lots,
  onRefresh,
}) => {
  const { t } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    client_id: clients[0]?.id || '',
    order_id: '',
    lot_id: '',
    category: 'temperature_excursion',
    severity: 'medium',
    financial_impact_eur: '850',
    description: '',
    corrective_action: '',
  });

  const handleStatusChange = async (id: string, status: string) => {
    await api.patch(`/claims/${id}`, { status });
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/claims', {
      ...form,
      client_id: form.client_id || clients[0]?.id,
      order_id: form.order_id || null,
      lot_id: form.lot_id || null,
      financial_impact_eur: Number(form.financial_impact_eur),
    });
    setCreateOpen(false);
    setForm({
      client_id: clients[0]?.id || '',
      order_id: '',
      lot_id: '',
      category: 'temperature_excursion',
      severity: 'medium',
      financial_impact_eur: '850',
      description: '',
      corrective_action: '',
    });
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#5A5D62]">{t('claims.intro')}</p>
        <button
          onClick={() => {
            setForm((f) => ({ ...f, client_id: f.client_id || clients[0]?.id || '' }));
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('claims.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
              <tr>
                <th className="px-5 py-3">{t('claims.col.claim')}</th>
                <th className="px-3 py-3">{t('claims.col.refs')}</th>
                <th className="px-3 py-3">{t('claims.col.issue')}</th>
                <th className="px-3 py-3 text-right">{t('claims.col.exposure')}</th>
                <th className="px-5 py-3 text-right">{t('col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {claims.map((cl) => (
                <tr key={cl.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-1.5 font-mono-data font-semibold text-[#18191A]">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#B91C1C]" />
                      {cl.claim_number}
                    </div>
                    <div className="font-mono-data text-[11px] text-[#5A5D62]">
                      {cl.reported_date}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#18191A]">{cl.client_name}</div>
                    <div className="font-mono-data text-[11px] text-[#5A5D62]">
                      {cl.order_number || '—'} {cl.lot_number ? `· ${cl.lot_number}` : ''}
                    </div>
                  </td>
                  <td className="max-w-md px-3 py-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          SEVERITY_STYLE[cl.severity] || 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {cl.severity}
                      </span>
                      <span className="font-medium capitalize text-[#18191A]">
                        {cl.category.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#5A5D62]">{cl.description}</p>
                    {cl.corrective_action && (
                      <p className="mt-0.5 text-[11px] text-[#151515]">
                        Action: {cl.corrective_action}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#B91C1C] tabular-nums">
                    {formatEur(cl.financial_impact_eur)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <select
                      value={cl.status}
                      onChange={(e) => handleStatusChange(cl.id, e.target.value)}
                      className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-medium capitalize"
                    >
                      {CLAIM_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace('_', ' ')}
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

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Quality Claim or Retail Chargeback"
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-[#18191A]">Retail Client *</span>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Category</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                <option value="temperature_excursion">Temperature Excursion</option>
                <option value="shelf_life_rejection">Shelf-Life (MHD) Rejection</option>
                <option value="late_delivery">Late Delivery (Fixtermin Fine)</option>
                <option value="damaged_packaging">Damaged Pallet / Packaging</option>
                <option value="labeling_error">German Allergen / EAN Labeling</option>
                <option value="short_shipment">Short Shipment</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Linked Order</span>
              <select
                value={form.order_id}
                onChange={(e) => setForm({ ...form, order_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                <option value="">None</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>{o.order_number}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Linked Lot</span>
              <select
                value={form.lot_id}
                onChange={(e) => setForm({ ...form, lot_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data"
              >
                <option value="">None</option>
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>{l.lot_number}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Severity</span>
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Financial Impact (€)</span>
              <input
                type="number"
                value={form.financial_impact_eur}
                onChange={(e) => setForm({ ...form, financial_impact_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-medium text-[#18191A]">Description *</span>
            <textarea
              required
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
            />
          </label>
          <label className="block">
            <span className="font-medium text-[#18191A]">Corrective Action</span>
            <textarea
              rows={2}
              value={form.corrective_action}
              onChange={(e) => setForm({ ...form, corrective_action: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5"
            />
          </label>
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
              Log Claim
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
