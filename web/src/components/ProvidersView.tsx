import React, { useState } from 'react';
import { Plus, Search, Factory, Award, Star, ArrowRight } from 'lucide-react';
import { Provider } from '../types';
import { api } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface ProvidersViewProps {
  providers: Provider[];
  onRefresh: () => void;
  onViewProducts: (providerId: string) => void;
}

export const ProvidersView: React.FC<ProvidersViewProps> = ({
  providers,
  onRefresh,
  onViewProducts,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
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
    contact_name: '',
    contact_email: '',
    contact_phone: '',
    notes: '',
  });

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/providers', {
        ...form,
        lead_time_days: Number(form.lead_time_days),
        moq_pallets: Number(form.moq_pallets),
      });
      setCreateOpen(false);
      setForm({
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
        contact_name: '',
        contact_email: '',
        contact_phone: '',
        notes: '',
      });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5D62]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('providers.search')}
            className="w-72 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] py-2 pl-9 pr-4 text-xs focus:border-[#151515] focus:outline-none"
          />
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A]"
        >
          <Plus className="h-3.5 w-3.5" /> {t('providers.add')}
        </button>
      </div>

      <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] shadow-[0_4px_16px_rgba(21,21,21,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
              <tr>
                <th className="px-5 py-3">{t('providers.col.producer')}</th>
                <th className="px-3 py-3">{t('providers.col.specialty')}</th>
                <th className="px-3 py-3">{t('providers.col.terms')}</th>
                <th className="px-3 py-3">{t('providers.col.contact')}</th>
                <th className="px-3 py-3 text-right">{t('providers.col.qa')}</th>
                <th className="px-5 py-3 text-right">{t('providers.col.catalog')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Factory className="h-3.5 w-3.5 text-[#151515]" />
                      <span className="font-semibold text-[#18191A]">{p.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5A5D62]">
                      {p.region}
                      {p.tax_id && (
                        <span className="ml-2 font-mono-data text-[#8C8F94]">
                          {p.tax_id}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#18191A]">{p.specialty}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#151515]">
                      <Award className="h-3 w-3 shrink-0" />
                      <span>{p.certifications}</span>
                      {p.cert_expiry_date && (
                        <span className="font-mono-data text-[#8C8F94]">
                          (exp {p.cert_expiry_date})
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#5A5D62] tabular-nums">
                    <div>
                      <span className="font-semibold text-[#18191A]">{p.incoterms}</span> ·{' '}
                      {p.lead_time_days}d lead · MOQ {p.moq_pallets} pal
                    </div>
                    <div className="capitalize">
                      {p.temp_capability} · {p.payment_terms}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px]">
                    <div className="font-medium text-[#18191A]">{p.contact_name || '—'}</div>
                    <div className="text-[#5A5D62]">{p.contact_email}</div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-semibold text-[#151515]">
                      <Star className="h-3 w-3 fill-current" />
                      {p.quality_rating.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => onViewProducts(p.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#151515] hover:underline tabular-nums"
                    >
                      {p.products_count || 0} SKUs <ArrowRight className="h-3 w-3" />
                    </button>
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
        title={t('providers.modal.title')}
        subtitle={t('providers.modal.subtitle')}
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-[#18191A]">Company Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Aceites de Córdoba S.L."
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Spanish Region / D.O. *</span>
              <input
                required
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                placeholder="e.g. Andalucía (Córdoba)"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Specialty *</span>
              <input
                required
                value={form.specialty}
                onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                placeholder="e.g. Organic Olive Oil & Olives"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">CIF / Tax ID</span>
              <input
                value={form.tax_id}
                onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                placeholder="ES-B14000000"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Certifications</span>
              <input
                value={form.certifications}
                onChange={(e) => setForm({ ...form, certifications: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Incoterms</span>
              <select
                value={form.incoterms}
                onChange={(e) => setForm({ ...form, incoterms: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              >
                <option value="EXW">EXW (Ex Works Spain)</option>
                <option value="FCA">FCA (Free Carrier)</option>
                <option value="CPT">CPT (Carriage Paid To)</option>
                <option value="DAP">DAP (Delivered at Place)</option>
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Lead Time (days)</span>
              <input
                type="number"
                value={form.lead_time_days}
                onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">MOQ (Euro-Pallets)</span>
              <input
                type="number"
                value={form.moq_pallets}
                onChange={(e) => setForm({ ...form, moq_pallets: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Export Manager</span>
              <input
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Export Email</span>
              <input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#151515] focus:outline-none"
              />
            </label>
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
              {saving ? 'Saving...' : 'Add Provider'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
