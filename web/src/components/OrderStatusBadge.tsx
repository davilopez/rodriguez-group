import { Check, Clock, FileCheck2, PackageCheck, ReceiptText, Truck, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

const STATUS_ICON: Record<string, typeof Check> = {
  draft: ReceiptText, confirmed: Check, picking: Clock, in_transit: Truck,
  delivered: PackageCheck, invoiced: FileCheck2, cancelled: X,
};

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700',
  confirmed: 'bg-blue-50 text-blue-800',
  picking: 'bg-amber-50 text-amber-800',
  in_transit: 'bg-indigo-50 text-indigo-800',
  delivered: 'bg-emerald-50 text-emerald-800',
  invoiced: 'bg-emerald-100 text-emerald-900',
  cancelled: 'bg-red-50 text-red-700',
};

export function OrderStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const Icon = STATUS_ICON[status] || Clock;
  const label = STATUS_BADGE[status] ? t(`status.${status}`) : status;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium ${STATUS_BADGE[status] || 'bg-stone-100 text-stone-700'}`}>
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      {label}
    </span>
  );
}
