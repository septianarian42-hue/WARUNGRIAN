import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  canTransitionOrderStatus,
  formatOrderCode,
  formatRupiah,
  getAllowedNextStatuses,
  getStockLevel,
  isSafeImageUrl,
  isValidPaymentMethodForDelivery,
  shouldRestoreStockOnTransition,
  slugifyText,
  validateOrderQuantity,
} from './rules.ts';

test('order state machine allows valid pickup flow', () => {
  assert.equal(canTransitionOrderStatus('pending', 'confirmed', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'processing', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('processing', 'ready_for_pickup', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('processing', 'on_delivery', 'pickup'), false);
  assert.equal(canTransitionOrderStatus('ready_for_pickup', 'completed', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('completed', 'cancelled', 'pickup'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'confirmed', 'pickup'), false);
});

test('order state machine allows valid delivery flow', () => {
  assert.deepEqual(getAllowedNextStatuses('processing', 'delivery'), ['on_delivery', 'cancelled']);
  assert.equal(canTransitionOrderStatus('processing', 'on_delivery', 'delivery'), true);
  assert.equal(canTransitionOrderStatus('processing', 'ready_for_pickup', 'delivery'), false);
  assert.equal(canTransitionOrderStatus('on_delivery', 'completed', 'delivery'), true);
});

test('stock restoration triggers only once on valid cancellation', () => {
  assert.equal(shouldRestoreStockOnTransition('pending', 'cancelled'), true);
  assert.equal(shouldRestoreStockOnTransition('processing', 'cancelled'), true);
  assert.equal(shouldRestoreStockOnTransition('cancelled', 'cancelled'), false);
  assert.equal(shouldRestoreStockOnTransition('completed', 'cancelled'), false);
  assert.equal(shouldRestoreStockOnTransition('pending', 'confirmed'), false);
});

test('cart totals match blueprint example order ORD-0001', () => {
  const result = calculateCartTotals(
    [
      { price: 75000, quantity: 1 }, // Beras 5 kg
      { price: 18000, quantity: 2 }, // Minyak goreng 1 L
      { price: 28000, quantity: 1 }, // Telur ayam 1 kg
    ],
    'pickup',
    5000,
  );
  assert.equal(result.subtotal, 139000);
  assert.equal(result.deliveryFee, 0);
  assert.equal(result.totalAmount, 139000);
  assert.equal(result.itemCount, 4);

  const deliveryResult = calculateCartTotals([{ price: 75000, quantity: 1 }], 'delivery', 5000);
  assert.equal(deliveryResult.deliveryFee, 5000);
  assert.equal(deliveryResult.totalAmount, 80000);
});

test('quantity validation blocks zero, negative, non-integer, and over-stock', () => {
  assert.equal(validateOrderQuantity(0, 10).ok, false);
  assert.equal(validateOrderQuantity(-1, 10).ok, false);
  assert.equal(validateOrderQuantity(1.5, 10).ok, false);
  assert.equal(validateOrderQuantity(1, 0).ok, false);
  assert.equal(validateOrderQuantity(11, 10).ok, false);
  assert.deepEqual(validateOrderQuantity(3, 10), { ok: true, quantity: 3 });
});

test('payment method matches delivery method', () => {
  assert.equal(isValidPaymentMethodForDelivery('pay_at_pickup', 'pickup'), true);
  assert.equal(isValidPaymentMethodForDelivery('pay_at_pickup', 'delivery'), false);
  assert.equal(isValidPaymentMethodForDelivery('cod', 'delivery'), true);
  assert.equal(isValidPaymentMethodForDelivery('cod', 'pickup'), false);
  assert.equal(isValidPaymentMethodForDelivery('bank_transfer', 'pickup'), true);
  assert.equal(isValidPaymentMethodForDelivery('bank_transfer', 'delivery'), true);
});

test('helpers format order code, stock level, slug, safe url, and rupiah', () => {
  assert.equal(formatOrderCode(1), 'ORD-0001');
  assert.equal(formatOrderCode(12345), 'ORD-12345');
  assert.equal(getStockLevel(0, 5), 'out_of_stock');
  assert.equal(getStockLevel(3, 5), 'low_stock');
  assert.equal(getStockLevel(6, 5), 'in_stock');
  assert.equal(slugifyText('Garam & Bumbu Dapur!'), 'garam-bumbu-dapur');
  assert.equal(isSafeImageUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.com/item.jpg'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('//evil.com/x.png'), false);
  assert.ok(formatRupiah(139000).includes('139.000'));
});
