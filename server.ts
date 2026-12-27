import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { and, asc, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  addresses,
  cartItems,
  carts,
  categories,
  inventoryLogs,
  orderItems,
  orders,
  payments,
  products,
  storeSettings,
  users,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  calculateCartTotals,
  canTransitionOrderStatus,
  formatOrderCode,
  isSafeImageUrl,
  isValidPaymentMethodForDelivery,
  shouldRestoreStockOnTransition,
  slugifyText,
} from './src/shared/rules.ts';
import type {
  DeliveryMethod,
  OrderDTO,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from './src/shared/types.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

function parsePositiveInt(val: unknown): number | null {
  const n = typeof val === 'string' ? Number(val) : typeof val === 'number' ? val : NaN;
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function parseNonNegativeInt(val: unknown): number | null {
  const n = typeof val === 'string' ? Number(val) : typeof val === 'number' ? val : NaN;
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

function cleanText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function getStoreSettingsRow() {
  const rows = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  if (rows.length > 0) return rows[0];
  return {
    id: 1,
    storeName: 'WarungKu',
    tagline: 'Kebutuhan sembako harian lengkap, harga jujur, siap ambil tanpa antre.',
    phone: '0812-3456-7890',
    address: 'Jl. Melati No. 12, RT 03/RW 04, Kelurahan Sukamaju',
    openingHours: 'Setiap hari, 06.30 - 21.00 WIB',
    pickupEnabled: true,
    deliveryEnabled: true,
    deliveryFee: 5000,
    bankInfo: 'BCA 1234567890 a.n. WarungKu Sembako',
    updatedAt: new Date(),
  };
}

async function hydrateOrders(orderRows: (typeof orders.$inferSelect)[]): Promise<OrderDTO[]> {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const allItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds))
    .orderBy(asc(orderItems.id));
  const allPayments = await db
    .select()
    .from(payments)
    .where(inArray(payments.orderId, orderIds))
    .orderBy(desc(payments.createdAt));

  const itemsByOrder = new Map<number, typeof allItems>();
  for (const item of allItems) {
    const arr = itemsByOrder.get(item.orderId) ?? [];
    arr.push(item);
    itemsByOrder.set(item.orderId, arr);
  }

  const paymentsByOrder = new Map<number, typeof allPayments>();
  for (const p of allPayments) {
    const arr = paymentsByOrder.get(p.orderId) ?? [];
    arr.push(p);
    paymentsByOrder.set(p.orderId, arr);
  }

  return orderRows.map((o) => ({
    id: o.id,
    orderCode: o.orderCode,
    userId: o.userId,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    totalAmount: o.totalAmount,
    deliveryFee: o.deliveryFee,
    status: o.status as OrderStatus,
    paymentStatus: o.paymentStatus as PaymentStatus,
    paymentMethod: o.paymentMethod as PaymentMethod,
    deliveryMethod: o.deliveryMethod as DeliveryMethod,
    deliveryAddress: o.deliveryAddress,
    notes: o.notes,
    cancelReason: o.cancelReason,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    items: (itemsByOrder.get(o.id) ?? []).map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      subtotal: item.subtotal,
    })),
    payments: (paymentsByOrder.get(o.id) ?? []).map((p) => ({
      id: p.id,
      method: p.method as PaymentMethod,
      amount: p.amount,
      status: p.status as PaymentStatus,
      referenceNote: p.referenceNote,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
    })),
  }));
}

async function getOrCreateCartId(userId: number): Promise<number> {
  const existing = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  if (existing.length > 0) return existing[0].id;
  const [created] = await db
    .insert(carts)
    .values({ userId })
    .onConflictDoUpdate({
      target: carts.userId,
      set: { updatedAt: new Date() },
    })
    .returning();
  return created.id;
}

async function fetchHydratedCart(userId: number) {
  const cartId = await getOrCreateCartId(userId);
  const rows = await db
    .select({
      id: cartItems.id,
      productId: products.id,
      productName: products.name,
      categoryName: categories.name,
      unit: products.unit,
      price: products.price,
      stock: products.stock,
      imageUrl: products.imageUrl,
      quantity: cartItems.quantity,
      isActive: products.isActive,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.id));

  return rows.map((r) => ({
    ...r,
    subtotal: r.price * r.quantity,
  }));
}

function handleRouteError(res: Response, label: string, error: unknown, fallbackMessage: string) {
  console.error(`${label}:`, error);
  res.status(500).json({ error: fallbackMessage });
}

// ---------- Public Storefront Routes ----------

