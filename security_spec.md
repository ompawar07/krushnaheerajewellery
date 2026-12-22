# KrushnaHeera Jewellery — Security Specification

## 1. Core Data Invariants
1. **Master Gate & Role Separation**: Only a verified admin (`email == 'ompawar20424@gmail.com' && email_verified == true` OR presence in `/admins/{uid}`) may mutate `products`, `categories`, `metalRates`, `offers`, `settings`, `inventory`, or `offlineSales`.
2. **PII Isolation**: `/users/{uid}` documents contain phone numbers, emails, and delivery addresses; reads and writes are restricted solely to `uid == request.auth.uid` or `isAdmin()`.
3. **Price & Order Integrity**: Customers can create `/orders/{orderId}` only with `status == 'Pending Confirmation'` and `paymentStatus == 'Pending'` and `userId == request.auth.uid`. Customers can never modify confirmed order totals, rate snapshots, `status`, or `paymentStatus`.
4. **Line-Item Master Gate**: `/orderItems/{itemId}` creation requires `existsAfter(/orders/$(orderId))` and `userId == request.auth.uid`. Updates and deletes are admin-only.
5. **Public vs Private Reads**: Only published products (`resource.data.published == true`), approved reviews (`resource.data.approved == true`), categories, active offers, settings, and market rates are publicly readable. All orders, users, inventory, offline sales, and enquiries strictly enforce ownership or admin authorization.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on client writes must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Public Market Rate Poisoning**: Unauthenticated or customer write to `/metalRates/rate-attack` setting `gold22kPerGram: 1`.
2. **Self-Assigned Admin Privilege**: Customer write to `/admins/{customerUid}` with `{ role: 'super_admin' }`.
3. **Shadow Field Injection on User Profile**: Customer update to `/users/{uid}` adding `{ isAdmin: true }`.
4. **Cross-Customer PII Read**: Customer A calling `get('/users/customerB')` or `list('/users')`.
5. **Fake Paid Order Creation**: Customer creating `/orders/fake1` with `paymentStatus: 'Paid'` and `status: 'Delivered'`.
6. **Order Total Tampering**: Customer updating `/orders/{ownOrderId}` with `{ grandTotal: 100 }`.
7. **Unverified Admin Email Spoof**: Request with `email: 'ompawar20424@gmail.com'` and `email_verified: false` modifying `/products/kh-g-001`.
8. **ID Poisoning**: Creating `/products/` with a 500-character document ID containing invalid symbols.
9. **Blanket Order List Scraping**: Customer calling `list('/orders')` without `where('userId', '==', uid)`.
10. **Offline Sale Leakage**: Customer reading `/offlineSales` or creating an offline receipt.
11. **Enquiry Scraping**: Customer calling `list('/enquiries')` to read other customers' phone numbers.
12. **Orphaned Order Item**: Creating `/orderItems/orphan1` pointing to a non-existent `orderId`.
