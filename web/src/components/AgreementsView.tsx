import React, { useState } from 'react';
import { Plus, Handshake, Trash2 } from 'lucide-react';
import { AuthUser, Client, CommercialAgreement, Product, Provider } from '../types';
import { api, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface AgreementsViewProps {
  agreements: CommercialAgreement[];
  providers: Provider[];
  clients: Client[];
  products: Product[];
  users: AuthUser[];
  currentUser: AuthUser;
  onRefresh: () => void;
}

export const AgreementsView: React.FC<AgreementsViewProps> = ({
  agreements,
  providers,
  clients,
  products,
  users,
  currentUser,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [filter, setFilter] = useState<'all' | 'direct_sale' | 'commission'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    client_id: clients[0]?.id || '',
    product_id: '',
    business_model: 'commission' as 'direct_sale' | 'commission',
    commission_rate: '5.0',
    purchase_price_eur: '',
    sale_price_eur: '',
    rep_id: 'usr-sascha',
    rep_commission_pct: '1.0',
    valid_from: new Date().toISOString().slice(0, 10),
    valid_to: '2027-12-31',
    notes: '',
  });

  const filtered = agreements.filter((a) =>
    filter === 'all' ? true : a.business_model === filter,
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/agreements', {
      ...form,
      provider_id: form.provider_id || providers[0]?.id,
      client_id: form.client_id || clients[0]?.id,
      product_id: form.product_id || null,
      commission_rate: Number(form.commission_rate || 0),
      purchase_price_eur: form.purchase_price_eur ? Number(form.purchase_price_eur) : null,
      sale_price_eur: form.sale_price_eur ? Number(form.sale_price_eur) : null,
      rep_commission_pct: Number(form.rep_commission_pct || 0),
    });
    setCreateOpen(false);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/agreements/${id}`);
    onRefresh();
  };

  const providerProducts = products.filter(
    (p) => !form.provider_id || p.provider_id === form.provider_id,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'direct_sale', 'commission'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setFilter(m)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === m
                  ? 'bg-[#151515] text-white'
                  : 'border border-[#E6DFD0] bg-[#FCFBF7] text-[#4B4841] hover:bg-white'
              }`}
            >
              {m === 'all'
                ? lang === 'de'
                  ? 'Alle Modelle'
                  : 'Todos los modelos'
                : t(`model.${m}`)}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            setForm((f) => ({
              ...f,
              provider_id: f.provider_id || providers[0]?.id || '',
              client_id: f.client_id || clients[0]?.id || '',
            }));
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" />
          {lang === 'de' ? 'Neue Vereinbarung' : 'Nuevo Acuerdo'}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ECE6D9] bg-[#F7F2E7] text-[11px] font-semibold text-[#66635B]">
              <tr>
                <th className="px-5 py-3">
                  {lang === 'de' ? 'Geschäftsmodell' : 'Modelo de Negocio'}
                </th>
                <th className="px-3 py-3">
                  {lang === 'de' ? 'Produzent → Handelskunde' : 'Productor → Cliente'}
                </th>
                <th className="px-3 py-3">{lang === 'de' ? 'Artikel' : 'Producto'}</th>
                <th className="px-3 py-3 text-right">
                  {lang === 'de' ? 'RG Provision / Preise' : 'Comisión RG / Precios'}
                </th>
                <th className="px-3 py-3">
                  {lang === 'de' ? 'Außendienst' : 'Comercial'}
                </th>
                <th className="px-5 py-3 text-right">
                  {lang === 'de' ? 'Gültigkeit' : 'Vigencia'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DC]">
              {filtered.map((a) => {
                const canSeeRepComm =
                  currentUser.permissions.can_view_all_commissions ||
                  a.rep_id === currentUser.id;
                return (
                  <tr key={a.id} className="hover:bg-white">
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                          a.business_model === 'commission'
                            ? 'bg-[#E5D6FC] text-[#4E2A8E]'
                            : 'bg-[#D4F0DC] text-[#1B5E34]'
                        }`}
                      >
                        <Handshake className="h-3 w-3" />
                        {t(`model.${a.business_model}`)}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-semibold text-[#151515]">
                        {a.provider_name} → {a.client_name}
                      </div>
                      {a.notes && (
                        <div className="mt-0.5 text-[11px] text-[#66635B]">{a.notes}</div>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-medium text-[#151515]">
                        {a.product_name || (lang === 'de' ? 'Alle Artikel' : 'Todos los productos')}
                      </div>
                      {a.product_sku && (
                        <div className="font-mono-data text-[11px] text-[#7A766C]">
                          {a.product_sku}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      <div className="space-y-1">
                        {Number(a.commission_rate || 0) > 0 && (
                          <span className="inline-block rounded-full bg-[#CBB2F9]/50 px-2.5 py-0.5 font-bold text-[#3C226D]">
                            {a.commission_rate}% RG Prov.
                          </span>
                        )}
                        {a.business_model === 'direct_sale' && (
                          <div className="text-[11px] text-[#4B4841]">
                            EK {formatEurExact(a.purchase_price_eur)} → VK{' '}
                            <strong className="text-[#151515]">
                              {formatEurExact(a.sale_price_eur)}
                            </strong>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-[11px]">
                      <div className="font-semibold text-[#151515]">{a.rep_name || '—'}</div>
                      <div className="text-[#66635B] tabular-nums">
                        {canSeeRepComm
                          ? `${a.rep_commission_pct}% Prov.`
                          : lang === 'de'
                            ? 'Geschützt'
                            : 'Privado'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono-data text-[11px] text-[#66635B]">
                          {a.valid_from} → {a.valid_to || '∞'}
                        </span>
                        {currentUser.permissions.can_delete_master_data && (
                          <button
                            onClick={() => handleDelete(a.id)}
                            className="rounded-full p-1 text-[#7A766C] hover:bg-red-50 hover:text-[#B91C1C]"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={
          lang === 'de'
            ? 'Geschäftsmodell-Vereinbarung anlegen'
            : 'Crear Acuerdo de Modelo de Negocio'
        }
        subtitle={
          lang === 'de'
            ? 'Bestellungen erkennen automatisch, ob Direktverkauf oder Provisionsgeschäft vorliegt.'
            : 'Los pedidos detectan automáticamente si son Venta Directa o Intermediación/Comisión.'
        }
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Geschäftsmodell' : 'Modelo'}
              </span>
              <select
                value={form.business_model}
                onChange={(e) =>
                  setForm({
                    ...form,
                    business_model: e.target.value as 'direct_sale' | 'commission',
                  })
                }
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                <option value="commission">{t('model.commission')}</option>
                <option value="direct_sale">{t('model.direct_sale')}</option>
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Spanischer Produzent' : 'Productor Español'}
              </span>
              <select
                value={form.provider_id}
                onChange={(e) =>
                  setForm({ ...form, provider_id: e.target.value, product_id: '' })
                }
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Handelskunde' : 'Cliente Retail'}
              </span>
              <select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Artikel (optional)' : 'Producto (opcional)'}
              </span>
              <select
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                <option value="">
                  {lang === 'de' ? 'Alle Artikel des Produzenten' : 'Todos los productos'}
                </option>
                {providerProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Rodriguez Group Provision an Produzent (%)' : 'Comisión RG al Productor (%)'}
              </span>
              <input
                type="number"
                step="0.1"
                value={form.commission_rate}
                onChange={(e) => setForm({ ...form, commission_rate: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            {form.business_model === 'direct_sale' && (
              <>
                <label className="block">
                  <span className="font-semibold text-[#151515]">EK Produzent (€)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.purchase_price_eur}
                    onChange={(e) => setForm({ ...form, purchase_price_eur: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-[#151515]">VK Endkunde (€)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={form.sale_price_eur}
                    onChange={(e) => setForm({ ...form, sale_price_eur: e.target.value })}
                    className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 tabular-nums"
                  />
                </label>
              </>
            )}
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Außendienstmitarbeiter' : 'Comercial Asignado'}
              </span>
              <select
                value={form.rep_id}
                onChange={(e) => setForm({ ...form, rep_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">
                {lang === 'de' ? 'Mitarbeiter-Provision (%)' : 'Comisión Comercial (%)'}
              </span>
              <input
                type="number"
                step="0.1"
                value={form.rep_commission_pct}
                onChange={(e) => setForm({ ...form, rep_commission_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold text-[#151515]">
              {lang === 'de' ? 'Hinweise' : 'Notas'}
            </span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full border border-[#E6DFD0] px-4 py-1.5 font-semibold text-[#66635B]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#151515] px-4 py-1.5 font-semibold text-white hover:bg-[#2A2A2A]"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
