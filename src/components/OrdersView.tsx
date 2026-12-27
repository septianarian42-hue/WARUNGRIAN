import { useState } from 'react';
import { RefreshCw, ShoppingBag } from 'lucide-react';
import { OrderStatusText, PaymentStatusText } from './StatusText.tsx';
import {
  DELIVERY_METHOD_LABELS,
  formatRupiah,
  formatShortDate,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../shared/rules.ts';
import type { OrderDTO, OrderStatus, UserProfile } from '../shared/types.ts';

interface OrdersViewProps {
  user: UserProfile | null;
  orders: OrderDTO[];
  loading: boolean;
  onSignIn: () => void;
  onRefresh: () => void;
  onCancelOrder: (orderId: number, reason: string) => Promise<void>;
  onGoCatalog: () => void;
}

function getProgressSteps(deliveryMethod: 'pickup' | 'delivery'): OrderStatus[] {
  return [
    'pending',
    'confirmed',
    'processing',
    deliveryMethod === 'pickup' ? 'ready_for_pickup' : 'on_delivery',
    'completed',
  ];
}

export function OrdersView({
  user,
  orders,
  loading,
  onSignIn,
  onRefresh,
  onCancelOrder,
  onGoCatalog,
}: OrdersViewProps) {
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6F3] text-[#184E3B]">
          <ShoppingBag className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#17211C]">
          Riwayat & Status Pesanan
        </h1>
        <p className="mt-2 text-sm text-[#4A5952]">
          Masuk dengan akun Google Anda untuk melihat status pesanan yang sedang disiapkan dan riwayat transaksi sebelumnya.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-[#184E3B] px-6 text-sm font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
        >
          Masuk dengan Google
        </button>
      </section>
    );
  }

  const handleConfirmCancel = async (orderId: number) => {
    setError('');
    setBusyId(orderId);
    try {
      await onCancelOrder(orderId, cancelReason.trim() || 'Dibatalkan oleh pelanggan');
      setCancellingId(null);
      setCancelReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E1E7E3] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17211C]">
            Pesanan Saya
          </h1>
          <p className="mt-1 text-sm text-[#5A6861]">
            Pantau perkembangan pesanan dan riwayat belanja Anda di WarungKu.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#D4DCD7] bg-white px-3.5 text-xs font-medium text-[#184E3B] hover:bg-[#EFF6F3] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-[#E1E7E3] bg-white" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#E1E7E3] bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-[#17211C]">Belum ada pesanan</h2>
          <p className="mt-1 text-sm text-[#5A6861]">
            Barang yang Anda checkout akan muncul di sini beserta status penyiapannya.
          </p>
          <button
            type="button"
            onClick={onGoCatalog}
            className="mt-5 inline-flex h-10 items-center rounded-lg bg-[#184E3B] px-5 text-sm font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
          >
            Mulai Belanja
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => {
            const steps = getProgressSteps(order.deliveryMethod);
            const activeIndex = steps.indexOf(order.status);
            return (
              <article
                key={order.id}
                className="rounded-xl border border-[#E1E7E3] bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EDF1EE] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A6861]">
                      <span className="font-mono text-sm font-semibold text-[#17211C]">
                        {order.orderCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DELIVERY_METHOD_LABELS[order.deliveryMethod]}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <OrderStatusText status={order.status} />
                      <span className="text-[#CBD4CE]" aria-hidden="true">|</span>
                      <PaymentStatusText status={order.paymentStatus} />
                      <span className="text-xs text-[#5A6861]">
                        ({PAYMENT_METHOD_LABELS[order.paymentMethod]})
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#5A6861]">Total Pesanan</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-[#184E3B]">
                      {formatRupiah(order.totalAmount)}
                    </p>
                  </div>
                </div>

                {/* Progress stepper for active/completed orders */}
                {order.status !== 'cancelled' ? (
                  <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Tahapan pesanan">
                    {steps.map((st, idx) => {
                      const reached = idx <= activeIndex;
                      const current = idx === activeIndex;
                      return (
                        <li
                          key={st}
                          className={`border-t-2 pt-2 text-[11px] ${
                            reached
                              ? 'border-[#184E3B] text-[#143D2F] font-semibold'
                              : 'border-[#E1E7E3] text-[#7A8780]'
                          }`}
                          aria-current={current ? 'step' : undefined}
                        >
                          {ORDER_STATUS_LABELS[st]}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 text-xs text-red-700">
                    Alasan pembatalan: {order.cancelReason || 'Pesanan dibatalkan.'}
                  </p>
                )}

                {/* Item table */}
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#EDF1EE] text-left text-xs font-medium text-[#5A6861]">
                        <th className="py-2 pr-4">Barang</th>
                        <th className="py-2 px-2 text-right">Jumlah</th>
                        <th className="py-2 pl-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F5F3]">
                      {order.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2 pr-4 text-[#17211C]">
                            {item.productName}{' '}
                            <span className="text-xs text-[#5A6861]">({item.unit})</span>
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-xs tabular-nums text-[#4A5952] whitespace-nowrap">
                            {item.quantity} × {formatRupiah(item.unitPrice)}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono text-xs font-medium tabular-nums text-[#17211C] whitespace-nowrap">
                            {formatRupiah(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                      {order.deliveryFee > 0 && (
                        <tr>
                          <td className="py-2 pr-4 text-xs text-[#5A6861]" colSpan={2}>
                            Ongkos kirim
                          </td>
                          <td className="py-2 pl-2 text-right font-mono text-xs tabular-nums text-[#17211C]">
                            {formatRupiah(order.deliveryFee)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {(order.deliveryAddress || order.notes) && (
                  <div className="mt-3 border-t border-[#EDF1EE] pt-3 text-xs text-[#4A5952] space-y-1">
                    {order.deliveryAddress && (
                      <p>
                        <span className="font-semibold text-[#17211C]">Alamat antar:</span>{' '}
                        {order.deliveryAddress}
                      </p>
                    )}
                    {order.notes && (
                      <p>
                        <span className="font-semibold text-[#17211C]">Catatan:</span>{' '}
                        {order.notes}
                      </p>
                    )}
                  </div>
                )}

                {order.status === 'pending' && (
                  <div className="mt-4 border-t border-[#EDF1EE] pt-4">
                    {cancellingId === order.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Alasan pembatalan (opsional)"
                          aria-label="Alasan pembatalan pesanan"
                          className="h-9 flex-1 min-w-[200px] rounded-lg border border-[#D4DCD7] px-3 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleConfirmCancel(order.id)}
                          className="h-9 rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === order.id ? 'Membatalkan...' : 'Ya, Batalkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingId(null);
                            setCancelReason('');
                          }}
                          className="h-9 rounded-lg border border-[#D4DCD7] px-3.5 text-xs font-medium text-[#4A5952] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCancellingId(order.id)}
                        className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                      >
                        Batalkan pesanan ini
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