app.get('/api/settings', async (_req: Request, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const row = await getStoreSettingsRow();
    res.json({
      settings: {
        storeName: row.storeName,
        tagline: row.tagline,
        phone: row.phone,
        address: row.address,
        openingHours: row.openingHours,
        pickupEnabled: row.pickupEnabled,
        deliveryEnabled: row.deliveryEnabled,
        deliveryFee: row.deliveryFee,
        bankInfo: row.bankInfo,
      },
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/settings failed', error, 'Gagal memuat pengaturan warung.');
  }
});

app.get('/api/categories', async (_req: Request, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const cats = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    const counts = await db
      .select({
        categoryId: products.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(products)
      .where(eq(products.isActive, true))
      .groupBy(products.categoryId);

    const countMap = new Map<number, number>();
    for (const c of counts) countMap.set(c.categoryId, c.count);

    res.json({
      categories: cats.map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        sortOrder: cat.sortOrder,
        isActive: cat.isActive,
        productCount: countMap.get(cat.id) ?? 0,
      })),
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/categories failed', error, 'Gagal memuat kategori produk.');
  }
});

app.get('/api/products', async (req: Request, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const search = cleanText(req.query['q'], 100).toLowerCase();
    const categorySlug = cleanText(req.query['category'], 100).toLowerCase();
    const stockFilter = cleanText(req.query['stock'], 30);

    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        name: products.name,
        slug: products.slug,
        description: products.description,
        price: products.price,
        stock: products.stock,
        lowStockThreshold: products.lowStockThreshold,
        unit: products.unit,
        imageUrl: products.imageUrl,
        isActive: products.isActive,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(products.isActive, true), eq(categories.isActive, true)))
      .orderBy(asc(categories.sortOrder), asc(products.name));

    const filtered = rows.filter((row) => {
      if (categorySlug && categorySlug !== 'semua' && row.categorySlug !== categorySlug) {
        return false;
      }
      if (search) {
        const hay = `${row.name} ${row.description} ${row.categoryName} ${row.unit}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      if (stockFilter === 'available' && row.stock <= 0) {
        return false;
      }
      return true;
    });

    res.json({
      products: filtered.map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/products failed', error, 'Gagal memuat katalog produk.');
  }
});

app.get('/api/products/:id', async (req: Request, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        name: products.name,
        slug: products.slug,
        description: products.description,
        price: products.price,
        stock: products.stock,
        lowStockThreshold: products.lowStockThreshold,
        unit: products.unit,
        imageUrl: products.imageUrl,
        isActive: products.isActive,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(products.id, id), eq(products.isActive, true)))
      .limit(1);

    if (rows.length === 0) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }

    res.json({
      product: {
        ...rows[0],
        updatedAt: rows[0].updatedAt.toISOString(),
      },
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/products/:id failed', error, 'Gagal memuat detail produk.');
  }
});

// ---------- Authenticated Profile & Address Routes ----------

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.dbUser });
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const name = cleanText(req.body?.name, 100);
    const phone = cleanText(req.body?.phone, 30);

    if (!name) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ name, phone, updatedAt: new Date() })
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({
      user: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        role: updated.role,
      },
    });
  } catch (error) {
    handleRouteError(res, 'PATCH /api/profile failed', error, 'Gagal memperbarui profil.');
  }
});

app.get('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const rows = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, dbUser.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({
      addresses: rows.map((a) => ({
        id: a.id,
        label: a.label,
        recipientName: a.recipientName,
        phone: a.phone,
        fullAddress: a.fullAddress,
        notes: a.notes,
        isDefault: a.isDefault,
      })),
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/addresses failed', error, 'Gagal memuat daftar alamat.');
  }
});

app.post('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const label = cleanText(req.body?.label, 40) || 'Rumah';
    const recipientName = cleanText(req.body?.recipientName, 100);
    const phone = cleanText(req.body?.phone, 30);
    const fullAddress = cleanText(req.body?.fullAddress, 400);
    const notes = cleanText(req.body?.notes, 200);
    const isDefault = Boolean(req.body?.isDefault);

    if (!recipientName || !phone || !fullAddress) {
      res.status(400).json({ error: 'Nama penerima, nomor telepon, dan alamat lengkap wajib diisi.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      if (isDefault) {
        await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, dbUser.id));
      }
      const [row] = await tx
        .insert(addresses)
        .values({
          userId: dbUser.id,
          label,
          recipientName,
          phone,
          fullAddress,
          notes,
          isDefault,
        })
        .returning();
      return row;
    });

    res.status(201).json({ address: created });
  } catch (error) {
    handleRouteError(res, 'POST /api/addresses failed', error, 'Gagal menyimpan alamat.');
  }
});

app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID alamat tidak valid.' });
      return;
    }
    const deleted = await db
      .delete(addresses)
      .where(and(eq(addresses.id, id), eq(addresses.userId, dbUser.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Alamat tidak ditemukan.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, 'DELETE /api/addresses failed', error, 'Gagal menghapus alamat.');
  }
});

// ---------- Cart Routes ----------

app.get('/api/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const items = await fetchHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (error) {
    handleRouteError(res, 'GET /api/cart failed', error, 'Gagal memuat keranjang.');
  }
});

app.post('/api/cart/items', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parsePositiveInt(req.body?.productId);
    const quantity = parsePositiveInt(req.body?.quantity) ?? 1;
    if (!productId) {
      res.status(400).json({ error: 'Produk tidak valid.' });
      return;
    }

    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.isActive, true)))
      .limit(1);

    if (!product) {
      res.status(404).json({ error: 'Produk tidak ditemukan atau sudah dinonaktifkan.' });
      return;
    }
    if (product.stock <= 0) {
      res.status(400).json({ error: 'Stok produk sedang habis.' });
      return;
    }

    const cartId = await getOrCreateCartId(req.dbUser!.id);
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)))
      .limit(1);

    const nextQty = (existing?.quantity ?? 0) + quantity;
    if (nextQty > product.stock) {
      res.status(400).json({
        error: `Jumlah melebihi stok tersedia (${product.stock} ${product.unit}).`,
      });
      return;
    }

    if (existing) {
      await db
        .update(cartItems)
        .set({ quantity: nextQty })
        .where(eq(cartItems.id, existing.id));
    } else {
      await db.insert(cartItems).values({ cartId, productId, quantity: nextQty });
    }

    const items = await fetchHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (error) {
    handleRouteError(res, 'POST /api/cart/items failed', error, 'Gagal menambahkan ke keranjang.');
  }
});

app.patch('/api/cart/items/:productId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parsePositiveInt(req.params['productId']);
    const quantity = parseNonNegativeInt(req.body?.quantity);
    if (!productId || quantity === null) {
      res.status(400).json({ error: 'Data keranjang tidak valid.' });
      return;
    }

    const cartId = await getOrCreateCartId(req.dbUser!.id);
    if (quantity === 0) {
      await db
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)));
      const items = await fetchHydratedCart(req.dbUser!.id);
      res.json({ items });
      return;
    }

    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.isActive, true)))
      .limit(1);

    if (!product) {
      res.status(404).json({ error: 'Produk tidak tersedia.' });
      return;
    }
    if (quantity > product.stock) {
      res.status(400).json({
        error: `Jumlah melebihi stok tersedia (${product.stock} ${product.unit}).`,
      });
      return;
    }

    await db
      .insert(cartItems)
      .values({ cartId, productId, quantity })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: { quantity },
      });

    const items = await fetchHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (error) {
    handleRouteError(res, 'PATCH /api/cart/items failed', error, 'Gagal mengubah jumlah barang.');
  }
});

app.delete('/api/cart/items/:productId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parsePositiveInt(req.params['productId']);
    if (!productId) {
      res.status(400).json({ error: 'Produk tidak valid.' });
      return;
    }
    const cartId = await getOrCreateCartId(req.dbUser!.id);
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)));
    const items = await fetchHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (error) {
    handleRouteError(res, 'DELETE /api/cart/items failed', error, 'Gagal menghapus barang dari keranjang.');
  }
});

app.post('/api/cart/sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
    const cartId = await getOrCreateCartId(req.dbUser!.id);

    for (const raw of incoming.slice(0, 50)) {
      const productId = parsePositiveInt(raw?.productId);
      const quantity = parsePositiveInt(raw?.quantity);
      if (!productId || !quantity) continue;

      const [product] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, productId), eq(products.isActive, true)))
        .limit(1);
      if (!product || product.stock <= 0) continue;

      const [existing] = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)))
        .limit(1);

      const safeQty = Math.min(product.stock, Math.max(existing?.quantity ?? 0, quantity));
      await db
        .insert(cartItems)
        .values({ cartId, productId, quantity: safeQty })
        .onConflictDoUpdate({
          target: [cartItems.cartId, cartItems.productId],
          set: { quantity: safeQty },
        });
    }

    const items = await fetchHydratedCart(req.dbUser!.id);
    res.json({ items });
  } catch (error) {
    handleRouteError(res, 'POST /api/cart/sync failed', error, 'Gagal menyinkronkan keranjang.');
  }
});

// ---------- Customer Order Routes ----------

app.post('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const deliveryMethodRaw = cleanText(req.body?.deliveryMethod, 20);
    const paymentMethodRaw = cleanText(req.body?.paymentMethod, 30);
    const customerName = cleanText(req.body?.customerName, 100) || dbUser.name;
    const customerPhone = cleanText(req.body?.customerPhone, 30) || dbUser.phone;
    const deliveryAddress = cleanText(req.body?.deliveryAddress, 500);
    const notes = cleanText(req.body?.notes, 300);
    const idempotencyKey =
      cleanText(req.body?.idempotencyKey, 120) ||
      cleanText(req.headers['idempotency-key'], 120) ||
      null;

    if (deliveryMethodRaw !== 'pickup' && deliveryMethodRaw !== 'delivery') {
      res.status(400).json({ error: 'Metode pengambilan tidak valid.' });
      return;
    }
    const deliveryMethod = deliveryMethodRaw as DeliveryMethod;

    if (
      paymentMethodRaw !== 'pay_at_pickup' &&
      paymentMethodRaw !== 'cod' &&
      paymentMethodRaw !== 'bank_transfer'
    ) {
      res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
      return;
    }
    const paymentMethod = paymentMethodRaw as PaymentMethod;

    if (!isValidPaymentMethodForDelivery(paymentMethod, deliveryMethod)) {
      res.status(400).json({ error: 'Metode pembayaran tidak sesuai dengan metode pengambilan.' });
      return;
    }

    const settings = await getStoreSettingsRow();
    if (deliveryMethod === 'pickup' && !settings.pickupEnabled) {
      res.status(400).json({ error: 'Layanan ambil di warung sedang tidak aktif.' });
      return;
    }
    if (deliveryMethod === 'delivery' && !settings.deliveryEnabled) {
      res.status(400).json({ error: 'Layanan antar ke alamat sedang tidak aktif.' });
      return;
    }
    if (deliveryMethod === 'delivery' && !deliveryAddress) {
      res.status(400).json({ error: 'Alamat pengantaran wajib diisi.' });
      return;
    }
    if (!customerName || !customerPhone) {
      res.status(400).json({ error: 'Nama pemesan dan nomor telepon wajib diisi.' });
      return;
    }

    // Aggregate quantities per productId
    const qtyMap = new Map<number, number>();
    for (const item of rawItems) {
      const productId = parsePositiveInt(item?.productId);
      const quantity = parsePositiveInt(item?.quantity);
      if (!productId || !quantity) {
        res.status(400).json({ error: 'Daftar barang pesanan tidak valid.' });
        return;
      }
      qtyMap.set(productId, (qtyMap.get(productId) ?? 0) + quantity);
    }

    if (qtyMap.size === 0) {
      res.status(400).json({ error: 'Keranjang pesanan masih kosong.' });
      return;
    }

    // Idempotency check before starting mutation
    if (idempotencyKey) {
      const existingOrder = await db
        .select()
        .from(orders)
        .where(and(eq(orders.idempotencyKey, idempotencyKey), eq(orders.userId, dbUser.id)))
        .limit(1);
      if (existingOrder.length > 0) {
        const [hydrated] = await hydrateOrders(existingOrder);
        res.json({ order: hydrated, duplicatePrevented: true });
        return;
      }
    }

    const createdOrderId = await db.transaction(async (tx) => {
      const verifiedItems: Array<{
        productId: number;
        productName: string;
        unit: string;
        unitPrice: number;
        quantity: number;
        subtotal: number;
        stockBefore: number;
        stockAfter: number;
      }> = [];

      // Lock & validate stock atomically for every requested product
      for (const [productId, quantity] of qtyMap.entries()) {
        const [product] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, productId), eq(products.isActive, true)))
          .limit(1);

        if (!product) {
          throw new CheckoutValidationError('Salah satu produk tidak ditemukan atau sudah tidak dijual.');
        }

        // Atomic conditional update prevents overselling during concurrent checkouts
        const updatedProducts = await tx
          .update(products)
          .set({
            stock: sql`${products.stock} - ${quantity}`,
            updatedAt: new Date(),
          })
          .where(and(eq(products.id, productId), gte(products.stock, quantity)))
          .returning();

        if (updatedProducts.length === 0) {
          throw new CheckoutValidationError(
            `Stok ${product.name} tidak mencukupi (tersedia ${product.stock} ${product.unit}).`,
          );
        }

        const updatedProduct = updatedProducts[0];
        verifiedItems.push({
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          unitPrice: product.price, // server-authoritative price snapshot
          quantity,
          subtotal: product.price * quantity,
          stockBefore: updatedProduct.stock + quantity,
          stockAfter: updatedProduct.stock,
        });
      }

      const totals = calculateCartTotals(
        verifiedItems.map((i) => ({ price: i.unitPrice, quantity: i.quantity })),
        deliveryMethod,
        settings.deliveryFee,
      );

      const tempCode = `TMP-${crypto.randomBytes(6).toString('hex')}`;
      const [insertedOrder] = await tx
        .insert(orders)
        .values({
          orderCode: tempCode,
          userId: dbUser.id,
          customerName,
          customerPhone,
          totalAmount: totals.totalAmount,
          deliveryFee: totals.deliveryFee,
          status: 'pending',
          paymentStatus: 'unpaid',
          paymentMethod,
          deliveryMethod,
          deliveryAddress: deliveryMethod === 'delivery' ? deliveryAddress : '',
          notes,
          idempotencyKey,
        })
        .returning();

      const finalOrderCode = formatOrderCode(insertedOrder.id);
      await tx
        .update(orders)
        .set({ orderCode: finalOrderCode })
        .where(eq(orders.id, insertedOrder.id));

      for (const item of verifiedItems) {
        await tx.insert(orderItems).values({
          orderId: insertedOrder.id,
          productId: item.productId,
          productName: item.productName,
          unit: item.unit,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          subtotal: item.subtotal,
        });

        await tx.insert(inventoryLogs).values({
          productId: item.productId,
          orderId: insertedOrder.id,
          changeType: 'order_deduct',
          quantityDelta: -item.quantity,
          stockBefore: item.stockBefore,
          stockAfter: item.stockAfter,
          note: `Pesanan ${finalOrderCode}`,
          actorUid: dbUser.uid,
        });
      }

      await tx.insert(payments).values({
        orderId: insertedOrder.id,
        method: paymentMethod,
        amount: totals.totalAmount,
        status: 'unpaid',
        referenceNote:
          paymentMethod === 'bank_transfer'
            ? `Menunggu verifikasi transfer ke ${settings.bankInfo}`
            : paymentMethod === 'cod'
              ? 'Bayar tunai saat barang diterima'
              : 'Bayar langsung saat pengambilan di warung',
      });

      // Clear customer's persisted cart after successful checkout
      const userCart = await tx
        .select({ id: carts.id })
        .from(carts)
        .where(eq(carts.userId, dbUser.id))
        .limit(1);
      if (userCart.length > 0) {
        await tx.delete(cartItems).where(eq(cartItems.cartId, userCart[0].id));
      }

      return insertedOrder.id;
    });

    const [freshOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, createdOrderId))
      .limit(1);
    const [hydrated] = await hydrateOrders([freshOrder]);
    res.status(201).json({ order: hydrated });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(409).json({ error: error.message });
      return;
    }
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505' && req.body?.idempotencyKey) {
      const existing = await db
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.idempotencyKey, cleanText(req.body.idempotencyKey, 120)),
            eq(orders.userId, req.dbUser!.id),
          ),
        )
        .limit(1);
      if (existing.length > 0) {
        const [hydrated] = await hydrateOrders(existing);
        res.json({ order: hydrated, duplicatePrevented: true });
        return;
      }
    }
    handleRouteError(res, 'POST /api/orders failed', error, 'Gagal membuat pesanan. Silakan coba lagi.');
  }
});

class CheckoutValidationError extends Error {}

app.get('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, dbUser.id))
      .orderBy(desc(orders.createdAt));
    const hydrated = await hydrateOrders(rows);
    res.json({ orders: hydrated });
  } catch (error) {
    handleRouteError(res, 'GET /api/orders failed', error, 'Gagal memuat riwayat pesanan.');
  }
});

app.get('/api/orders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }

    const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    // Strict server-side ownership check (customers can only view their own orders)
    if (rows[0].userId !== dbUser.id && dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke pesanan ini.' });
      return;
    }

    const [hydrated] = await hydrateOrders(rows);
    res.json({ order: hydrated });
  } catch (error) {
    handleRouteError(res, 'GET /api/orders/:id failed', error, 'Gagal memuat detail pesanan.');
  }
});

app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const id = parsePositiveInt(req.params['id']);
    const reason = cleanText(req.body?.reason, 200) || 'Dibatalkan oleh pelanggan';
    if (!id) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }

    const resultOrder = await db.transaction(async (tx) => {
      const [orderRow] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!orderRow) throw new CheckoutValidationError('Pesanan tidak ditemukan.');
      if (orderRow.userId !== dbUser.id && dbUser.role !== 'admin') {
        throw new Error('FORBIDDEN');
      }
      if (dbUser.role !== 'admin' && orderRow.status !== 'pending') {
        throw new CheckoutValidationError('Pesanan yang sudah diproses hanya dapat dibatalkan oleh penjaga warung.');
      }
      if (
        !canTransitionOrderStatus(
          orderRow.status as OrderStatus,
          'cancelled',
          orderRow.deliveryMethod as DeliveryMethod,
        )
      ) {
        throw new CheckoutValidationError('Pesanan ini tidak dapat dibatalkan lagi.');
      }

      const [updated] = await tx
        .update(orders)
        .set({
          status: 'cancelled',
          cancelReason: reason,
          paymentStatus: orderRow.paymentStatus === 'paid' ? 'refunded' : 'failed',
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, id), eq(orders.status, orderRow.status)))
        .returning();

      if (!updated) {
        throw new CheckoutValidationError('Status pesanan telah berubah. Muat ulang halaman.');
      }

      if (shouldRestoreStockOnTransition(orderRow.status as OrderStatus, 'cancelled')) {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
        for (const item of items) {
          const [restored] = await tx
            .update(products)
            .set({
              stock: sql`${products.stock} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId))
            .returning();

          if (restored) {
            await tx.insert(inventoryLogs).values({
              productId: item.productId,
              orderId: id,
              changeType: 'order_cancel_restore',
              quantityDelta: item.quantity,
              stockBefore: restored.stock - item.quantity,
              stockAfter: restored.stock,
              note: `Pengembalian stok batal ${orderRow.orderCode}: ${reason}`,
              actorUid: dbUser.uid,
            });
          }
        }
      }

      return updated;
    });

    const [hydrated] = await hydrateOrders([resultOrder]);
    res.json({ order: hydrated });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Anda tidak berhak membatalkan pesanan ini.' });
      return;
    }
    handleRouteError(res, 'POST /api/orders/:id/cancel failed', error, 'Gagal membatalkan pesanan.');
  }
});

