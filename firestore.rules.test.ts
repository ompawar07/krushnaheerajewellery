/**
 * KrushnaHeera Jewellery — Firestore Rules Verification Matrix
 * Documents the Dirty Dozen adversarial checks against firestore.rules.
 * Run with @firebase/rules-unit-testing against the Firebase Emulator Suite.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 'DD-01',
    collection: 'metalRates',
    action: 'create',
    actor: 'customer',
    payload: { id: 'rate-hack', gold22kPerGram: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    collection: 'admins',
    action: 'create',
    actor: 'customer',
    payload: { uid: 'cust-1', email: 'cust@example.com', role: 'super_admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    collection: 'users',
    action: 'update',
    actor: 'customer',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    collection: 'users',
    action: 'get',
    actor: 'customerA_reading_customerB',
    payload: {},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    collection: 'orders',
    action: 'create',
    actor: 'customer',
    payload: { status: 'Delivered', paymentStatus: 'Paid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    collection: 'orders',
    action: 'update',
    actor: 'customer',
    payload: { grandTotal: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    collection: 'products',
    action: 'create',
    actor: 'unverified_admin_email_spoof',
    payload: { id: 'fake-prod', name: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    collection: 'products',
    action: 'create',
    actor: 'admin_with_invalid_id',
    payload: { docId: 'invalid id with spaces $$' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    collection: 'orders',
    action: 'list',
    actor: 'customer_unscoped_query',
    payload: {},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    collection: 'offlineSales',
    action: 'list',
    actor: 'customer',
    payload: {},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    collection: 'enquiries',
    action: 'list',
    actor: 'customer',
    payload: {},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    collection: 'orderItems',
    action: 'create',
    actor: 'customer_orphan_orderId',
    payload: { orderId: 'nonexistent-order' },
    expected: 'PERMISSION_DENIED',
  },
] as const;
