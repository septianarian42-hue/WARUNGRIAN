import { authFetch } from './firebase.ts';
import type {
  AddressDTO,
  AdminDashboardDTO,
  CartItemDTO,
  CategoryDTO,
  DeliveryMethod,
  InventoryLogDTO,
  OrderDTO,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductDTO,
  StoreSettingsDTO,
  UserProfile,
} from '../shared/types.ts';

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof (data as { error?: unknown })?.error === 'string'
        ? (data as { error: string }).error
        : 'Terjadi kesalahan saat menghubungi server.';
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchStoreSettings(): Promise<StoreSettingsDTO> {
  const res = await fetch('/api/settings');
  const data = await readJson<{ settings: StoreSettingsDTO }>(res);
  return data.settings;
}

export async function fetchCategories(): Promise<CategoryDTO[]> {
  const res = await fetch('/api/categories');
  const data = await readJson<{ categories: CategoryDTO[] }>(res);
  return data.categories;
}

export async function fetchProducts(params?: {
  q?: string;
  category?: string;
  stock?: string;
}): Promise<ProductDTO[]> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.category) sp.set('category', params.category);
  if (params?.stock) sp.set('stock', params.stock);
  const query = sp.toString();
  const res = await fetch(`/api/products${query ? `?${query}` : ''}`);
  const data = await readJson<{ products: ProductDTO[] }>(res);
  return data.products;
}

export async function fetchMe(): Promise<UserProfile> {
  const res = await authFetch('/api/auth/me');
  const data = await readJson<{ user: UserProfile }>(res);
  return data.user;
}

