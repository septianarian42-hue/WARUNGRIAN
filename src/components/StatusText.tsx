import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  INVENTORY_CHANGE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../shared/rules.ts';
import type { InventoryChangeType, OrderStatus, PaymentStatus } from '../shared/types.ts';

export function OrderStatusText({ status }: { status: OrderStatus }) {
  const label = ORDER_STATUS_LABELS[status] ?? status;
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#184E3B] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'processing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-800 whitespace-nowrap">
          <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'ready_for_pickup':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#184E3B] whitespace-nowrap">
          <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'on_delivery':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800 whitespace-nowrap">
          <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    default:
      return <span className="text-xs font-medium text-[#4A5952]">{label}</span>;
  }
}

export function PaymentStatusText({ status }: { status: PaymentStatus }) {
  const label = PAYMENT_STATUS_LABELS[status] ?? status;
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (status === 'refunded') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
        <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export function InventoryTypeText({ type }: { type: InventoryChangeType }) {
  return (
    <span className="text-xs font-medium text-[#37463F] whitespace-nowrap">
      {INVENTORY_CHANGE_LABELS[type] ?? type}
    </span>
  );
}
