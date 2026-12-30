import React, { useState } from 'react';
import { Plus, Search, Building2, Mail, Phone, MessageSquarePlus } from 'lucide-react';
import { Client } from '../types';
import { api, formatEur } from '../api/client';
import { Modal } from './Modal';

interface ClientsViewProps {
  clients: Client[];
  onRefresh: () => void;
}

const STAGES = [
  { id: 'all', label: 'All Stages' },
  { id: 'lead', label: 'Lead' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'listing_negotiation', label: 'Listing Negotiation' },
  { id: 'active', label: 'Active' },
  { id: 'key_account', label: 'Key Account' },
  { id: 'at_risk', label: 'At Risk' },
];

const STAGE_BADGE: Record<string, string> = {
  lead: 'bg-stone-100 text-stone-700',
  qualified: 'bg-sky-50 text-sky-800',
  listing_negotiation: 'bg-amber-50 text-amber-800',
  active: 'bg-emerald-50 text-emerald-800',
  key_account: 'bg-[#1B4332] text-white',
  at_risk: 'bg-red-50 text-red-700',
  inactive: 'bg-stone-100 text-stone-500',
};

export const ClientsView: React.FC<ClientsViewProps> = ({ clients, onRefresh }) => {
  const [stageFilter, setStageFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Client | null>(null);
  const [activityNote, setActivityNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    parent_group: '',
    client_type: 'supermarket_chain',
    lifecycle_stage: 'lead',
    gln_code: '',
    edi_enabled: true,
    city: '',
    delivery_dc: '',
    contact_name: '',
    contact_role: '',
    contact_email: '',
    contact_phone: '',
    account_manager: 'Elena Rodríguez',
    payment_terms: '30 days net',
    rebate_pct: '3.5',
    min_shelf_life_pct: '75',
    credit_limit_eur: '500000',
    annual_potential_eur: '1200000',
    notes: '',
  });

  const filtered = clients.filter((c) => {
    if (stageFilter !== 'all' && c.lifecycle_stage !== stageFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.parent_group.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        (c.contact_name || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openDetail = async (id: string) => {
    const full = await api.get<Client>(`/clients/${id}`);
    setSelected(full);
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
      author: 'Elena Rodríguez',
    });
    setActivityNote('');
    const full = await api.get<Client>(`/clients/${selected.id}`);
    setSelected(full);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/clients', {
        ...form,
        rebate_pct: Number(form.rebate_pct),
        min_shelf_life_pct: Number(form.min_shelf_life_pct),
        credit_limit_eur: Number(form.credit_limit_eur),
        annual_potential_eur: Number(form.annual_potential_eur),
      });
      setCreateOpen(false);
      setForm({
        name: '',
        parent_group: '',
        client_type: 'supermarket_chain',
        lifecycle_stage: 'lead',
        gln_code: '',
        edi_enabled: true,
        city: '',
        delivery_dc: '',
        contact_name: '',
        contact_role: '',
        contact_email: '',
        contact_phone: '',
        account_manager: 'Elena Rodríguez',
        payment_terms: '30 days net',
        rebate_pct: '3.5',
        min_shelf_life_pct: '75',
        credit_limit_eur: '500000',
        annual_potential_eur: '1200000',
        notes: '',
      });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A5D62]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search supermarket, group, buyer..."
              className="w-64 rounded-md border border-[#E5E2DA] bg-white py-1.5 pl-8 pr-3 text-xs text-[#18191A] placeholder:text-[#8C8F94] focus:border-[#1B4332] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {STAGES.map((s) => (
              <button
                key={s.id}
                onClick={() => setStageFilter(s.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  stageFilter === s.id
                    ? 'bg-[#1B4332] text-white'
                    : 'border border-[#E5E2DA] bg-white text-[#5A5D62] hover:bg-[#FAF9F6]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#1B4332] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#143326]"
        >
          <Plus className="h-3.5 w-3.5" /> Add Retail Client
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-[#E5E2DA] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E2DA] bg-[#FAF9F6] text-[11px] font-medium text-[#5A5D62]">
              <tr>
                <th className="px-5 py-3">Client & Parent Group</th>
                <th className="px-3 py-3">Lifecycle Stage</th>
                <th className="px-3 py-3">Category Buyer</th>
                <th className="px-3 py-3">Retail Terms (EDI / MHD)</th>
                <th className="px-3 py-3 text-right">YTD Volume</th>
                <th className="px-5 py-3 text-right">Annual Potential</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => openDetail(c.id)}
                  className="cursor-pointer hover:bg-[#FAF9F6]"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-[#1B4332]" />
                      <span className="font-semibold text-[#18191A]">{c.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5A5D62]">
                      {c.parent_group} · {c.city}
                      {c.gln_code && (
                        <span className="ml-2 font-mono-data text-[#8C8F94]">
                          GLN {c.gln_code}
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    className="px-3 py-3.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={c.lifecycle_stage}
                      onChange={(e) => handleStageChange(c.id, e.target.value)}
                      className={`rounded px-2 py-1 text-[11px] font-medium focus:outline-none ${
                        STAGE_BADGE[c.lifecycle_stage] || 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {STAGES.filter((s) => s.id !== 'all').map((s) => (
                        <option key={s.id} value={s.id} className="bg-white text-[#18191A]">
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="font-medium text-[#18191A]">{c.contact_name || '—'}</div>
                    <div className="text-[11px] text-[#5A5D62]">{c.contact_role}</div>
                  </td>
                  <td className="px-3 py-3.5 text-[11px] text-[#5A5D62] tabular-nums">
                    <div>
                      {c.payment_terms} · WKZ {c.rebate_pct}%
                    </div>
                    <div>
                      Min MHD ≥{c.min_shelf_life_pct}% · {c.edi_enabled ? 'EDI Active' : 'Manual PO'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right font-semibold text-[#18191A] tabular-nums">
                    {formatEur(c.ytd_revenue_eur)}
                    <div className="text-[11px] font-normal text-[#5A5D62]">
                      {c.orders_count || 0} orders
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right font-medium text-[#1B4332] tabular-nums">
                    {formatEur(c.annual_potential_eur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Client Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={
          selected
            ? `${selected.parent_group} · ${selected.delivery_dc || selected.city} · GLN ${selected.gln_code || 'N/A'}`
            : ''
        }
        width="xl"
      >
        {selected && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-4 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-4 sm:grid-cols-4">
              <div>
                <div className="text-[#5A5D62]">Payment Terms</div>
                <div className="mt-0.5 font-semibold">{selected.payment_terms}</div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Annual Rebate (WKZ)</div>
                <div className="mt-0.5 font-semibold tabular-nums">{selected.rebate_pct}%</div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Min. Restlaufzeit (MHD)</div>
                <div className="mt-0.5 font-semibold tabular-nums">≥ {selected.min_shelf_life_pct}%</div>
              </div>
              <div>
                <div className="text-[#5A5D62]">Credit Limit</div>
                <div className="mt-0.5 font-semibold tabular-nums">
                  {formatEur(selected.credit_limit_eur)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="font-semibold text-[#18191A]">Buyer Contact</div>
                <div>
                  {selected.contact_name} — <span className="text-[#5A5D62]">{selected.contact_role}</span>
                </div>
                {selected.contact_email && (
                  <div className="flex items-center gap-1.5 text-[#5A5D62]">
                    <Mail className="h-3.5 w-3.5" /> {selected.contact_email}
                  </div>
                )}
                {selected.contact_phone && (
                  <div className="flex items-center gap-1.5 text-[#5A5D62]">
                    <Phone className="h-3.5 w-3.5" /> {selected.contact_phone}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-[#18191A]">Logistics & Compliance Notes</div>
                <p className="text-[#5A5D62]">{selected.notes || 'No notes recorded.'}</p>
              </div>
            </div>

            {/* Activity timeline */}
            <div className="border-t border-[#E5E2DA] pt-4">
              <div className="mb-2.5 font-semibold text-[#18191A]">
                Account Lifecycle & Listing Log
              </div>
              <form onSubmit={handleAddActivity} className="mb-3 flex gap-2">
                <input
                  value={activityNote}
                  onChange={(e) => setActivityNote(e.target.value)}
                  placeholder="Log a listing call, sample tasting, or tender update..."
                  className="flex-1 rounded-md border border-[#E5E2DA] px-3 py-1.5 text-xs focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-md bg-[#1B4332] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#143326]"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" /> Log
                </button>
              </form>
              <div className="space-y-2">
                {(selected.activities || []).map((a) => (
                  <div
                    key={a.id}
                    className="rounded border border-[#F0EDE6] bg-[#FAF9F6] px-3 py-2"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#5A5D62]">
                      <span className="font-medium text-[#18191A]">{a.author}</span>
                      <span className="font-mono-data">{a.created_at}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#18191A]">{a.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Client Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add German Retail Client"
        subtitle="Register a supermarket chain, regional DC, or specialty food distributor."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-[#18191A]">Client / Regional Unit *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. EDEKA Nordbayern"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Parent Retail Group *</span>
              <input
                required
                value={form.parent_group}
                onChange={(e) => setForm({ ...form, parent_group: e.target.value })}
                placeholder="e.g. EDEKA Zentrale"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">City *</span>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Nürnberg"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Delivery Distribution Center</span>
              <input
                value={form.delivery_dc}
                onChange={(e) => setForm({ ...form, delivery_dc: e.target.value })}
                placeholder="e.g. EDEKA Lager Rottendorf"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Lifecycle Stage</span>
              <select
                value={form.lifecycle_stage}
                onChange={(e) => setForm({ ...form, lifecycle_stage: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              >
                {STAGES.filter((s) => s.id !== 'all').map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">GS1 GLN Code</span>
              <input
                value={form.gln_code}
                onChange={(e) => setForm({ ...form, gln_code: e.target.value })}
                placeholder="13-digit GLN"
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 font-mono-data focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Category Buyer Name</span>
              <input
                value={form.contact_name}
                onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Buyer Email</span>
              <input
                type="email"
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">WKZ / Rebate (%)</span>
              <input
                type="number"
                step="0.1"
                value={form.rebate_pct}
                onChange={(e) => setForm({ ...form, rebate_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#1B4332] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#18191A]">Min. Shelf Life MHD (%)</span>
              <input
                type="number"
                value={form.min_shelf_life_pct}
                onChange={(e) => setForm({ ...form, min_shelf_life_pct: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 tabular-nums focus:border-[#1B4332] focus:outline-none"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-medium text-[#18191A]">Notes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E5E2DA] px-3 py-1.5 focus:border-[#1B4332] focus:outline-none"
            />
          </label>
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
              className="rounded-md bg-[#1B4332] px-4 py-1.5 font-medium text-white hover:bg-[#143326] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Create Client'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
