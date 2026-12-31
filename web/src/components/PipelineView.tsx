import React, { useState } from 'react';
import { Plus, CalendarClock, AlertTriangle, PackageCheck, MessageSquarePlus } from 'lucide-react';
import { AuthUser, Client, Product, Provider, SalesOpportunity } from '../types';
import { api, formatEur, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface PipelineViewProps {
  opportunities: SalesOpportunity[];
  providers: Provider[];
  clients: Client[];
  products: Product[];
  users: AuthUser[];
  onRefresh: () => void;
}

const OPP_STATUSES: Array<{ id: string; de: string; es: string; badge: string }> = [
  { id: 'identified', de: 'Potenzieller Kunde identifiziert', es: 'Cliente potencial identificado', badge: 'bg-[#ECE6D9] text-[#4B4841]' },
  { id: 'first_contact', de: 'Erstkontakt aufgenommen', es: 'Primer contacto realizado', badge: 'bg-[#D6E2FC] text-[#1D3E84]' },
  { id: 'presented', de: 'Produkt präsentiert', es: 'Producto presentado', badge: 'bg-[#D6E2FC] text-[#1D3E84]' },
  { id: 'sample_sent', de: 'Muster angefordert / versendet', es: 'Muestra solicitada / enviada', badge: 'bg-[#E5D6FC] text-[#4E2A8E]' },
  { id: 'quote_sent', de: 'Angebot erstellt / versendet', es: 'Oferta creada / enviada', badge: 'bg-[#F9E8B8] text-[#7C5A12]' },
  { id: 'feedback_received', de: 'Feedback erhalten', es: 'Feedback recibido', badge: 'bg-[#F9E8B8] text-[#7C5A12]' },
  { id: 'price_negotiation', de: 'Preisverhandlung', es: 'Negociación de precios', badge: 'bg-[#FCE0D3] text-[#8A2C12]' },
  { id: 'meeting_scheduled', de: 'Neuer Termin vereinbart', es: 'Nueva cita acordada', badge: 'bg-[#E5D6FC] text-[#4E2A8E]' },
  { id: 'listed', de: 'Listung erfolgreich', es: 'Listado exitoso', badge: 'bg-[#D4F0DC] text-[#1B5E34]' },
  { id: 'no_interest', de: 'Kein Interesse', es: 'Sin interés', badge: 'bg-[#ECE6D9] text-[#7A766C]' },
  { id: 'follow_up_later', de: 'Spätere Kontaktaufnahme', es: 'Contactar más adelante', badge: 'bg-[#F5EFE0] text-[#66635B]' },
];

export const PipelineView: React.FC<PipelineViewProps> = ({
  opportunities,
  providers,
  clients,
  products,
  users,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<SalesOpportunity | null>(null);
  const [noteText, setNoteText] = useState('');

  const [form, setForm] = useState({
    provider_id: providers[0]?.id || '',
    product_id: '',
    client_id: clients[0]?.id || '',
    buyer_name: '',
    rep_id: 'usr-sascha',
    status: 'identified',
    sample_status: 'none',
    quoted_price_eur: '',
    quote_valid_until: '2027-03-31',
    expected_annual_eur: '250000',
    next_followup_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    next_action: '',
    notes: '',
  });

  const filtered = opportunities.filter((o) =>
    statusFilter === 'all' ? true : o.status === statusFilter,
  );

  const statusMeta = (id: string) =>
    OPP_STATUSES.find((s) => s.id === id) || OPP_STATUSES[0];

  const handleStatusChange = async (id: string, status: string) => {
    await api.patch(`/opportunities/${id}`, { status });
    onRefresh();
  };

  const openDetail = async (id: string) => {
    const full = await api.get<SalesOpportunity>(`/opportunities/${id}`);
    setSelected(full);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !noteText.trim()) return;
    const full = await api.post<SalesOpportunity>(`/opportunities/${selected.id}/notes`, {
      activity_type: 'call',
      summary: noteText.trim(),
    });
    setSelected(full);
    setNoteText('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/opportunities', {
      ...form,
      provider_id: form.provider_id || providers[0]?.id,
      client_id: form.client_id || clients[0]?.id,
      product_id: form.product_id || null,
      quoted_price_eur: form.quoted_price_eur ? Number(form.quoted_price_eur) : null,
      expected_annual_eur: Number(form.expected_annual_eur || 0),
    });
    setCreateOpen(false);
    onRefresh();
  };

  const providerProducts = products.filter(
    (p) => !form.provider_id || p.provider_id === form.provider_id,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-full border border-[#E6DFD0] bg-[#FCFBF7] px-4 py-2 text-xs font-semibold text-[#151515]"
        >
          <option value="all">
            {lang === 'de' ? 'Alle 11 Vertriebsstatus' : 'Todos los 11 estados CRM'}
          </option>
          {OPP_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {lang === 'de' ? s.de : s.es}
            </option>
          ))}
        </select>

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
          {lang === 'de' ? 'Neues Vertriebsprojekt' : 'Nueva Oportunidad'}
        </button>
      </div>

      {/* Opportunity Cards */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {filtered.map((o) => {
          const meta = statusMeta(o.status);
          return (
            <div
              key={o.id}
              onClick={() => openDetail(o.id)}
              className="cursor-pointer rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] p-5 transition-all hover:bg-white hover:shadow-[0_8px_22px_rgba(21,21,21,0.05)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#CBB2F9]/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#3C226D]">
                    {o.provider_name}
                  </span>
                  {o.sample_status !== 'none' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F9E8B8] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C5A12]">
                      <PackageCheck className="h-3 w-3" />
                      {lang === 'de' ? 'Muster' : 'Muestra'}: {o.sample_status}
                    </span>
                  )}
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  <select
                    value={o.status}
                    onChange={(e) => handleStatusChange(o.id, e.target.value)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold focus:outline-none ${meta.badge}`}
                  >
                    {OPP_STATUSES.map((s) => (
                      <option key={s.id} value={s.id} className="bg-white text-[#151515]">
                        {lang === 'de' ? s.de : s.es}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 text-sm font-bold text-[#151515]">
                {o.product_name || o.provider_name} → {o.client_name}
              </div>
              <div className="mt-0.5 text-xs text-[#66635B]">
                {lang === 'de' ? 'Einkäufer' : 'Comprador'}: {o.buyer_name || '—'} ·{' '}
                {lang === 'de' ? 'Vertrieb' : 'Comercial'}: <strong>{o.rep_name || '—'}</strong>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE9DC] pt-3 text-xs">
                <div className="flex items-center gap-1.5">
                  {o.is_overdue ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE0D3] px-2.5 py-0.5 font-semibold text-[#8A2C12]">
                      <AlertTriangle className="h-3 w-3" />
                      {lang === 'de' ? 'Überfällig' : 'Vencido'} · {o.next_followup_date}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E6DFD0] bg-white px-2.5 py-0.5 font-mono-data text-[11px] text-[#4B4841]">
                      <CalendarClock className="h-3 w-3" />
                      {o.next_followup_date || '—'}
                    </span>
                  )}
                  {o.next_action && (
                    <span className="truncate text-[11px] text-[#66635B]">{o.next_action}</span>
                  )}
                </div>

                <div className="text-right tabular-nums">
                  {o.quoted_price_eur && (
                    <span className="mr-2 font-mono-data text-[11px] font-semibold text-[#151515]">
                      {formatEurExact(o.quoted_price_eur)}
                      {o.projected_margin_pct ? ` (${o.projected_margin_pct}% GM)` : ''}
                    </span>
                  )}
                  <span className="font-bold text-[#151515]">
                    {formatEur(o.expected_annual_eur)}/J
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail & Call/Visit Notes Modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={
          selected
            ? `${selected.provider_name} · ${selected.product_name || ''} → ${selected.client_name}`
            : ''
        }
        subtitle={
          selected
            ? `${lang === 'de' ? 'Wiedervorlage' : 'Seguimiento'}: ${selected.next_followup_date || '—'} · ${selected.next_action || ''}`
            : ''
        }
      >
        {selected && (
          <div className="space-y-4 text-xs">
            {selected.notes && (
              <div className="rounded-2xl bg-white p-3.5 text-[#4B4841] border border-[#EFE9DC]">
                {selected.notes}
              </div>
            )}
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={
                  lang === 'de'
                    ? 'Telefonat, Kundenbesuch oder Feedback dokumentieren...'
                    : 'Registrar llamada, visita o feedback...'
                }
                className="flex-1 rounded-full border border-[#E6DFD0] bg-white px-4 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-full bg-[#151515] px-4 py-2 font-semibold text-white"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {t('action.save')}
              </button>
            </form>
            <div className="space-y-2">
              {(selected.activity_notes || []).map((n) => (
                <div key={n.id} className="rounded-2xl border border-[#EFE9DC] bg-white px-4 py-2.5">
                  <div className="flex justify-between text-[11px] text-[#7A766C]">
                    <span className="font-semibold text-[#151515]">{n.author}</span>
                    <span className="font-mono-data">{n.created_at}</span>
                  </div>
                  <p className="mt-1 text-[#151515]">{n.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Create Opportunity Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={lang === 'de' ? 'Neues Vertriebsprojekt anlegen' : 'Nueva Oportunidad CRM'}
        subtitle={
          lang === 'de'
            ? 'Verknüpft Produzent, Produkt, Handelskunde, Einkäufer und Wiedervorlage.'
            : 'Vincula Productor, Producto, Cliente Retail, Comprador y Recordatorio.'
        }
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold">Produzent / Productor</span>
              <select
                value={form.provider_id}
                onChange={(e) => setForm({ ...form, provider_id: e.target.value, product_id: '' })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Produkt / Producto</span>
              <select
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                <option value="">—</option>
                {providerProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Handelskunde / Cliente</span>
              <select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Einkäufer / Comprador</span>
              <input
                value={form.buyer_name}
                onChange={(e) => setForm({ ...form, buyer_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Vertrieb / Comercial</span>
              <select
                value={form.rep_id}
                onChange={(e) => setForm({ ...form, rep_id: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">Angebotspreis (€)</span>
              <input
                type="number"
                step="0.01"
                value={form.quoted_price_eur}
                onChange={(e) => setForm({ ...form, quoted_price_eur: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Wiedervorlage / Seguimiento</span>
              <input
                type="date"
                value={form.next_followup_date}
                onChange={(e) => setForm({ ...form, next_followup_date: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Nächster Schritt / Próximo paso</span>
              <input
                value={form.next_action}
                onChange={(e) => setForm({ ...form, next_action: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
          </div>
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
              className="rounded-full bg-[#151515] px-5 py-1.5 font-semibold text-white"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
