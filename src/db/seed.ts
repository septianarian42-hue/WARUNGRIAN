import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { categories, inventoryLogs, products, storeSettings } from './schema.ts';
import { slugifyText } from '../shared/rules.ts';

const INITIAL_CATEGORIES = [
  { name: 'Beras', slug: 'beras', description: 'Beras pulen, pandan wangi, dan beras harian', sortOrder: 1 },
  { name: 'Minyak', slug: 'minyak', description: 'Minyak goreng botol, pouch, dan margarin', sortOrder: 2 },
  { name: 'Gula', slug: 'gula', description: 'Gula pasir putih dan gula aren', sortOrder: 3 },
  { name: 'Telur', slug: 'telur', description: 'Telur ayam negeri dan kampung segar', sortOrder: 4 },
  { name: 'Tepung', slug: 'tepung', description: 'Tepung terigu, beras, dan tapioka', sortOrder: 5 },
  { name: 'Mi Instan', slug: 'mi-instan', description: 'Mi goreng dan kuah satuan maupun dus', sortOrder: 6 },
  { name: 'Garam & Bumbu', slug: 'garam-bumbu', description: 'Garam, kecap, saus, dan rempah dapur', sortOrder: 7 },
  { name: 'Kebutuhan Rumah', slug: 'kebutuhan-rumah', description: 'Sabun, deterjen, dan pembersih rumah', sortOrder: 8 },
];

