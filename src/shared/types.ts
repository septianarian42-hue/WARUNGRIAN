export type UserRole = 'customer' | 'admin';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'ready_for_pickup'
  | 'on_delivery'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'refunded';

export type PaymentMethod = 'pay_at_pickup' | 'cod' | 'bank_transfer';

export type DeliveryMethod = 'pickup' | 'delivery';

export type InventoryChangeType =
  | 'initial'
  | 'order_deduct'
  | 'order_cancel_restore'
  | 'restock'
  | 'adjustment';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: UserRole;
}

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
}

export interface ProductDTO {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  unit: string;
  imageUrl: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface CartItemDTO {
  id?: number;
  productId: number;
  productName: string;
  categoryName: string;
  unit: string;
  price: number;
  stock: number;
  imageUrl: string;
  quantity: number;
  subtotal: number;
  isActive: boolean;
}

export interface AddressDTO {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  fullAddress: string;
  notes: string;
  isDefault: boolean;
}

export interface OrderItemDTO {
  id: number;
  productId: number;
  productName: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface PaymentDTO {
  id: number;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  referenceNote: string;
  paidAt: string | null;
  createdAt: string;
}

export interface OrderDTO {
  id: number;
  orderCode: string;
  userId: number;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  deliveryFee: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string;
  notes: string;
  cancelReason: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
  payments?: PaymentDTO[];
}

export interface InventoryLogDTO {
  id: number;
  productId: number;
  productName: string;
  productUnit: string;
  orderId: number | null;
  orderCode: string | null;
  changeType: InventoryChangeType;
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  note: string;
  actorUid: string;
  createdAt: string;
}

export interface StoreSettingsDTO {
  storeName: string;
  tagline: string;
  phone: string;
  address: string;
  openingHours: string;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deliveryFee: number;
  bankInfo: string;
}

export interface AdminDashboardDTO {
  summary: {
    pendingOrders: number;
    activeOrders: number;
    completedOrders: number;
    totalProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    totalRevenue: number;
    todayRevenue: number;
  };
  dailySales: Array<{ date: string; orders: number; revenue: number }>;
  monthlySales: Array<{ month: string; orders: number; revenue: number }>;
  topProducts: Array<{
    productId: number;
    productName: string;
    unit: string;
    quantitySold: number;
    revenue: number;
  }>;
}
