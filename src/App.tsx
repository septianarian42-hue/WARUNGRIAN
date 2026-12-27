import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowRight,
  Clock,
  MapPin,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  addCartItem,
  cancelMyOrder,
  createAddress,
  deleteAddress,
  fetchAddresses,
  fetchCart,
  fetchCategories,
  fetchMe,
  fetchMyOrders,
  fetchProducts,
  fetchStoreSettings,
  placeOrder,
  removeCartItem,
  syncCart,
  updateCartItemQty,
  updateProfile,
} from './lib/api.ts';
import { formatRupiah, getStockLabel, getStockLevel } from './shared/rules.ts';
import type {
  AddressDTO,
  CartItemDTO,
  CategoryDTO,
  DeliveryMethod,
  OrderDTO,
  PaymentMethod,
  ProductDTO,
  StoreSettingsDTO,
  UserProfile,
} from './shared/types.ts';
import { Header, type AppView } from './components/Header.tsx';
import { ProductVisual } from './components/ProductVisual.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

const DEFAULT_SETTINGS: StoreSettingsDTO = {
  storeName: 'WarungKu',
  tagline: 'Pilih bahan pokok dari rumah, pantau stok terbaru, lalu ambil saat pesanan siap.',
  phone: '0812-3456-7890',
  address: 'Jl. Melati No. 12, RT 03/RW 04, Kelurahan Sukamaju',
  openingHours: 'Setiap hari, 06.30 - 21.00 WIB',
  pickupEnabled: true,
  deliveryEnabled: true,
  deliveryFee: 5000,
  bankInfo: 'BCA 1234567890 a.n. WarungKu Sembako',
};

