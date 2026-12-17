# Merchant data privacy in the super admin portal

Merchant business data is **encrypted in the super admin portal** (`/superadmin`). The value is never
sent to the browser: pages show a lock and a short fingerprint, e.g. `🔒 enc·3f9a1c` (the same value
always has the same fingerprint, so repeats are recognisable without being readable). Amounts show `₹ •••••`.
The storefront and the merchant dashboard are unchanged.

## What is encrypted

| Page | Encrypted |
|---|---|
| Dashboard → Latest orders | customer name, order total |
<<<<<<< HEAD
| Dashboard → What is happening, Live activity | shopper names, product titles, order totals, subscriber emails, quoted products |
=======
>>>>>>> origin/main
| Orders | customer name and email, order total |
| Order detail | item names and variants, unit prices, quantities, line amounts, subtotal, shipping, discount and its code, tax, total; customer name, email, phone, shipping address |
| Products | product title (and its storefront link), image, price, stock; title in the delete confirmation |
| Stores | GMV (revenue) per store |
| Store detail | GMV; latest orders' customer names and totals; product titles, collections and stock; contact email, phone, address, state and GSTIN (the edit form appears only when revealed) |
| Discount codes | the code (also **AES-256-GCM encrypted** inside the Switch off / Delete buttons), discount value and minimum order |
| Shoppers | shopper name, email and phone (also in confirmation dialogs) |
| Sessions → Shoppers | shopper name and email |
| Audit log + CSV export (also /admin's audit log) | product titles, customer details, discount codes and store contact details inside entries, including older entries |

New audit entries no longer store product titles, discount codes (stored as a fingerprint) or store contact details.

## What stays visible (needed to run the platform)

Store names, subdomains, plans, status, KYC status, counts (products, orders, …), product and order status,
IDs, payment methods enabled, platform-wide totals (GMV, MRR), merchant and staff accounts (Users), plans and
pricing, plugins, templates. **KYC** keeps contact details and GSTIN visible because they are needed to verify a merchant.

## Reveal merchant data

Store page or order page → **Reveal merchant data** → reason (10–300 characters).
- Shows that one store's data in plain form, to **you only** (this sign-in), for **15 minutes**.
- The reason is saved in the audit log (`privacy.revealed`); **Encrypt again now** ends it early (`privacy.hidden`).
- Permissions are stored in MongoDB (`privacyreveals`) and deleted automatically when they expire.

Keys are derived from `SESSION_SECRET`; no new setting is needed. Changing `SESSION_SECRET` only changes the
fingerprints (nothing stored needs re-encrypting).

## Files
New: `src/lib/security/privacy.ts`, `src/components/superadmin/sealed.tsx`, this file.
Changed: `src/lib/db/models/index.ts` (PrivacyReveal model), `src/lib/security/audit.ts`,
`src/lib/services/platform.ts` (shopper sessions include storeId), `src/actions/superadmin-portal.ts`,
`src/components/superadmin/flash.tsx`, and the super admin pages: dashboard, orders, order detail, products,
stores, store detail, discounts, shoppers, sessions.
