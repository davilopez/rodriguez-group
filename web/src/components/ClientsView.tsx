import React, { useState } from 'react';
import {
  Plus,
  Search,
  Building2,
  Mail,
  Phone,
  MessageSquarePlus,
  Pencil,
  Trash2,
  Package,
  Link2,
  Filter,
  RotateCcw,
  ArrowLeft,
} from 'lucide-react';
import { AuthUser, Client, Product, ProductCategory, Provider } from '../types';
import { api, formatEur, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ClientsViewProps {
  clients: Client[];
  products?: Product[];
  providers?: Provider[];
  categories?: ProductCategory[];
  users?: AuthUser[];
  currentUser: AuthUser;
  onRefresh: () => void;
}

const STAGE_IDS = [
  'all',
  'lead',
  'qualified',
  'listing_negotiation',
  'active',
  'key_account',
  'at_risk',
];

const STAGE_BADGE: Record<string, string> = {
  lead: 'bg-stone-100 text-stone-700',
  qualified: 'bg-sky-50 text-sky-800',
  listing_negotiation: 'bg-amber-50 text-amber-800',
  active: 'bg-emerald-50 text-emerald-800',
  key_account: 'bg-[#2E8E63] text-white',
  at_risk: 'bg-red-50 text-red-700',
  inactive: 'bg-stone-100 text-stone-500',
};

const EMPTY_CLIENT_FORM = {
  name: '',
  parent_group: '',
  customer_number: '',
  client_type: 'supermarket_chain',
  lifecycle_stage: 'lead',
  gln_code: '',
  edi_enabled: true,
  city: '',
  delivery_dc: '',
  billing_address: '',
  contact_name: '',
  contact_role: '',
  contact_email: '',
  contact_phone: '',
  assigned_rep_id: '',
  payment_terms: '30 days net',
  rebate_pct: '3.5',
  min_shelf_life_pct: '75',
  credit_limit_eur: '500000',
  annual_potential_eur: '1200000',
  notes: '',
};

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  products = [],
  providers = [],
  categories = [],
  users = [],
  currentUser,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [stageFilter, setStageFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [selected, setSelected] = useState<Client | null>(null);
  const [linkedProviderFilter, setLinkedProviderFilter] = useState('all');
  const [linkedCategoryFilter, setLinkedCategoryFilter] = useState('all');
  const [activityNote, setActivityNote] = useState('');
  const [addProductsOpen, setAddProductsOpen] = useState(false);
  const [pickerCategoryFilter, setPickerCategoryFilter] = useState('all');
  const [pickerProviderFilter, setPickerProviderFilter] = useState('all');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerModel, setPickerModel] = useState<'direct_sale' | 'commission'>('direct_sale');
  const [pickerStatus, setPickerStatus] = useState<'listed' | 'offered'>('listed');
  const [pickerCommission, setPickerCommission] = useState('3.0');
  const [pickerSelection, setPickerSelection] = useState<
    Record<string, { customer_sku: string; agreed_price_eur: string }>
  >({});
  const [linkingBulk, setLinkingBulk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_CLIENT_FORM);

  const canDelete = Boolean(currentUser.permissions?.can_delete_master_data);

  const filtered = clients.filter((c) => {
    if (stageFilter !== 'all' && c.lifecycle_stage !== stageFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.parent_group.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        (c.customer_number || '').toLowerCase().includes(q) ||
        (c.contact_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openDetail = async (id: string) => {
    setLinkedProviderFilter('all');
    setLinkedCategoryFilter('all');
    const full = await api.get<Client>(`/clients/${id}`);
    setSelected(full);
  };

  const linkedProducts = selected?.linked_products || [];
  const filteredLinkedProducts = linkedProducts.filter((lp) => {
    if (linkedProviderFilter !== 'all' && lp.provider_id !== linkedProviderFilter) {
      return false;
    }
    if (linkedCategoryFilter !== 'all') {
      const matchesCat =
        lp.category_id === linkedCategoryFilter ||
        lp.category === linkedCategoryFilter ||
        lp.category_name_de === linkedCategoryFilter;
      if (!matchesCat) return false;
    }
    return true;
  });

  // Build Producer filter options (counts respect selected Warengruppe when active)
  const linkedProductsForProducerCounts =
    linkedCategoryFilter === 'all'
      ? linkedProducts
      : linkedProducts.filter(
          (lp) =>
            lp.category_id === linkedCategoryFilter ||
            lp.category === linkedCategoryFilter ||
            lp.category_name_de === linkedCategoryFilter,
        );
  const linkedProviderCounts = linkedProductsForProducerCounts.reduce<Record<string, number>>(
    (acc, lp) => {
      if (lp.provider_id) acc[lp.provider_id] = (acc[lp.provider_id] || 0) + 1;
      return acc;
    },
    {},
  );
  const producerFilterOptions = providers.length > 0
    ? providers
        .map((pr) => ({
          id: pr.id,
          name: pr.name,
          count: linkedProviderCounts[pr.id] || 0,
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    : Array.from(
        new Map(
          linkedProducts
            .filter((lp) => lp.provider_id)
            .map((lp) => [lp.provider_id as string, lp.provider_name || (lp.provider_id as string)]),
        ).entries(),
      ).map(([id, name]) => ({ id, name, count: linkedProviderCounts[id] || 0 }));

  // Build Rodriguez Group Warengruppe filter options
  const rgCategoryOptions = categories.map((cat) => {
    const count = linkedProducts.filter(
      (lp) =>
        lp.category_id === cat.id ||
        lp.category === cat.name_de ||
        lp.category_name_de === cat.name_de,
    ).length;
    return {
      id: cat.id,
      name: lang === 'es' ? cat.name_es : cat.name_de,
      count,
    };
  });

  const openCreate = () => {
    setEditingClient(null);
    setErrorMsg(null);
    setForm(EMPTY_CLIENT_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditingClient(c);
    setErrorMsg(null);
    setForm({
      name: c.name || '',
      parent_group: c.parent_group || '',
      customer_number: c.customer_number || '',
      client_type: c.client_type || 'supermarket_chain',
      lifecycle_stage: c.lifecycle_stage || 'active',
      gln_code: c.gln_code || '',
      edi_enabled: Boolean(c.edi_enabled),
      city: c.city || '',
      delivery_dc: c.delivery_dc || '',
      billing_address: c.billing_address || '',
      contact_name: c.contact_name || '',
      contact_role: c.contact_role || '',
      contact_email: c.contact_email || '',
      contact_phone: c.contact_phone || '',
      assigned_rep_id: c.assigned_rep_id || '',
      payment_terms: c.payment_terms || '30 days net',
      rebate_pct: String(c.rebate_pct ?? 3.5),
      min_shelf_life_pct: String(c.min_shelf_life_pct ?? 75),
      credit_limit_eur: String(c.credit_limit_eur ?? 500000),
      annual_potential_eur: String(c.annual_potential_eur ?? 1000000),
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleStageChange = async (clientId: string, newStage: string) => {
    await api.patch(`/clients/${clientId}`, { lifecycle_stage: newStage });
    onRefresh();
    if (selected?.id === clientId) {
      const full = await api.get<Client>(`/clients/${clientId}`);
      setSelected(full);
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !activityNote.trim()) return;
    await api.post(`/clients/${selected.id}/activities`, {
      activity_type: 'note',
      summary: activityNote.trim(),
      author: currentUser.full_name,
    });
    setActivityNote('');
    const full = await api.get<Client>(`/clients/${selected.id}`);
    setSelected(full);
  };

  const openAddProductsModal = () => {
    setPickerCategoryFilter('all');
    setPickerProviderFilter('all');
    setPickerQuery('');
    setPickerModel('direct_sale');
    setPickerStatus('listed');
    setPickerCommission('3.0');
    setPickerSelection({});
    setAddProductsOpen(true);
  };

  const linkedProductIds = new Set(linkedProducts.map((lp) => lp.product_id));
  const unlinkedProducts = products.filter((p) => !linkedProductIds.has(p.id));

  const matchesCategory = (p: Product, catId: string) => {
    if (catId === 'all') return true;
    const cat = categories.find((c) => c.id === catId);
    if (!cat) return p.category === catId;
    return p.category === cat.name_de || p.category === cat.slug || p.category === cat.id;
  };

  const pickerCategoryOptions = categories.map((cat) => ({
    id: cat.id,
    name: lang === 'es' ? cat.name_es : cat.name_de,
    count: unlinkedProducts.filter((p) => matchesCategory(p, cat.id)).length,
  }));

  const unlinkedInSelectedCat = unlinkedProducts.filter((p) =>
    matchesCategory(p, pickerCategoryFilter),
  );
  const pickerProviderCounts = unlinkedInSelectedCat.reduce<Record<string, number>>((acc, p) => {
    if (p.provider_id) acc[p.provider_id] = (acc[p.provider_id] || 0) + 1;
    return acc;
  }, {});
  const pickerProviderOptions = providers
    .map((pr) => ({
      id: pr.id,
      name: pr.name,
      count: pickerProviderCounts[pr.id] || 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const visiblePickerProducts = unlinkedInSelectedCat.filter((p) => {
    if (pickerProviderFilter !== 'all' && p.provider_id !== pickerProviderFilter) return false;
    if (pickerQuery.trim()) {
      const q = pickerQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.spanish_name || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.gtin || '').toLowerCase().includes(q) ||
        (p.provider_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const togglePickerProduct = (p: Product) => {
    setPickerSelection((prev) => {
      if (prev[p.id]) {
        const next = { ...prev };
        delete next[p.id];
        return next;
      }
      return {
        ...prev,
        [p.id]: {
          customer_sku: '',
          agreed_price_eur: String(p.wholesale_price_eur),
        },
      };
    });
  };

  const allVisibleSelected =
    visiblePickerProducts.length > 0 &&
    visiblePickerProducts.every((p) => Boolean(pickerSelection[p.id]));

  const toggleSelectAllVisible = () => {
    setPickerSelection((prev) => {
      const next = { ...prev };
      if (allVisibleSelected) {
        for (const p of visiblePickerProducts) delete next[p.id];
      } else {
        for (const p of visiblePickerProducts) {
          if (!next[p.id]) {
            next[p.id] = {
              customer_sku: '',
              agreed_price_eur: String(p.wholesale_price_eur),
            };
          }
        }
      }
      return next;
    });
  };

  const handleBulkLinkProducts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const ids = Object.keys(pickerSelection);
    if (ids.length === 0) return;
    setLinkingBulk(true);
    try {
      await Promise.all(
        ids.map((pid) => {
          const item = pickerSelection[pid];
          return api.post(`/clients/${selected.id}/products`, {
            product_id: pid,
            customer_sku: item.customer_sku.trim() || undefined,
            agreed_price_eur: item.agreed_price_eur ? Number(item.agreed_price_eur) : undefined,
            listed_status: pickerStatus,
            business_model: pickerModel,
            commission_rate: Number(pickerCommission || 0),
          });
        }),
      );
      setAddProductsOpen(false);
      setPickerSelection({});
      const full = await api.get<Client>(`/clients/${selected.id}`);
      setSelected(full);
      onRefresh();
    } finally {
      setLinkingBulk(false);
    }
  };

  const handleChangeProductStatus = async (mappingId: string, listed_status: string) => {
    if (!selected) return;
    await api.patch(`/clients/${selected.id}/products/${mappingId}`, { listed_status });
    const full = await api.get<Client>(`/clients/${selected.id}`);
    setSelected(full);
    onRefresh();
  };

  const handleUnlinkProduct = async (mappingId: string) => {
    if (!selected) return;
    await api.delete(`/clients/${selected.id}/products/${mappingId}`);
    const full = await api.get<Client>(`/clients/${selected.id}`);
    setSelected(full);
    onRefresh();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    const payload = {
      ...form,
      assigned_rep_id: form.assigned_rep_id || null,
      rebate_pct: Number(form.rebate_pct),
      min_shelf_life_pct: Number(form.min_shelf_life_pct),
      credit_limit_eur: Number(form.credit_limit_eur),
      annual_potential_eur: Number(form.annual_potential_eur),
    };
    try {
      if (editingClient) {
        await api.patch(`/clients/${editingClient.id}`, payload);
        if (selected?.id === editingClient.id) {
          const full = await api.get<Client>(`/clients/${editingClient.id}`);
          setSelected(full);
        }
      } else {
        await api.post('/clients', payload);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error saving client');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Client) => {
    if (!canDelete) return;
    const msg =
      lang === 'de'
        ? `Kunde "${c.name}" wirklich löschen?`
        : `¿Seguro que deseas eliminar el cliente "${c.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await api.delete(`/clients/${c.id}`);
      if (selected?.id === c.id) setSelected(null);
      onRefresh();
    } catch (err: any) {
      window.alert(err?.message || 'Cannot delete client');
    }
  };

  return (
    <div className="space-y-4">
      {!selected ? (
        <>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('clients.search')}
              className="w-64 rounded-full border border-[#DCEEE5] bg-white py-2 pl-9 pr-4 text-xs text-[#1C2E26] placeholder:text-[#7B9388] focus:border-[#2E8E63] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {STAGE_IDS.map((id) => (
              <button
                key={id}
                onClick={() => setStageFilter(id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  stageFilter === id
                    ? 'bg-[#2E8E63] text-white'
                    : 'border border-[#DCEEE5] bg-white text-[#667D73] hover:bg-[#F8FDFB]'
                }`}
              >
                {t(`stage.${id}`)}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#247550]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('clients.add')}
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
              <tr>
                <th className="px-5 py-3">{t('clients.col.group')}</th>
                <th className="px-3 py-3">{t('clients.col.stage')}</th>
                <th className="px-3 py-3">{t('clients.col.buyer')}</th>
                <th className="px-3 py-3">{t('clients.col.terms')}</th>
                <th className="px-3 py-3 text-right">{t('clients.col.ytd')}</th>
                <th className="px-3 py-3 text-right">{t('clients.col.potential')}</th>
                <th className="px-4 py-3 text-right">
                  {lang === 'de' ? 'Aktionen' : 'Acciones'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6F3EC]">
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => openDetail(c.id)}
                  className="cursor-pointer hover:bg-white"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-[#1C2E26]" />
                      <span className="font-semibold text-[#1C2E26]">{c.name}</span>
                      {c.customer_number && (
                        <span className="rounded-full bg-[#E7F6EE] px-2 py-0.2 font-mono-data text-[10px] text-[#4E665C]">
                          {c.customer_number}
                        </span>
                      )}
                      {Number(c.listed_products_count || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4F0DC] px-2 py-0.2 text-[10px] font-semibold text-[#1B5E34]">
                          <Package className="h-2.5 w-2.5" />
                          {c.listed_products_count} {lang === 'de' ? 'Artikel' : 'SKUs'}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#667D73]">
                      {c.parent_group} · {c.city}
                      {c.gln_code && (
                        <span className="ml-2 font-mono-data text-[#7B9388]">
                          GLN {c.gln_code}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={c.lifecycle_stage}
                      onChange={(e) => handleStageChange(c.id, e.target.value)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium focus:outline-none ${
                        STAGE_BADGE[c.lifecycle_stage] || 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {STAGE_IDS.filter((id) => id !== 'all').map((id) => (
                        <option key={id} value={id} className="bg-white text-[#1C2E26]">
                          {t(`stage.${id}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#1C2E26]">{c.contact_name || '—'}</div>
                    <div className="text-[11px] text-[#667D73]">{c.contact_role}</div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#667D73] tabular-nums">
                    <div>
                      {c.payment_terms} · WKZ {c.rebate_pct}%
                    </div>
                    <div>
                      Min MHD ≥{c.min_shelf_life_pct}% · {c.edi_enabled ? 'EDI Active' : 'Manual PO'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#1C2E26] tabular-nums">
                    {formatEur(c.ytd_revenue_eur)}
                    <div className="text-[11px] font-normal text-[#667D73]">
                      {c.orders_count || 0} orders
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-medium text-[#1C2E26] tabular-nums">
                    {formatEur(c.annual_potential_eur)}
                  </td>
                  <td
                    className="px-4 py-3.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openEdit(c)}
                        title={lang === 'de' ? 'Bearbeiten' : 'Editar'}
                        className="rounded-full p-1.5 text-[#4E665C] hover:bg-[#E3F5EC] hover:text-[#1C2E26]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          onClick={() => handleDelete(c)}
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
        </>
      ) : (
        /* Full-Page Customer Detail View (keeps left sidebar menu bar visible) */
        <div className="space-y-5 text-xs">
          {/* Top Bar & Customer Header */}
          <div className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEEE5] bg-[#F8FDFB] px-3 py-1 text-[11px] font-semibold text-[#1C2E26] transition-colors hover:bg-[#E7F6EE]"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#2E8E63]" />
                  {lang === 'de' ? 'Zurück zur Kundenliste' : 'Volver a clientes'}
                </button>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Building2 className="h-5 w-5 text-[#2E8E63]" />
                  <h2 className="text-lg font-bold tracking-tight text-[#1C2E26]">
                    {selected.name}
                  </h2>
                  {selected.customer_number && (
                    <span className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 font-mono-data text-[11px] font-medium text-[#4E665C]">
                      {selected.customer_number}
                    </span>
                  )}
                  <select
                    value={selected.lifecycle_stage}
                    onChange={(e) => handleStageChange(selected.id, e.target.value)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold focus:outline-none ${
                      STAGE_BADGE[selected.lifecycle_stage] || 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {STAGE_IDS.filter((id) => id !== 'all').map((id) => (
                      <option key={id} value={id} className="bg-white text-[#1C2E26]">
                        {t(`stage.${id}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-xs text-[#667D73]">
                  {selected.parent_group} · {selected.delivery_dc || selected.city} · GLN{' '}
                  <span className="font-mono-data">{selected.gln_code || 'N/A'}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(selected)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEEE5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1C2E26] hover:bg-[#F3FBF7]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#2E8E63]" />
                  {lang === 'de' ? 'Bearbeiten' : 'Editar'}
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDelete(selected)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {lang === 'de' ? 'Löschen' : 'Eliminar'}
                  </button>
                )}
              </div>
            </div>

            {/* Terms & KPI Strip */}
            <div className="mt-4 grid grid-cols-2 gap-4 rounded-2xl border border-[#DCEEE5] bg-[#F8FDFB] p-4 sm:grid-cols-5">
              <div>
                <div className="text-[#667D73]">Payment Terms</div>
                <div className="mt-0.5 text-sm font-semibold text-[#1C2E26]">{selected.payment_terms}</div>
              </div>
              <div>
                <div className="text-[#667D73]">Annual Rebate (WKZ)</div>
                <div className="mt-0.5 text-sm font-semibold text-[#1C2E26] tabular-nums">{selected.rebate_pct}%</div>
              </div>
              <div>
                <div className="text-[#667D73]">Min. Restlaufzeit (MHD)</div>
                <div className="mt-0.5 text-sm font-semibold text-[#1C2E26] tabular-nums">≥ {selected.min_shelf_life_pct}%</div>
              </div>
              <div>
                <div className="text-[#667D73]">Credit Limit</div>
                <div className="mt-0.5 text-sm font-semibold text-[#1C2E26] tabular-nums">
                  {formatEur(selected.credit_limit_eur)}
                </div>
              </div>
              <div>
                <div className="text-[#667D73]">{t('clients.col.potential')}</div>
                <div className="mt-0.5 text-sm font-semibold text-[#2E8E63] tabular-nums">
                  {formatEur(selected.annual_potential_eur)}
                </div>
              </div>
            </div>

            {/* Buyer Contact & Logistics Notes */}
            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#E6F3EC] pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="font-semibold text-[#1C2E26]">Buyer Contact</div>
                <div>
                  {selected.contact_name || '—'}
                  {selected.contact_role ? (
                    <> — <span className="text-[#667D73]">{selected.contact_role}</span></>
                  ) : null}
                </div>
                {selected.contact_email && (
                  <div className="flex items-center gap-1.5 text-[#667D73]">
                    <Mail className="h-3.5 w-3.5" /> {selected.contact_email}
                  </div>
                )}
                {selected.contact_phone && (
                  <div className="flex items-center gap-1.5 text-[#667D73]">
                    <Phone className="h-3.5 w-3.5" /> {selected.contact_phone}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#1C2E26]">Logistics & Compliance Notes</div>
                <p className="text-[#667D73]">{selected.notes || 'No notes recorded.'}</p>
              </div>
            </div>
          </div>

          {/* Authorized / Listed Products per Agreement */}
          <div className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-[#1C2E26]">
                  <Link2 className="h-3.5 w-3.5 text-[#2E8E63]" />
                  {lang === 'de'
                    ? 'Freigegebene & gelistete Produkte (lt. Vereinbarung)'
                    : 'Productos autorizados y listados (según acuerdo)'}{' '}
                  <span className="rounded-full bg-[#E7F6EE] px-2 py-0.5 text-[10px] font-semibold text-[#1B5E34] tabular-nums">
                    {filteredLinkedProducts.length === linkedProducts.length
                      ? linkedProducts.length
                      : `${filteredLinkedProducts.length} / ${linkedProducts.length}`}
                  </span>
                </div>

                {/* Filter by Rodriguez Group Warengruppe first, then Producer */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#667D73]" />
                  <select
                    value={linkedCategoryFilter}
                    onChange={(e) => {
                      setLinkedCategoryFilter(e.target.value);
                      setLinkedProviderFilter('all');
                    }}
                    aria-label={
                      lang === 'de'
                        ? 'Nach Warengruppe (Rodriguez Group) filtern'
                        : 'Filtrar por categoría (Rodriguez Group)'
                    }
                    className="rounded-full border border-[#DCEEE5] bg-white px-3 py-1 text-[11px] font-medium text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
                  >
                    <option value="all">
                      {lang === 'de'
                        ? 'Alle Warengruppen (RG)'
                        : 'Todas las categorías (RG)'}
                    </option>
                    {rgCategoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.count})
                      </option>
                    ))}
                  </select>

                  <select
                    value={linkedProviderFilter}
                    onChange={(e) => setLinkedProviderFilter(e.target.value)}
                    aria-label={lang === 'de' ? 'Nach Produzent filtern' : 'Filtrar por productor'}
                    className="rounded-full border border-[#DCEEE5] bg-white px-3 py-1 text-[11px] font-medium text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
                  >
                    <option value="all">
                      {lang === 'de' ? 'Alle Produzenten' : 'Todos los productores'}
                    </option>
                    {producerFilterOptions.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name} ({pr.count})
                      </option>
                    ))}
                  </select>

                  {(linkedProviderFilter !== 'all' || linkedCategoryFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkedProviderFilter('all');
                        setLinkedCategoryFilter('all');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-[#F8FDFB] px-2.5 py-1 text-[11px] font-medium text-[#4E665C] hover:bg-[#E7F6EE] hover:text-[#1C2E26]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {lang === 'de' ? 'Zurücksetzen' : 'Limpiar'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={openAddProductsModal}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#247550]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {lang === 'de' ? 'Produkte hinzufügen' : 'Añadir productos'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {linkedProducts.length === 0 ? (
                  <div className="rounded-xl border border-[#DCEEE5] bg-white px-4 py-3 text-center text-[#667D73]">
                    {lang === 'de'
                      ? 'Noch keine Produkte für diesen Kunden freigegeben.'
                      : 'Aún no hay productos autorizados para este cliente.'}
                  </div>
                ) : filteredLinkedProducts.length === 0 ? (
                  <div className="rounded-xl border border-[#DCEEE5] bg-white px-4 py-3 text-center text-[#667D73]">
                    {lang === 'de'
                      ? 'Keine freigegebenen Produkte für diesen Produzenten / diese Warengruppe.'
                      : 'No hay productos autorizados para este productor o categoría.'}
                  </div>
                ) : (
                  filteredLinkedProducts.map((lp) => {
                    const rgCatLabel =
                      lang === 'es'
                        ? lp.category_name_es || lp.category
                        : lp.category_name_de || lp.category;
                    const provCatLabel =
                      lang === 'es' ? lp.provider_category_es : lp.provider_category_de;
                    return (
                      <div
                        key={lp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCEEE5] bg-white px-3.5 py-2"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#1C2E26]">
                              {lang === 'es' && lp.spanish_name ? lp.spanish_name : lp.product_name}
                            </span>
                            {rgCatLabel && (
                              <span className="rounded-full bg-[#E7F6EE] px-2 py-0.2 text-[10px] font-medium text-[#1E6B48]">
                                {rgCatLabel}
                              </span>
                            )}
                            {provCatLabel && (
                              <span className="rounded-full border border-[#DCEEE5] bg-[#F8FDFB] px-2 py-0.2 text-[10px] text-[#4E665C]">
                                {provCatLabel}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.2 text-[10px] font-semibold ${
                                lp.business_model === 'commission'
                                  ? 'bg-[#E5D6FC] text-[#4E2A8E]'
                                  : 'bg-[#D4F0DC] text-[#1B5E34]'
                              }`}
                            >
                              {t(`model.${lp.business_model}`)} · {lp.commission_rate}%
                            </span>
                          </div>
                          <div className="text-[11px] text-[#667D73]">
                            <strong className="font-medium text-[#1C2E26]">{lp.provider_name}</strong>
                            {lp.product_sku ? ` · ${lp.product_sku}` : ''}
                            {lp.customer_sku ? ` · KD-SKU ${lp.customer_sku}` : ''}
                            {' · '}
                            <strong className="text-[#1C2E26]">
                              {formatEurExact(lp.agreed_price_eur)}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            value={lp.listed_status}
                            onChange={(e) => handleChangeProductStatus(lp.id, e.target.value)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              lp.listed_status === 'listed'
                                ? 'bg-[#D4F0DC] text-[#1B5E34]'
                                : lp.listed_status === 'offered'
                                  ? 'bg-[#F9E8B8] text-[#7C5A12]'
                                  : 'bg-[#FCE0D3] text-[#8A2C12]'
                            }`}
                          >
                            <option value="listed">{lang === 'de' ? 'Gelistet' : 'Listado'}</option>
                            <option value="offered">{lang === 'de' ? 'Angeboten' : 'Ofertado'}</option>
                            <option value="suspended">{lang === 'de' ? 'Gesperrt' : 'Suspendido'}</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleUnlinkProduct(lp.id)}
                            className="rounded-full p-1 text-[#667D73] hover:bg-red-50 hover:text-[#B91C1C]"
                            title="Unlink"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Activity History */}
          <div className="rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
            <div className="mb-2.5 font-semibold text-[#1C2E26]">
              {t('clients.detail.activity')}
            </div>
            <form onSubmit={handleAddActivity} className="mb-3 flex gap-2">
              <input
                value={activityNote}
                onChange={(e) => setActivityNote(e.target.value)}
                placeholder={t('clients.detail.activity_ph')}
                className="flex-1 rounded-full border border-[#DCEEE5] bg-white px-4 py-1.5 text-xs focus:border-[#2E8E63] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-full bg-[#2E8E63] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#247550]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" /> {t('clients.detail.log_btn')}
              </button>
            </form>
            <div className="space-y-2">
              {(selected.activities || []).map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[#E6F3EC] bg-[#F8FDFB] px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#667D73]">
                    <span className="font-medium text-[#1C2E26]">{a.author}</span>
                    <span className="font-mono-data">{a.created_at}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#1C2E26]">{a.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Products Multi-Select Popup Modal */}
      <Modal
        open={addProductsOpen && !!selected}
        onClose={() => setAddProductsOpen(false)}
        title={
          selected
            ? lang === 'de'
              ? `Produkte für ${selected.name} hinzufügen`
              : `Añadir productos para ${selected.name}`
            : ''
        }
        subtitle={
          lang === 'de'
            ? 'Bereits verknüpfte Produkte werden automatisch ausgeblendet. Mehrfachauswahl möglich.'
            : 'Los productos ya vinculados se ocultan automáticamente. Selección múltiple disponible.'
        }
        width="xl"
      >
        <form onSubmit={handleBulkLinkProducts} className="space-y-4 text-xs">
          {/* Filter Bar: Search + Warengruppe (first) + Producer (second) */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCEEE5] bg-[#F8FDFB] p-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={
                  lang === 'de' ? 'Produkt, SKU oder EAN suchen...' : 'Buscar producto, SKU o EAN...'
                }
                className="w-full rounded-full border border-[#DCEEE5] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1C2E26] placeholder:text-[#7B9388] focus:border-[#2E8E63] focus:outline-none"
              />
            </div>

            <select
              value={pickerCategoryFilter}
              onChange={(e) => {
                setPickerCategoryFilter(e.target.value);
                setPickerProviderFilter('all');
              }}
              className="rounded-full border border-[#DCEEE5] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
            >
              <option value="all">
                {lang === 'de' ? 'Alle Warengruppen (RG)' : 'Todas las categorías (RG)'}
              </option>
              {pickerCategoryOptions.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.count})
                </option>
              ))}
            </select>

            <select
              value={pickerProviderFilter}
              onChange={(e) => setPickerProviderFilter(e.target.value)}
              className="rounded-full border border-[#DCEEE5] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
            >
              <option value="all">
                {lang === 'de' ? 'Alle Produzenten' : 'Todos los productores'}
              </option>
              {pickerProviderOptions.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name} ({pr.count})
                </option>
              ))}
            </select>

            {(pickerCategoryFilter !== 'all' ||
              pickerProviderFilter !== 'all' ||
              pickerQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setPickerCategoryFilter('all');
                  setPickerProviderFilter('all');
                  setPickerQuery('');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#4E665C] hover:bg-[#E7F6EE]"
              >
                <RotateCcw className="h-3 w-3" />
                {lang === 'de' ? 'Zurücksetzen' : 'Limpiar'}
              </button>
            )}
          </div>

          {/* Batch Agreement Settings */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#DCEEE5] bg-white p-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] font-semibold text-[#667D73]">
                {lang === 'de' ? 'Geschäftsmodell' : 'Modelo de negocio'}
              </span>
              <select
                value={pickerModel}
                onChange={(e) => {
                  const next = e.target.value as 'direct_sale' | 'commission';
                  setPickerModel(next);
                  setPickerCommission(next === 'commission' ? '5.0' : '3.0');
                }}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="direct_sale">{t('model.direct_sale')}</option>
                <option value="commission">{t('model.commission')}</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-[#667D73]">
                {lang === 'de' ? 'Listungsstatus' : 'Estado de listado'}
              </span>
              <select
                value={pickerStatus}
                onChange={(e) => setPickerStatus(e.target.value as 'listed' | 'offered')}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="listed">{lang === 'de' ? 'Gelistet' : 'Listado'}</option>
                <option value="offered">{lang === 'de' ? 'Angeboten' : 'Ofertado'}</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-[#667D73]">
                {lang === 'de' ? 'Provision (%)' : 'Comisión (%)'}
              </span>
              <input
                type="number"
                step="0.1"
                value={pickerCommission}
                onChange={(e) => setPickerCommission(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
            </label>
          </div>

          {/* Select All Header */}
          <div className="flex items-center justify-between px-1">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#1C2E26]">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                disabled={visiblePickerProducts.length === 0}
                onChange={toggleSelectAllVisible}
                className="h-4 w-4 rounded border-[#DCEEE5] accent-[#2E8E63]"
              />
              {lang === 'de'
                ? `Alle sichtbaren auswählen (${visiblePickerProducts.length})`
                : `Seleccionar todos visibles (${visiblePickerProducts.length})`}
            </label>
            <span className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B5E34] tabular-nums">
              {Object.keys(pickerSelection).length}{' '}
              {lang === 'de' ? 'ausgewählt' : 'seleccionados'}
            </span>
          </div>

          {/* Multi-select Product List */}
          <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
            {unlinkedProducts.length === 0 ? (
              <div className="rounded-xl border border-[#DCEEE5] bg-[#F8FDFB] px-4 py-6 text-center text-[#667D73]">
                {lang === 'de'
                  ? 'Alle verfügbaren Produkte sind bereits mit diesem Kunden verknüpft.'
                  : 'Todos los productos disponibles ya están vinculados a este cliente.'}
              </div>
            ) : visiblePickerProducts.length === 0 ? (
              <div className="rounded-xl border border-[#DCEEE5] bg-[#F8FDFB] px-4 py-6 text-center text-[#667D73]">
                {lang === 'de'
                  ? 'Keine unverknüpften Produkte für diese Filter gefunden.'
                  : 'No se encontraron productos sin vincular para estos filtros.'}
              </div>
            ) : (
              visiblePickerProducts.map((p) => {
                const isChecked = Boolean(pickerSelection[p.id]);
                const selData = pickerSelection[p.id];
                const rgCat = categories.find(
                  (c) => c.name_de === p.category || c.slug === p.category || c.id === p.category,
                );
                const rgCatLabel = rgCat
                  ? lang === 'es'
                    ? rgCat.name_es
                    : rgCat.name_de
                  : p.category;
                const provCatLabel =
                  lang === 'es' ? p.provider_category_es : p.provider_category_de;

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border px-3.5 py-2.5 transition-colors ${
                      isChecked
                        ? 'border-[#2E8E63] bg-[#F3FBF7]'
                        : 'border-[#DCEEE5] bg-white hover:bg-[#FAFDFB]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => togglePickerProduct(p)}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#DCEEE5] accent-[#2E8E63]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#1C2E26]">
                              {lang === 'es' && p.spanish_name ? p.spanish_name : p.name}
                            </span>
                            {rgCatLabel && (
                              <span className="rounded-full bg-[#E7F6EE] px-2 py-0.2 text-[10px] font-medium text-[#1E6B48]">
                                {rgCatLabel}
                              </span>
                            )}
                            {provCatLabel && (
                              <span className="rounded-full border border-[#DCEEE5] bg-white px-2 py-0.2 text-[10px] text-[#4E665C]">
                                {provCatLabel}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#667D73]">
                            <strong className="font-medium text-[#1C2E26]">{p.provider_name}</strong>
                            {' · '}
                            <span className="font-mono-data">{p.sku}</span>
                            {' · '}
                            {lang === 'de' ? 'Katalogpreis' : 'Precio catálogo'}{' '}
                            <strong className="text-[#1C2E26]">
                              {formatEurExact(p.wholesale_price_eur)}
                            </strong>
                          </div>
                        </div>
                      </label>

                      {isChecked && selData && (
                        <div className="flex items-center gap-1.5 pl-6 sm:pl-0">
                          <input
                            value={selData.customer_sku}
                            onChange={(e) =>
                              setPickerSelection((prev) => ({
                                ...prev,
                                [p.id]: { ...prev[p.id], customer_sku: e.target.value },
                              }))
                            }
                            placeholder={lang === 'de' ? 'KD-Art.Nr.' : 'SKU cliente'}
                            className="w-28 rounded-md border border-[#DCEEE5] bg-white px-2 py-1 font-mono-data text-[11px] focus:border-[#2E8E63] focus:outline-none"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={selData.agreed_price_eur}
                            onChange={(e) =>
                              setPickerSelection((prev) => ({
                                ...prev,
                                [p.id]: { ...prev[p.id], agreed_price_eur: e.target.value },
                              }))
                            }
                            placeholder="Preis €"
                            className="w-24 rounded-md border border-[#DCEEE5] bg-white px-2 py-1 text-[11px] tabular-nums focus:border-[#2E8E63] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#DCEEE5] pt-3">
            <button
              type="button"
              onClick={() => setAddProductsOpen(false)}
              className="rounded-full border border-[#DCEEE5] bg-white px-4 py-1.5 text-xs font-semibold text-[#4E665C] hover:bg-[#F8FDFB]"
            >
              {lang === 'de' ? 'Abbrechen' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={Object.keys(pickerSelection).length === 0 || linkingBulk}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#247550] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {linkingBulk
                ? lang === 'de'
                  ? 'Speichert...'
                  : 'Guardando...'
                : lang === 'de'
                  ? `${Object.keys(pickerSelection).length} Produkt(e) verknüpfen`
                  : `Vincular ${Object.keys(pickerSelection).length} producto(s)`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Client Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingClient
            ? `${lang === 'de' ? 'Kunde bearbeiten' : 'Editar cliente'} · ${editingClient.name}`
            : t('clients.modal.title')
        }
        subtitle={t('clients.modal.subtitle')}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Client / Regional Unit *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. EDEKA Nordbayern"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 focus:border-[#2E8E63] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Parent Retail Group *</span>
              <input
                required
                value={form.parent_group}
                onChange={(e) => setForm({ ...form, parent_group: e.target.value })}
                placeholder="e.g. EDEKA Zentrale"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 focus:border-[#2E8E63] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Kundennummer' : 'Nº Cliente'}
              </span>
              <input
                value={form.customer_number}
                onChange={(e) => setForm({ ...form, customer_number: e.target.value })}
                placeholder="KD-1010"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">GS1 GLN Code</span>
              <input
                value={form.gln_code}
                onChange={(e) => setForm({ ...form, gln_code: e.target.value })}
                placeholder="13-digit GLN"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">City *</span>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Nürnberg"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Delivery Distribution Center</span>
              <input
                value={form.delivery_dc}
                onChange={(e) => setForm({ ...form, delivery_dc: e.target.value })}
                placeholder="e.g. EDEKA Lager Rottendorf"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Rechnungsanschrift' : 'Dirección de facturación'}
              </span>
              <input
                value={form.billing_address}
                onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Außendienstmitarbeiter' : 'Comercial asignado'}
              </span>
              <select
                value={form.assigned_rep_id}
                onChange={(e) => setForm({ ...form, assigned_rep_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="">—</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Lifecycle Stage</span>
              <select
                value={form.lifecycle_stage}
                onChange={(e) => setForm({ ...form, lifecycle_stage: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {STAGE_IDS.filter((id) => id !== 'all').map((id) => (
                  <option key={id} value={id}>
                    {t(`stage.${id}`)}
                  </option>
                ))}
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
              <span className="font-semibold text-[#1C2E26]">Category Buyer Name</span>
              <input
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Buyer Email</span>
              <input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">WKZ / Rebate (%)</span>
              <input
                type="number"
                step="0.1"
                value={form.rebate_pct}
                onChange={(e) => setForm({ ...form, rebate_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Min. Shelf Life MHD (%)</span>
              <input
                type="number"
                value={form.min_shelf_life_pct}
                onChange={(e) => setForm({ ...form, min_shelf_life_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold text-[#1C2E26]">Notes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
            />
          </label>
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