export async function updateProfile(payload: { name: string; phone: string }): Promise<UserProfile> {
  const res = await authFetch('/api/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await readJson<{ user: UserProfile }>(res);
  return data.user;
}

export async function fetchAddresses(): Promise<AddressDTO[]> {
  const res = await authFetch('/api/addresses');
  const data = await readJson<{ addresses: AddressDTO[] }>(res);
  return data.addresses;
}

export async function createAddress(payload: Omit<AddressDTO, 'id'>): Promise<AddressDTO> {
  const res = await authFetch('/api/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await readJson<{ address: AddressDTO }>(res);
  return data.address;
}

export async function deleteAddress(id: number): Promise<void> {
  const res = await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
  await readJson<{ deleted: boolean }>(res);
}

export async function fetchCart(): Promise<CartItemDTO[]> {
  const res = await authFetch('/api/cart');
  const data = await readJson<{ items: CartItemDTO[] }>(res);
  return data.items;
}

export async function syncCart(items: Array<{ productId: number; quantity: number }>): Promise<CartItemDTO[]> {
  const res = await authFetch('/api/cart/sync', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
  const data = await readJson<{ items: CartItemDTO[] }>(res);
  return data.items;
}

export async function addCartItem(productId: number, quantity = 1): Promise<CartItemDTO[]> {
  const res = await authFetch('/api/cart/items', {
    method: 'POST',
    body: JSON.stringify({ productId, quantity }),
  });
  const data = await readJson<{ items: CartItemDTO[] }>(res);
  return data.items;
}

export async function updateCartItemQty(productId: number, quantity: number): Promise<CartItemDTO[]> {
  const res = await authFetch(`/api/cart/items/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity }),
  });
  const data = await readJson<{ items: CartItemDTO[] }>(res);
  return data.items;
}

export async function removeCartItem(productId: number): Promise<CartItemDTO[]> {
  const res = await authFetch(`/api/cart/items/${productId}`, { method: 'DELETE' });
  const data = await readJson<{ items: CartItemDTO[] }>(res);
  return data.items;
}

export async function placeOrder(payload: {
  items: Array<{ productId: number; quantity: number }>;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  idempotencyKey: string;
}): Promise<OrderDTO> {
  const res = await authFetch('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await readJson<{ order: OrderDTO }>(res);
  return data.order;
}

export async function fetchMyOrders(): Promise<OrderDTO[]> {
  const res = await authFetch('/api/orders');
  const data = await readJson<{ orders: OrderDTO[] }>(res);
  return data.orders;
}

export async function cancelMyOrder(orderId: number, reason: string): Promise<OrderDTO> {
  const res = await authFetch(`/api/orders/${orderId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  const data = await readJson<{ order: OrderDTO }>(res);
  return data.order;
}

// Admin APIs
export async function fetchAdminDashboard(): Promise<AdminDashboardDTO> {
  const res = await authFetch('/api/admin/dashboard');
  return readJson<AdminDashboardDTO>(res);
}

export async function fetchAdminOrders(status = 'all'): Promise<OrderDTO[]> {
  const res = await authFetch(`/api/admin/orders?status=${encodeURIComponent(status)}`);
  const data = await readJson<{ orders: OrderDTO[] }>(res);
  return data.orders;
}

export async function updateAdminOrderStatus(
  orderId: number,
  status: OrderStatus,
  cancelReason?: string,
): Promise<OrderDTO> {
  const res = await authFetch(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, cancelReason }),
  });
  const data = await readJson<{ order: OrderDTO }>(res);
  return data.order;
}

export async function updateAdminOrderPayment(
  orderId: number,
  paymentStatus: PaymentStatus,
  referenceNote?: string,
): Promise<OrderDTO> {
  const res = await authFetch(`/api/admin/orders/${orderId}/payment`, {
    method: 'PATCH',
    body: JSON.stringify({ paymentStatus, referenceNote }),
  });
  const data = await readJson<{ order: OrderDTO }>(res);
  return data.order;
}

export async function fetchAdminProducts(): Promise<ProductDTO[]> {
  const res = await authFetch('/api/admin/products');
  const data = await readJson<{ products: ProductDTO[] }>(res);
  return data.products;
}

export async function createAdminProduct(payload: {
  categoryId: number;
  name: string;
  description: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  imageUrl: string;
}): Promise<void> {
  const res = await authFetch('/api/admin/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await readJson(res);
}

export async function updateAdminProduct(
  id: number,
  payload: Partial<{
    categoryId: number;
    name: string;
    description: string;
    price: number;
    stock: number;
    lowStockThreshold: number;
    unit: string;
    imageUrl: string;
    isActive: boolean;
    stockNote: string;
  }>,
): Promise<void> {
  const res = await authFetch(`/api/admin/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  await readJson(res);
}

export async function deactivateAdminProduct(id: number): Promise<void> {
  const res = await authFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
  await readJson(res);
}

export async function fetchAdminCategories(): Promise<CategoryDTO[]> {
  const res = await authFetch('/api/admin/categories');
  const data = await readJson<{ categories: CategoryDTO[] }>(res);
  return data.categories;
}

export async function createAdminCategory(payload: {
  name: string;
  description: string;
  sortOrder: number;
}): Promise<void> {
  const res = await authFetch('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await readJson(res);
}

export async function updateAdminCategory(
  id: number,
  payload: Partial<{ name: string; description: string; sortOrder: number; isActive: boolean }>,
): Promise<void> {
  const res = await authFetch(`/api/admin/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  await readJson(res);
}

export async function adjustAdminInventory(payload: {
  productId: number;
  mode: 'restock' | 'set' | 'subtract';
  amount: number;
  note: string;
}): Promise<void> {
  const res = await authFetch('/api/admin/inventory/adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await readJson(res);
}

export async function fetchAdminInventoryLogs(): Promise<InventoryLogDTO[]> {
  const res = await authFetch('/api/admin/inventory/logs');
  const data = await readJson<{ logs: InventoryLogDTO[] }>(res);
  return data.logs;
}

export async function updateAdminSettings(payload: StoreSettingsDTO): Promise<StoreSettingsDTO> {
  const res = await authFetch('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await readJson<{ settings: StoreSettingsDTO }>(res);
  return data.settings;
}
