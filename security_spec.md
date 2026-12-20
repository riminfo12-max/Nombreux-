# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Ownership (Orders & Profiles)**: Every `users/{userId}` document and `orders/{orderId}` document contains PII (`email`, `customerPhone`, `pickupAddress`, `dropoffAddress`) and may ONLY be read (`get`, `list`) or mutated by its owner (`uid == request.auth.uid`) or a verified admin.
2. **Verified Write Gate**: All client writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Order Lifecycle Integrity**: New orders must start at `status == 'pending'`, `hasReview == false`, and `routeProgress == 0`. Status transitions may only advance sequentially (`pending -> picked_up -> in_transit -> delivered`) or cancel from `pending`. Once `delivered` or `cancelled`, status is terminally locked (`delivered` orders may only flip `hasReview` from `false` to `true`).
4. **Review Provenance**: A `reviews/{reviewId}` document can ONLY be created by the authenticated owner of a `delivered` order in `orders/{orderId}` (`exists()` + `get()` verification), with numeric ratings strictly in `[1, 5]`, `highlights.size() <= 4`, and `isPublic == true`.
5. **Temporal Integrity & Path Hardening**: All `id` path parameters and foreign IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all `createdAt` / `updatedAt` fields must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Order Creation**: Anonymous request creating `/orders/ord_1` without auth token -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Order**: Authenticated user A creates `/orders/ord_2` with `userId: "user_B"` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/orders/ord_3` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: User injects `isAdmin: true` or `discountOverride: 100` in `/orders/ord_4` -> `PERMISSION_DENIED` (`hasOnly` check).
5. **State Shortcutting on Order Create**: User creates `/orders/ord_5` directly with `status: "delivered"` -> `PERMISSION_DENIED`.
6. **Terminal State Tampering**: User attempts to revert a `delivered` order back to `pending` -> `PERMISSION_DENIED`.
7. **PII Cross-User Read**: User A calls `get` or `list` on `/orders/ord_user_b` or `/users/user_b` -> `PERMISSION_DENIED`.
8. **Blanket Unfiltered List Query**: Client queries `/orders` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
9. **Fake Review Without Delivered Order**: User creates `/reviews/rev_1` referencing a non-existent or `pending` `orderId` -> `PERMISSION_DENIED`.
10. **Out-of-Bounds Rating Poisoning**: User submits `/reviews/rev_2` with `deliveryRating: 99` or `courierRating: 0` -> `PERMISSION_DENIED`.
11. **Oversized ID / Resource Poisoning**: User writes `/orders/<200-char-junk-id>` or `comment` > 600 chars -> `PERMISSION_DENIED`.
12. **Timestamp Forgery & Unbounded Array**: User submits `createdAt` in the past or `highlights` with 20 elements -> `PERMISSION_DENIED`.
