import React, { useState } from 'react';
import { Plus, Truck, ThermometerSnowflake, AlertTriangle } from 'lucide-react';
import { Order, Shipment } from '../types';
import { api, formatEur } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ShipmentsViewProps {
  shipments: Shipment[];
  orders: Order[];
  onRefresh: () => void;
}

const SHIPMENT_STATUSES = [
  'scheduled',
  'loading_es',
  'in_transit',
  'at_german_dc',
  'delivered',
  'delayed',
];

const STATUS_STYLE: Record<string, string> = {
  scheduled: 'bg-stone-100 text-stone-700',
  loading_es: 'bg-amber-50 text-amber-800',
  in_transit: 'bg-indigo-50 text-indigo-800',
  at_german_dc: 'bg-sky-50 text-sky-800',
  delivered: 'bg-emerald-50 text-emerald-800',
  delayed: 'bg-red-50 text-red-700',
};

export const ShipmentsView: React.FC<ShipmentsViewProps> = ({
  shipments,
  orders,
  onRefresh,
}) => {
  const { t } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    order_id: '',
    carrier: 'Nagel-Group Food Logistics',
    cmr_number: '',
    truck_plate: 'ES-6410-KLP',
    origin_hub: 'Jaén / Sevilla',
    destination_dc: 'EDEKA Lager Moers',
    departure_date: new Date().toISOString().slice(0, 10),
    eta_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    temp_setpoint_c: '4.0',
    temp_recorded_c: '4.1',
    pallets_count: '8',
    freight_cost_eur: '1650',
    notes: '',
  });

  const handleStatusChange = async (id: string, status: string) => {
    await api.patch(`/shipments/${id}`, { status });
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/shipments', {
      ...form,
      order_id: form.order_id || null,
      temp_setpoint_c: Number(form.temp_setpoint_c),
      temp_recorded_c: Number(form.temp_recorded_c),
      pallets_count: Number(form.pallets_count),
      freight_cost_eur: Number(form.freight_cost_eur),
    });
    setCreateOpen(false);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#667D73]">{t('shipments.intro')}</p>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#247550]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('shipments.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
              <tr>
                <th className="px-5 py-3">{t('shipments.col.cmr')}</th>
                <th className="px-3 py-3">{t('shipments.col.corridor')}</th>
                <th className="px-3 py-3">{t('shipments.col.carrier')}</th>
                <th className="px-3 py-3">{t('shipments.col.logger')}</th>
                <th className="px-3 py-3 text-right">{t('shipments.col.freight')}</th>
                <th className="px-5 py-3 text-right">{t('col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F3EC]">
              {shipments.map((s) => (
                <tr key={s.id} className="hover:bg-[#F8FDFB]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2 font-mono-data font-semibold text-[#1C2E26]">
                      <Truck className="h-3.5 w-3.5 text-[#1C2E26]" />
                      {s.shipment_number}
                    </div>
                    <div className="font-mono-data text-[11px] text-[#667D73]">
                      {s.cmr_number} {s.order_number ? `· ${s.order_number}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#1C2E26]">
                      {s.origin_hub} → {s.destination_dc}
                    </div>
                    <div className="font-mono-data text-[11px] text-[#667D73]">
                      Dep {s.departure_date} · ETA {s.eta_date}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#1C2E26]">{s.carrier}</div>
                    <div className="font-mono-data text-[11px] text-[#667D73]">
                      {s.truck_plate || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 font-mono-data">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                        s.temp_alert
                          ? 'bg-red-50 text-[#B91C1C]'
                          : 'bg-emerald-50 text-[#2E8E63]'
                      }`}
                    >
                      {s.temp_alert ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <ThermometerSnowflake className="h-3 w-3" />
                      )}
                      {s.temp_recorded_c}°C (set {s.temp_setpoint_c}°C)
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-semibold text-[#1C2E26]">
                      {formatEur(s.freight_cost_eur)}
                    </div>
                    <div className="text-[11px] text-[#667D73]">{s.pallets_count} pal</div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <select
                      value={s.status}
                      onChange={(e) => handleStatusChange(s.id, e.target.value)}
                      className={`rounded px-2 py-1 text-[11px] font-medium capitalize focus:outline-none ${
                        STATUS_STYLE[s.status] || 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {SHIPMENT_STATUSES.map((st) => (
                        <option key={st} value={st} className="bg-white text-[#1C2E26]">
                          {st.replace('_', ' ')}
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
        title="Dispatch Spain → Germany Shipment"
        subtitle="Book a food-logistics reefer or ambient carrier with CMR & temperature setpoint."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Linked Order</span>
              <select
                value={form.order_id}
                onChange={(e) => setForm({ ...form, order_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              >
                <option value="">Stock Replenishment (No Order)</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_number} — {o.client_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Carrier *</span>
              <select
                value={form.carrier}
                onChange={(e) => setForm({ ...form, carrier: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              >
                <option>Nagel-Group Food Logistics</option>
                <option>Dachser Food Logistics</option>
                <option>Primafrio Reefer Express</option>
                <option>Acotral / Mercadona Logistics</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Origin Hub (Spain) *</span>
              <input
                required
                value={form.origin_hub}
                onChange={(e) => setForm({ ...form, origin_hub: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Destination DC (Germany) *</span>
              <input
                required
                value={form.destination_dc}
                onChange={(e) => setForm({ ...form, destination_dc: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Departure Date</span>
              <input
                type="date"
                value={form.departure_date}
                onChange={(e) => setForm({ ...form, departure_date: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">ETA Date</span>
              <input
                type="date"
                value={form.eta_date}
                onChange={(e) => setForm({ ...form, eta_date: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Setpoint Temp (°C)</span>
              <input
                type="number"
                step="0.1"
                value={form.temp_setpoint_c}
                onChange={(e) => setForm({ ...form, temp_setpoint_c: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1C2E26]">Freight Cost (€)</span>
              <input
                type="number"
                value={form.freight_cost_eur}
                onChange={(e) => setForm({ ...form, freight_cost_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-[#DCEEE5] px-3.5 py-1.5 font-medium text-[#667D73]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2E8E63] px-4 py-1.5 font-medium text-white hover:bg-[#247550]"
            >
              Dispatch
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
