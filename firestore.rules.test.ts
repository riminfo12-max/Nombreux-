/**
 * Security Rules Verification Spec ("Dirty Dozen" Adversarial Test Cases)
 * Verifies all 12 attack vectors against DRAFT_firestore.rules / firestore.rules
 * are structurally denied by the Eight Pillars ruleset.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'users' | 'couriers' | 'orders' | 'reviews';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated order creation',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_anon_1', userId: 'anon', status: 'pending' },
  },
  {
    id: 2,
    name: 'Identity spoofing on order creation',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_spoof_2', userId: 'victim_uid', status: 'pending' },
  },
  {
    id: 3,
    name: 'Unverified email order write',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_unverified_3', emailVerified: false, status: 'pending' },
  },
  {
    id: 4,
    name: 'Shadow / ghost field injection on order',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_ghost_4', isAdmin: true, discountOverride: 100 },
  },
  {
    id: 5,
    name: 'State shortcutting on order create (directly delivered)',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_shortcut_5', status: 'delivered', routeProgress: 100 },
  },
  {
    id: 6,
    name: 'Terminal state tampering (revert delivered order)',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'ord_terminal_6', status: 'pending', routeProgress: 0 },
  },
  {
    id: 7,
    name: 'PII cross-user read on user profile',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { targetUid: 'other_user_uid', requesterUid: 'attacker_uid' },
  },
  {
    id: 8,
    name: 'Blanket unfiltered list query on orders',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { queryFilter: 'none' },
  },
  {
    id: 9,
    name: 'Fake review without delivered order',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'rev_fake_9', orderId: 'non_existent_order', deliveryRating: 5 },
  },
  {
    id: 10,
    name: 'Out-of-bounds rating poisoning',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'rev_poison_10', deliveryRating: 99, courierRating: 0 },
  },
  {
    id: 11,
    name: 'Oversized document ID poisoning',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'a'.repeat(250) },
  },
  {
    id: 12,
    name: 'Timestamp forgery and unbounded highlights array',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'rev_time_12',
      createdAt: '2020-01-01T00:00:00Z',
      highlights: Array(20).fill('tag'),
    },
  },
];