const INITIAL_PRODUCTS = [
  // Beras
  {
    categorySlug: 'beras',
    name: 'Beras Premium 5 kg',
    price: 75000,
    stock: 24,
    lowStockThreshold: 5,
    unit: 'karung 5 kg',
    imageUrl: '/src/assets/images/product_beras_premium_1798371298719.jpg',
    description: 'Beras putih pulen pilihan tanpa pemutih, cocok untuk nasi harian keluarga.',
  },
  {
    categorySlug: 'beras',
    name: 'Beras Pandan Wangi 1 kg',
    price: 18500,
    stock: 30,
    lowStockThreshold: 6,
    unit: 'kg',
    imageUrl: '/src/assets/images/product_beras_premium_1798371298719.jpg',
    description: 'Aroma wangi alami, tekstur lembut dan pulen saat dimasak.',
  },
  {
    categorySlug: 'beras',
    name: 'Beras Medium Cianjur 5 kg',
    price: 68000,
    stock: 4,
    lowStockThreshold: 5,
    unit: 'karung 5 kg',
    imageUrl: '/src/assets/images/product_beras_premium_1798371298719.jpg',
    description: 'Beras hemat berkualitas untuk kebutuhan memasak setiap hari.',
  },
  // Minyak
  {
    categorySlug: 'minyak',
    name: 'Minyak Goreng 1 L',
    price: 18000,
    stock: 36,
    lowStockThreshold: 8,
    unit: 'botol 1 L',
    imageUrl: '/src/assets/images/product_minyak_goreng_1798371299722.jpg',
    description: 'Minyak goreng jernih dua kali penyaringan untuk hasil gorengan renyah.',
  },
  {
    categorySlug: 'minyak',
    name: 'Minyak Goreng Pouch 2 L',
    price: 35000,
    stock: 22,
    lowStockThreshold: 6,
    unit: 'pouch 2 L',
    imageUrl: '/src/assets/images/product_minyak_goreng_1798371299722.jpg',
    description: 'Kemasan isi ulang hemat 2 liter untuk stok dapur mingguan.',
  },
  {
    categorySlug: 'minyak',
    name: 'Margarin Serbaguna 200 g',
    price: 9500,
    stock: 18,
    lowStockThreshold: 5,
    unit: 'pack 200 g',
    imageUrl: '',
    description: 'Margarin gurih untuk menumis, olesan roti, dan membuat kue.',
  },
  // Gula
  {
    categorySlug: 'gula',
    name: 'Gula Pasir Putih 1 kg',
    price: 17500,
    stock: 28,
    lowStockThreshold: 6,
    unit: 'kg',
    imageUrl: '/src/assets/images/product_gula_tepung_1798371301457.jpg',
    description: 'Gula pasir kristal putih tebu asli, bersih dan cepat larut.',
  },
  {
    categorySlug: 'gula',
    name: 'Gula Pasir Kemasan 500 g',
    price: 9500,
    stock: 20,
    lowStockThreshold: 5,
    unit: 'pack 500 g',
    imageUrl: '/src/assets/images/product_gula_tepung_1798371301457.jpg',
    description: 'Ukuran praktis untuk kebutuhan teh, kopi, dan masakan rumah.',
  },
  {
    categorySlug: 'gula',
    name: 'Gula Merah Aren 500 g',
    price: 15000,
    stock: 3,
    lowStockThreshold: 5,
    unit: 'pack 500 g',
    imageUrl: '',
    description: 'Gula aren cetak harum untuk kolak, jamu, dan bumbu masakan tradisional.',
  },
  // Telur
  {
    categorySlug: 'telur',
    name: 'Telur Ayam 1 kg',
    price: 28000,
    stock: 19,
    lowStockThreshold: 5,
    unit: 'kg',
    imageUrl: '/src/assets/images/product_telur_ayam_1798371302471.jpg',
    description: 'Telur ayam negeri segar pilihan (±15–16 butir per kg).',
  },
  {
    categorySlug: 'telur',
    name: 'Telur Ayam 500 g',
    price: 14500,
    stock: 16,
    lowStockThreshold: 4,
    unit: 'pack 500 g',
    imageUrl: '/src/assets/images/product_telur_ayam_1798371302471.jpg',
    description: 'Paket setengah kilo pas untuk kebutuhan sarapan 2–3 hari.',
  },
  {
    categorySlug: 'telur',
    name: 'Telur Ayam Kampung 10 Butir',
    price: 32000,
    stock: 0,
    lowStockThreshold: 4,
    unit: 'tray 10 butir',
    imageUrl: '/src/assets/images/product_telur_ayam_1798371302471.jpg',
    description: 'Telur ayam kampung kuning pekat, cocok untuk jamu dan MPASI.',
  },
  // Tepung
  {
    categorySlug: 'tepung',
    name: 'Tepung Terigu Serbaguna 1 kg',
    price: 13500,
    stock: 25,
    lowStockThreshold: 5,
    unit: 'kg',
    imageUrl: '/src/assets/images/product_gula_tepung_1798371301457.jpg',
    description: 'Terigu protein sedang untuk gorengan, roti, dan aneka kue.',
  },
  {
    categorySlug: 'tepung',
    name: 'Tepung Beras 500 g',
    price: 8500,
    stock: 14,
    lowStockThreshold: 4,
    unit: 'pack 500 g',
    imageUrl: '',
    description: 'Tepung beras halus murni untuk peyek, serabi, dan kue tradisional.',
  },
  {
    categorySlug: 'tepung',
    name: 'Tepung Tapioka 500 g',
    price: 7500,
    stock: 15,
    lowStockThreshold: 4,
    unit: 'pack 500 g',
    imageUrl: '',
    description: 'Tepung singkong kenyal untuk bakso, cireng, dan pengental saus.',
  },
  // Mi Instan
  {
    categorySlug: 'mi-instan',
    name: 'Mi Instan Goreng',
    price: 3500,
    stock: 120,
    lowStockThreshold: 20,
    unit: 'bungkus',
    imageUrl: '',
    description: 'Mi instan goreng gurih lengkap dengan bumbu minyak, kecap, dan bawang goreng.',
  },
  {
    categorySlug: 'mi-instan',
    name: 'Mi Instan Kuah Ayam Bawang',
    price: 3500,
    stock: 96,
    lowStockThreshold: 20,
    unit: 'bungkus',
    imageUrl: '',
    description: 'Kuah kaldu ayam bawang hangat, cepat saji dalam 3 menit.',
  },
  {
    categorySlug: 'mi-instan',
    name: 'Mi Instan Goreng 1 Dus (40 bks)',
    price: 122000,
    stock: 7,
    lowStockThreshold: 3,
    unit: 'dus',
    imageUrl: '',
    description: 'Pembelian satu dus lebih hemat untuk stok rumah atau usaha makan.',
  },
  // Garam & Bumbu
  {
    categorySlug: 'garam-bumbu',
    name: 'Garam Halus Beryodium 250 g',
    price: 3000,
    stock: 40,
    lowStockThreshold: 10,
    unit: 'bungkus',
    imageUrl: '/src/assets/images/product_bumbu_dapur_1798371302272.jpg',
    description: 'Garam dapur halus beryodium untuk kebutuhan memasak sehari-hari.',
  },
  {
    categorySlug: 'garam-bumbu',
    name: 'Kecap Manis Botol 275 ml',
    price: 16000,
    stock: 20,
    lowStockThreshold: 5,
    unit: 'botol',
    imageUrl: '/src/assets/images/product_bumbu_dapur_1798371302272.jpg',
    description: 'Kecap manis kedelai hitam kental dengan rasa manis gurih seimbang.',
  },
  {
    categorySlug: 'garam-bumbu',
    name: 'Saus Sambal Botol 335 ml',
    price: 15500,
    stock: 15,
    lowStockThreshold: 5,
    unit: 'botol',
    imageUrl: '/src/assets/images/product_bumbu_dapur_1798371302272.jpg',
    description: 'Saus sambal pedas segar dari cabai pilihan untuk pelengkap lauk.',
  },
  // Kebutuhan Rumah
  {
    categorySlug: 'kebutuhan-rumah',
    name: 'Sabun Cuci Piring 750 ml',
    price: 14500,
    stock: 18,
    lowStockThreshold: 5,
    unit: 'pouch',
    imageUrl: '',
    description: 'Cairan cuci piring aroma jeruk nipis efektif mengangkat lemak membandel.',
  },
  {
    categorySlug: 'kebutuhan-rumah',
    name: 'Deterjen Bubuk 800 g',
    price: 19000,
    stock: 14,
    lowStockThreshold: 4,
    unit: 'bungkus',
    imageUrl: '',
    description: 'Deterjen bersih cemerlang dengan wangi tahan lama untuk cucian harian.',
  },
  {
    categorySlug: 'kebutuhan-rumah',
    name: 'Tisu Wajah 250 Lembar',
    price: 12000,
    stock: 22,
    lowStockThreshold: 5,
    unit: 'pack',
    imageUrl: '',
    description: 'Tisu lembut 2 ply serbaguna untuk meja makan dan ruang keluarga.',
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      console.error('Database seed failed:', err);
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // Ensure store settings row exists
  const existingSettings = await db
    .select({ id: storeSettings.id })
    .from(storeSettings)
    .where(eq(storeSettings.id, 1))
    .limit(1);

  if (existingSettings.length === 0) {
    await db
      .insert(storeSettings)
      .values({
        id: 1,
        storeName: 'WarungKu',
        tagline: 'Pilih bahan pokok dari rumah, pantau stok terbaru, lalu ambil saat pesanan siap.',
        phone: '0812-3456-7890',
        address: 'Jl. Melati No. 12, RT 03/RW 04, Kelurahan Sukamaju',
        openingHours: 'Setiap hari, 06.30 - 21.00 WIB',
        pickupEnabled: true,
        deliveryEnabled: true,
        deliveryFee: 5000,
        bankInfo: 'BCA 1234567890 a.n. WarungKu Sembako',
      })
      .onConflictDoNothing();
  }

  // Upsert initial categories idempotently
  const categoryMap = new Map<string, number>();
  for (const cat of INITIAL_CATEGORIES) {
    await db.insert(categories).values(cat).onConflictDoNothing();
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, cat.slug))
      .limit(1);
    if (row) categoryMap.set(cat.slug, row.id);
  }

  // Only seed sample products when catalog is completely empty
  const existingProducts = await db.select({ id: products.id }).from(products).limit(1);
  if (existingProducts.length > 0) {
    return;
  }

  for (const item of INITIAL_PRODUCTS) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) continue;
    const slug = slugifyText(`${item.name}-${item.unit}`);
    const [inserted] = await db
      .insert(products)
      .values({
        categoryId,
        name: item.name,
        slug,
        description: item.description,
        price: item.price,
        stock: item.stock,
        lowStockThreshold: item.lowStockThreshold,
        unit: item.unit,
        imageUrl: item.imageUrl,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      await db.insert(inventoryLogs).values({
        productId: inserted.id,
        changeType: 'initial',
        quantityDelta: inserted.stock,
        stockBefore: 0,
        stockAfter: inserted.stock,
        note: 'Stok awal katalog contoh',
        actorUid: 'seed',
      });
    }
  }
}
