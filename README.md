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

## Information added from Invitation 2025 PDF
- Official name displayed: શ્રી સત્તાવીસ ગામ કડવા પાટીદાર સમાજ વિકાસ કેળવણી મંડળ, અમદાવાદ (Shri Sattavis Gam Kadva Patidar Samaj Vikas Kelavani Mandal, Ahmedabad).
- Added office-bearer names and roles as printed in the 2025 invitation: President, Vice President, Secretary, Joint Secretary, Treasurer and Internal Auditor.
- Added the 2025 Sneha Sammelan date and venue as a past-event archive entry: 28 December 2025, Shreeji Party Plot, behind Gokul Hotel, S.G. Highway, Gota, Ahmedabad.
- Added the 2025 invitation's event chairperson and inaugurator details.
- The PDF's page 6 contains 26 area-wise karobari representatives with personal mobile numbers and residential/business addresses. Those contact details are intentionally not published in the public website starter. Obtain consent and confirm current details before publishing a public directory.
- The invitation's 2025 meal token prices (₹20 lunch / ₹50 dinner) are historical. The current digital pass form retains the separately agreed current rates (₹30 lunch / ₹70 dinner). Confirm current event pricing before going live.
- Confirm all office-bearer names/roles remain current before publishing as current leadership.


## Correction to office-bearers
The office-bearer spellings and village names were corrected by rechecking the page 1 invitation image at high resolution: President Shri Shaileshbhai P. Patel (Mati); Secretary Shri Nikinbhai P. Patel (Sundarpur); Joint Secretary Shri Satishbhai B. Patel (Devpura); Internal Auditor Shri Rajubhai J. Patel (Khadata). Other entries remain as transcribed from page 1. Please confirm transliterations if the Samaj has preferred spellings.

## Latest content presentation update
- The full official Gujarati organisation name is displayed beside the logo in the site header.
- The Events section shows both સ્નેહ સંમેલન – ૨૦૨૫ (past event) and સ્નેહ સંમેલન – ૨૦૨૬ (upcoming; date and venue intentionally not assumed).
- Committee section is presented as general community leadership. Removed the PDF-source explanation and confirmation warning. The listed names still reflect the supplied invitation; replace them if the current committee has changed.
- Removed the event-specific chairperson/inaugurator block from the general committee section.


## 2026 programme and Karobari directory update
- Added a clickable 2026 Sneha Sammelan event card that opens the Gujarati programme schedule.
- Programme timings and items follow the supplied 2026 programme image; the 2:00–4:00 PM slot is updated to વડીલ વંદના.
- Replaced the previous English digital-pass form labels with Gujarati labels. The form keeps the same backend field names and existing Node.js/Razorpay API flow.
- Added a searchable directory of 26 area-wise Karobari names from page 6 of the 2025 invitation. Personal phone numbers and residential addresses are intentionally omitted from the public site.
- The directory transcriptions should be checked by the Samaj before final public launch, especially transliteration/spelling of village names.
- Meal rates remain the current agreed online pass rates in the app: lunch ₹30/person and dinner ₹70/person. The 2025 invitation's older rates are not used.


## Website updates for Sneha Sammelan 2026
- Clicking the “સ્નેહ સંમેલન – ૨૦૨૬” event card now opens the programme timeline section.
- The programme follows the 2025 invitation schedule (page 5): tea/breakfast 8:00–9:00 AM; sports 9:00 AM–12:00 PM; lunch 12:00–1:30 PM; welcome song and guest introduction 1:30–2:00 PM; main programme 2:00–4:00 PM. The previous year's “દિકરી પૂજન” is replaced with “વડીલ વંદના”.
- The same programme items are retained: guest introduction and welcome, President's address, annual report (Treasurer), guest speech, prize distribution, Chairman's address, vote of thanks, and dinner at 6:30 PM.
- The programme section includes a Gujarati “ઓનલાઇન ભોજન પાસ બુક કરો” link that scrolls to the existing digital pass form.
- Digital pass form labels, quantities, totals and key payment messages are in Gujarati. Existing API routes, form field names, Razorpay flow and server-side payment verification are retained.
- Added a searchable 26-member Karobari directory using area/name/village information from page 6 of the 2025 invitation. Personal phone numbers and residential addresses are not displayed publicly.
- The invitation date/location for 2026 were not supplied, so no new date or venue has been invented.
- The literal `&#x20;` entity was removed from the HTML markup.
