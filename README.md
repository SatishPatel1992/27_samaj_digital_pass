# 27 Samaj Ahmedabad — Community Website + Digital Pass

Modern-traditional responsive community website starter for Shri Sattavis Gam K.P. Patidar Samaj, Ahmedabad. Built with Node.js 18+, Express, MySQL, Razorpay Checkout, PDFKit and QRCode.

## Included in this build
- Responsive public website with Home, About, Activities, Events, Committee, Gallery, Contact and Digital Pass sections.
- Responsive navigation and Gujarati-inspired visual identity.
- Family registration form with village, WhatsApp, email, lunch and dinner quantities.
- Server-side amount calculation (₹30 lunch / ₹70 dinner).
- Razorpay order creation and server-side signature/payment-capture verification.
- PDF digital pass generation with separate lunch and dinner QR tokens.
- QR redemption API with database row lock and entitlement check.
- `/health` endpoint and static website hosting.

## Important content note
The website intentionally uses generic community descriptions and placeholder committee/contact/gallery content. Confirm official history, mission, office address, contact details, committee names/designations, buildings, events and photographs with the Samaj before publishing them as facts.

## Deploy to GoDaddy
1. Back up the current GitHub repository before replacing any files.
2. Merge this project into the existing repository. Preserve the GoDaddy-required `package-lock.json`; regenerate it with `npm install` after package changes and commit both package files.
3. Create a separate MySQL database and import `database/schema.sql` once.
4. Add the environment variables from `.env.example` in GoDaddy Secrets/Environment settings. Never commit `.env`.
5. Set `DB_*` values to the database credentials from GoDaddy.
6. Add Razorpay TEST credentials only. A previously shared secret should be rotated; use a newly generated secret.
7. Ensure the application root is served by Express and the subdomain points to this Node.js app.
8. Deploy to Preview first. Check `/`, `/health`, registration, order creation and payment verification.
9. Use Razorpay test cards/UPI test flows and reconcile test payments before live activation.

## APIs
- `POST /api/registrations`
- `POST /api/payments/create-order`
- `POST /api/payments/verify`
- `GET /api/passes/:id/pdf`
- `POST /api/meals/redeem`

## Critical production work still required
This is a functional website starter, not a fully production-ready community CMS or event payment system. Before live event use:
- Add admin login, role-based permissions, content management for committee/news/events/gallery/buildings and audit logs.
- Protect PDF downloads with expiring signed links or authenticated access; current family-ID PDF route is not sufficient for production.
- Add Razorpay webhook verification with raw-body signature checking, event-id idempotency, reconciliation and refund handling.
- Make pass/PDF issuance recoverable and idempotent if the database commits but PDF generation fails.
- Add volunteer authentication to meal redemption; do not expose `/api/meals/redeem` publicly.
- Add consent, Meta-approved WhatsApp template, PDF sending, delivery logs and retries.
- Add spam protection, privacy notice, terms, retention policy, backups and security review.
- Add real official images and verified Samaj information; do not use invented committee or contact details.

## Physical passes
This digital application is only for online digital passes. The separate paper-pass registration, collection and meal register process remains entirely manual and must not be entered into this digital scanner/database.
