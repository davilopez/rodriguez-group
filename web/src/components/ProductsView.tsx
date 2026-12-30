import React, { useState } from 'react';
import { Plus, Search, ThermometerSnowflake, Package } from 'lucide-react';
import { Product, Provider } from '../types';
import { api, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ProductsViewProps {
  products: Product[];
  providers: Provider[];
  initialProviderFilter?: string;
  onClearProviderFilter?: () => void;
  onRefresh: () => void;
}

const CATEGORIES = [
  'Olive Oil & Vinegar',
  'Cured Meats & Jamón',
  'Cheese & Dairy',
  'Wines & Beverages',
  'Seafood & Conservas',
  'Fresh Produce & Citrus',
];

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  providers,
  initialProviderFilter = 'all',
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [providerFilter, setProviderFilter] = useState(initialProviderFilter);
  const [regimeFilter, setRegimeFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    sku: '',
    gtin: '',
    name: '',
    spanish_name: '',
    category: CATEGORIES[0],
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

  const filtered = products.filter((p) => {
    if (providerFilter !== 'all' && p.provider_id !== providerFilter) return false;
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/products', {
        ...form,
        provider_id: form.provider_id || providers[0]?.id,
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

  const liveLanded = Number(form.exw_cost_eur || 0) + Number(form.freight_cost_eur || 0);
  const liveWholesale = Number(form.wholesale_price_eur || 0);
  const liveMarginPct =
    liveWholesale > 0 ? (((liveWholesale - liveLanded) / liveWholesale) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5D62]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('products.search')}
              className="w-64 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] py-2 pl-9 pr-4 text-xs focus:border-[#151515] focus:outline-none"
            />
          </div>
          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#18191A] focus:border-[#151515] focus:outline-none"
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
            className="rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#18191A] focus:border-[#151515] focus:outline-none"
          >
            <option value="all">{t('products.all_regimes')}</option>
            <option value="ambient">Ambient</option>
            <option value="chilled">Chilled (2–7°C)</option>
            <option value="controlled">Controlled (12–16°C)</option>
          </select>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('products.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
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
            <tbody className="divide-y divide-[#F0EDE6]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Package className="h-3.5 w-3.5 text-[#151515]" />
                      <span className="font-semibold text-[#18191A]">
                        {lang === 'es' && p.spanish_name ? p.spanish_name : p.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5A5D62]">
                      <span className="font-mono-data">{p.sku}</span>
                      <span>·</span>
                      <span className="font-mono-data">EAN {p.gtin}</span>
                      {p.allergens !== 'None' && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.2 text-[10px] font-medium text-[#B45309]">
                          Allergen: {p.allergens}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#18191A]">{p.provider_name}</div>
                    <div className="text-[11px] text-[#5A5D62]">
                      {p.origin_do || p.provider_region}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#5A5D62] tabular-nums">
                    <div className="flex items-center gap-1.5">
                      {p.storage_regime === 'chilled' && (
                        <ThermometerSnowflake className="h-3 w-3 text-sky-600" />
                      )}
                      <span className="capitalize font-medium text-[#18191A]">
                        {p.storage_regime}
                      </span>
                      <span>({p.temp_range})</span>
                    </div>
                    <div>
                      {p.units_per_case}/case · {p.cases_per_pallet} cases/pal · {p.shelf_life_days}d MHD
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-[#5A5D62]">
                    <div className="font-medium text-[#18191A]">
                      {formatEurExact(p.landed_cost_eur)}
                    </div>
                    <div className="text-[11px]">
                      {formatEurExact(p.exw_cost_eur)} + {formatEurExact(p.freight_cost_eur)}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#18191A] tabular-nums">
                    {formatEurExact(p.wholesale_price_eur)}
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-[#151515]">
                      {p.margin_pct}%
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right font-medium text-[#18191A] tabular-nums">
                    {p.available_cases || 0} cs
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
        title={t('products.modal.title')}
        subtitle={t('products.modal.subtitle')}
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-[#18191A]">Spanish Provider *</span>
              <select
                required
                value={form.provider_id}
                onChange={(e) => setForm({ ...form, provider_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              >
                {providers.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name} ({pr.region})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Category</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Product Name (EN/DE) *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Organic Picual EVOO 750ml"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">SKU *</span>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. RG-OIL-009"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">GTIN-13 / EAN</span>
              <input
                value={form.gtin}
                onChange={(e) => setForm({ ...form, gtin: e.target.value })}
                placeholder="8412345..."
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Storage Regime</span>
              <select
                value={form.storage_regime}
                onChange={(e) => setForm({ ...form, storage_regime: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              >
                <option value="ambient">Ambient (15–22°C)</option>
                <option value="chilled">Chilled (2–7°C)</option>
                <option value="controlled">Controlled Wine (12–16°C)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Units / Case</span>
              <input
                type="number"
                value={form.units_per_case}
                onChange={(e) => setForm({ ...form, units_per_case: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Cases / Euro-Pallet</span>
              <input
                type="number"
                value={form.cases_per_pallet}
                onChange={(e) => setForm({ ...form, cases_per_pallet: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#151515] focus:outline-none"
              />
            </label>
          </div>

          {/* Landed Cost & Margin Strip */}
          <div className="grid grid-cols-3 gap-3 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-3">
            <label className="block">
              <span className="font-medium text-[#18191A]">EXW Cost (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.exw_cost_eur}
                onChange={(e) => setForm({ ...form, exw_cost_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Freight/Unit (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.freight_cost_eur}
                onChange={(e) => setForm({ ...form, freight_cost_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Wholesale Price (€)</span>
              <input
                type="number"
                step="0.01"
                required
                value={form.wholesale_price_eur}
                onChange={(e) => setForm({ ...form, wholesale_price_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 tabular-nums"
              />
            </label>
            <div className="col-span-3 flex items-center justify-between border-t border-[#E5E2DA] pt-2 text-[11px] tabular-nums">
              <span className="text-[#5A5D62]">
                Landed Cost: <strong className="text-[#18191A]">{formatEurExact(liveLanded)}</strong>
              </span>
              <span className="font-semibold text-[#151515]">
                Projected Gross Margin: {liveMarginPct}%
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-[#E5E2DA] px-3.5 py-1.5 font-medium text-[#5A5D62] hover:bg-[#FAF9F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#151515] px-4 py-1.5 font-medium text-white hover:bg-[#2A2A2A] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
