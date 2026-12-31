import React, { useState } from 'react';
import {
  Plus,
  Search,
  Factory,
  Award,
  Star,
  ArrowRight,
  Pencil,
  Trash2,
  Layers,
} from 'lucide-react';
import { AuthUser, ProductCategory, Provider, ProviderCategory } from '../types';
import { api } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ProvidersViewProps {
  providers: Provider[];
  globalCategories?: ProductCategory[];
  currentUser: AuthUser;
  onRefresh: () => void;
  onViewProducts: (providerId: string) => void;
}

const EMPTY_PROVIDER_FORM = {
  name: '',
  region: '',
  tax_id: '',
  specialty: '',
  certifications: 'IFS Food v8, EU-Bio',
  cert_expiry_date: '2027-12-31',
  incoterms: 'FCA',
  lead_time_days: '6',
  moq_pallets: '4',
  temp_capability: 'ambient',
  payment_terms: '30 days net',
  sales_territory: 'DACH',
  production_sites: '',
  commission_default_pct: '5.0',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  notes: '',
};

export const ProvidersView: React.FC<ProvidersViewProps> = ({
  providers,
  globalCategories = [],
  currentUser,
  onRefresh,
  onViewProducts,
}) => {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<Provider | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_PROVIDER_FORM);

  // Producer-level Warengruppen modal state
  const [catProvider, setCatProvider] = useState<Provider | null>(null);
  const [providerCats, setProviderCats] = useState<ProviderCategory[]>([]);
  const [editingPCat, setEditingPCat] = useState<ProviderCategory | null>(null);
  const [pCatForm, setPCatForm] = useState({
    name_de: '',
    name_es: '',
    global_category_id: '',
    description: '',
  });

  const canDelete = Boolean(currentUser.permissions?.can_delete_master_data);

  const filtered = providers.filter((p) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.region.toLowerCase().includes(q) ||
      p.specialty.toLowerCase().includes(q) ||
      p.certifications.toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    setEditingProvider(null);
    setErrorMsg(null);
    setForm(EMPTY_PROVIDER_FORM);
    setModalOpen(true);
  };

  const openEdit = (p: Provider) => {
    setEditingProvider(p);
    setErrorMsg(null);
    setForm({
      name: p.name || '',
      region: p.region || '',
      tax_id: p.tax_id || '',
      specialty: p.specialty || '',
      certifications: p.certifications || 'IFS Food v8',
      cert_expiry_date: p.cert_expiry_date || '2027-12-31',
      incoterms: p.incoterms || 'FCA',
      lead_time_days: String(p.lead_time_days ?? 6),
      moq_pallets: String(p.moq_pallets ?? 4),
      temp_capability: p.temp_capability || 'ambient',
      payment_terms: p.payment_terms || '30 days net',
      sales_territory: p.sales_territory || 'DACH',
      production_sites: p.production_sites || '',
      commission_default_pct: String(p.commission_default_pct ?? 5.0),
      contact_name: p.contact_name || '',
      contact_email: p.contact_email || '',
      contact_phone: p.contact_phone || '',
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    const payload = {
      ...form,
      lead_time_days: Number(form.lead_time_days),
      moq_pallets: Number(form.moq_pallets),
      commission_default_pct: Number(form.commission_default_pct),
    };
    try {
      if (editingProvider) {
        await api.patch(`/providers/${editingProvider.id}`, payload);
      } else {
        await api.post('/providers', payload);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error saving provider');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Provider) => {
    if (!canDelete) return;
    const msg =
      lang === 'de'
        ? `Produzent "${p.name}" wirklich löschen?`
        : `¿Seguro que deseas eliminar al productor "${p.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await api.delete(`/providers/${p.id}`);
      onRefresh();
    } catch (err: any) {
      window.alert(err?.message || 'Cannot delete provider');
    }
  };

  const openProducerCategories = async (p: Provider) => {
    setCatProvider(p);
    setEditingPCat(null);
    setPCatForm({ name_de: '', name_es: '', global_category_id: '', description: '' });
    const rows = await api.get<ProviderCategory[]>(`/providers/${p.id}/categories`);
    setProviderCats(rows);
  };

  const handleSavePCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catProvider) return;
    let rows: ProviderCategory[];
    if (editingPCat) {
      rows = await api.patch<ProviderCategory[]>(
        `/providers/${catProvider.id}/categories/${editingPCat.id}`,
        pCatForm,
      );
    } else {
      rows = await api.post<ProviderCategory[]>(
        `/providers/${catProvider.id}/categories`,
        pCatForm,
      );
    }
    setProviderCats(rows);
    setEditingPCat(null);
    setPCatForm({ name_de: '', name_es: '', global_category_id: '', description: '' });
    onRefresh();
  };

  const handleDeletePCat = async (catId: string) => {
    if (!catProvider || !canDelete) return;
    const rows = await api.delete<ProviderCategory[]>(
      `/providers/${catProvider.id}/categories/${catId}`,
    );
    setProviderCats(rows);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('providers.search')}
            className="w-72 rounded-full border border-[#DCEEE5] bg-white py-2 pl-9 pr-4 text-xs focus:border-[#2E8E63] focus:outline-none"
          />
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#247550]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('providers.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
              <tr>
                <th className="px-5 py-3">{t('providers.col.producer')}</th>
                <th className="px-3 py-3">{t('providers.col.specialty')}</th>
                <th className="px-3 py-3">{t('providers.col.terms')}</th>
                <th className="px-3 py-3">{t('providers.col.contact')}</th>
                <th className="px-3 py-3 text-right">{t('providers.col.qa')}</th>
                <th className="px-3 py-3 text-right">{t('providers.col.catalog')}</th>
                <th className="px-4 py-3 text-right">
                  {lang === 'de' ? 'Aktionen' : 'Acciones'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F3EC]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-white">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Factory className="h-3.5 w-3.5 text-[#1C2E26]" />
                      <span className="font-semibold text-[#1C2E26]">{p.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#667D73]">
                      {p.region}
                      {p.sales_territory && (
                        <span className="ml-2 rounded-full bg-[#E7F6EE] px-2 py-0.2 text-[10px] font-medium text-[#4E665C]">
                          {p.sales_territory}
                        </span>
                      )}
                      {p.tax_id && (
                        <span className="ml-2 font-mono-data text-[#7B9388]">
                          {p.tax_id}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#1C2E26]">{p.specialty}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#1C2E26]">
                      <Award className="h-3 w-3 shrink-0" />
                      <span>{p.certifications}</span>
                      {p.cert_expiry_date && (
                        <span className="font-mono-data text-[#7B9388]">
                          (exp {p.cert_expiry_date})
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#667D73] tabular-nums">
                    <div>
                      <span className="font-semibold text-[#1C2E26]">{p.incoterms}</span> ·{' '}
                      {p.lead_time_days}d lead · MOQ {p.moq_pallets} pal
                    </div>
                    <div className="capitalize">
                      {p.temp_capability} · {p.payment_terms}
                      {p.commission_default_pct ? ` · ${p.commission_default_pct}% Prov.` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px]">
                    <div className="font-medium text-[#1C2E26]">{p.contact_name || '—'}</div>
                    <div className="text-[#667D73]">{p.contact_email}</div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DFF4EA] px-2.5 py-0.5 font-semibold text-[#1E6B48]">
                      <Star className="h-3 w-3 fill-current" />
                      {p.quality_rating.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    <div className="flex flex-col items-end gap-1">
                      <button
                        onClick={() => openProducerCategories(p)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E7F6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E6B48] hover:bg-[#D4F0DC]"
                      >
                        <Layers className="h-3 w-3" />
                        {lang === 'de' ? 'Warengruppen' : 'Categorías'} ({p.categories_count || 0})
                      </button>
                      <button
                        onClick={() => onViewProducts(p.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1C2E26] hover:underline tabular-nums"
                      >
                        {p.products_count || 0} SKUs <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openEdit(p)}
                        title={lang === 'de' ? 'Bearbeiten' : 'Editar'}
                        className="rounded-full p-1.5 text-[#4E665C] hover:bg-[#E3F5EC] hover:text-[#1C2E26]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(p)}
                          title={lang === 'de' ? 'Löschen' : 'Eliminar'}
                          className="rounded-full p-1.5 text-[#667D73] hover:bg-red-50 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Producer Warengruppen CRUD Modal */}
      <Modal
        open={!!catProvider}
        onClose={() => setCatProvider(null)}
        title={
          catProvider
            ? `${lang === 'de' ? 'Produzenten-Warengruppen' : 'Categorías del Productor'} · ${catProvider.name}`
            : ''
        }
        subtitle={
          lang === 'de'
            ? 'Eigene Warengruppen dieses Produzenten anlegen, bearbeiten, löschen und optional mit Rodriguez Group Warengruppen verknüpfen.'
            : 'Crea, edita o elimina las categorías propias de este productor y vincúlalas opcionalmente con las categorías globales.'
        }
        width="xl"
      >
        {catProvider && (
          <div className="space-y-4 text-xs">
            <form
              onSubmit={handleSavePCat}
              className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#DCEEE5] bg-[#F8FDFB] p-4 sm:grid-cols-2"
            >
              <label className="block">
                <span className="font-semibold text-[#1C2E26]">Warengruppe (DE) *</span>
                <input
                  required
                  value={pCatForm.name_de}
                  onChange={(e) => setPCatForm({ ...pCatForm, name_de: e.target.value })}
                  placeholder="z. B. Pulpo Gegart (Chilled)"
                  className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#1C2E26]">Categoría (ES) *</span>
                <input
                  required
                  value={pCatForm.name_es}
                  onChange={(e) => setPCatForm({ ...pCatForm, name_es: e.target.value })}
                  placeholder="ej. Pulpo Cocido Refrigerado"
                  className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#1C2E26]">
                  {lang === 'de' ? 'Rodriguez Group Warengruppe (optional)' : 'Categoría Global RG (opcional)'}
                </span>
                <select
                  value={pCatForm.global_category_id}
                  onChange={(e) =>
                    setPCatForm({ ...pCatForm, global_category_id: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
                >
                  <option value="">—</option>
                  {globalCategories.map((gc) => (
                    <option key={gc.id} value={gc.id}>
                      {lang === 'es' ? gc.name_es : gc.name_de}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-semibold text-[#1C2E26]">
                  {lang === 'de' ? 'Beschreibung' : 'Descripción'}
                </span>
                <input
                  value={pCatForm.description}
                  onChange={(e) => setPCatForm({ ...pCatForm, description: e.target.value })}
                  className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
                />
              </label>
              <div className="flex justify-end gap-2 sm:col-span-2">
                {editingPCat && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPCat(null);
                      setPCatForm({ name_de: '', name_es: '', global_category_id: '', description: '' });
                    }}
                    className="rounded-full border border-[#DCEEE5] px-3.5 py-1.5 font-semibold text-[#667D73]"
                  >
                    {t('action.cancel')}
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-full bg-[#2E8E63] px-4 py-1.5 font-semibold text-white hover:bg-[#247550]"
                >
                  {editingPCat
                    ? lang === 'de'
                      ? 'Änderungen speichern'
                      : 'Guardar cambios'
                    : lang === 'de'
                      ? '+ Warengruppe hinzufügen'
                      : '+ Añadir categoría'}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {providerCats.length === 0 ? (
                <div className="rounded-xl border border-[#DCEEE5] bg-white px-4 py-5 text-center text-[#667D73]">
                  {lang === 'de'
                    ? 'Noch keine eigenen Warengruppen für diesen Produzenten angelegt.'
                    : 'Aún no hay categorías propias para este productor.'}
                </div>
              ) : (
                providerCats.map((pc) => (
                  <div
                    key={pc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCEEE5] bg-white px-4 py-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#1C2E26]">
                          {lang === 'es' ? pc.name_es : pc.name_de}
                        </span>
                        <span className="text-[11px] text-[#667D73]">
                          ({lang === 'es' ? pc.name_de : pc.name_es})
                        </span>
                        {(pc.global_category_de || pc.global_category_es) && (
                          <span className="rounded-full bg-[#E7F6EE] px-2 py-0.2 text-[10px] font-semibold text-[#1E6B48]">
                            RG: {lang === 'es' ? pc.global_category_es : pc.global_category_de}
                          </span>
                        )}
                      </div>
                      {pc.description && (
                        <div className="mt-0.5 text-[11px] text-[#667D73]">{pc.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data text-[11px] text-[#667D73]">
                        {pc.products_count || 0} SKUs
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPCat(pc);
                          setPCatForm({
                            name_de: pc.name_de,
                            name_es: pc.name_es,
                            global_category_id: pc.global_category_id || '',
                            description: pc.description || '',
                          });
                        }}
                        className="rounded-full p-1.5 text-[#4E665C] hover:bg-[#E7F6EE]"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePCat(pc.id)}
                          className="rounded-full p-1.5 text-[#667D73] hover:bg-red-50 hover:text-[#B91C1C]"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Provider Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingProvider
            ? `${lang === 'de' ? 'Produzent bearbeiten' : 'Editar productor'} · ${editingProvider.name}`
            : t('providers.modal.title')
        }
        subtitle={t('providers.modal.subtitle')}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Company Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Aceites de Córdoba S.L."
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Spanish Region / D.O. *</span>
              <input
                required
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                placeholder="e.g. Andalucía (Córdoba)"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Specialty *</span>
              <input
                required
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                placeholder="e.g. Organic Olive Oil & Olives"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">CIF / Tax ID</span>
              <input
                value={form.tax_id}
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                placeholder="ES-B14000000"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Vertriebsgebiet' : 'Territorio de venta'}
              </span>
              <input
                value={form.sales_territory}
                onChange={(e) => setForm({ ...form, sales_territory: e.target.value })}
                placeholder="DACH, Polen, Bulgarien"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Produktionsstandorte' : 'Plantas de producción'}
              </span>
              <input
                value={form.production_sites}
                onChange={(e) => setForm({ ...form, production_sites: e.target.value })}
                placeholder="Cambre (A Coruña)"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Certifications</span>
              <input
                value={form.certifications}
                onChange={(e) => setForm({ ...form, certifications: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Standard-Provision (%)' : 'Comisión estándar (%)'}
              </span>
              <input
                type="number"
                step="0.1"
                value={form.commission_default_pct}
                onChange={(e) => setForm({ ...form, commission_default_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Incoterms</span>
              <select
                value={form.incoterms}
                onChange={(e) => setForm({ ...form, incoterms: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="EXW">EXW (Ex Works Spain)</option>
                <option value="FCA">FCA (Free Carrier)</option>
                <option value="CPT">CPT (Carriage Paid To)</option>
                <option value="DAP">DAP (Delivered at Place)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Payment Terms</span>
              <input
                value={form.payment_terms}
                onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Lead Time (days)</span>
              <input
                type="number"
                value={form.lead_time_days}
                onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">MOQ (Euro-Pallets)</span>
              <input
                type="number"
                value={form.moq_pallets}
                onChange={(e) => setForm({ ...form, moq_pallets: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Export Manager</span>
              <input
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Export Email</span>
              <input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
          </div>
          {errorMsg && (
            <div className="rounded-2xl bg-[#FDECE9] px-4 py-2 font-semibold text-[#A83B2E]">
              {errorMsg}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white hover:bg-[#247550] disabled:opacity-50"
            >
              {saving ? t('action.saving') : t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
