import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  Package,
  Plus,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import {
  adjustAdminInventory,
  createAdminCategory,
  createAdminProduct,
  deactivateAdminProduct,
  fetchAdminCategories,
  fetchAdminDashboard,
  fetchAdminInventoryLogs,
  fetchAdminOrders,
  fetchAdminProducts,
  updateAdminCategory,
  updateAdminOrderPayment,
  updateAdminOrderStatus,
  updateAdminProduct,
  updateAdminSettings,
} from '../lib/api.ts';
import {
  DELIVERY_METHOD_LABELS,
  formatRupiah,
  formatShortDate,
  getAllowedNextStatuses,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../shared/rules.ts';
import type {
  AdminDashboardDTO,
  CategoryDTO,
  InventoryLogDTO,
  OrderDTO,
  OrderStatus,
  PaymentStatus,
  ProductDTO,
  StoreSettingsDTO,
} from '../shared/types.ts';
import { InventoryTypeText, OrderStatusText, PaymentStatusText } from './StatusText.tsx';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'reports'
  | 'settings';

interface AdminDashboardProps {
  settings: StoreSettingsDTO;
  onSettingsUpdated: (next: StoreSettingsDTO) => void;
  onCatalogChanged: () => void;
}

const IMAGE_PRESETS = [
  { label: 'Foto Beras', value: '/src/assets/images/product_beras_premium_1798371298719.jpg' },
  { label: 'Foto Minyak Goreng', value: '/src/assets/images/product_minyak_goreng_1798371299722.jpg' },
  { label: 'Foto Telur Ayam', value: '/src/assets/images/product_telur_ayam_1798371302471.jpg' },
  { label: 'Foto Gula / Tepung', value: '/src/assets/images/product_gula_tepung_1798371301457.jpg' },
  { label: 'Foto Bumbu Dapur', value: '/src/assets/images/product_bumbu_dapur_1798371302272.jpg' },
  { label: 'Tanpa Foto (Ikon Kategori)', value: '' },
];

export function AdminDashboard({
  settings,
  onSettingsUpdated,
  onCatalogChanged,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [dashboard, setDashboard] = useState<AdminDashboardDTO | null>(null);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [logs, setLogs] = useState<InventoryLogDTO[]>([]);

  // Product modal form
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [prodForm, setProdForm] = useState({
    categoryId: 0,
    name: '',
    description: '',
    price: '',
    stock: '',
    lowStockThreshold: '5',
    unit: 'pcs',
    imageUrl: '',
    stockNote: '',
  });

  // Category form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('10');

  // Inventory adjust form
  const [adjProductId, setAdjProductId] = useState<number>(0);
  const [adjMode, setAdjMode] = useState<'restock' | 'subtract' | 'set'>('restock');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNote, setAdjNote] = useState('');

  // Store settings form
  const [settingsForm, setSettingsForm] = useState<StoreSettingsDTO>(settings);

  // Cancel reason inline state for orders
  const [rejectOrderId, setRejectOrderId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashData, ordData, prodData, catData, logData] = await Promise.all([
        fetchAdminDashboard(),
        fetchAdminOrders(orderStatusFilter),
        fetchAdminProducts(),
        fetchAdminCategories(),
        fetchAdminInventoryLogs(),
      ]);
      setDashboard(dashData);
      setOrders(ordData);
      setProducts(prodData);
      setCategories(catData);
      setLogs(logData);
      if (adjProductId === 0 && prodData.length > 0) {
        setAdjProductId(prodData[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard admin.');
    } finally {
      setLoading(false);
    }
  }, [orderStatusFilter, adjProductId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const openNewProduct = () => {
    setEditingProduct(null);
    setProdForm({
      categoryId: categories[0]?.id ?? 0,
      name: '',
      description: '',
      price: '',
      stock: '10',
      lowStockThreshold: '5',
      unit: 'pcs',
      imageUrl: '',
      stockNote: '',
    });
    setProductModalOpen(true);
  };

  const openEditProduct = (p: ProductDTO) => {
    setEditingProduct(p);
    setProdForm({
      categoryId: p.categoryId,
      name: p.name,
      description: p.description,
      price: String(p.price),
      stock: String(p.stock),
      lowStockThreshold: String(p.lowStockThreshold),
      unit: p.unit,
      imageUrl: p.imageUrl,
      stockNote: '',
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const price = parseInt(prodForm.price, 10);
      const stock = parseInt(prodForm.stock, 10);
      const lowStockThreshold = parseInt(prodForm.lowStockThreshold, 10);
      if (Number.isNaN(price) || price <= 0) {
        setError('Harga produk harus lebih dari Rp0.');
        return;
      }
      if (Number.isNaN(stock) || stock < 0) {
        setError('Stok tidak boleh negatif.');
        return;
      }

      if (editingProduct) {
        await updateAdminProduct(editingProduct.id, {
          categoryId: prodForm.categoryId,
          name: prodForm.name.trim(),
          description: prodForm.description.trim(),
          price,
          stock,
          lowStockThreshold: Number.isNaN(lowStockThreshold) ? 5 : lowStockThreshold,
          unit: prodForm.unit.trim() || 'pcs',
          imageUrl: prodForm.imageUrl.trim(),
          stockNote: prodForm.stockNote.trim() || 'Edit produk dari admin',
        });
        flashNotice(`Produk "${prodForm.name.trim()}" berhasil diperbarui.`);
      } else {
        await createAdminProduct({
          categoryId: prodForm.categoryId,
          name: prodForm.name.trim(),
          description: prodForm.description.trim(),
          price,
          stock,
          lowStockThreshold: Number.isNaN(lowStockThreshold) ? 5 : lowStockThreshold,
          unit: prodForm.unit.trim() || 'pcs',
          imageUrl: prodForm.imageUrl.trim(),
        });
        flashNotice(`Produk "${prodForm.name.trim()}" berhasil ditambahkan.`);
      }
      setProductModalOpen(false);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    }
  };

  const handleToggleProductActive = async (p: ProductDTO) => {
    setError('');
    try {
      if (p.isActive) {
        await deactivateAdminProduct(p.id);
        flashNotice(`Produk "${p.name}" dinonaktifkan.`);
      } else {
        await updateAdminProduct(p.id, { isActive: true });
        flashNotice(`Produk "${p.name}" diaktifkan kembali.`);
      }
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status produk.');
    }
  };

  const handleOrderTransition = async (orderId: number, status: OrderStatus, reason?: string) => {
    setError('');
    try {
      await updateAdminOrderStatus(orderId, status, reason);
      setRejectOrderId(null);
      setRejectReason('');
      flashNotice(`Status pesanan diperbarui ke "${ORDER_STATUS_LABELS[status]}".`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    }
  };

  const handlePaymentUpdate = async (orderId: number, paymentStatus: PaymentStatus) => {
    setError('');
    try {
      await updateAdminOrderPayment(orderId, paymentStatus);
      flashNotice('Status pembayaran berhasil dicatat.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui pembayaran.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await createAdminCategory({
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: parseInt(catOrder, 10) || 10,
      });
      setCatName('');
      setCatDesc('');
      flashNotice('Kategori baru ditambahkan.');
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kategori.');
    }
  };

  const handleToggleCategory = async (c: CategoryDTO) => {
    setError('');
    try {
      await updateAdminCategory(c.id, { isActive: !c.isActive });
      flashNotice(`Kategori "${c.name}" ${c.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`);
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah kategori.');
    }
  };

  const handleAdjustInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const amount = parseInt(adjAmount, 10);
    if (!adjProductId || Number.isNaN(amount) || amount < 0) {
      setError('Pilih produk dan masukkan jumlah stok yang valid.');
      return;
    }
    try {
      await adjustAdminInventory({
        productId: adjProductId,
        mode: adjMode,
        amount,
        note: adjNote.trim() || 'Penyesuaian stok dari admin',
      });
      setAdjAmount('');
      setAdjNote('');
      flashNotice('Stok berhasil diperbarui dan dicatat di riwayat.');
      await loadAll();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyesuaikan stok.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await updateAdminSettings(settingsForm);
      onSettingsUpdated(updated);
      flashNotice('Pengaturan warung berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan warung.');
    }
  };

  const navTabs: Array<{ id: AdminTab; label: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Ringkasan', Icon: LayoutDashboard },
    { id: 'orders', label: 'Pesanan Masuk', Icon: ClipboardList },
    { id: 'products', label: 'Produk', Icon: Package },
    { id: 'categories', label: 'Kategori', Icon: FolderKanban },
    { id: 'inventory', label: 'Stok & Riwayat', Icon: Boxes },
    { id: 'reports', label: 'Laporan', Icon: BarChart3 },
    { id: 'settings', label: 'Pengaturan', Icon: Settings },
  ];

  const lowStockList = products.filter(
    (p) => p.isActive && p.stock <= p.lowStockThreshold,
  );

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:px-8">
      {/* Sidebar */}
      <aside className="lg:w-56 lg:shrink-0">
        <div className="mb-3 px-1">
          <p className="text-xs font-medium text-[#5A6861]">Panel Penjaga Warung</p>
          <h1 className="text-lg font-bold tracking-tight text-[#17211C]">Kelola Warung</h1>
        </div>
        <nav
          aria-label="Menu admin warung"
          className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {navTabs.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-left text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#184E3B] text-white font-semibold'
                    : 'text-[#37463F] hover:bg-[#EAF0EC] font-medium'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {id === 'orders' && (dashboard?.summary.pendingOrders ?? 0) > 0 && (
                  <span
                    className={`ml-auto font-mono text-xs tabular-nums ${
                      active ? 'text-white/90' : 'text-amber-800 font-semibold'
                    }`}
                  >
                    {dashboard?.summary.pendingOrders}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E7E3] pb-4">
          <h2 className="text-xl font-bold tracking-tight text-[#17211C]">
            {navTabs.find((t) => t.id === tab)?.label}
          </h2>
          <div className="flex items-center gap-2">
            {tab === 'products' && (
              <button
                type="button"
                onClick={openNewProduct}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#184E3B] px-3.5 text-xs font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Produk
              </button>
            )}
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-xs font-medium text-[#184E3B] hover:bg-[#EFF6F3] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-lg border border-[#B2D6C7] bg-[#EFF6F3] px-4 py-3 text-sm font-medium text-[#143D2F]">
            {notice}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5">
                <p className="text-xs font-medium text-[#5A6861]">Pesanan Baru</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-800">
                  {dashboard?.summary.pendingOrders ?? 0}
                </p>
                <p className="mt-1 text-xs text-[#6B7A73]">Menunggu konfirmasi</p>
              </div>
              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5">
                <p className="text-xs font-medium text-[#5A6861]">Produk Aktif</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#17211C]">
                  {dashboard?.summary.totalProducts ?? 0}
                </p>
                <p className="mt-1 text-xs text-[#6B7A73]">
                  {dashboard?.summary.activeOrders ?? 0} pesanan berjalan
                </p>
              </div>
              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5">
                <p className="text-xs font-medium text-[#5A6861]">Stok Rendah / Habis</p>
                <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-red-700">
                  {(dashboard?.summary.lowStockProducts ?? 0) +
                    (dashboard?.summary.outOfStockProducts ?? 0)}
                </p>
                <p className="mt-1 text-xs text-[#6B7A73]">
                  {dashboard?.summary.outOfStockProducts ?? 0} habis total
                </p>
              </div>
              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5">
                <p className="text-xs font-medium text-[#5A6861]">Penjualan Selesai</p>
                <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#184E3B]">
                  {formatRupiah(dashboard?.summary.totalRevenue ?? 0)}
                </p>
                <p className="mt-1 text-xs text-[#6B7A73]">
                  {dashboard?.summary.completedOrders ?? 0} transaksi selesai
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#17211C]">Pesanan Terbaru</h3>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-medium text-[#184E3B] hover:underline cursor-pointer"
                  >
                    Lihat semua
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="mt-6 text-sm text-[#5A6861]">Belum ada pesanan masuk.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E6ECE8] text-left text-xs font-medium text-[#5A6861]">
                          <th className="py-2 pr-3">ID</th>
                          <th className="py-2 px-2">Pelanggan</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 pl-2 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F4F1]">
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id} className="hover:bg-[#F9FBFA]">
                            <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-[#17211C]">
                              {o.orderCode}
                            </td>
                            <td className="py-2.5 px-2 text-xs text-[#37463F]">
                              {o.customerName}
                            </td>
                            <td className="py-2.5 px-2">
                              <OrderStatusText status={o.status} />
                            </td>
                            <td className="py-2.5 pl-2 text-right font-mono text-xs tabular-nums font-medium text-[#17211C]">
                              {formatRupiah(o.totalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E1E7E3] bg-white p-5 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#17211C]">Perlu Tambah Stok</h3>
                  <button
                    type="button"
                    onClick={() => setTab('inventory')}
                    className="text-xs font-medium text-[#184E3B] hover:underline cursor-pointer"
                  >
                    Sesuaikan
                  </button>
                </div>
                {lowStockList.length === 0 ? (
                  <p className="mt-6 text-sm text-[#5A6861]">Semua stok produk dalam batas aman.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-[#F0F4F1]">
                    {lowStockList.slice(0, 6).map((p) => (
                      <li key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-[#17211C]">{p.name}</p>
                          <p className="text-[#5A6861]">{p.categoryName}</p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            p.stock <= 0 ? 'text-red-700' : 'text-amber-800'
                          }`}
                        >
                          {p.stock} {p.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1 rounded-lg bg-[#EBF0EC] p-1 w-fit">
              {[
                { key: 'all', label: 'Semua' },
                { key: 'pending', label: 'Menunggu' },
                { key: 'confirmed', label: 'Diterima' },
                { key: 'processing', label: 'Disiapkan' },
                { key: 'ready_for_pickup', label: 'Siap Diambil' },
                { key: 'completed', label: 'Selesai' },
                { key: 'cancelled', label: 'Batal' },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setOrderStatusFilter(st.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    orderStatusFilter === st.key
                      ? 'bg-white text-[#143D2F] shadow-sm font-semibold'
                      : 'text-[#4A5952] hover:text-[#143D2F]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {orders.length === 0 ? (
              <div className="rounded-xl border border-[#E1E7E3] bg-white px-6 py-12 text-center text-sm text-[#5A6861]">
                Tidak ada pesanan pada filter ini.
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const allowedNext = getAllowedNextStatuses(
                    order.status,
                    order.deliveryMethod,
                  );
                  return (
                    <article
                      key={order.id}
                      className="rounded-xl border border-[#E1E7E3] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EDF1EE] pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="font-mono text-sm font-bold text-[#17211C]">
                              {order.orderCode}
                            </span>
                            <OrderStatusText status={order.status} />
                            <PaymentStatusText status={order.paymentStatus} />
                          </div>
                          <p className="mt-1 text-xs text-[#4A5952]">
                            {order.customerName} <span aria-hidden="true">·</span>{' '}
                            {order.customerPhone} <span aria-hidden="true">·</span>{' '}
                            {DELIVERY_METHOD_LABELS[order.deliveryMethod]}{' '}
                            <span aria-hidden="true">·</span>{' '}
                            {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7A73]">
                            {formatShortDate(order.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-lg font-bold tabular-nums text-[#184E3B]">
                            {formatRupiah(order.totalAmount)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-[#5A6861] border-b border-[#F0F4F1]">
                              <th className="py-1.5 pr-3">Barang</th>
                              <th className="py-1.5 px-2 text-right">Jumlah</th>
                              <th className="py-1.5 pl-2 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F4F7F5]">
                            {order.items.map((item) => (
                              <tr key={item.id}>
                                <td className="py-1.5 pr-3 font-medium text-[#17211C]">
                                  {item.productName}{' '}
                                  <span className="font-normal text-[#6B7A73]">({item.unit})</span>
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#4A5952]">
                                  {item.quantity} × {formatRupiah(item.unitPrice)}
                                </td>
                                <td className="py-1.5 pl-2 text-right font-mono tabular-nums font-medium text-[#17211C]">
                                  {formatRupiah(item.subtotal)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {(order.deliveryAddress || order.notes || order.cancelReason) && (
                        <div className="mt-3 space-y-1 border-t border-[#F0F4F1] pt-2.5 text-xs text-[#4A5952]">
                          {order.deliveryAddress && (
                            <p>
                              <strong className="text-[#17211C]">Alamat:</strong>{' '}
                              {order.deliveryAddress}
                            </p>
                          )}
                          {order.notes && (
                            <p>
                              <strong className="text-[#17211C]">Catatan:</strong> {order.notes}
                            </p>
                          )}
                          {order.cancelReason && (
                            <p className="text-red-700">
                              <strong>Alasan batal:</strong> {order.cancelReason}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF1EE] pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {allowedNext
                            .filter((st) => st !== 'cancelled')
                            .map((nextSt) => (
                              <button
                                key={nextSt}
                                type="button"
                                onClick={() => handleOrderTransition(order.id, nextSt)}
                                className="h-9 rounded-lg bg-[#184E3B] px-3 text-xs font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
                              >
                                Ubah ke: {ORDER_STATUS_LABELS[nextSt]}
                              </button>
                            ))}

                          {allowedNext.includes('cancelled') && (
                            rejectOrderId === order.id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="Alasan tolak/batal"
                                  className="h-9 w-44 rounded-lg border border-[#D4DCD7] px-2.5 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOrderTransition(
                                      order.id,
                                      'cancelled',
                                      rejectReason.trim() || 'Ditolak penjaga warung',
                                    )
                                  }
                                  className="h-9 rounded-lg bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                                >
                                  Konfirmasi Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectOrderId(null)}
                                  className="h-9 rounded-lg border border-[#D4DCD7] px-2.5 text-xs text-[#4A5952] cursor-pointer"
                                >
                                  Tutup
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setRejectOrderId(order.id)}
                                className="h-9 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                Tolak / Batalkan
                              </button>
                            )
                          )}
                        </div>

                        {order.status !== 'cancelled' && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[#5A6861]">Pembayaran:</span>
                            {order.paymentStatus !== 'paid' ? (
                              <button
                                type="button"
                                onClick={() => handlePaymentUpdate(order.id, 'paid')}
                                className="h-8 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                              >
                                Tandai Lunas
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handlePaymentUpdate(order.id, 'refunded')}
                                className="h-8 rounded-md border border-[#D4DCD7] bg-white px-2.5 text-xs font-medium text-[#4A5952] hover:bg-[#F4F7F5] cursor-pointer"
                              >
                                Tandai Dikembalikan
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS */}
        {tab === 'products' && (
          <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E1E7E3] bg-[#F8FAF8] text-left text-xs font-semibold text-[#4A5952]">
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3 text-right">Harga</th>
                  <th className="px-3 py-3 text-right">Stok</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EE]">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFCFB]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#17211C]">{p.name}</p>
                      <p className="text-xs text-[#6B7A73]">Satuan: {p.unit}</p>
                    </td>
                    <td className="px-3 py-3 text-xs text-[#4A5952]">{p.categoryName}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums font-medium text-[#17211C]">
                      {formatRupiah(p.price)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-xs tabular-nums font-semibold ${
                        p.stock <= 0
                          ? 'text-red-700'
                          : p.stock <= p.lowStockThreshold
                            ? 'text-amber-800'
                            : 'text-[#17211C]'
                      }`}
                    >
                      {p.stock}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {p.isActive ? (
                        <span className="font-medium text-emerald-800">Aktif</span>
                      ) : (
                        <span className="font-medium text-[#6B7A73]">Nonaktif</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="mr-3 text-xs font-semibold text-[#184E3B] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleProductActive(p)}
                        className={`text-xs font-medium hover:underline cursor-pointer ${
                          p.isActive ? 'text-red-700' : 'text-[#184E3B]'
                        }`}
                      >
                        {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* CATEGORIES */}
        {tab === 'categories' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleAddCategory}
              className="rounded-xl border border-[#E1E7E3] bg-white p-5 lg:col-span-4 h-fit"
            >
              <h3 className="text-sm font-semibold text-[#17211C]">Tambah Kategori</h3>
              <div className="mt-4 space-y-3">
                <div>
                  <label htmlFor="cat-name" className="block text-xs font-medium text-[#37463F]">
                    Nama Kategori
                  </label>
                  <input
                    id="cat-name"
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Contoh: Minuman"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cat-desc" className="block text-xs font-medium text-[#37463F]">
                    Deskripsi Singkat
                  </label>
                  <input
                    id="cat-desc"
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Teh, kopi, susu kemasan"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cat-order" className="block text-xs font-medium text-[#37463F]">
                    Urutan Tampil
                  </label>
                  <input
                    id="cat-order"
                    type="number"
                    min={0}
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="mt-2 h-10 w-full rounded-lg bg-[#184E3B] text-xs font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
                >
                  Simpan Kategori
                </button>
              </div>
            </form>

            <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white lg:col-span-8">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E1E7E3] bg-[#F8FAF8] text-left text-xs font-semibold text-[#4A5952]">
                    <th className="px-4 py-3">Urutan</th>
                    <th className="px-3 py-3">Nama Kategori</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#5A6861]">
                        {c.sortOrder}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-[#17211C]">{c.name}</p>
                        <p className="text-xs text-[#6B7A73]">{c.description}</p>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {c.isActive ? (
                          <span className="font-medium text-emerald-800">Aktif</span>
                        ) : (
                          <span className="font-medium text-[#6B7A73]">Nonaktif</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(c)}
                          className="text-xs font-semibold text-[#184E3B] hover:underline cursor-pointer"
                        >
                          {c.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* INVENTORY */}
        {tab === 'inventory' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAdjustInventory}
              className="rounded-xl border border-[#E1E7E3] bg-white p-5"
            >
              <h3 className="text-sm font-semibold text-[#17211C]">Penyesuaian Stok</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="inv-product" className="block text-xs font-medium text-[#37463F]">
                    Produk
                  </label>
                  <select
                    id="inv-product"
                    value={adjProductId}
                    onChange={(e) => setAdjProductId(Number(e.target.value))}
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-xs"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (sisa {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-mode" className="block text-xs font-medium text-[#37463F]">
                    Jenis Perubahan
                  </label>
                  <select
                    id="inv-mode"
                    value={adjMode}
                    onChange={(e) =>
                      setAdjMode(e.target.value as 'restock' | 'subtract' | 'set')
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-xs"
                  >
                    <option value="restock">Barang Masuk (+)</option>
                    <option value="subtract">Pengurangan (-)</option>
                    <option value="set">Atur Jumlah Akhir (=)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-amount" className="block text-xs font-medium text-[#37463F]">
                    Jumlah
                  </label>
                  <input
                    id="inv-amount"
                    type="number"
                    min={0}
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    placeholder="Contoh: 10"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="inv-note" className="block text-xs font-medium text-[#37463F]">
                    Catatan
                  </label>
                  <input
                    id="inv-note"
                    type="text"
                    value={adjNote}
                    onChange={(e) => setAdjNote(e.target.value)}
                    placeholder="Contoh: Kulakan pasar"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="mt-4 h-9 rounded-lg bg-[#184E3B] px-4 text-xs font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
              >
                Simpan Perubahan Stok
              </button>
            </form>

            <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E1E7E3] bg-[#F8FAF8] text-left font-semibold text-[#4A5952]">
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-3 py-3">Produk</th>
                    <th className="px-3 py-3">Jenis</th>
                    <th className="px-3 py-3 text-right">Perubahan</th>
                    <th className="px-3 py-3 text-right">Stok Akhir</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 text-[#5A6861] whitespace-nowrap">
                        {formatShortDate(l.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#17211C]">{l.productName}</td>
                      <td className="px-3 py-2.5">
                        <InventoryTypeText type={l.changeType} />
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          l.quantityDelta >= 0 ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {l.quantityDelta >= 0 ? `+${l.quantityDelta}` : l.quantityDelta}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#17211C]">
                        {l.stockAfter} {l.productUnit}
                      </td>
                      <td className="px-4 py-2.5 text-[#4A5952]">
                        {l.orderCode ? `${l.orderCode} · ` : ''}
                        {l.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORTS */}
        {tab === 'reports' && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#17211C]">Ringkasan Penjualan Harian</h3>
                {(dashboard?.dailySales ?? []).length === 0 ? (
                  <p className="mt-4 text-xs text-[#5A6861]">Belum ada data transaksi.</p>
                ) : (
                  <table className="mt-4 w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E6ECE8] text-left text-[#5A6861]">
                        <th className="py-2 pr-3">Tanggal</th>
                        <th className="py-2 px-2 text-right">Pesanan</th>
                        <th className="py-2 pl-2 text-right">Omzet Terbayar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F4F1]">
                      {dashboard?.dailySales.map((d) => (
                        <tr key={d.date}>
                          <td className="py-2 pr-3 font-mono text-[#17211C]">{d.date}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#4A5952]">
                            {d.orders}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-[#184E3B]">
                            {formatRupiah(d.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#17211C]">Produk Terlaris</h3>
                {(dashboard?.topProducts ?? []).length === 0 ? (
                  <p className="mt-4 text-xs text-[#5A6861]">Belum ada produk terjual.</p>
                ) : (
                  <table className="mt-4 w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E6ECE8] text-left text-[#5A6861]">
                        <th className="py-2 pr-3">Produk</th>
                        <th className="py-2 px-2 text-right">Terjual</th>
                        <th className="py-2 pl-2 text-right">Nilai</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F4F1]">
                      {dashboard?.topProducts.map((tp) => (
                        <tr key={tp.productId}>
                          <td className="py-2 pr-3 font-medium text-[#17211C]">
                            {tp.productName}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-[#4A5952]">
                            {tp.quantitySold} {tp.unit}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-[#184E3B]">
                            {formatRupiah(tp.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E1E7E3] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#17211C]">Ringkasan Penjualan Bulanan</h3>
              {(dashboard?.monthlySales ?? []).length === 0 ? (
                <p className="mt-4 text-xs text-[#5A6861]">Belum ada data penjualan bulanan.</p>
              ) : (
                <table className="mt-4 w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E6ECE8] text-left text-[#5A6861]">
                      <th className="py-2 pr-3">Bulan</th>
                      <th className="py-2 px-2 text-right">Total Pesanan</th>
                      <th className="py-2 pl-2 text-right">Total Omzet Terbayar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F4F1]">
                    {dashboard?.monthlySales.map((m) => (
                      <tr key={m.month}>
                        <td className="py-2 pr-3 font-mono text-[#17211C]">{m.month}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-[#4A5952]">
                          {m.orders}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-[#184E3B]">
                          {formatRupiah(m.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl rounded-xl border border-[#E1E7E3] bg-white p-6 space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="block text-xs font-semibold text-[#17211C]">
                  Nama Warung
                </label>
                <input
                  id="set-name"
                  type="text"
                  required
                  value={settingsForm.storeName}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, storeName: e.target.value }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-phone" className="block text-xs font-semibold text-[#17211C]">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  id="set-phone"
                  type="text"
                  value={settingsForm.phone}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-tagline" className="block text-xs font-semibold text-[#17211C]">
                Deskripsi Singkat Warung
              </label>
              <input
                id="set-tagline"
                type="text"
                value={settingsForm.tagline}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, tagline: e.target.value }))
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-address" className="block text-xs font-semibold text-[#17211C]">
                Alamat Warung
              </label>
              <textarea
                id="set-address"
                rows={2}
                value={settingsForm.address}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, address: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-[#D4DCD7] p-3 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-hours" className="block text-xs font-semibold text-[#17211C]">
                  Jam Operasional
                </label>
                <input
                  id="set-hours"
                  type="text"
                  value={settingsForm.openingHours}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, openingHours: e.target.value }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-fee" className="block text-xs font-semibold text-[#17211C]">
                  Ongkos Kirim (Rp)
                </label>
                <input
                  id="set-fee"
                  type="number"
                  min={0}
                  value={settingsForm.deliveryFee}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      deliveryFee: parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="set-bank" className="block text-xs font-semibold text-[#17211C]">
                Info Rekening Transfer Manual
              </label>
              <input
                id="set-bank"
                type="text"
                value={settingsForm.bankInfo}
                onChange={(e) =>
                  setSettingsForm((prev) => ({ ...prev, bankInfo: e.target.value }))
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-sm text-[#37463F]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settingsForm.pickupEnabled}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, pickupEnabled: e.target.checked }))
                  }
                />
                Aktifkan ambil di warung
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settingsForm.deliveryEnabled}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, deliveryEnabled: e.target.checked }))
                  }
                />
                Aktifkan layanan antar
              </label>
            </div>

            <button
              type="submit"
              className="mt-2 h-10 rounded-lg bg-[#184E3B] px-5 text-sm font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
            >
              Simpan Pengaturan
            </button>
          </form>
        )}
      </div>

      {/* Product Add/Edit Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit produk' : 'Tambah produk baru'}
          onClick={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-[#E1E7E3] bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#EDF1EE] pb-3">
              <h3 className="text-base font-semibold text-[#17211C]">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Tutup form produk"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E1E7E3] text-[#4A5952] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 max-h-[65vh] overflow-y-auto pr-1">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#37463F]">
                  Nama Produk
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-medium text-[#37463F]">
                    Kategori
                  </label>
                  <select
                    id="prod-cat"
                    value={prodForm.categoryId}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, categoryId: Number(e.target.value) }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="prod-unit" className="block text-xs font-medium text-[#37463F]">
                    Satuan
                  </label>
                  <input
                    id="prod-unit"
                    type="text"
                    required
                    value={prodForm.unit}
                    onChange={(e) => setProdForm((p) => ({ ...p, unit: e.target.value }))}
                    placeholder="kg / liter / pcs / dus"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-[#37463F]">
                    Harga (Rp)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={1}
                    required
                    value={prodForm.price}
                    onChange={(e) => setProdForm((p) => ({ ...p, price: e.target.value }))}
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-medium text-[#37463F]">
                    Stok
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    required
                    value={prodForm.stock}
                    onChange={(e) => setProdForm((p) => ({ ...p, stock: e.target.value }))}
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prod-thr" className="block text-xs font-medium text-[#37463F]">
                    Batas Tipis
                  </label>
                  <input
                    id="prod-thr"
                    type="number"
                    min={0}
                    value={prodForm.lowStockThreshold}
                    onChange={(e) =>
                      setProdForm((p) => ({ ...p, lowStockThreshold: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prod-img" className="block text-xs font-medium text-[#37463F]">
                  Foto Produk
                </label>
                <select
                  id="prod-img"
                  value={prodForm.imageUrl}
                  onChange={(e) => setProdForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-sm"
                >
                  {IMAGE_PRESETS.map((opt) => (
                    <option key={opt.label} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-[#37463F]">
                  Deskripsi Produk
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  value={prodForm.description}
                  onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#D4DCD7] p-2.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#EDF1EE] pt-4">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="h-9 rounded-lg border border-[#D4DCD7] px-4 text-xs font-medium text-[#4A5952] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-[#184E3B] px-4 text-xs font-semibold text-white hover:bg-[#133E2F] cursor-pointer"
              >
                {editingProduct ? 'Simpan Perubahan' : 'Tambah Produk'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
