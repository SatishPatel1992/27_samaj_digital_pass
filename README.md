# 27 Samaj Digital Pass — Node.js starter

Backend starter for the **વડીલ વંદના** digital pass workflow. Uses Node.js 18+, Express, MySQL, Razorpay, PDFKit and QRCode.

## Included
- Family registration and server-side amount calculation: lunch ₹30/person, dinner ₹70/person (stored in paise).
- Razorpay order creation; server-side signature check and payment fetch; pass is issued only for a captured payment with matching order and amount.
- PDF pass with separate lunch/dinner QR tokens. Only SHA-256 token hashes are stored in MySQL.
- Meal redemption with transaction and row lock; prevents redemption beyond the purchased entitlement.
- Health endpoint and basic rate limiting.

## Setup
1. Create a new GoDaddy subdomain and separate MySQL database.
2. Import `database/schema.sql` using phpMyAdmin.
3. Copy `.env.example` to `.env` and enter database and Razorpay TEST credentials.
4. Run `npm install`.
5. In cPanel > Setup Node.js App, select Node 18+, set application root to this folder, startup file to `src/server.js`, and set environment to production.
6. Restart the app and test `https://your-subdomain/health`.
7. Test registration/payment/pass/scanning before enabling Razorpay Live Mode.

## API
- `POST /api/registrations` — `{familyName,village,whatsapp,email,lunchQty,dinnerQty}`
- `GET /api/registrations/:id`
- `POST /api/payments/create-order` — `{familyId}`
- `POST /api/payments/verify` — `{familyId,razorpay_order_id,razorpay_payment_id,razorpay_signature}`
- `GET /api/passes/:familyId/pdf`
- `POST /api/meals/redeem` — `{token,mealType:"LUNCH"|"DINNER",quantity,volunteerName}`

## Important before production
This is a starter scaffold, not a complete production system. Add admin/volunteer authentication and roles, protect PDF downloads and redemption API, implement Razorpay webhook raw-body signature verification plus idempotent captured-event processing, add audit logs/reports/refunds, and test concurrent scans and payment retries. Add WhatsApp Cloud API sender, approved template, consent, delivery logs and retries after Meta setup. Add scanner/front-end UI. PDF generation currently occurs after DB commit; implement a recoverable pass-generation job so a filesystem failure cannot leave a paid family without a PDF.

The webhook route and WhatsApp integration are not implemented in this starter. Never expose the meal redemption endpoint publicly without authentication.

## Physical pass separation
This application is for digital passes only. Physical paper registration, paper payment records and paper meal registers remain separate and must not use this QR scanner or digital database.

## Secrets
Never commit `.env` or API secrets to GitHub. Rotate any Razorpay secret previously shared in chat and use newly generated credentials.
