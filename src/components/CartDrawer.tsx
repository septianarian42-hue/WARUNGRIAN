import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { ProductVisual } from './ProductVisual.tsx';
import {
  calculateCartTotals,
  DELIVERY_METHOD_LABELS,
  formatRupiah,
  PAYMENT_METHOD_LABELS,
} from '../shared/rules.ts';
import type {
  AddressDTO,
  CartItemDTO,
  DeliveryMethod,
  OrderDTO,
  PaymentMethod,
  StoreSettingsDTO,
  UserProfile,
} from '../shared/types.ts';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItemDTO[];
  settings: StoreSettingsDTO;
  user: UserProfile | null;
  addresses: AddressDTO[];
  onSignIn: () => void;
  onUpdateQty: (productId: number, quantity: number) => Promise<void> | void;
  onRemoveItem: (productId: number) => Promise<void> | void;
  onSubmitOrder: (payload: {
    deliveryMethod: DeliveryMethod;
    paymentMethod: PaymentMethod;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    notes: string;
    idempotencyKey: string;
  }) => Promise<OrderDTO>;
  onViewOrders: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  settings,
  user,
  addresses,
  onSignIn,
  onUpdateQty,
  onRemoveItem,
  onSubmitOrder,
  onViewOrders,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay_at_pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderDTO | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  useEffect(() => {
    if (open) {
      setError('');
      if (step === 'success') {
        setStep('cart');
        setCreatedOrder(null);
      }
      if (!settings.pickupEnabled && settings.deliveryEnabled) {
        setDeliveryMethod('delivery');
        setPaymentMethod('cod');
      }
    }
  }, [open, settings.deliveryEnabled, settings.pickupEnabled]);

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.name);
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
    }
  }, [user, customerName, customerPhone]);

  useEffect(() => {
    if (deliveryMethod === 'pickup' && paymentMethod === 'cod') {
      setPaymentMethod('pay_at_pickup');
    } else if (deliveryMethod === 'delivery' && paymentMethod === 'pay_at_pickup') {
      setPaymentMethod('cod');
    }
  }, [deliveryMethod, paymentMethod]);

  if (!open) return null;

  const totals = calculateCartTotals(
    items.map((i) => ({ price: i.price, quantity: i.quantity })),
    step === 'checkout' ? deliveryMethod : 'pickup',
    settings.deliveryFee,
  );

  const handleGoCheckout = () => {
    setError('');
    if (!user) {
      onSignIn();
      return;
    }
    const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
    if (defaultAddr && !deliveryAddress) {
      setDeliveryAddress(`${defaultAddr.fullAddress}${defaultAddr.notes ? ` (${defaultAddr.notes})` : ''}`);
    }
    setIdempotencyKey(`wk-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setStep('checkout');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customerName.trim()) {
      setError('Nama pemesan wajib diisi.');
      return;
    }
    if (!customerPhone.trim()) {
      setError('Nomor telepon atau WhatsApp wajib diisi.');
      return;
    }
    if (deliveryMethod === 'delivery' && !deliveryAddress.trim()) {
      setError('Alamat pengantaran wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await onSubmitOrder({
        deliveryMethod,
        paymentMethod,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        notes: notes.trim(),
        idempotencyKey,
      });
      setCreatedOrder(order);
      setStep('success');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQtyChange = async (productId: number, nextQty: number, stock: number) => {
    setError('');
    if (nextQty > stock) {
      setError(`Stok tersisa hanya ${stock}.`);
      return;
    }
    try {
      await onUpdateQty(productId, nextQty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui jumlah.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang dan checkout"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E1E7E3] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#17211C]">
              {step === 'cart'
                ? 'Keranjang Belanja'
                : step === 'checkout'
                  ? 'Konfirmasi Pesanan'
                  : 'Pesanan Berhasil'}
            </h2>
            {step === 'cart' && (
              <p className="text-xs text-[#5A6861] tabular-nums">
                {totals.itemCount} barang dipilih
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E1E7E3] text-[#4A5952] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          {step === 'success' && createdOrder ? (
            <div className="py-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6F3] text-[#184E3B]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-[#17211C]">
                Pesanan Anda telah diterima
              </h3>
              <p className="mt-1 text-sm text-[#4A5952]">
                Simpan nomor pesanan berikut untuk pengambilan atau pengecekan status.
              </p>

              <div className="mt-5 rounded-xl border border-[#E1E7E3] bg-[#F8FAF8] p-4">
                <div className="flex items-center justify-between text-xs text-[#5A6861]">
                  <span>Nomor Pesanan</span>
                  <span className="font-mono font-semibold text-[#184E3B]">
                    {createdOrder.orderCode}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-[#5A6861]">
                  <span>Metode Pengambilan</span>
                  <span className="font-medium text-[#17211C]">
                    {DELIVERY_METHOD_LABELS[createdOrder.deliveryMethod]}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-[#5A6861]">
                  <span>Pembayaran</span>
                  <span className="font-medium text-[#17211C]">
                    {PAYMENT_METHOD_LABELS[createdOrder.paymentMethod]}
                  </span>
                </div>
                <div className="mt-3 border-t border-[#E1E7E3] pt-3 space-y-1.5">
                  {createdOrder.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-xs">
                      <span className="text-[#37463F]">
                        {item.productName} ({item.quantity} × {formatRupiah(item.unitPrice)})
                      </span>
                      <span className="font-mono tabular-nums font-medium text-[#17211C]">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </div>
                  ))}
                  {createdOrder.deliveryFee > 0 && (
                    <div className="flex justify-between text-xs">
                      <span className="text-[#5A6861]">Ongkos kirim</span>
                      <span className="font-mono tabular-nums text-[#17211C]">
                        {formatRupiah(createdOrder.deliveryFee)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#E1E7E3] pt-3">
                  <span className="text-sm font-semibold text-[#17211C]">Total</span>
                  <span className="font-mono text-base font-bold tabular-nums text-[#184E3B]">
                    {formatRupiah(createdOrder.totalAmount)}
                  </span>
                </div>
              </div>

              {createdOrder.paymentMethod === 'bank_transfer' && (
                <div className="mt-4 rounded-lg border border-[#D7EAE2] bg-[#EFF6F3] p-3 text-xs text-[#184E3B]">
                  <p className="font-semibold">Instruksi Transfer Manual</p>
                  <p className="mt-1">{settings.bankInfo}</p>
                </div>
              )}

              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-[#184E3B] text-sm font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
                >
                  Lihat Status Pesanan
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-10 w-full items-center justify-center rounded-lg border border-[#D4DCD7] text-sm font-medium text-[#37463F] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Lanjut Belanja
                </button>
              </div>
            </div>
          ) : step === 'cart' ? (
            items.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6F3] text-[#184E3B]">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-[#17211C]">
                  Keranjang masih kosong
                </h3>
                <p className="mt-1 max-w-[240px] text-xs text-[#5A6861]">
                  Pilih kebutuhan sembako harian Anda dari katalog untuk mulai memesan.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E9EEEB]">
                {items.map((item) => (
                  <li key={item.productId} className="flex gap-3 py-4 first:pt-1">
                    <ProductVisual
                      imageUrl={item.imageUrl}
                      name={item.productName}
                      categoryName={item.categoryName}
                      compact
                      className="h-16 w-16 shrink-0 rounded-lg border border-[#E6ECE8]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-[#17211C]">
                            {item.productName}
                          </h3>
                          <p className="text-xs text-[#5A6861]">
                            {formatRupiah(item.price)} <span aria-hidden="true">·</span> {item.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId)}
                          aria-label={`Hapus ${item.productName}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#6B7A73] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center rounded-md border border-[#D4DCD7]">
                          <button
                            type="button"
                            onClick={() =>
                              handleQtyChange(item.productId, item.quantity - 1, item.stock)
                            }
                            aria-label={`Kurangi jumlah ${item.productName}`}
                            className="inline-flex h-8 w-8 items-center justify-center text-[#184E3B] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs tabular-nums font-medium text-[#17211C]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleQtyChange(item.productId, item.quantity + 1, item.stock)
                            }
                            aria-label={`Tambah jumlah ${item.productName}`}
                            className="inline-flex h-8 w-8 items-center justify-center text-[#184E3B] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#17211C]">
                          {formatRupiah(item.subtotal)}
                        </span>
                      </div>
                      {item.quantity > item.stock && (
                        <p className="mt-1.5 text-xs font-medium text-red-700">
                          Stok tidak mencukupi (tersisa {item.stock}).
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#17211C]">
                  Metode Pengambilan
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {settings.pickupEnabled && (
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('pickup')}
                      className={`flex h-11 items-center justify-center rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        deliveryMethod === 'pickup'
                          ? 'border-[#184E3B] bg-[#EFF6F3] text-[#184E3B]'
                          : 'border-[#D4DCD7] bg-white text-[#4A5952] hover:bg-[#F6F8F6]'
                      }`}
                    >
                      Ambil di Warung
                    </button>
                  )}
                  {settings.deliveryEnabled && (
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('delivery')}
                      className={`flex h-11 items-center justify-center rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        deliveryMethod === 'delivery'
                          ? 'border-[#184E3B] bg-[#EFF6F3] text-[#184E3B]'
                          : 'border-[#D4DCD7] bg-white text-[#4A5952] hover:bg-[#F6F8F6]'
                      }`}
                    >
                      Antar ({formatRupiah(settings.deliveryFee)})
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="checkout-payment" className="block text-xs font-semibold text-[#17211C]">
                  Metode Pembayaran
                </label>
                <select
                  id="checkout-payment"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 text-sm text-[#17211C]"
                >
                  {deliveryMethod === 'pickup' && (
                    <option value="pay_at_pickup">Bayar saat Ambil di Warung</option>
                  )}
                  {deliveryMethod === 'delivery' && (
                    <option value="cod">COD / Bayar saat Diterima</option>
                  )}
                  <option value="bank_transfer">Transfer Bank Manual</option>
                </select>
                {paymentMethod === 'bank_transfer' && (
                  <p className="mt-1.5 text-xs text-[#5A6861]">{settings.bankInfo}</p>
                )}
              </div>

              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#17211C]">
                  Nama Pemesan
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm text-[#17211C]"
                />
              </div>

              <div>
                <label htmlFor="checkout-phone" className="block text-xs font-semibold text-[#17211C]">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm text-[#17211C]"
                />
              </div>

              {deliveryMethod === 'delivery' && (
                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#17211C]">
                    Alamat Pengantaran
                  </label>
                  {addresses.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {addresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() =>
                            setDeliveryAddress(
                              `${addr.fullAddress}${addr.notes ? ` (${addr.notes})` : ''}`,
                            )
                          }
                          className="rounded-md border border-[#D4DCD7] bg-[#F6F8F6] px-2.5 py-1 text-xs font-medium text-[#184E3B] hover:bg-[#EFF6F3] cursor-pointer"
                        >
                          Pakai: {addr.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <textarea
                    id="checkout-address"
                    required
                    rows={3}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Tuliskan jalan, nomor rumah, RT/RW, dan patokan"
                    className="mt-1.5 w-full rounded-lg border border-[#D4DCD7] p-3 text-sm text-[#17211C]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="checkout-notes" className="block text-xs font-semibold text-[#17211C]">
                  Catatan untuk Penjaga Warung (Opsional)
                </label>
                <input
                  id="checkout-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Diambil jam 16.00"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm text-[#17211C]"
                />
              </div>

              <div className="border-t border-[#E6ECE8] pt-3">
                <p className="text-xs font-semibold text-[#17211C]">Ringkasan Barang</p>
                <ul className="mt-2 space-y-1.5">
                  {items.map((item) => (
                    <li key={item.productId} className="flex justify-between text-xs text-[#4A5952]">
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span className="font-mono tabular-nums text-[#17211C]">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        {step !== 'success' && items.length > 0 && (
          <div className="border-t border-[#E1E7E3] bg-[#F8FAF8] px-5 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-xs text-[#5A6861]">
                <span>Subtotal barang</span>
                <span className="font-mono tabular-nums text-[#17211C]">
                  {formatRupiah(totals.subtotal)}
                </span>
              </div>
              {step === 'checkout' && totals.deliveryFee > 0 && (
                <div className="flex justify-between text-xs text-[#5A6861]">
                  <span>Ongkos kirim</span>
                  <span className="font-mono tabular-nums text-[#17211C]">
                    {formatRupiah(totals.deliveryFee)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-base font-bold text-[#17211C]">
                <span>Total Bayar</span>
                <span className="font-mono tabular-nums text-[#184E3B]">
                  {formatRupiah(totals.totalAmount)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={handleGoCheckout}
                className="mt-4 flex h-11 w-full items-center justify-center rounded-lg bg-[#184E3B] text-sm font-semibold text-white transition-colors hover:bg-[#133E2F] cursor-pointer"
              >
                {user ? 'Lanjut ke Checkout' : 'Masuk & Lanjut Checkout'}
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="flex h-11 items-center justify-center rounded-lg border border-[#D4DCD7] bg-white px-4 text-sm font-medium text-[#37463F] hover:bg-[#F4F7F5] cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex h-11 flex-1 items-center justify-center rounded-lg bg-[#184E3B] text-sm font-semibold text-white transition-colors hover:bg-[#133E2F] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Buat Pesanan'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