const HERO_IMAGE = '/src/assets/images/hero_warung_sembako_1798371300448.jpg';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [settings, setSettings] = useState<StoreSettingsDTO>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<ProductDTO | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItemDTO[]>([]);
  const cartItemsRef = useRef<CartItemDTO[]>([]);
  cartItemsRef.current = cartItems;

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [addresses, setAddresses] = useState<AddressDTO[]>([]);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const [settingsData, catsData, prodsData] = await Promise.all([
        fetchStoreSettings(),
        fetchCategories(),
        fetchProducts(),
      ]);
      setSettings(settingsData);
      setCategories(catsData);
      setProducts(prodsData);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Gagal memuat katalog produk. Silakan muat ulang.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserWorkspace = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const [ordList, addrList] = await Promise.all([fetchMyOrders(), fetchAddresses()]);
      setOrders(ordList);
      setAddresses(addrList);
    } catch (err) {
      console.error('Failed loading user data:', err);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setOrders([]);
        setAddresses([]);
        setAuthLoading(false);
        return;
      }
      try {
        const profile = await fetchMe();
        setUser(profile);
        // Merge any guest cart items into the persisted PostgreSQL cart
        const guestItems = cartItemsRef.current;
        if (guestItems.length > 0) {
          const synced = await syncCart(
            guestItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          );
          setCartItems(synced);
        } else {
          const serverCart = await fetchCart();
          setCartItems(serverCart);
        }
        await loadUserWorkspace();
      } catch (err) {
        console.error('Auth sync error:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [loadUserWorkspace]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Berhasil masuk ke akun WarungKu.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Gagal masuk dengan Google. Silakan coba lagi.', 'err');
      }
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setCartItems([]);
    setView('home');
    showToast('Anda telah keluar.');
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'semua' && p.categorySlug !== selectedCategory) return false;
      if (onlyAvailable && p.stock <= 0) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.categoryName} ${p.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategory, searchQuery, onlyAvailable]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const getQtyInCart = (productId: number) =>
    cartItems.find((i) => i.productId === productId)?.quantity ?? 0;

  const handleAddToCart = async (product: ProductDTO, quantity = 1) => {
    const existingQty = getQtyInCart(product.id);
    if (product.stock <= 0) {
      showToast(`Stok ${product.name} sedang habis.`, 'err');
      return;
    }
    if (existingQty + quantity > product.stock) {
      showToast(`Stok ${product.name} tersisa ${product.stock} ${product.unit}.`, 'err');
      return;
    }

    if (user) {
      const next = await addCartItem(product.id, quantity);
      setCartItems(next);
    } else {
      setCartItems((prev) => {
        const found = prev.find((i) => i.productId === product.id);
        if (found) {
          const nextQty = found.quantity + quantity;
          return prev.map((i) =>
            i.productId === product.id
              ? { ...i, quantity: nextQty, subtotal: nextQty * i.price }
              : i,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            productName: product.name,
            categoryName: product.categoryName,
            unit: product.unit,
            price: product.price,
            stock: product.stock,
            imageUrl: product.imageUrl,
            quantity,
            subtotal: product.price * quantity,
            isActive: product.isActive,
          },
        ];
      });
    }
    showToast(`${product.name} ditambahkan ke keranjang.`);
  };

  const handleUpdateCartQty = async (productId: number, quantity: number) => {
    if (quantity <= 0) {
      await handleRemoveCartItem(productId);
      return;
    }
    if (user) {
      const next = await updateCartItemQty(productId, quantity);
      setCartItems(next);
    } else {
      setCartItems((prev) =>
        prev.map((i) =>
          i.productId === productId ? { ...i, quantity, subtotal: quantity * i.price } : i,
        ),
      );
    }
  };

  const handleRemoveCartItem = async (productId: number) => {
    if (user) {
      const next = await removeCartItem(productId);
      setCartItems(next);
    } else {
      setCartItems((prev) => prev.filter((i) => i.productId !== productId));
    }
  };

  const handleSubmitOrder = async (payload: {
    deliveryMethod: DeliveryMethod;
    paymentMethod: PaymentMethod;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    notes: string;
    idempotencyKey: string;
  }) => {
    const order = await placeOrder({
      items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      ...payload,
    });
    setCartItems([]);
    await Promise.all([loadCatalog(), loadUserWorkspace()]);
    return order;
  };

  const handleCancelOrder = async (orderId: number, reason: string) => {
    await cancelMyOrder(orderId, reason);
    await Promise.all([loadCatalog(), loadUserWorkspace()]);
    showToast('Pesanan berhasil dibatalkan dan stok telah dikembalikan.');
  };

  const handleSaveProfile = async (payload: { name: string; phone: string }) => {
    const updated = await updateProfile(payload);
    setUser(updated);
  };

  const handleCreateAddress = async (payload: Omit<AddressDTO, 'id'>) => {
    await createAddress(payload);
    const list = await fetchAddresses();
    setAddresses(list);
  };

  const handleDeleteAddress = async (id: number) => {
    await deleteAddress(id);
    const list = await fetchAddresses();
    setAddresses(list);
  };

  const goToCatalog = (categorySlug?: string) => {
    if (categorySlug) setSelectedCategory(categorySlug);
    setView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderProductGrid = (items: ProductDTO[]) => {
    if (catalogLoading) {
      return (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-[#E1E7E3] bg-white"
            >
              <div className="aspect-[4/3] animate-pulse bg-[#EBF0EC]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-16 animate-pulse rounded bg-[#EBF0EC]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#EBF0EC]" />
                <div className="h-5 w-1/2 animate-pulse rounded bg-[#EBF0EC]" />
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <div className="rounded-xl border border-[#E1E7E3] bg-white px-6 py-16 text-center">
          <p className="text-base font-semibold text-[#17211C]">Produk tidak ditemukan</p>
          <p className="mt-1 text-sm text-[#5A6861]">
            Coba ubah kata kunci pencarian atau pilih kategori lain.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('semua');
              setSearchQuery('');
              setOnlyAvailable(false);
            }}
            className="mt-4 inline-flex h-9 items-center rounded-lg border border-[#184E3B] px-4 text-xs font-semibold text-[#184E3B] hover:bg-[#EFF6F3] cursor-pointer"
          >
            Tampilkan Semua Produk
          </button>
        </div>
      );
    }

    return (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((product) => {
          const level = getStockLevel(product.stock, product.lowStockThreshold);
          const inCart = getQtyInCart(product.id);
          return (
            <article
              key={product.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#E1E7E3] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm"
            >
              <button
                type="button"
                onClick={() => setSelectedProduct(product)}
                aria-label={`Lihat detail ${product.name}`}
                className="block w-full text-left cursor-pointer"
              >
                <ProductVisual
                  imageUrl={product.imageUrl}
                  name={product.name}
                  categoryName={product.categoryName}
                  categorySlug={product.categorySlug}
                  unit={product.unit}
                  className="aspect-[4/3] w-full"
                />
              </button>

              <div className="flex flex-1 flex-col p-4">
                <p className="text-xs text-[#5A6861]">
                  {product.categoryName} <span aria-hidden="true">·</span> {product.unit}
                </p>

                <button
                  type="button"
                  onClick={() => setSelectedProduct(product)}
                  className="mt-1 text-left text-[15px] font-semibold leading-snug text-[#17211C] hover:text-[#184E3B] cursor-pointer"
                >
                  {product.name}
                </button>

                <p
                  className={`mt-1.5 text-xs ${
                    level === 'out_of_stock'
                      ? 'font-medium text-red-700'
                      : level === 'low_stock'
                        ? 'font-medium text-amber-800'
                        : 'text-[#5A6861]'
                  }`}
                >
                  {getStockLabel(product.stock, product.lowStockThreshold, product.unit)}
                </p>

                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="font-mono text-[15px] font-bold tabular-nums text-[#184E3B] whitespace-nowrap">
                    {formatRupiah(product.price)}
                  </span>

                  <button
                    type="button"
                    disabled={product.stock <= 0 || inCart >= product.stock}
                    onClick={() => handleAddToCart(product, 1)}
                    aria-label={`Tambah ${product.name} ke keranjang`}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#EFF6F3] px-3 text-xs font-semibold text-[#184E3B] transition-colors hover:bg-[#184E3B] hover:text-white disabled:cursor-not-allowed disabled:bg-[#EFF2F0] disabled:text-[#7A8780] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{product.stock <= 0 ? 'Habis' : inCart > 0 ? `Tambah (${inCart})` : 'Beli'}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F6]">
      <Header
        storeName={settings.storeName}
        activeView={view}
        onNavigate={(next) => {
          setView(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-lg border px-4 py-3 text-sm font-medium shadow-md ${
            toast.type === 'err'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-[#B2D6C7] bg-[#184E3B] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      <main className="flex-1">
        {catalogError && (
          <div
            role="alert"
            className="mx-auto mt-4 max-w-[1280px] px-4 sm:px-6 lg:px-8"
          >
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-4">
              <span>{catalogError}</span>
              <button
                type="button"
                onClick={loadCatalog}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        )}

        {/* HOME VIEW */}
        {view === 'home' && (
          <>
            <section className="mx-auto max-w-[1280px] px-4 pt-8 pb-10 sm:px-6 lg:px-8 lg:pt-12">
              <div className="grid items-stretch gap-8 overflow-hidden rounded-2xl border border-[#E1E7E3] bg-white lg:grid-cols-12">
                <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6 lg:p-12">
                  <p className="text-xs font-medium text-[#5A6861]">
                    Buka 06.30–21.00 WIB <span aria-hidden="true">·</span> Ambil & antar
                  </p>
                  <h1 className="mt-4 text-balance text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.12] tracking-tight text-[#143D2F]">
                    Belanja sembako harian tanpa antre di warung.
                  </h1>
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#4A5952]">
                    {settings.tagline}
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => goToCatalog('semua')}
                      className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#184E3B] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#133E2F] whitespace-nowrap cursor-pointer"
                    >
                      <span>Lihat Katalog Sembako</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {!user && !authLoading && (
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="inline-flex h-11 items-center rounded-lg border border-[#D4DCD7] bg-white px-5 text-sm font-semibold text-[#184E3B] transition-colors hover:bg-[#EFF6F3] whitespace-nowrap cursor-pointer"
                      >
                        Masuk Akun
                      </button>
                    )}
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setView('admin')}
                        className="inline-flex h-11 items-center rounded-lg border border-[#D4DCD7] bg-white px-5 text-sm font-semibold text-[#184E3B] transition-colors hover:bg-[#EFF6F3] whitespace-nowrap cursor-pointer"
                      >
                        Buka Panel Admin
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative min-h-[260px] lg:col-span-6 lg:min-h-full">
                  <img
                    src={HERO_IMAGE}
                    alt="Suasana rak warung sembako modern WarungKu"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Service Highlights Strip */}
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="flex items-start gap-3 rounded-xl border border-[#E1E7E3] bg-white p-4">
                  <Store className="mt-0.5 h-5 w-5 shrink-0 text-[#184E3B]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#17211C]">Ambil di Warung</h2>
                    <p className="mt-0.5 text-xs text-[#5A6861]">
                      Pesan dulu dari rumah, barang disiapkan dan tinggal bayar saat ambil.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-[#E1E7E3] bg-white p-4">
                  <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#184E3B]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#17211C]">Layanan Antar</h2>
                    <p className="mt-0.5 text-xs text-[#5A6861]">
                      Ongkir terjangkau {formatRupiah(settings.deliveryFee)}, tersedia bayar di tempat (COD).
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-[#E1E7E3] bg-white p-4">
                  <ShoppingBag className="mt-0.5 h-5 w-5 shrink-0 text-[#184E3B]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#17211C]">Stok Tercatat Akurat</h2>
                    <p className="mt-0.5 text-xs text-[#5A6861]">
                      Ketersediaan {products.length} produk sembako terpantau langsung dari warung.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Featured Categories & Products */}
            <section className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E1E7E3] pb-4">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#17211C]">
                    Kebutuhan Pokok Pilihan
                  </h2>
                  <p className="mt-1 text-sm text-[#5A6861]">
                    Pilih kategori di bawah atau telusuri seluruh isi warung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToCatalog('semua')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#184E3B] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Semua produk ({products.length})
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-5 mb-6 flex gap-2 overflow-x-auto pb-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('semua')}
                  className={`h-9 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === 'semua'
                      ? 'bg-[#184E3B] text-white font-semibold'
                      : 'border border-[#D8E0DB] bg-white text-[#37463F] hover:bg-[#EFF6F3]'
                  }`}
                >
                  Semua
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.slug)}
                    className={`h-9 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCategory === cat.slug
                        ? 'bg-[#184E3B] text-white font-semibold'
                        : 'border border-[#D8E0DB] bg-white text-[#37463F] hover:bg-[#EFF6F3]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {renderProductGrid(filteredProducts.slice(0, 8))}

              {filteredProducts.length > 8 && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    onClick={() => setView('catalog')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#184E3B] bg-white px-6 text-sm font-semibold text-[#184E3B] hover:bg-[#EFF6F3] cursor-pointer"
                  >
                    Lihat {filteredProducts.length - 8} Produk Lainnya
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* CATALOG VIEW */}
        {view === 'catalog' && (
          <section className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E1E7E3] pb-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#17211C]">
                  Katalog Sembako
                </h1>
                <p className="mt-1 text-sm text-[#5A6861] tabular-nums">
                  Menampilkan {filteredProducts.length} dari {products.length} produk aktif
                </p>
              </div>

              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <div className="relative flex-1 sm:w-72">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A73]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari beras, minyak, telur..."
                    aria-label="Cari produk sembako"
                    className="h-10 w-full rounded-lg border border-[#D4DCD7] bg-white pl-9 pr-3 text-sm text-[#17211C] placeholder:text-[#7A8780]"
                  />
                </div>
                <label className="inline-flex h-10 items-center gap-2 text-xs font-medium text-[#37463F] whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                  />
                  Hanya stok tersedia
                </label>
              </div>
            </div>

            <div className="mt-5 mb-6 flex gap-2 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('semua')}
                className={`h-9 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === 'semua'
                    ? 'bg-[#184E3B] text-white font-semibold'
                    : 'border border-[#D8E0DB] bg-white text-[#37463F] hover:bg-[#EFF6F3]'
                }`}
              >
                Semua ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`h-9 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat.slug
                      ? 'bg-[#184E3B] text-white font-semibold'
                      : 'border border-[#D8E0DB] bg-white text-[#37463F] hover:bg-[#EFF6F3]'
                  }`}
                >
                  {cat.name}
                  {typeof cat.productCount === 'number' ? ` (${cat.productCount})` : ''}
                </button>
              ))}
            </div>

            {renderProductGrid(filteredProducts)}
          </section>
        )}

        {/* ORDERS VIEW */}
        {view === 'orders' && (
          <OrdersView
            user={user}
            orders={orders}
            loading={ordersLoading}
            onSignIn={handleSignIn}
            onRefresh={loadUserWorkspace}
            onCancelOrder={handleCancelOrder}
            onGoCatalog={() => goToCatalog('semua')}
          />
        )}

        {/* PROFILE VIEW */}
        {view === 'profile' && user && (
          <ProfileView
            user={user}
            addresses={addresses}
            onSaveProfile={handleSaveProfile}
            onCreateAddress={handleCreateAddress}
            onDeleteAddress={handleDeleteAddress}
            onSignOut={handleSignOut}
          />
        )}

        {/* ADMIN DASHBOARD */}
        {view === 'admin' && user?.role === 'admin' && (
          <AdminDashboard
            settings={settings}
            onSettingsUpdated={setSettings}
            onCatalogChanged={loadCatalog}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#E1E7E3] bg-white">
        <div className="mx-auto grid max-w-[1280px] gap-6 px-4 py-8 text-xs text-[#5A6861] sm:grid-cols-3 sm:px-6 lg:px-8">
          <div>
            <p className="text-base font-bold text-[#143D2F]">{settings.storeName}</p>
            <p className="mt-1.5 leading-relaxed">{settings.tagline}</p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-[#17211C]">Lokasi & Jam Buka</p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#184E3B]" aria-hidden="true" />
              <span>{settings.address}</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#184E3B]" aria-hidden="true" />
              <span>{settings.openingHours}</span>
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-[#17211C]">Kontak Warung</p>
            <p className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 shrink-0 text-[#184E3B]" aria-hidden="true" />
              <span className="font-mono tabular-nums">{settings.phone}</span>
            </p>
            <p className="pt-1 text-[#7A8780]">
              © {new Date().getFullYear()} {settings.storeName}. Harga produk contoh dapat diperbarui melalui panel admin.
            </p>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        product={selectedProduct}
        currentInCart={selectedProduct ? getQtyInCart(selectedProduct.id) : 0}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        settings={settings}
        user={user}
        addresses={addresses}
        onSignIn={handleSignIn}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onSubmitOrder={handleSubmitOrder}
        onViewOrders={() => {
          setView('orders');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
