import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  ThermometerSnowflake,
  Package,
  Layers,
  Pencil,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { AuthUser, Product, ProductCategory, Provider, ProviderCategory } from '../types';
import { api, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ProductsViewProps {
  products: Product[];
  providers: Provider[];
  categories: ProductCategory[];
  currentUser: AuthUser;
  initialProviderFilter?: string;
  onRefresh: () => void;
}

const EMPTY_CAT_FORM = {
  name_de: '',
  name_es: '',
  subcategories_de: '',
  subcategories_es: '',
  description_de: '',
  description_es: '',
  sort_order: '10',
};

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  providers,
  categories,
  currentUser,
  initialProviderFilter = 'all',
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'products' | 'categories'>('products');
  const [providerFilter, setProviderFilter] = useState(initialProviderFilter);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [regimeFilter, setRegimeFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Category CRUD modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<ProductCategory | null>(null);
  const [catForm, setCatForm] = useState(EMPTY_CAT_FORM);
  const [producerCats, setProducerCats] = useState<ProviderCategory[]>([]);

  const canDelete = Boolean(currentUser.permissions?.can_delete_master_data);

  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    sku: '',
    gtin: '',
    name: '',
    spanish_name: '',
    category: categories[0]?.name_de || 'Fleischprodukte',
    provider_category_id: '',
    origin_do: '',
    storage_regime: 'ambient',
    temp_range: '15-22°C',
    shelf_life_days: '365',
    units_per_case: '12',
    cases_per_pallet: '75',
    unit_weight_kg: '0.5',
    exw_cost_eur: '4.50',
    freight_cost_eur: '0.28',
    wholesale_price_eur: '6.40',
    allergens: 'None',
    certifications: 'IFS Food',
  });

  useEffect(() => {
    if (!createOpen || !form.provider_id) {
      setProducerCats([]);
      return;
    }
    api
      .get<ProviderCategory[]>(`/providers/${form.provider_id}/categories`)
      .then((rows) => setProducerCats(rows))
      .catch(() => setProducerCats([]));
  }, [createOpen, form.provider_id]);

  const filtered = products.filter((p) => {
    if (providerFilter !== 'all' && p.provider_id !== providerFilter) return false;
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    if (regimeFilter !== 'all' && p.storage_regime !== regimeFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.spanish_name || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.gtin.includes(q) ||
        (p.provider_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/products', {
        ...form,
        provider_id: form.provider_id || providers[0]?.id,
        category: form.category || categories[0]?.name_de || 'Fleischprodukte',
        shelf_life_days: Number(form.shelf_life_days),
        units_per_case: Number(form.units_per_case),
        cases_per_pallet: Number(form.cases_per_pallet),
        unit_weight_kg: Number(form.unit_weight_kg),
        exw_cost_eur: Number(form.exw_cost_eur),
        freight_cost_eur: Number(form.freight_cost_eur),
        wholesale_price_eur: Number(form.wholesale_price_eur),
      });
      setCreateOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const openCreateCat = () => {
    setEditingCat(null);
    setCatForm({ ...EMPTY_CAT_FORM, sort_order: String(categories.length + 1) });
    setCatModalOpen(true);
  };

  const openEditCat = (c: ProductCategory) => {
    setEditingCat(c);
    setCatForm({
      name_de: c.name_de || '',
      name_es: c.name_es || '',
      subcategories_de: c.subcategories_de || '',
      subcategories_es: c.subcategories_es || '',
      description_de: c.description_de || '',
      description_es: c.description_es || '',
      sort_order: String(c.sort_order ?? 1),
    });
    setCatModalOpen(true);
  };

  const handleSaveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...catForm,
        sort_order: Number(catForm.sort_order || 1),
      };
      if (editingCat) {
        await api.patch(`/categories/${editingCat.id}`, payload);
      } else {
        await api.post('/categories', payload);
      }
      setCatModalOpen(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCat = async (c: ProductCategory) => {
    if (!canDelete) return;
    const msg =
      lang === 'de'
        ? `Warengruppe "${c.name_de}" wirklich löschen?`
        : `¿Seguro que deseas eliminar la categoría "${c.name_es}"?`;
    if (!window.confirm(msg)) return;
    await api.delete(`/categories/${c.id}`);
    onRefresh();
  };

  const liveLanded = Number(form.exw_cost_eur || 0) + Number(form.freight_cost_eur || 0);
  const liveWholesale = Number(form.wholesale_price_eur || 0);
  const liveMarginPct =
    liveWholesale > 0 ? (((liveWholesale - liveLanded) / liveWholesale) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      {/* Top 2-Tab Bar: Products vs Warengruppen (Categories CRUD) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('products')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              tab === 'products'
                ? 'bg-[#2E8E63] text-white'
                : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-[#F8FDFB]'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Produkte' : 'Productos'} ({products.length})
          </button>
          <button
            onClick={() => setTab('categories')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              tab === 'categories'
                ? 'bg-[#2E8E63] text-white'
                : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-[#F8FDFB]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Warengruppen' : 'Categorías'} ({categories.length})
          </button>
        </div>

        {tab === 'products' ? (
          <button
            onClick={() => {
              setForm((f) => ({
                ...f,
                provider_id: f.provider_id || providers[0]?.id || '',
                category: f.category || categories[0]?.name_de || 'Fleischprodukte',
              }));
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#247550]"
          >
            <Plus className="h-3.5 w-3.5" /> {t('products.add')}
          </button>
        ) : (
          <button
            onClick={openCreateCat}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2E8E63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#247550]"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Neue Warengruppe' : 'Nueva Categoría'}
          </button>
        )}
      </div>

      {/* TAB 1: PRODUCTS CATALOG */}
      {tab === 'products' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('products.search')}
                className="w-64 rounded-full border border-[#DCEEE5] bg-white py-2 pl-9 pr-4 text-xs focus:border-[#2E8E63] focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-full border border-[#DCEEE5] bg-white px-3.5 py-2 text-xs text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
            >
              <option value="all">
                {lang === 'de' ? 'Alle Warengruppen' : 'Todas las categorías'}
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name_de}>
                  {lang === 'es' ? cat.name_es : cat.name_de}
                </option>
              ))}
            </select>
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="rounded-full border border-[#DCEEE5] bg-white px-3.5 py-2 text-xs text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
            >
              <option value="all">{t('products.all_providers')}</option>
              {providers.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
            <select
              value={regimeFilter}
              onChange={(e) => setRegimeFilter(e.target.value)}
              className="rounded-full border border-[#DCEEE5] bg-white px-3.5 py-2 text-xs text-[#1C2E26] focus:border-[#2E8E63] focus:outline-none"
            >
              <option value="all">{t('products.all_regimes')}</option>
              <option value="ambient">Ambient</option>
              <option value="chilled">Chilled (2–7°C)</option>
              <option value="controlled">Controlled (12–16°C)</option>
            </select>
          </div>

          <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCEEE5] bg-[#F8FDFB] text-[11px] font-medium text-[#667D73]">
                  <tr>
                    <th className="px-5 py-3">{t('products.col.product')}</th>
                    <th className="px-3 py-3">{t('products.col.provider')}</th>
                    <th className="px-3 py-3">{t('products.col.pallet')}</th>
                    <th className="px-3 py-3 text-right">{t('products.col.landed')}</th>
                    <th className="px-3 py-3 text-right">{t('products.col.wholesale')}</th>
                    <th className="px-3 py-3 text-right">{t('col.margin')}</th>
                    <th className="px-5 py-3 text-right">{t('products.col.stock')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F3EC]">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8FDFB]">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Package className="h-3.5 w-3.5 text-[#1C2E26]" />
                          <span className="font-semibold text-[#1C2E26]">
                            {lang === 'es' && p.spanish_name ? p.spanish_name : p.name}
                          </span>
                          <span className="rounded-full bg-[#E7F6EE] px-2 py-0.2 text-[10px] font-semibold text-[#247550]">
                            {p.category}
                          </span>
                          {(p.provider_category_de || p.provider_category_es) && (
                            <span className="rounded-full bg-[#EFE9DC] px-2 py-0.2 text-[10px] font-medium text-[#4B4841]">
                              {lang === 'es'
                                ? p.provider_category_es || p.provider_category_de
                                : p.provider_category_de}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#667D73]">
                          <span className="font-mono-data">{p.sku}</span>
                          <span>·</span>
                          <span className="font-mono-data">EAN {p.gtin}</span>
                          {p.listed_clients && (
                            <span className="rounded-full bg-[#D4F0DC] px-2 py-0.2 text-[10px] font-semibold text-[#1B5E34]">
                              {p.listed_clients}
                            </span>
                          )}
                          {p.allergens !== 'None' && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.2 text-[10px] font-medium text-[#B45309]">
                              Allergen: {p.allergens}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="font-medium text-[#1C2E26]">{p.provider_name}</div>
                        <div className="text-[11px] text-[#667D73]">
                          {p.origin_do || p.provider_region}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-[11px] text-[#667D73] tabular-nums">
                        <div className="flex items-center gap-1.5">
                          {p.storage_regime === 'chilled' && (
                            <ThermometerSnowflake className="h-3 w-3 text-sky-600" />
                          )}
                          <span className="capitalize font-medium text-[#1C2E26]">
                            {p.storage_regime}
                          </span>
                          <span>({p.temp_range})</span>
                        </div>
                        <div>
                          {p.units_per_case}/case · {p.cases_per_pallet} cases/pal · {p.shelf_life_days}d MHD
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-[#667D73]">
                        <div className="font-medium text-[#1C2E26]">
                          {formatEurExact(p.landed_cost_eur)}
                        </div>
                        <div className="text-[11px]">
                          {formatEurExact(p.exw_cost_eur)} + {formatEurExact(p.freight_cost_eur)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold text-[#1C2E26] tabular-nums">
                        {formatEurExact(p.wholesale_price_eur)}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums">
                        <span className="rounded-full bg-[#D4F0DC] px-2.5 py-0.5 font-semibold text-[#1B5E34]">
                          {p.margin_pct}%
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium text-[#1C2E26] tabular-nums">
                        {p.available_cases || 0} cs
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: WARENGRUPPEN / CATEGORIES FULL CRUD */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {categories.map((cat) => {
            const subList = (
              (lang === 'es' ? cat.subcategories_es : cat.subcategories_de) || ''
            )
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            return (
              <div
                key={cat.id}
                className="flex flex-col justify-between rounded-[22px] border border-[#DCEEE5] bg-white p-5 shadow-[0_4px_16px_rgba(21,21,21,0.03)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#1C2E26]">
                        {lang === 'es' ? cat.name_es : cat.name_de}
                      </h3>
                      <div className="text-[11px] text-[#667D73]">
                        {lang === 'es' ? cat.name_de : cat.name_es}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditCat(cat)}
                        title={lang === 'de' ? 'Bearbeiten' : 'Editar'}
                        className="rounded-full p-1.5 text-[#4E665C] hover:bg-[#E7F6EE]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          onClick={() => handleDeleteCat(cat)}
                          title={lang === 'de' ? 'Löschen' : 'Eliminar'}
                          className="rounded-full p-1.5 text-[#667D73] hover:bg-red-50 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {(cat.description_de || cat.description_es) && (
                    <p className="mt-2 text-xs text-[#667D73]">
                      {lang === 'es'
                        ? cat.description_es || cat.description_de
                        : cat.description_de || cat.description_es}
                    </p>
                  )}

                  {subList.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {subList.map((sub) => (
                        <span
                          key={sub}
                          className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 text-[11px] font-medium text-[#247550]"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E6F3EC] pt-3 text-xs">
                  <span className="font-mono-data text-[11px] text-[#667D73]">
                    {cat.products_count || 0} SKUs
                  </span>
                  <button
                    onClick={() => {
                      setCategoryFilter(cat.name_de);
                      setTab('products');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#2E8E63] hover:underline"
                  >
                    {lang === 'de' ? 'Produkte anzeigen' : 'Ver productos'}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Product Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('products.modal.title')}
        subtitle={t('products.modal.subtitle')}
      >
        <form onSubmit={handleCreateProduct} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Spanish Provider *</span>
              <select
                required
                value={form.provider_id}
                onChange={(e) => setForm({ ...form, provider_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {providers.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name} ({pr.region})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Warengruppe (Rodriguez Group)' : 'Categoría (Rodriguez Group)'}
              </span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name_de}>
                    {lang === 'es' ? cat.name_es : cat.name_de}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">
                {lang === 'de' ? 'Produzenten-Warengruppe' : 'Categoría del Productor'}
              </span>
              <select
                value={form.provider_category_id}
                onChange={(e) => setForm({ ...form, provider_category_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="">—</option>
                {producerCats.map((pc) => (
                  <option key={pc.id} value={pc.id}>
                    {lang === 'es' ? pc.name_es : pc.name_de}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Product Name (DE/EN) *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">SKU *</span>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">GTIN-13 / EAN</span>
              <input
                value={form.gtin}
                onChange={(e) => setForm({ ...form, gtin: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#1C2E26]">Storage Regime</span>
              <select
                value={form.storage_regime}
                onChange={(e) => setForm({ ...form, storage_regime: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="ambient">Ambient (15–22°C)</option>
                <option value="chilled">Chilled (2–7°C)</option>
                <option value="controlled">Controlled (12–16°C)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#DCEEE5] bg-[#F8FDFB] p-3">
            <label className="block">
              <span className="font-semibold">EXW Cost (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.exw_cost_eur}
                onChange={(e) => setForm({ ...form, exw_cost_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Freight/Unit (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.freight_cost_eur}
                onChange={(e) => setForm({ ...form, freight_cost_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Wholesale Price (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.wholesale_price_eur}
                onChange={(e) => setForm({ ...form, wholesale_price_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <div className="col-span-3 flex items-center justify-between border-t border-[#DCEEE5] pt-2 text-[11px] tabular-nums">
              <span className="text-[#667D73]">
                Landed Cost: <strong className="text-[#1C2E26]">{formatEurExact(liveLanded)}</strong>
              </span>
              <span className="font-semibold text-[#2E8E63]">
                Projected Gross Margin: {liveMarginPct}%
              </span>
            </div>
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
              disabled={saving}
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white hover:bg-[#247550]"
            >
              {saving ? t('action.saving') : t('action.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={
          editingCat
            ? `${lang === 'de' ? 'Warengruppe bearbeiten' : 'Editar categoría'} · ${editingCat.name_de}`
            : lang === 'de'
              ? 'Neue Warengruppe anlegen'
              : 'Crear Nueva Categoría'
        }
        subtitle="rodriguez-group.de/warengruppen/"
      >
        <form onSubmit={handleSaveCat} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold">Name (Deutsch) *</span>
              <input
                required
                value={catForm.name_de}
                onChange={(e) => setCatForm({ ...catForm, name_de: e.target.value })}
                placeholder="z. B. Spirituosen & Weine"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Nombre (Español) *</span>
              <input
                required
                value={catForm.name_es}
                onChange={(e) => setCatForm({ ...catForm, name_es: e.target.value })}
                placeholder="ej. Vinos y Licores"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Untergruppen (DE, Komma-getrennt)</span>
              <input
                value={catForm.subcategories_de}
                onChange={(e) => setCatForm({ ...catForm, subcategories_de: e.target.value })}
                placeholder="Pulpo, Lachs, Muscheln"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Subcategorías (ES, separadas por coma)</span>
              <input
                value={catForm.subcategories_es}
                onChange={(e) => setCatForm({ ...catForm, subcategories_es: e.target.value })}
                placeholder="Pulpo, Salmón, Mejillones"
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold">Beschreibung (DE)</span>
            <input
              value={catForm.description_de}
              onChange={(e) => setCatForm({ ...catForm, description_de: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
            />
          </label>
          <label className="block">
            <span className="font-semibold">Descripción (ES)</span>
            <input
              value={catForm.description_es}
              onChange={(e) => setCatForm({ ...catForm, description_es: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white hover:bg-[#247550]"
            >
              {saving ? t('action.saving') : t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
