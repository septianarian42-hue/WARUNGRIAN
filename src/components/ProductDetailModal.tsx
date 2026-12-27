import { useEffect, useState } from 'react';
import { Minus, Plus, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ProductVisual } from './ProductVisual.tsx';
import { formatRupiah, getStockLabel, getStockLevel, validateOrderQuantity } from '../shared/rules.ts';
import type { ProductDTO } from '../shared/types.ts';

interface ProductDetailModalProps {
  product: ProductDTO | null;
  currentInCart: number;
  onClose: () => void;
  onAddToCart: (product: ProductDTO, quantity: number) => Promise<void> | void;
}

export function ProductDetailModal({
  product,
  currentInCart,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [qty, setQty] = useState(1);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setQty(1);
    setError('');
  }, [product?.id]);

  if (!product) return null;

  const remaining = Math.max(0, product.stock - currentInCart);
  const stockLevel = getStockLevel(product.stock, product.lowStockThreshold);

  const handleConfirm = async () => {
    const check = validateOrderQuantity(qty, remaining);
    if (!check.ok) {
      setError(
        currentInCart >= product.stock && product.stock > 0
          ? `Semua stok (${product.stock} ${product.unit}) sudah ada di keranjang Anda.`
          : check.error,
      );
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onAddToCart(product, check.quantity);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan produk.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="relative grid w-full max-w-2xl overflow-hidden rounded-xl border border-[#E1E7E3] bg-white shadow-xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail produk"
          className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 text-[#17211C] border border-[#E1E7E3] hover:bg-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <ProductVisual
          imageUrl={product.imageUrl}
          name={product.name}
          categoryName={product.categoryName}
          categorySlug={product.categorySlug}
          unit={product.unit}
          className="aspect-[4/3] md:aspect-auto md:h-full min-h-[240px]"
        />

        <div className="flex flex-col justify-between p-6">
          <div>
            <p className="text-xs font-medium text-[#5A6861]">
              {product.categoryName} <span aria-hidden="true">·</span> Satuan {product.unit}
            </p>
            <h2
              id="product-modal-title"
              className="mt-2 text-xl font-semibold tracking-tight text-[#17211C]"
            >
              {product.name}
            </h2>
            <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-[#184E3B]">
              {formatRupiah(product.price)}
            </p>

            <div className="mt-3 flex items-center gap-1.5 text-xs font-medium">
              {stockLevel === 'out_of_stock' ? (
                <span className="inline-flex items-center gap-1.5 text-red-700">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {getStockLabel(product.stock, product.lowStockThreshold, product.unit)}
                </span>
              ) : stockLevel === 'low_stock' ? (
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {getStockLabel(product.stock, product.lowStockThreshold, product.unit)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {getStockLabel(product.stock, product.lowStockThreshold, product.unit)}
                </span>
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#4A5952]">
              {product.description || 'Produk sembako segar dan berkualitas untuk kebutuhan harian.'}
            </p>
          </div>

          <div className="mt-6 border-t border-[#E6ECE8] pt-5">
            {currentInCart > 0 && (
              <p className="mb-3 text-xs text-[#5A6861]">
                Sudah di keranjang: <span className="font-mono tabular-nums font-semibold text-[#17211C]">{currentInCart}</span> {product.unit}
              </p>
            )}

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center rounded-lg border border-[#D4DCD7]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setQty((v) => Math.max(1, v - 1));
                  }}
                  disabled={qty <= 1 || remaining <= 0}
                  aria-label="Kurangi jumlah"
                  className="inline-flex h-10 w-10 items-center justify-center text-[#184E3B] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, remaining)}
                  value={qty}
                  aria-label="Jumlah pembelian"
                  onChange={(e) => {
                    setError('');
                    const parsed = parseInt(e.target.value, 10);
                    setQty(Number.isNaN(parsed) ? 1 : Math.max(1, parsed));
                  }}
                  className="h-10 w-14 border-x border-[#D4DCD7] text-center font-mono text-sm tabular-nums text-[#17211C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    if (qty >= remaining) {
                      setError(`Maksimal ${remaining} ${product.unit} lagi sesuai stok.`);
                      return;
                    }
                    setQty((v) => v + 1);
                  }}
                  disabled={remaining <= 0}
                  aria-label="Tambah jumlah"
                  className="inline-flex h-10 w-10 items-center justify-center text-[#184E3B] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="text-right">
                <p className="text-xs text-[#5A6861]">Subtotal</p>
                <p className="font-mono text-sm font-semibold tabular-nums text-[#17211C]">
                  {formatRupiah(product.price * qty)}
                </p>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-xs font-medium text-red-700" role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={remaining <= 0 || submitting}
              onClick={handleConfirm}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-lg bg-[#184E3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#133E2F] disabled:cursor-not-allowed disabled:bg-[#C7D0CA] disabled:text-[#5B6861] cursor-pointer"
            >
              {product.stock <= 0
                ? 'Stok Habis'
                : remaining <= 0
                  ? 'Maksimal Stok di Keranjang'
                  : submitting
                    ? 'Menambahkan...'
                    : 'Tambah ke Keranjang'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
