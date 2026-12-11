# One Stock Academy — High-Converting Lead Capture System

A single-purpose, high-converting lead capture and attribution engine engineered specifically for **One Stock Academy** (`visit.onestockacademy.com`).

Built with **Next.js 16 (App Router + Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **MongoDB (Mongoose)**, and **Meta Conversions API (CAPI Graph API v27.0)**.

---

## 1. Architectural Highlights

1. **Strict Single-Collection Database**:
   - The database contains **EXCLUSIVELY ONE** collection: `leads`.
   - No `users`, `RateLimit`, `partners`, or `SiteSettings` collections.
   - All state, attribution, tracking, deduplication history, and CAPI statuses reside within the `leads` collection.

2. **Zero-Database Admin Authentication**:
   - Authentication is evaluated directly in-memory using 2 environment variables: `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
   - Clean, direct credential matching upon login. Zero database queries and zero password hash overhead.
   - Stateless, signed JWT session cookies (`osa_admin`) using `jose` with `HS256` and 12-hour expiration.

3. **In-Memory Sliding-Window Rate Limiter**:
   - No database writes for rate limiting.
   - Sliding-window timestamp tracker per IP and per SHA-256 hashed phone/email (5 requests / 10 min window).
   - Auto-prunes stale timestamps every 60 seconds with unreferenced timers.

4. **Deduplication Engine (First-Touch Attribution)**:
   - Matches submissions on normalized phone OR email within the last 24 hours.
   - Preserves original profile fields and original `source` (first touch wins).
   - Updates `duplicateCount`, sets `lastSubmittedAt`, and records `lastTracking` without creating duplicate documents or firing duplicate Meta events.

5. **Deduplicated Meta Tracking (Browser Pixel + Server CAPI)**:
   - Shared UUID `event_id` between client-side `fbq('track', 'Lead')` and server-side Graph API dispatch.
   - Automatic SHA-256 normalization for PII (`em`, `ph`, `ct`, `fn`).
   - First-party cookie capture for `_fbp` and `_fbc` (auto-derived if `fbclid` is present in URL).
   - Exponential backoff retry mechanism (up to 3 attempts, 5s timeout) with background execution via Next.js `after()`.

6. **One Stock Academy Design System**:
   - Dark cinematic hero section (`#090D15`) paired with clean light trust strip (`#FFFFFF`).
   - Single saturated royal blue (`#2350E0`) for primary buttons and emphasis.
   - Manrope / Plus Jakarta Sans bold headings with DM Sans body typography.
   - British spelling in user-facing copy ("programme").

---

## 2. Getting Started

### Prerequisites
- **Node.js**: v20+ (v26 tested)
- **pnpm**: v9+ (v11 recommended)
- **MongoDB**: MongoDB 6+ instance (local or MongoDB Atlas connection string)

### Quick Start
```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment (set ADMIN_EMAIL and ADMIN_PASSWORD in .env)
cp .env.example .env

# 3. Seed demo leads for testing analytics (optional)
pnpm seed:demo

# 4. Run the development server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the public landing page, or [http://localhost:3000/admin](http://localhost:3000/admin) for the admin portal.

---

## 3. Environment Variables Reference

| Variable | Required | Description | Example |
| :--- | :--- | :--- | :--- |
| `MONGODB_URI` | **Yes** | MongoDB connection string (direct or Atlas) | `mongodb://...` |
| `ADMIN_EMAIL` | **Yes** | Administrator login email | `admin@onestockacademy.com` |
| `ADMIN_PASSWORD` | **Yes** | Administrator login password | `OneStock#Admin2026` |
| `ADMIN_EMAILS` | No | Comma-separated list of allowed admin emails sharing password | `admin@onestockacademy.com,team@onestockacademy.com` |
| `SESSION_SECRET` | **Yes** | 32+ character random secret for JWT signing | `openssl rand -hex 32` |
| `NEXT_PUBLIC_SITE_URL` | **Yes** | Canonical URL of the deployment | `https://visit.onestockacademy.com` |
| `NEXT_PUBLIC_META_PIXEL_ID` | No | Meta Pixel ID for client-side tracking | `123456789012345` |
| `META_PIXEL_ID` | No | Meta Dataset / Pixel ID for CAPI | `123456789012345` |
| `META_ACCESS_TOKEN` | No | System User access token from Meta Business Manager | `EAA...` |
| `META_API_VERSION` | No | Graph API version (defaults to `v27.0`) | `v27.0` |
| `META_TEST_EVENT_CODE` | No | Optional code to view events in Meta Test Events tool | `TEST12345` |

---

## 4. Scripts & Utilities

```bash
# Run local dev server with Turbopack
pnpm dev

# Typecheck and lint codebase
pnpm typecheck
pnpm lint

# Production build
pnpm build

# Start production server
pnpm start

# Seed ~300 realistic demo leads spread across 60 days
pnpm seed:demo

# Purge demo leads (deletes only leads marked with notes: '[DEMO]')
pnpm seed:purge

# Run full automated verification suite (65 acceptance tests)
pnpm verify
```

---

## 5. Meta Conversions API & Pixel Configuration

### 5.1 Obtaining Credentials from Meta Events Manager
1. Navigate to **Meta Events Manager** → **Data Sources** → Select your Pixel/Dataset.
2. Under **Settings** → **Conversions API**:
   - Click **Generate access token** under "Set up direct integration".
   - Copy the token and paste it into `META_ACCESS_TOKEN` in `.env`.
   - Copy the Pixel ID and paste it into both `META_PIXEL_ID` and `NEXT_PUBLIC_META_PIXEL_ID`.
3. To test live events without impacting ad delivery:
   - In Events Manager, open the **Test Events** tab.
   - Copy the Test Event Code (e.g. `TEST12345`) and set `META_TEST_EVENT_CODE=TEST12345` in `.env`.
   - Every lead submission will immediately show up in the Test Events console with matched parameters.
   - Clear or comment out `META_TEST_EVENT_CODE` for live ad campaigns.

### 5.2 Deduplication Strategy
Meta automatically deduplicates events when both the browser Pixel and server CAPI receive the same `event_name` (`Lead`) and identical `event_id` within 48 hours.
- The client receives an `eventId` generated via cryptographic UUID upon submission.
- The client fires `fbq('track', 'Lead', {...}, { eventID: eventId })`.
- The server dispatches the CAPI payload with matching `event_id: eventId`.
- Both events share normalized, SHA-256 hashed user data (`em`, `ph`, `ct`, `fn`) along with `_fbp` and `_fbc`.

---

## 6. Meta Billing Reality: Website Leads vs CRM Leads

A critical distinction in Meta Advertising is how lead acquisition is billed and attributed:

### Website Leads (`action_source: "website"`)
- In this application, leads submit their contact information on your owned domain (`visit.onestockacademy.com`).
- The Meta CAPI dispatch explicitly sets `"action_source": "website"` and includes the `event_source_url`.
- Because the conversion occurs on your website and is tracked via standard Website Conversion tags, Meta charges based on your campaign's conversion bid strategy (e.g. Lowest Cost per Website Lead / Maximize conversions).
- Meta's billing model treats this as standard web traffic conversion optimization.

### Meta Instant Forms & CRM Lead Sync Pricing
- When advertisers use native Meta Instant Forms (Lead Ads that open within Instagram/Facebook) or ingest offline CRM leads via third-party CRM connectors, Meta classifies these as Instant Form leads or CRM pipeline interactions.
- Instant Form leads typically exhibit higher friction-less drop-off, lower intent, and different ad auction economics.
- Using direct website lead capture with CAPI ensures you capture high-intent users who actively navigate your educational proposition, while paying standard web conversion CPMs and maintaining 100% first-party ownership of lead data.

---

## 7. Campaign Tracking Links

The application automatically parses campaign source parameters (case-insensitive, key-only or alias) and persists them in `sessionStorage` across navigations.

### 1. Online Masterclass Campaign Link
For Meta Ads, Instagram feed ads, and Reels campaigns:
```
https://visit.onestockacademy.com/?online&utm_source=meta&utm_medium=cpc&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{placement}}
```

### 2. Offline / QR Code Flyer Campaign Link
For physical banners, seminar brochures, business cards, and QR flyers:
```
https://visit.onestockacademy.com/?offline&utm_source=qr_flyer&utm_medium=offline&utm_campaign=mumbai_seminar_q4
```

### 3. Intensive Bootcamp Campaign Link
For VIP invitations, WhatsApp broadcasts, and specialized masterclass ads:
```
https://visit.onestockacademy.com/?bootcamp&utm_source=meta&utm_medium=cpc&utm_campaign=bootcamp_intensive&utm_content=video_breakdown
```

> **Note on Parsing Rules**:
> - `?online`, `?offline`, `?bootcamp` (case-insensitive, with or without value)
> - `?source=online`, `?source=offline`, `?source=bootcamp`
> - If no source parameter is provided or an unrecognised query is present, the lead is recorded as `"unknown"` (or organic).

---

## 8. Project Structure

```
onestock-leads/
├── app/
│   ├── admin/
│   │   ├── leads/
│   │   │   └── page.tsx           # Admin leads data table with drawer & quick actions
│   │   ├── login/
│   │   │   └── page.tsx           # Admin login interface
│   │   ├── layout.tsx             # Admin shell layout
│   │   └── page.tsx               # Analytics dashboard with Recharts & KPIs
│   ├── api/
│   │   ├── admin/
│   │   │   ├── leads/
│   │   │   │   ├── [id]/
│   │   │   │   │   ├── resend-meta/
│   │   │   │   │   │   └── route.ts # Manual CAPI dispatch retry
│   │   │   │   │   └── route.ts     # Lead detail, status update, CRM notes, delete
│   │   │   │   ├── export/
│   │   │   │   │   └── route.ts     # Streaming CSV (UTF-8 BOM) & Excel (.xlsx) export
│   │   │   │   └── route.ts         # Server-paginated leads list & bulk operations
│   │   │   ├── login/
│   │   │   │   └── route.ts         # Scrypt credential verification & JWT cookie setter
│   │   │   ├── logout/
│   │   │   │   └── route.ts         # Admin cookie clearing
│   │   │   └── stats/
│   │   │       └── route.ts         # High-performance $facet analytics aggregation
│   │   └── leads/
│   │       └── route.ts             # Public lead submission, rate limiter, dedupe, CAPI
│   ├── privacy/
│   │   └── page.tsx               # Privacy Policy
│   ├── terms/
│   │   └── page.tsx               # Terms of Service
│   ├── apple-icon.png             # Apple touch icon (180x180)
│   ├── icon.png                   # Favicon icon (32x32)
│   ├── globals.css                # OSA design tokens & Tailwind v4 theme mapping
│   ├── layout.tsx                 # Root layout with Manrope & DM Sans font loading
│   ├── page.tsx                   # Public single-page high-converting lead landing page
│   ├── robots.ts                  # Restrictive robots.txt (blocks /admin & /api)
│   └── sitemap.ts                 # XML sitemap for public URLs
├── components/
│   ├── admin/
│   │   ├── AdminPrimitives.tsx    # Branded badges, buttons, cards, selects
│   │   ├── AdminShell.tsx         # Sidebar navigation & header container
│   │   ├── ConfirmDialog.tsx      # Accessible modal for bulk deletes / actions
│   │   └── Drawer.tsx             # Slide-over detail drawer for lead CRM inspection
│   ├── brand/
│   │   └── Logo.tsx               # One Stock Academy SVG / PNG brand logo
│   └── landing/
│       └── LeadForm.tsx           # High-converting lead capture form with instant feedback
├── lib/
│   ├── meta/
│   │   ├── capi.ts                # Conversions API client with 3-attempt backoff
│   │   └── hash.ts                # SHA-256 PII normalizer (email, phone, city, name)
│   ├── models/
│   │   └── Lead.ts                # Strict single Mongoose collection schema & indexes
│   ├── validation/
│   │   └── lead.ts                # Shared Zod validation with libphonenumber-js E.164
│   ├── admin-auth.ts              # Constant-time scrypt authentication & JWT session
│   ├── db.ts                      # Cached global MongoDB connection manager
│   ├── env.ts                     # Strict Zod environment variable validator
│   ├── http.ts                    # Same-origin guard and JSON response helpers
│   ├── lead-options.ts            # Central enums (Occupations, Capital, Experience, Status)
│   ├── lead-query.ts              # Parameterized MongoDB query builder with IST boundaries
│   ├── rate-limit.ts              # In-memory sliding window rate limiter
│   ├── request.ts                 # IP extraction and _fbp / _fbc cookie parsers
│   └── source.ts                  # Source parameter parser (?online, ?offline, ?bootcamp)
├── public/
│   └── brand/
│       ├── logo.svg               # Brand vector logo
│       └── logo.png               # Brand fallback logo
├── scripts/
│   ├── hash-password.ts           # Interactive utility to generate ADMIN_PASSWORD_HASH
│   ├── seed-demo-leads.ts         # Dev-only seed script (~300 leads with --purge flag)
│   └── verify-all.ts              # Automated test suite testing all 10 acceptance criteria
├── proxy.ts                       # Next.js 16 Edge Proxy (CSP, security headers, auth)
├── next.config.ts                 # Next.js configuration
├── package.json                   # Clean, zero-dead-weight dependencies
└── tsconfig.json                  # TypeScript compiler configuration
```

---

## 9. Verification & Acceptance Testing

The repository includes a comprehensive automated test suite (`scripts/verify-all.ts`) executing **65 unit, integration, and API assertions**:

1. **Criterion 1**: Valid lead submission returns HTTP 201, saves normalized E.164 phone (`+91`), preserves tracking, and generates `eventId`.
2. **Criterion 2**: Invalid submissions (age < 16, age > 80, short phone, non-6-9 prefix, bot honeypot) return 400 with field errors and write zero documents to MongoDB.
3. **Criterion 3**: Query source parser correctly attributes `?online`, `?offline`, `?bootcamp`, case variations, and aliases.
4. **Criterion 4**: Submissions within 24 hours with matching phone or email merge into the existing document, increment `duplicateCount`, preserve first-touch source, update `lastTracking`, and avoid duplicate Meta events.
5. **Criterion 5**: In-memory sliding-window rate limiter rejects 6th request within 10 minutes with HTTP 429 and `retryAfter`.
6. **Criterion 6**: Meta deduplication hashes PII with SHA-256 and ensures shared `event_id` between client and CAPI.
7. **Criterion 7**: Admin authentication validates scrypt password hashes in constant time and rejects unauthorized requests.
8. **Criterion 8**: Admin APIs return paginated leads, filter by all parameters, update status and notes, support manual CAPI resend, and export streaming CSV with UTF-8 BOM and valid XLSX files.
9. **Criterion 9**: Database sanity check asserts that the MongoDB database contains **EXCLUSIVELY ONE** collection: `leads`.
10. **Criterion 10**: Clean production build with zero TypeScript and zero ESLint errors.

Run the test suite anytime:
```bash
pnpm verify
```
