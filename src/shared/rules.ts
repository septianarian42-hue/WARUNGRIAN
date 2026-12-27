import type {
  DeliveryMethod,
  InventoryChangeType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from './types.ts';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Menunggu Konfirmasi',
  confirmed: 'Diterima Warung',
  processing: 'Sedang Disiapkan',
  ready_for_pickup: 'Siap Diambil',
  on_delivery: 'Sedang Diantar',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Belum Bayar',
  paid: 'Lunas',
  failed: 'Gagal',
  refunded: 'Dikembalikan',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pay_at_pickup: 'Bayar saat Ambil',
  cod: 'Bayar di Tempat (COD)',
  bank_transfer: 'Transfer Bank Manual',
};

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethod, string> = {
  pickup: 'Ambil di Warung',
  delivery: 'Antar ke Alamat',
};

export const INVENTORY_CHANGE_LABELS: Record<InventoryChangeType, string> = {
  initial: 'Stok Awal',
  order_deduct: 'Pesanan Masuk',
  order_cancel_restore: 'Batal Pesanan',
  restock: 'Barang Masuk',
  adjustment: 'Penyesuaian',
};

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['ready_for_pickup', 'on_delivery', 'cancelled'],
  ready_for_pickup: ['completed', 'cancelled'],
  on_delivery: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function getAllowedNextStatuses(
  current: OrderStatus,
  deliveryMethod: DeliveryMethod,
): OrderStatus[] {
  const candidates = VALID_TRANSITIONS[current] ?? [];
  return candidates.filter((next) => {
    if (next === 'ready_for_pickup' && deliveryMethod !== 'pickup') return false;
    if (next === 'on_delivery' && deliveryMethod !== 'delivery') return false;
    return true;
  });
}

export function canTransitionOrderStatus(
  current: OrderStatus,
  next: OrderStatus,
  deliveryMethod: DeliveryMethod,
): boolean {
  if (current === next) return false;
  return getAllowedNextStatuses(current, deliveryMethod).includes(next);
}

export function shouldRestoreStockOnTransition(
  current: OrderStatus,
  next: OrderStatus,
): boolean {
  return current !== 'cancelled' && current !== 'completed' && next === 'cancelled';
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatOrderCode(id: number): string {
  return `ORD-${String(Math.max(1, id)).padStart(4, '0')}`;
}

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function calculateCartTotals(
  items: Array<{ price: number; quantity: number }>,
  deliveryMethod: DeliveryMethod,
  configuredDeliveryFee: number,
): { subtotal: number; deliveryFee: number; totalAmount: number; itemCount: number } {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Math.floor(item.quantity));
    const price = Math.max(0, Math.round(item.price));
    return sum + price * qty;
  }, 0);
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const deliveryFee =
    deliveryMethod === 'delivery' && items.length > 0
      ? Math.max(0, Math.round(configuredDeliveryFee))
      : 0;
  return {
    subtotal,
    deliveryFee,
    totalAmount: subtotal + deliveryFee,
    itemCount,
  };
}

export function getStockLevel(
  stock: number,
  lowStockThreshold: number,
): 'out_of_stock' | 'low_stock' | 'in_stock' {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

export function getStockLabel(stock: number, lowStockThreshold: number, unit: string): string {
  if (stock <= 0) return 'Stok habis';
  if (stock <= lowStockThreshold) return `Sisa ${stock} ${unit} (stok tipis)`;
  return `Tersedia ${stock} ${unit}`;
}

export function isValidPaymentMethodForDelivery(
  paymentMethod: PaymentMethod,
  deliveryMethod: DeliveryMethod,
): boolean {
  if (paymentMethod === 'pay_at_pickup') return deliveryMethod === 'pickup';
  if (paymentMethod === 'cod') return deliveryMethod === 'delivery';
  return paymentMethod === 'bank_transfer';
}

export function validateOrderQuantity(
  requested: number,
  availableStock: number,
): { ok: true; quantity: number } | { ok: false; error: string } {
  if (!Number.isInteger(requested) || requested <= 0) {
    return { ok: false, error: 'Jumlah barang harus berupa bilangan bulat minimal 1.' };
  }
  if (availableStock <= 0) {
    return { ok: false, error: 'Stok barang ini sedang habis.' };
  }
  if (requested > availableStock) {
    return {
      ok: false,
      error: `Jumlah melebihi stok tersedia (sisa ${availableStock}).`,
    };
  }
  return { ok: true, quantity: requested };
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
