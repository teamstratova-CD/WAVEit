# WAVEit — Dynamic QR & NFC Smart Product Management Platform

**One Tap. Endless Possibilities.**

WAVEit is a full-stack dynamic QR code and NFC smart product management platform. Manufacture smart products with permanent QR codes and NTAG NFC URLs, ship them unactivated with single-use hashed activation keys, and let customers activate and update their destination URLs anytime without reprinting or reprogramming.

## Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide Icons
- **Live Database & Auth:** Firebase Firestore (Enterprise Edition) with strict zero-trust `firestore.rules` + Firebase Google Authentication for administrators
- **QR & Export Engine:** `qrcode` (PNG & SVG), `jszip` (bulk QR ZIP downloads), `jspdf` (printable A4/Letter & CR80 manufacturing sheets + separate confidential activation key insert PDFs), formula-safe CSV exports
- **Security:**
  - Single-use activation keys generated with `crypto.getRandomValues()` and stored exclusively as SHA-256 hashes (`activation_locks/{keyHash}`)
  - Management passwords derived via PBKDF2-SHA256 (100,000 iterations) bound to each product ID
  - Atomic Firestore transactions verifying key consumption and credential proofs via `owner_commands` + `card_auth_proofs`
  - Strict destination URL validation blocking `javascript:`, `data:`, `file:`, embedded credentials, and self-redirect loops
  - Public scan analytics record coarse device/browser categories without raw IP addresses or device fingerprints
- **Portable SQL Migration:** `/supabase/migrations/001_initial_schema.sql` provides the complete relational PostgreSQL schema and RLS policies for standalone Supabase/PostgreSQL deployments.

## Application Routes

### Public
- `/` — Landing page
- `/c/:cardId` — Permanent dynamic QR/NFC resolver (active redirect, unactivated routing, suspended/retired/not-found views)
- `/activate` & `/activate/:cardId` — Activation key verification
- `/activate/:cardId/setup` — Destination URL & management password setup
- `/activate/:cardId/success` — Activation confirmation
- `/manage` & `/manage/:cardId` — Product owner login
- `/support`, `/report-abuse`, `/privacy`, `/terms`

### Customer Portal
- `/customer/dashboard` — Overview, live QR download (PNG/SVG), copy public URL
- `/customer/destination` — Edit destination URL with confirmation
- `/customer/analytics` — Total scans & destination change history
- `/customer/security` — Change management password

### Administrator Console
- `/admin/login` — Authorized Google sign-in
- `/admin` — Overview KPIs, charts, recent activity
- `/admin/batches`, `/admin/batches/new`, `/admin/batches/:id` — Batch generation, confidential one-time key CSV/PDF exports, public QR ZIPs, printable CR80/A4/Letter PDF sheets
- `/admin/products`, `/admin/products/:id` — Search/filter/sort products, NFC status tracking, suspend/reactivate/retire, replace activation key, factory reset customer access
- `/admin/activation-keys` — Hashed key ledger
- `/admin/customers`, `/admin/customers/:id` — Customer management
- `/admin/analytics` — Scan trends, device breakdown, top products, CSV export
- `/admin/product-types` — Category management
- `/admin/settings/domains` — Custom redirect domain registry & DNS guide
- `/admin/audit-logs` — Immutable safe audit trail
- `/admin/settings` — Support contact info, QR defaults, abuse reports & support tickets

## Local Development

```bash
npm install
npm run dev
```

Run unit tests:

```bash
npx --yes tsx --test src/utils/waveit.test.ts
```

## Notes on External Infrastructure

The following capabilities require external services or physical hardware in production:
- **Custom Domain & HTTP 302 Edge Redirects:** Purchase a domain, configure DNS (CNAME/A) and TLS with your hosting provider, and verify in **Admin → Domain Settings**. Existing printed QR codes keep their original permanent URLs.
- **Automated Recovery Emails:** Connect an email delivery provider key (`RECOVERY_EMAIL_PROVIDER_KEY`) in a server deployment to send expiring single-use reset links.
- **Physical NFC Programming:** Write each product's permanent URL as an NDEF URI record to NTAG213/215/216 chips using a compatible NFC writer app (e.g., NFC Tools) and verify with a physical tap before locking.
