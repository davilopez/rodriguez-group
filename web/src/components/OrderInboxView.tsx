import React, { useState } from 'react';
import {
  Inbox,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Upload,
  FileText,
  Sparkles,
} from 'lucide-react';
import { Client, OrderInboxItem, Product } from '../types';
import { api, formatEurExact } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface OrderInboxViewProps {
  items: OrderInboxItem[];
  clients: Client[];
  products: Product[];
  onRefresh: () => void;
}

export const OrderInboxView: React.FC<OrderInboxViewProps> = ({
  items,
  clients,
  products,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [ingestOpen, setIngestOpen] = useState(false);
  const [reviewItem, setReviewItem] = useState<OrderInboxItem | null>(null);
  const [reviewClientId, setReviewClientId] = useState('');
  const [reviewPo, setReviewPo] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [reviewModel, setReviewModel] = useState<'direct_sale' | 'commission'>('direct_sale');
  const [busy, setBusy] = useState(false);

  const [ingestForm, setIngestForm] = useState({
    source_type: 'email',
    sender_email: 'einkauf@kaufland.de',
    subject: 'Kaufland Bestellung KFL-2027-7741 — Discefa Pulpo',
    filename: 'KFL-2027-7741.pdf',
    raw_text:
      'Kaufland Warenhandel GmbH (GLN 4337185000009)\nBestellnummer: KFL-2027-7741\nFixtermin: 14.01.2027\nPosition 1: 8412345007016 Discefa Pulpo-Tentakel gegart 250g | 160 Kartons | 8,70 EUR',
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setIngestForm((f) => ({
        ...f,
        filename: file.name,
        source_type: file.name.toLowerCase().endsWith('.csv') ? 'excel_upload' : 'pdf_upload',
        subject: `Upload: ${file.name}`,
        raw_text: content || f.raw_text,
      }));
    };
    reader.readAsText(file);
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/inbox/ingest', ingestForm);
      setIngestOpen(false);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const openReview = (item: OrderInboxItem) => {
    setReviewItem(item);
    setReviewClientId(item.detected_client_id || clients[0]?.id || '');
    setReviewPo(item.detected_po_ref || '');
    setReviewDate(item.detected_delivery_date || new Date().toISOString().slice(0, 10));
    setReviewModel(item.detected_business_model || 'direct_sale');
  };

  const handleConfirm = async () => {
    if (!reviewItem) return;
    setBusy(true);
    try {
      await api.post(`/inbox/${reviewItem.id}/confirm`, {
        client_id: reviewClientId,
        po_ref: reviewPo,
        delivery_date: reviewDate,
        business_model: reviewModel,
        items: reviewItem.parsed?.items || [],
      });
      setReviewItem(null);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (id: string) => {
    await api.post(`/inbox/${id}/reject`, {});
    if (reviewItem?.id === id) setReviewItem(null);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#66635B]">
          {lang === 'de'
            ? 'Eingehende Bestellungen per E-Mail, PDF oder Excel werden automatisch geparst, auf Duplikate geprüft und dem Geschäftsmodell zugeordnet.'
            : 'Los pedidos entrantes por email, PDF o Excel se analizan automáticamente, detectan duplicados y asignan el modelo de negocio.'}
        </p>
        <button
          onClick={() => setIngestOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {lang === 'de' ? 'E-Mail / PDF / Excel einlesen' : 'Ingestar Email / PDF / Excel'}
        </button>
      </div>

      {/* Inbox Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((item) => {
          const isPending = item.status === 'pending_review';
          return (
            <div
              key={item.id}
              className="rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] p-5 shadow-[0_4px_16px_rgba(21,21,21,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.detected_business_model === 'commission'
                        ? 'bg-[#E5D6FC] text-[#4E2A8E]'
                        : 'bg-[#D4F0DC] text-[#1B5E34]'
                    }`}
                  >
                    {t(`model.${item.detected_business_model}`)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE9DC] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#4B4841]">
                    <FileText className="h-3 w-3" />
                    {item.filename || item.source_type}
                  </span>
                  {item.status === 'confirmed' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#D4F0DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B5E34]">
                      <CheckCircle2 className="h-3 w-3" />
                      {lang === 'de' ? 'Übernommen' : 'Confirmado'}
                    </span>
                  )}
                  {item.status === 'rejected' && (
                    <span className="rounded-full bg-[#ECE6D9] px-2.5 py-0.5 text-[11px] font-semibold text-[#66635B]">
                      {lang === 'de' ? 'Verworfen' : 'Descartado'}
                    </span>
                  )}
                </div>
                <span className="font-mono-data text-[11px] text-[#7A766C]">
                  PO {item.detected_po_ref}
                </span>
              </div>

              {Boolean(item.is_duplicate) && (
                <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#FCE0D3] px-3.5 py-2 text-xs font-semibold text-[#8A2C12]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {lang === 'de'
                    ? `Duplikat erkannt! PO existiert bereits in Auftrag ${item.duplicate_order_number || ''}`
                    : `¡Duplicado detectado! PO ya existe en pedido ${item.duplicate_order_number || ''}`}
                </div>
              )}

              <h3 className="mt-3 text-sm font-bold text-[#151515]">{item.subject}</h3>
              <div className="mt-1 text-xs text-[#66635B]">
                {item.detected_client_name || item.parsed?.client_name} · Fixtermin{' '}
                <span className="font-mono-data font-semibold text-[#151515]">
                  {item.detected_delivery_date}
                </span>
              </div>

              {/* Parsed line items preview */}
              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#EFE9DC] bg-white p-3 text-xs">
                {(item.parsed?.items || []).map((li, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-[#151515]">{li.product_name}</span>
                      {li.provider_name && (
                        <span className="ml-1.5 text-[11px] text-[#7A766C]">
                          ({li.provider_name})
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono-data text-[11px] font-semibold text-[#151515]">
                      {li.cases_qty} cs · {formatEurExact(li.unit_price_eur)}
                    </span>
                  </div>
                ))}
              </div>

              {isPending && (
                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    onClick={() => handleReject(item.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E6DFD0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#66635B] hover:text-[#B91C1C]"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {lang === 'de' ? 'Verwerfen' : 'Descartar'}
                  </button>
                  <button
                    onClick={() => openReview(item)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
                  >
                    <Inbox className="h-3.5 w-3.5" />
                    {lang === 'de' ? 'Prüfen & Auftrag anlegen' : 'Revisar y Crear Pedido'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Ingest Modal */}
      <Modal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        title={
          lang === 'de'
            ? 'Bestellung aus E-Mail / PDF / Excel einlesen'
            : 'Ingestar Pedido desde Email / PDF / Excel'
        }
        subtitle={
          lang === 'de'
            ? 'Erkennt automatisch GLN/Kunde, PO-Nummer, Liefertermin, Artikel (EAN/SKU), Duplikate und Geschäftsmodell.'
            : 'Detecta automáticamente GLN/Cliente, PO, Fixtermin, artículos (EAN/SKU), duplicados y modelo de negocio.'
        }
      >
        <form onSubmit={handleIngest} className="space-y-3.5 text-xs">
          <div className="flex items-center justify-between rounded-2xl border border-dashed border-[#D8D0BE] bg-white px-4 py-3">
            <span className="text-[#66635B]">
              {lang === 'de' ? 'Optional: CSV / TXT Datei laden' : 'Opcional: cargar archivo CSV / TXT'}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#ECE6D9] px-3 py-1.5 font-semibold text-[#151515] hover:bg-[#E2DAC9]">
              <Upload className="h-3.5 w-3.5" />
              {lang === 'de' ? 'Datei wählen' : 'Elegir archivo'}
              <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[#151515]">Absender / Sender</span>
              <input
                value={ingestForm.sender_email}
                onChange={(e) => setIngestForm({ ...ingestForm, sender_email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[#151515]">Dateiname / Attachment</span>
              <input
                value={ingestForm.filename}
                onChange={(e) => setIngestForm({ ...ingestForm, filename: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 font-mono-data"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-[#151515]">Betreff / Subject</span>
            <input
              value={ingestForm.subject}
              onChange={(e) => setIngestForm({ ...ingestForm, subject: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-[#151515]">
              {lang === 'de' ? 'Bestelltext / Anhang-Inhalt' : 'Contenido del pedido'}
            </span>
            <textarea
              rows={5}
              required
              value={ingestForm.raw_text}
              onChange={(e) => setIngestForm({ ...ingestForm, raw_text: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#E6DFD0] bg-white p-3 font-mono-data text-[11px]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIngestOpen(false)}
              className="rounded-full border border-[#E6DFD0] px-4 py-1.5 font-semibold text-[#66635B]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-[#151515] px-5 py-1.5 font-semibold text-white hover:bg-[#2A2A2A]"
            >
              {busy
                ? '...'
                : lang === 'de'
                  ? 'Automatisch analysieren'
                  : 'Analizar automáticamente'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Review & Confirm Modal */}
      <Modal
        open={!!reviewItem}
        onClose={() => setReviewItem(null)}
        title={
          lang === 'de'
            ? 'Manuelle Kontrolle & Auftragsanlage'
            : 'Revisión Manual y Creación de Pedido'
        }
        subtitle={reviewItem?.subject}
      >
        {reviewItem && (
          <div className="space-y-4 text-xs">
            {Boolean(reviewItem.is_duplicate) && (
              <div className="flex items-center gap-2 rounded-2xl bg-[#FCE0D3] px-4 py-2.5 font-semibold text-[#8A2C12]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {lang === 'de'
                  ? `Achtung: PO ${reviewItem.detected_po_ref} existiert bereits (${reviewItem.duplicate_order_number}).`
                  : `Atención: PO ${reviewItem.detected_po_ref} ya existe (${reviewItem.duplicate_order_number}).`}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="font-semibold text-[#151515]">
                  {lang === 'de' ? 'Handelskunde' : 'Cliente'}
                </span>
                <select
                  value={reviewClientId}
                  onChange={(e) => setReviewClientId(e.target.value)}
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
                  {lang === 'de' ? 'Geschäftsmodell' : 'Modelo de negocio'}
                </span>
                <select
                  value={reviewModel}
                  onChange={(e) =>
                    setReviewModel(e.target.value as 'direct_sale' | 'commission')
                  }
                  className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
                >
                  <option value="direct_sale">{t('model.direct_sale')}</option>
                  <option value="commission">{t('model.commission')}</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-[#151515]">PO / Bestellnummer</span>
                <input
                  value={reviewPo}
                  onChange={(e) => setReviewPo(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 font-mono-data"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-[#151515]">Fixtermin</span>
                <input
                  type="date"
                  value={reviewDate}
                  onChange={(e) => setReviewDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 font-mono-data"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-[#EFE9DC] bg-white p-3">
              <div className="mb-2 font-semibold text-[#151515]">
                {lang === 'de' ? 'Erkannte Positionen' : 'Líneas detectadas'} (
                {reviewItem.parsed?.items?.length || 0})
              </div>
              {(reviewItem.parsed?.items || []).map((li, i) => (
                <div key={i} className="flex items-center justify-between py-1">
                  <span>{li.product_name}</span>
                  <span className="font-mono-data font-semibold">
                    {li.cases_qty} cs · {formatEurExact(li.unit_price_eur)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewItem(null)}
                className="rounded-full border border-[#E6DFD0] px-4 py-1.5 font-semibold text-[#66635B]"
              >
                {t('action.cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirm}
                className="rounded-full bg-[#151515] px-5 py-1.5 font-semibold text-white hover:bg-[#2A2A2A]"
              >
                {busy
                  ? '...'
                  : lang === 'de'
                    ? 'Bestätigen & Auftrag anlegen'
                    : 'Confirmar y Crear Pedido'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