// ---------- Admin / Penjaga Warung Routes (RBAC Protected) ----------

app.get('/api/admin/dashboard', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const allProducts = await db.select().from(products).where(eq(products.isActive, true));
    const allOrderItems = await db
      .select({
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        productName: orderItems.productName,
        unit: orderItems.unit,
        quantity: orderItems.quantity,
        subtotal: orderItems.subtotal,
        orderStatus: orders.status,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id));

    const todayStr = new Date().toISOString().slice(0, 10);
    let pendingOrders = 0;
    let activeOrders = 0;
    let completedOrders = 0;
    let totalRevenue = 0;
    let todayRevenue = 0;

    const dailyMap = new Map<string, { date: string; orders: number; revenue: number }>();
    const monthlyMap = new Map<string, { month: string; orders: number; revenue: number }>();

    for (const o of allOrders) {
      if (o.status === 'pending') pendingOrders += 1;
      if (
        o.status === 'confirmed' ||
        o.status === 'processing' ||
        o.status === 'ready_for_pickup' ||
        o.status === 'on_delivery'
      ) {
        activeOrders += 1;
      }
      if (o.status === 'completed') {
        completedOrders += 1;
        totalRevenue += o.totalAmount;
      }
      if (o.status !== 'cancelled') {
        const dayKey = o.createdAt.toISOString().slice(0, 10);
        const monthKey = o.createdAt.toISOString().slice(0, 7);
        if (dayKey === todayStr && (o.status === 'completed' || o.paymentStatus === 'paid')) {
          todayRevenue += o.totalAmount;
        }
        const dayEntry = dailyMap.get(dayKey) ?? { date: dayKey, orders: 0, revenue: 0 };
        dayEntry.orders += 1;
        if (o.status === 'completed' || o.paymentStatus === 'paid') dayEntry.revenue += o.totalAmount;
        dailyMap.set(dayKey, dayEntry);

        const monthEntry = monthlyMap.get(monthKey) ?? { month: monthKey, orders: 0, revenue: 0 };
        monthEntry.orders += 1;
        if (o.status === 'completed' || o.paymentStatus === 'paid') monthEntry.revenue += o.totalAmount;
        monthlyMap.set(monthKey, monthEntry);
      }
    }

    const lowStockProducts = allProducts.filter(
      (p) => p.stock > 0 && p.stock <= p.lowStockThreshold,
    ).length;
    const outOfStockProducts = allProducts.filter((p) => p.stock <= 0).length;

    const topMap = new Map<
      number,
      { productId: number; productName: string; unit: string; quantitySold: number; revenue: number }
    >();
    for (const item of allOrderItems) {
      if (item.orderStatus === 'cancelled') continue;
      const cur = topMap.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        quantitySold: 0,
        revenue: 0,
      };
      cur.quantitySold += item.quantity;
      cur.revenue += item.subtotal;
      topMap.set(item.productId, cur);
    }

    const topProducts = Array.from(topMap.values())
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 8);

    const dailySales = Array.from(dailyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14);
    const monthlySales = Array.from(monthlyMap.values())
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, 12);

    res.json({
      summary: {
        pendingOrders,
        activeOrders,
        completedOrders,
        totalProducts: allProducts.length,
        lowStockProducts,
        outOfStockProducts,
        totalRevenue,
        todayRevenue,
      },
      dailySales,
      monthlySales,
      topProducts,
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/admin/dashboard failed', error, 'Gagal memuat ringkasan dashboard.');
  }
});

