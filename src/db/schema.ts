import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull().default('Pelanggan'),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default('customer'), // 'customer' | 'admin'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Rumah'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  fullAddress: text('full_address').notNull(),
  notes: text('notes').notNull().default(''),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  price: integer('price').notNull(), // exact IDR integer
  stock: integer('stock').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  unit: text('unit').notNull().default('pcs'), // kg, gram, liter, botol, pcs, pack, dus, bungkus
  imageUrl: text('image_url').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('cart_product_unique_idx').on(table.cartId, table.productId)],
);

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull().default(''),
  totalAmount: integer('total_amount').notNull(), // exact IDR integer (items + deliveryFee)
  deliveryFee: integer('delivery_fee').notNull().default(0),
  status: text('status').notNull().default('pending'),
  // pending | confirmed | processing | ready_for_pickup | on_delivery | completed | cancelled
  paymentStatus: text('payment_status').notNull().default('unpaid'),
  // unpaid | paid | failed | refunded
  paymentMethod: text('payment_method').notNull().default('pay_at_pickup'),
  // pay_at_pickup | cod | bank_transfer
  deliveryMethod: text('delivery_method').notNull().default('pickup'),
  // pickup | delivery
  deliveryAddress: text('delivery_address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  cancelReason: text('cancel_reason').notNull().default(''),
  idempotencyKey: text('idempotency_key').unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  productName: text('product_name').notNull(),
  unit: text('unit').notNull(),
  unitPrice: integer('unit_price').notNull(), // price snapshot at checkout
  quantity: integer('quantity').notNull(),
  subtotal: integer('subtotal').notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  method: text('method').notNull(),
  amount: integer('amount').notNull(),
  status: text('status').notNull().default('unpaid'), // unpaid | paid | failed | refunded
  referenceNote: text('reference_note').notNull().default(''),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const inventoryLogs = pgTable('inventory_logs', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  changeType: text('change_type').notNull(),
  // initial | order_deduct | order_cancel_restore | restock | adjustment
  quantityDelta: integer('quantity_delta').notNull(),
  stockBefore: integer('stock_before').notNull(),
  stockAfter: integer('stock_after').notNull(),
  note: text('note').notNull().default(''),
  actorUid: text('actor_uid').notNull().default('system'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeSettings = pgTable('store_settings', {
  id: integer('id').primaryKey().default(1),
  storeName: text('store_name').notNull().default('WarungKu'),
  tagline: text('tagline').notNull().default('Kebutuhan sembako harian lengkap, harga jujur, siap ambil tanpa antre.'),
  phone: text('phone').notNull().default('0812-3456-7890'),
  address: text('address').notNull().default('Jl. Melati No. 12, RT 03/RW 04, Kelurahan Sukamaju'),
  openingHours: text('opening_hours').notNull().default('Setiap hari, 06.30 - 21.00 WIB'),
  pickupEnabled: boolean('pickup_enabled').notNull().default(true),
  deliveryEnabled: boolean('delivery_enabled').notNull().default(true),
  deliveryFee: integer('delivery_fee').notNull().default(5000),
  bankInfo: text('bank_info').notNull().default('BCA 1234567890 a.n. WarungKu Sembako'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  addresses: many(addresses),
  orders: many(orders),
  cart: one(carts),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  inventoryLogs: many(inventoryLogs),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
  payments: many(payments),
}));