app.get('/api/admin/orders', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const statusFilter = cleanText(req.query['status'], 30);
    const rows =
      statusFilter && statusFilter !== 'all'
        ? await db
            .select()
            .from(orders)
            .where(eq(orders.status, statusFilter))
            .orderBy(desc(orders.createdAt))
        : await db.select().from(orders).orderBy(desc(orders.createdAt));

    const hydrated = await hydrateOrders(rows);
    res.json({ orders: hydrated });
  } catch (error) {
    handleRouteError(res, 'GET /api/admin/orders failed', error, 'Gagal memuat daftar pesanan.');
  }
});

app.patch('/api/admin/orders/:id/status', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    const nextStatusRaw = cleanText(req.body?.status, 30);
    const cancelReason = cleanText(req.body?.cancelReason, 200) || 'Dibatalkan oleh penjaga warung';

    if (!id) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }

    const validStatuses: OrderStatus[] = [
      'pending',
      'confirmed',
      'processing',
      'ready_for_pickup',
      'on_delivery',
      'completed',
      'cancelled',
    ];
    if (!validStatuses.includes(nextStatusRaw as OrderStatus)) {
      res.status(400).json({ error: 'Status pesanan tidak valid.' });
      return;
    }
    const nextStatus = nextStatusRaw as OrderStatus;

    const updatedOrder = await db.transaction(async (tx) => {
      const [orderRow] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!orderRow) throw new CheckoutValidationError('Pesanan tidak ditemukan.');

      if (
        !canTransitionOrderStatus(
          orderRow.status as OrderStatus,
          nextStatus,
          orderRow.deliveryMethod as DeliveryMethod,
        )
      ) {
        throw new CheckoutValidationError(
          `Perubahan status dari "${orderRow.status}" ke "${nextStatus}" tidak diizinkan.`,
        );
      }

      const [updated] = await tx
        .update(orders)
        .set({
          status: nextStatus,
          cancelReason: nextStatus === 'cancelled' ? cancelReason : orderRow.cancelReason,
          paymentStatus:
            nextStatus === 'cancelled' && orderRow.paymentStatus === 'paid'
              ? 'refunded'
              : nextStatus === 'cancelled'
                ? 'failed'
                : orderRow.paymentStatus,
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, id), eq(orders.status, orderRow.status)))
        .returning();

      if (!updated) {
        throw new CheckoutValidationError('Status pesanan sudah berubah. Silakan muat ulang.');
      }

      if (shouldRestoreStockOnTransition(orderRow.status as OrderStatus, nextStatus)) {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
        for (const item of items) {
          const [restored] = await tx
            .update(products)
            .set({
              stock: sql`${products.stock} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId))
            .returning();

          if (restored) {
            await tx.insert(inventoryLogs).values({
              productId: item.productId,
              orderId: id,
              changeType: 'order_cancel_restore',
              quantityDelta: item.quantity,
              stockBefore: restored.stock - item.quantity,
              stockAfter: restored.stock,
              note: `Batal pesanan ${orderRow.orderCode}: ${cancelReason}`,
              actorUid: req.dbUser!.uid,
            });
          }
        }
      }

      return updated;
    });

    const [hydrated] = await hydrateOrders([updatedOrder]);
    res.json({ order: hydrated });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleRouteError(res, 'PATCH /api/admin/orders/:id/status failed', error, 'Gagal memperbarui status pesanan.');
  }
});

app.patch('/api/admin/orders/:id/payment', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    const paymentStatusRaw = cleanText(req.body?.paymentStatus, 20);
    const referenceNote = cleanText(req.body?.referenceNote, 200);

    if (!id) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }
    if (!['unpaid', 'paid', 'failed', 'refunded'].includes(paymentStatusRaw)) {
      res.status(400).json({ error: 'Status pembayaran tidak valid.' });
      return;
    }
    const paymentStatus = paymentStatusRaw as PaymentStatus;

    const updatedOrder = await db.transaction(async (tx) => {
      const [orderRow] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!orderRow) throw new CheckoutValidationError('Pesanan tidak ditemukan.');

      const [updated] = await tx
        .update(orders)
        .set({ paymentStatus, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();

      await tx.insert(payments).values({
        orderId: id,
        method: orderRow.paymentMethod,
        amount: orderRow.totalAmount,
        status: paymentStatus,
        referenceNote: referenceNote || `Dicatat oleh admin (${req.dbUser!.name})`,
        paidAt: paymentStatus === 'paid' ? new Date() : null,
      });

      return updated;
    });

    const [hydrated] = await hydrateOrders([updatedOrder]);
    res.json({ order: hydrated });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(404).json({ error: error.message });
      return;
    }
    handleRouteError(res, 'PATCH /api/admin/orders/:id/payment failed', error, 'Gagal memperbarui status pembayaran.');
  }
});

// Admin Products CRUD
app.get('/api/admin/products', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureDatabaseSeeded();
    const rows = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        name: products.name,
        slug: products.slug,
        description: products.description,
        price: products.price,
        stock: products.stock,
        lowStockThreshold: products.lowStockThreshold,
        unit: products.unit,
        imageUrl: products.imageUrl,
        isActive: products.isActive,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(desc(products.isActive), asc(categories.sortOrder), asc(products.name));

    res.json({
      products: rows.map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/admin/products failed', error, 'Gagal memuat daftar produk.');
  }
});

app.post('/api/admin/products', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const categoryId = parsePositiveInt(req.body?.categoryId);
    const name = cleanText(req.body?.name, 120);
    const description = cleanText(req.body?.description, 600);
    const price = parsePositiveInt(req.body?.price);
    const stock = parseNonNegativeInt(req.body?.stock) ?? 0;
    const lowStockThreshold = parseNonNegativeInt(req.body?.lowStockThreshold) ?? 5;
    const unit = cleanText(req.body?.unit, 40) || 'pcs';
    const imageUrl = cleanText(req.body?.imageUrl, 400);

    if (!categoryId || !name || !price) {
      res.status(400).json({ error: 'Kategori, nama produk, dan harga (lebih dari 0) wajib diisi.' });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'URL foto produk harus diawali http://, https://, atau path lokal /.' });
      return;
    }

    const baseSlug = slugifyText(`${name}-${unit}`) || `produk-${Date.now()}`;
    const existingSlug = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, baseSlug))
      .limit(1);
    const slug = existingSlug.length > 0 ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(products)
        .values({
          categoryId,
          name,
          slug,
          description,
          price,
          stock,
          lowStockThreshold,
          unit,
          imageUrl,
          isActive: true,
        })
        .returning();

      await tx.insert(inventoryLogs).values({
        productId: row.id,
        changeType: 'initial',
        quantityDelta: stock,
        stockBefore: 0,
        stockAfter: stock,
        note: 'Produk baru ditambahkan',
        actorUid: req.dbUser!.uid,
      });

      return row;
    });

    res.status(201).json({ product: created });
  } catch (error) {
    handleRouteError(res, 'POST /api/admin/products failed', error, 'Gagal menambahkan produk.');
  }
});

app.patch('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }

    const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }

    const updates: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
    if (req.body?.categoryId !== undefined) {
      const catId = parsePositiveInt(req.body.categoryId);
      if (!catId) {
        res.status(400).json({ error: 'Kategori tidak valid.' });
        return;
      }
      updates.categoryId = catId;
    }
    if (req.body?.name !== undefined) {
      const n = cleanText(req.body.name, 120);
      if (!n) {
        res.status(400).json({ error: 'Nama produk tidak boleh kosong.' });
        return;
      }
      updates.name = n;
    }
    if (req.body?.description !== undefined) {
      updates.description = cleanText(req.body.description, 600);
    }
    if (req.body?.price !== undefined) {
      const p = parsePositiveInt(req.body.price);
      if (!p) {
        res.status(400).json({ error: 'Harga harus lebih dari 0.' });
        return;
      }
      updates.price = p;
    }
    if (req.body?.lowStockThreshold !== undefined) {
      const thr = parseNonNegativeInt(req.body.lowStockThreshold);
      if (thr === null) {
        res.status(400).json({ error: 'Batas stok rendah tidak valid.' });
        return;
      }
      updates.lowStockThreshold = thr;
    }
    if (req.body?.unit !== undefined) {
      updates.unit = cleanText(req.body.unit, 40) || existing.unit;
    }
    if (req.body?.imageUrl !== undefined) {
      const img = cleanText(req.body.imageUrl, 400);
      if (!isSafeImageUrl(img)) {
        res.status(400).json({ error: 'URL foto produk tidak valid.' });
        return;
      }
      updates.imageUrl = img;
    }
    if (req.body?.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
    }

    const updated = await db.transaction(async (tx) => {
      if (req.body?.stock !== undefined) {
        const nextStock = parseNonNegativeInt(req.body.stock);
        if (nextStock === null) {
          throw new CheckoutValidationError('Stok tidak boleh bernilai negatif.');
        }
        updates.stock = nextStock;
        const delta = nextStock - existing.stock;
        if (delta !== 0) {
          await tx.insert(inventoryLogs).values({
            productId: id,
            changeType: delta > 0 ? 'restock' : 'adjustment',
            quantityDelta: delta,
            stockBefore: existing.stock,
            stockAfter: nextStock,
            note: cleanText(req.body?.stockNote, 200) || 'Pembaruan stok dari admin',
            actorUid: req.dbUser!.uid,
          });
        }
      }

      const [row] = await tx.update(products).set(updates).where(eq(products.id, id)).returning();
      return row;
    });

    res.json({ product: updated });
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleRouteError(res, 'PATCH /api/admin/products/:id failed', error, 'Gagal memperbarui produk.');
  }
});

// Soft delete / deactivate product (Blueprint p. 10)
app.delete('/api/admin/products/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID produk tidak valid.' });
      return;
    }
    const [updated] = await db
      .update(products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    res.json({ product: updated, deactivated: true });
  } catch (error) {
    handleRouteError(res, 'DELETE /api/admin/products/:id failed', error, 'Gagal menonaktifkan produk.');
  }
});

// Stock adjustment endpoint
app.post('/api/admin/inventory/adjust', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const productId = parsePositiveInt(req.body?.productId);
    const mode = cleanText(req.body?.mode, 20); // 'restock' | 'set' | 'subtract'
    const amount = parseNonNegativeInt(req.body?.amount);
    const note = cleanText(req.body?.note, 200) || 'Penyesuaian stok manual';

    if (!productId || amount === null) {
      res.status(400).json({ error: 'Produk dan jumlah stok wajib diisi.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);
      if (!existing) throw new CheckoutValidationError('Produk tidak ditemukan.');

      let nextStock = existing.stock;
      let changeType: 'restock' | 'adjustment' = 'adjustment';
      if (mode === 'restock') {
        nextStock = existing.stock + amount;
        changeType = 'restock';
      } else if (mode === 'subtract') {
        if (amount > existing.stock) {
          throw new CheckoutValidationError('Pengurangan melebihi stok saat ini.');
        }
        nextStock = existing.stock - amount;
        changeType = 'adjustment';
      } else {
        nextStock = amount;
        changeType = amount >= existing.stock ? 'restock' : 'adjustment';
      }

      const [updated] = await tx
        .update(products)
        .set({ stock: nextStock, updatedAt: new Date() })
        .where(eq(products.id, productId))
        .returning();

      const [log] = await tx
        .insert(inventoryLogs)
        .values({
          productId,
          changeType,
          quantityDelta: nextStock - existing.stock,
          stockBefore: existing.stock,
          stockAfter: nextStock,
          note,
          actorUid: req.dbUser!.uid,
        })
        .returning();

      return { product: updated, log };
    });

    res.json(result);
  } catch (error) {
    if (error instanceof CheckoutValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    handleRouteError(res, 'POST /api/admin/inventory/adjust failed', error, 'Gagal menyesuaikan stok.');
  }
});

app.get('/api/admin/inventory/logs', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: inventoryLogs.id,
        productId: inventoryLogs.productId,
        productName: products.name,
        productUnit: products.unit,
        orderId: inventoryLogs.orderId,
        orderCode: orders.orderCode,
        changeType: inventoryLogs.changeType,
        quantityDelta: inventoryLogs.quantityDelta,
        stockBefore: inventoryLogs.stockBefore,
        stockAfter: inventoryLogs.stockAfter,
        note: inventoryLogs.note,
        actorUid: inventoryLogs.actorUid,
        createdAt: inventoryLogs.createdAt,
      })
      .from(inventoryLogs)
      .innerJoin(products, eq(inventoryLogs.productId, products.id))
      .leftJoin(orders, eq(inventoryLogs.orderId, orders.id))
      .orderBy(desc(inventoryLogs.createdAt))
      .limit(120);

    res.json({
      logs: rows.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    handleRouteError(res, 'GET /api/admin/inventory/logs failed', error, 'Gagal memuat riwayat stok.');
  }
});

// Admin Categories CRUD
app.get('/api/admin/categories', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const cats = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    res.json({ categories: cats });
  } catch (error) {
    handleRouteError(res, 'GET /api/admin/categories failed', error, 'Gagal memuat kategori.');
  }
});

app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const name = cleanText(req.body?.name, 80);
    const description = cleanText(req.body?.description, 200);
    const sortOrder = parseNonNegativeInt(req.body?.sortOrder) ?? 10;
    if (!name) {
      res.status(400).json({ error: 'Nama kategori wajib diisi.' });
      return;
    }
    const slug = slugifyText(name);
    if (!slug) {
      res.status(400).json({ error: 'Nama kategori tidak valid.' });
      return;
    }

    const dup = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1);
    if (dup.length > 0) {
      res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });
      return;
    }

    const [created] = await db
      .insert(categories)
      .values({ name, slug, description, sortOrder, isActive: true })
      .returning();
    res.status(201).json({ category: created });
  } catch (error) {
    handleRouteError(res, 'POST /api/admin/categories failed', error, 'Gagal menambah kategori.');
  }
});

app.patch('/api/admin/categories/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = parsePositiveInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'ID kategori tidak valid.' });
      return;
    }
    const name = req.body?.name !== undefined ? cleanText(req.body.name, 80) : undefined;
    const description =
      req.body?.description !== undefined ? cleanText(req.body.description, 200) : undefined;
    const sortOrder =
      req.body?.sortOrder !== undefined ? parseNonNegativeInt(req.body.sortOrder) : undefined;
    const isActive =
      req.body?.isActive !== undefined ? Boolean(req.body.isActive) : undefined;

    const updates: Partial<typeof categories.$inferInsert> = {};
    if (name !== undefined) {
      if (!name) {
        res.status(400).json({ error: 'Nama kategori tidak boleh kosong.' });
        return;
      }
      const nextSlug = slugifyText(name);
      const dup = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.slug, nextSlug), ne(categories.id, id)))
        .limit(1);
      if (dup.length > 0) {
        res.status(409).json({ error: 'Nama kategori sudah dipakai.' });
        return;
      }
      updates.name = name;
      updates.slug = nextSlug;
    }
    if (description !== undefined) updates.description = description;
    if (sortOrder !== null && sortOrder !== undefined) updates.sortOrder = sortOrder;
    if (isActive !== undefined) updates.isActive = isActive;

    const [updated] = await db
      .update(categories)
      .set(updates)
      .where(eq(categories.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ category: updated });
  } catch (error) {
    handleRouteError(res, 'PATCH /api/admin/categories/:id failed', error, 'Gagal memperbarui kategori.');
  }
});

// Admin Store Settings
app.patch('/api/admin/settings', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const storeName = cleanText(req.body?.storeName, 80) || 'WarungKu';
    const tagline = cleanText(req.body?.tagline, 200);
    const phone = cleanText(req.body?.phone, 40);
    const address = cleanText(req.body?.address, 300);
    const openingHours = cleanText(req.body?.openingHours, 120);
    const pickupEnabled = req.body?.pickupEnabled !== undefined ? Boolean(req.body.pickupEnabled) : true;
    const deliveryEnabled =
      req.body?.deliveryEnabled !== undefined ? Boolean(req.body.deliveryEnabled) : true;
    const deliveryFee = parseNonNegativeInt(req.body?.deliveryFee) ?? 5000;
    const bankInfo = cleanText(req.body?.bankInfo, 200);

    const [updated] = await db
      .insert(storeSettings)
      .values({
        id: 1,
        storeName,
        tagline,
        phone,
        address,
        openingHours,
        pickupEnabled,
        deliveryEnabled,
        deliveryFee,
        bankInfo,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: storeSettings.id,
        set: {
          storeName,
          tagline,
          phone,
          address,
          openingHours,
          pickupEnabled,
          deliveryEnabled,
          deliveryFee,
          bankInfo,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ settings: updated });
  } catch (error) {
    handleRouteError(res, 'PATCH /api/admin/settings failed', error, 'Gagal menyimpan pengaturan warung.');
  }
});

// Fallback for unknown API routes
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`WarungKu server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
