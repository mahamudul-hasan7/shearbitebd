# ShareBite BD — Smart Surplus Food Rescue Platform

ShareBite BD is a bilingual university project for coordinating surplus food donations in Dhaka. A donor posts available food, an NGO claims it, and a volunteer picks it up and delivers it so the NGO can record the handover.

**Try the local demo:** On Windows, double-click `run-project.bat` from the repository root. For other platforms, follow the [terminal setup instructions](#option-2-standard-terminal-setup-windows--macos--linux). See the [Bangla demo guide](docs/DEMO_GUIDE_BN.md) for a walkthrough.

[![Next.js 16](https://img.shields.io/badge/Next.js-16.2-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-6.4%20%2B%20PostgreSQL-2D3748?style=flat-square&logo=prisma)](https://www.prisma.io/)
[![Leaflet & OSM](https://img.shields.io/badge/GIS-Leaflet%20%2B%20OpenStreetMap-199900?style=flat-square&logo=openstreetmap)](https://leafletjs.com/)
[![UN SDG 2](https://img.shields.io/badge/UN%20SDG-2%3A%20Zero%20Hunger-E5243B?style=flat-square)](https://sdgs.un.org/goals/goal2)
[![UN SDG 12](https://img.shields.io/badge/UN%20SDG-12%3A%20Responsible%20Consumption-BF8B2E?style=flat-square)](https://sdgs.un.org/goals/goal12)

> *"Do not waste surplus food — deliver it to people's plates with dignity."*
>
> A bilingual (English & Bengali), mobile-first civic-tech food rescue platform connecting university cafeterias, restaurants, and event caterers in Dhaka with verified NGOs and volunteer riders for safe, accountable surplus food redistribution.

---

## Overview

ShareBite BD addresses two urgent urban challenges simultaneously: **large-scale surplus food waste** from cafeterias, restaurants, and events, and **food insecurity** across nearby shelters and underserved communities.

Because cooked food spoils rapidly under ambient temperatures in Dhaka, ad-hoc phone calls often fail before food can be safely delivered. ShareBite BD replaces informal coordination with a **PostgreSQL-backed, role-isolated rescue workflow** featuring:

* **Row-locked atomic claims and dispatches** to prevent duplicate reservations or race conditions.
* **Privacy-preserving geolocation** that approximates pickup pins on a `0.01°` (~1 km) grid prior to claiming, revealing exact pickup addresses and contact details only to authorized rescue participants.
* **Two-stage QR + six-digit OTP handovers** (donor-to-rider pickup and rider-to-NGO delivery): real QR encoding, a hashed 256-bit QR credential bound to the mission/stage, explicit rider confirmation, shared attempt limits and one-use expiry protection. Camera, local QR-image scanning and OTP fallback are available.
* **Shared mission chat & live coordination:** Built-in text chat per claimed rescue (`/api/claims/[claimId]/messages`) connecting the participating Donor, NGO, and Volunteer Rider alongside live SSE updates.
* **Cinematic readiness-driven landing intro & walkthrough:** First-visit brand reveal that adapts to network/asset readiness, paired with a YouTube walkthrough modal on the landing page.
* **End-to-end accountability** covering delivery receipt reconciliation, beneficiary distribution records, dispute/incident holds, and audited admin governance.

---

## Core Portals & Capabilities

### 1. Food Donor Portal (`/donor`)
* **Guided 6-Step Surplus Posting Wizard (including publication confirmation):** Capture food category, dietary tags, quantity/servings, preparation and safe pickup deadlines, storage condition, allergens, safety declarations, and real photo uploads (`sharp`-sanitized WebP) or labelled sample illustrations.
* **Live Rescue Tracking & Quick Controls:** Switch between multiple active donations inline on the donor dashboard, cancel eligible posts directly from the card, issue a real QR and single-use six-digit pickup code once a rider is assigned, inspect saved Leaflet/OpenStreetMap endpoints, chat with the rescue team, and report issues if needed.
* **Address & NGO Directory:** Manage saved pickup coordinates (interactive map pin, manual coordinates, or one-time device GPS) and browse verified NGOs.

### 2. NGO / Charity Cockpit (`/ngo`)
* **Explainable Food Discovery (`/ngo/discover` & `/ngo/discover/map`):** Filter available surplus batches by category, dietary type, urgency, minimum meals, and straight-line Haversine distance from the NGO's primary saved pin—without fabricated match percentages.
* **Food Requests & Matching (`/ngo/requests`):** Publish structured demand requests that match eligible donations, track meal allocations, and fulfill targets strictly from recorded distributions.
* **Receipt, Distribution & Impact:** Reconcile delivered quantities and food condition (damaged/poor batches block distribution), record aggregate beneficiary outcomes within the safe food deadline, and view methodology-labelled environmental and meal impact metrics.
* **Team & permissions (`/ngo/team`)**. An approved organization can invite a different verified NGO account by email. The invitation appears in the app. Accept or decline it under Profile or Settings → Team & permissions. An Audit Viewer can read team rescues. A Rescue Coordinator can claim available food for the team. Field Distribution Staff can record distribution after the owner saves the delivery receipt. The owner retains the handover codes and account controls. Team actions use the owner’s addresses and keep the acting member’s ID. The member’s own dashboard stays separate. Removing a member ends access. Reinvite older unlinked roster entries using the same email.
* **Private Document Verification:** Upload PDF/JPG/PNG registration documents (sanitized server-side with `pdf-lib` and `sharp`) for admin review.

### 3. Volunteer Rider Cockpit (`/volunteer`)
* **Duty Control & Dispatch Board:** Verified riders turn duty ON to accept a mission. Duty stays ON through pickup and delivery, including incident holds. The rider can switch OFF once the mission ends or is released.
* **Step-by-Step Mission Cockpit:** Progress through pickup stages, navigate via Google Maps links for saved pickup/delivery pins, submit 6-digit pickup and delivery OTPs, and access delivery history and profile ID card.

### 4. Administrator Workspace (`/admin`)
* **Account recovery**. Open Reports → Support → Recovery only. A repeated request stays in one pending ticket. Verify the account holder and contact them through an established channel before recording a response and resolving the ticket. This does not change their password. Email OTP reset remains available when configured.
* **Verification Queue (`/admin/verifications`):** Preview and download private donor, NGO and volunteer verification documents securely (sandboxed CSP) and approve or reject applications with optimistic version checks and immutable audit trails.
* **User Access Governance (`/admin/users`):** Search and manage user access (`BAN`, `UNBAN`, and permanent `DELETE` with typed confirmation, session revocation, and active-rescue guards).
* **Rescue & Incident Oversight (`/admin/rescues` & `/admin/reports`):** Monitor active rescues and review disputed claims (`UNDER_REVIEW`, `RESUME`, `REJECT_FOOD`, `CLOSE`) while blocking unauthorized progression during incident holds.

---

## Account controls

Donors and NGOs can open **Settings → Account security & active sessions**. Riders use **ID Card → Account security & active sessions**.

* Finish active rescues and disputes, and close open posts or requests first. Confirm with the current password or the linked Google account. A Google check is valid for five minutes for the selected action in that session.
* **Deactivate account** signs out every device and stops rider duty. Signing in again restores the same profile and contributions. Only an administrator can lift a ban.
* **Delete account** requires typing `DELETE`. It removes login identifiers, profile contact details and verification files. Completed rescue records, evidence and review history remain. Registering with the same email, Google account or phone creates a new profile awaiting verification.
* Admin deletion also cancels open posts and requests, but is blocked during active rescues. In **All Users**, filter by **Deleted accounts** and use the account ID to find an anonymized record.

Run `npm run db:setup` or the Windows launcher after upgrading. The migration releases Google identities that were still linked to previously deleted accounts.

## Pickup, account access and support

NGO recommendations and rider offers use the earlier of the collection window end and the food safety deadline. After pickup, delivery uses the food safety deadline. Rider history uses the selected language and Bangladesh time. Riders who have delivered food must wait for the NGO to record distribution before closing their account.

Donors, NGOs and riders can send a request from **Support**. Admins open **Reports → Support requests → Pending** and choose **Reply and resolve**. This sends one response and moves the ticket to **Resolved**. Users can open the notification or refresh Support to read their reply. Report food safety incidents from the rescue itself to pause the handover.

The Windows launcher or `npm run db:setup` applies the support migration. It preserves previous receipts and imports matching support requests as pending. Set up Google OAuth to show the Google buttons on login and registration.

## End-to-End Rescue Lifecycle

1. **Donor** saves a pickup address pin and publishes an unexpired surplus food listing.
2. **Verified NGO** discovers the listing (coarse ~1 km preview) and claims the batch atomically (or matches it to a Food Request).
3. A **verified on-duty volunteer** can accept the dispatch. The receiving NGO can also choose [self-pickup](docs/RESCUE_COORDINATION_BN.md#ngo-self-pickup) while the claim is still unassigned.
4. The **donor** issues a QR or six-digit code. The assigned collector verifies it during the collection window (`ASSIGNED` → `PICKED_UP`).
5. For a rider delivery, the **NGO** issues a separate QR or code at drop-off. For self-pickup, the **collecting NGO** confirms arrival after verified pickup (`PICKED_UP` → `DELIVERED`).
6. **NGO** records the delivery receipt (quantity and condition check) and logs beneficiary distribution within the donor-declared safe deadline (`DELIVERED` -> `DISTRIBUTED`), generating an `ImpactRecord`.
7. **Any Rescue Participant** can submit an incident report during an active rescue, placing an atomic `DISPUTED` hold until reviewed by an **Admin**.

---

### Upgrading an existing installation

Apply the additive `202612240001_rescue_recovery` migration with `npm run db:migrate`, then run `npm run db:generate` before building the app. Keep the expiry scheduler enabled on a running Node server for the [timed notifications and dispatch expansion](docs/API_CONTRACTS.md#rescue-recovery). The [dashboard guide](docs/DASHBOARD_UI.md) lists the browser checks.

## Technology Stack

| Layer | Technology | Role in Project |
|---|---|---|
| **Framework** | Next.js 16 (App Router) | SSR/CSR routing, API Route Handlers, request proxy/RBAC |
| **UI & Language** | React 19, TypeScript 5.8 | Strict typed domain models, hooks, and server/client boundaries |
| **Styling & UX** | Tailwind CSS v4, CSS Modules | Responsive desktop sidebars, mobile bottom dock, bilingual (EN/BN) UI |
| **Database & ORM** | PostgreSQL + Prisma 6.4 | Relational schema, row locks (`FOR UPDATE`), partial unique indexes |
| **Local DB Runtime** | `embedded-postgres` | Zero-install portable PostgreSQL cluster for local dev/demos (`127.0.0.1:5433` or next free port) |
| **Mapping & GIS** | Leaflet 1.9.4 + OpenStreetMap | Privacy-grid markers, saved pin pickers, Haversine distance, map directions |
| **Media & Documents** | `sharp`, `pdf-lib`, `pdfjs-dist` | EXIF-stripped WebP re-encoding, active-content PDF sanitization & preview |
| **Testing** | Node Test Runner + Playwright | HTTP integration suite & multi-viewport bilingual browser E2E tests |

---

## Quick Start & Installation

### Prerequisites
* **Node.js `22+`** (LTS recommended) — [nodejs.org](https://nodejs.org/)
* **Git** (optional if using a downloaded archive)

### Option 1: 1-Click Windows Launch (Recommended for Local Demo)

Double-click **`run-project.bat`** in the repository root. This is the only Windows launcher; it sets up and starts the full project with Quick demo data in presentation mode. For code editing with hot reload, use `run-project.bat --dev` from a terminal.

The launcher automatically verifies Node.js `22+`, checks installed dependencies against the lockfile, installs missing/changed packages using the npm cache, initializes the local PostgreSQL cluster if needed, builds only when needed, opens the app in your browser, and prints local and LAN URLs. Keep the terminal window open and press `Ctrl+C` to stop.

The first run from a fresh ZIP still needs dependency installation, database setup and a production build. Later runs in the same folder reuse matching dependencies and the successful build. Source, public assets, build config, environment or Node.js changes trigger a rebuild; an interrupted build is never treated as ready. Startup installation skips npm audit/funding requests; use `npm audit` separately when reviewing dependencies.

For frequent updates, keep one local checkout and use `git pull` after stopping the server. Each newly extracted ZIP is a separate project folder and needs its own `node_modules` and build, although npm's cache can reduce downloads. Keep your existing `.env.local` and `.local-postgres` directory when updating; they contain your local database configuration and data. Do not copy `node_modules` or `.next` between different operating systems.

A fresh Windows launch or `npm run db:setup` creates a private embedded database and sets `SHAREBITE_DEMO_MODE=true` unless explicitly disabled. Existing embedded installs can upgrade with the same command. Local demo setup imports the legacy data/db.json only when the file exists. Source archives omit that old snapshot. Set `SHAREBITE_SHOW_INTRO=false` before building to skip the short presentation intro.

**For public hosting**, use a separate, clean PostgreSQL database and set `SHAREBITE_DEMO_MODE=false` at both build and runtime. Run `npm run db:setup` with the target DATABASE_URL and build again with `npm run build`. Provision a real administrator separately. Demo accounts, the Quick Switch panel and synthetic seeding are disabled. Changing the flag does not remove existing demo records. Never copy a demo database or local environment file to a public deployment.

In local demo mode, quick demo accounts are populated automatically when `run-project.bat`, `npm run dev` or `npm run demo` starts. There are seven sample food posts (two available, one awaiting a rider and four distributed) and three sample NGO requests. The demo rider starts without an assigned mission. Turn duty ON and accept a dispatch to demonstrate pickup. The donor queue shows the most recently published posts first. Expired, unused sample slots get fresh times; completed work, issued codes and outside-account links are preserved. Manual preparation remains available through `run-project.bat --prepare-demo` / `npm run demo:prepare`. **DEMO** badges distinguish sample food posts and illustrative reviews while keeping account headers clean; admin totals disclose synthetic record inclusion. To restore only the predefined showcase records with fresh times, stop the server and use `run-project.bat --prepare-demo --reset` or `npm run demo:reset`. Ordinary user data and other posts are preserved; resets stop when linked to outside work. See the [Bangla presentation setup](docs/DEMO_GUIDE_BN.md#presentation-এর-নমুনা-data-প্রস্তুত-করা).

### Option 2: Standard Terminal Setup (Windows / macOS / Linux)

```bash
# 1. Clone the repository
git clone https://github.com/mahamudul-hasan7/shearbitebd.git
cd shearbitebd

# 2. Install dependencies
npm install

# 3. Initialize local PostgreSQL, run migrations, seed demo accounts, and generate OTP_SECRET
npm run db:setup

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> **Using an external PostgreSQL instance?** Copy `.env.example` to `.env.local`, set your `DATABASE_URL` and a random `OTP_SECRET` (at least 32 characters), then run `npm run db:migrate` and `npm run db:seed`.

---

## Environment Configuration

See [`.env.example`](.env.example) for reference:

| Variable | Description | Default / Local Demo |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (written to `.env.local` by `db:setup`) | `127.0.0.1:5433/sharebite_bd` |
| `OTP_SECRET` | Server-side secret (32+ chars) for HMAC-SHA256 handover OTPs | Auto-generated in `.env.local` |
| `AUTH_COOKIE_SECURE` | Set `true` for HTTPS hosting; `false` for HTTP localhost/LAN demos | `false` |
| `NEXT_PUBLIC_APP_NAME` | Application display name | `ShareBite BD` |
| `NEXT_PUBLIC_APP_URL` | Base application URL | `http://localhost:3000` |
| `NEXT_PUBLIC_MAP_PROVIDER` | Map tile provider identifier | `openstreetmap` |

---

### Regression checks after upgrading

Run `npm run build` and `npm run test:auth` against the local test installation. The browser scenarios are opt-in. For the team and recovery workflow on Windows with Edge, run the following in PowerShell.

```powershell
$env:PLAYWRIGHT_CHANNEL = 'msedge'
$env:RUN_TEAM_RECOVERY_BROWSER = '1'
node --test '--test-name-pattern=browser NGO team and admin recovery' tests/auth.integration.test.mjs
```

## Demo & Admin Accounts

After running `npm run db:setup` (or `npm run db:seed`), the following synthetic accounts are available at `/login`:

| Role | Identifier / Email | Password | Portal |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | `/admin/dashboard` |
| **Food Donor** | `donor@sharebite.demo` | `Demo1234` | `/donor/dashboard` |
| **NGO** | `ngo@sharebite.demo` | `Demo1234` | `/ngo/dashboard` |
| **Volunteer Rider** | `volunteer@sharebite.demo` | `Demo1234` | `/volunteer/dashboard` |

* Local admin credentials are also saved to gitignored `.local-postgres/admin-access.json`.
* Newly registered NGO and Volunteer accounts start as `PENDING` until approved via `/admin/verifications` (or locally via `npm run db:verify -- <email>`).
* **Tip for multi-role demos:** Use separate browser profiles or incognito windows when testing Donor, NGO, Volunteer, and Admin simultaneously, as tabs in the same browser profile share one session cookie.

---

## Mobile, LAN & PWA Access

ShareBite BD is built mobile-first and supports PWA home-screen installation and local Wi-Fi testing:

1. **Same Wi-Fi / LAN Testing:**
   * Keep `AUTH_COOKIE_SECURE=false` in `.env.local` for HTTP LAN demos (restart the server after changes).
   * Start with `run-project.bat` (or `npm run demo`) and find your computer's IPv4 address (`ipconfig` / `ifconfig`) and printed port.
   * Open `http://<YOUR_COMPUTER_IP>:<PORT>` on your phone's browser.
   * *Note:* Browser geolocation (`navigator.geolocation`) requires HTTPS or `localhost`. On plain HTTP LAN URLs, use the interactive Leaflet map pin or manual coordinate entry instead.
2. **Install as a Standalone PWA:**
   * **Android (Chrome):** Tap the menu (`⋮`) -> **Install app** / **Add to Home screen**.
   * **iOS (Safari):** Tap **Share** -> **Add to Home Screen**.

---

## Verification & Testing

The project includes TypeScript/ESLint checks, isolated-schema HTTP integration tests, and Playwright browser tests (using Edge/Chromium):

```bash
# Static checks & production build
npm run lint
npm run typecheck
npm run build

# Core integration & unit tests (isolated temporary PostgreSQL schema)
npm run test:auth
npm run test:i18n
npm run test:progress

# End-to-end Playwright browser workflows
npm run test:coordination:browser
npm run test:discovery:browser
npm run test:verification:browser
npm run test:duty:browser
npm run test:photos:browser
npm run test:incidents:browser
npm run test:requests:browser
npm run test:maps:browser
npm run test:admin:browser
npm run test:admin-users:browser
npm run test:lan:browser
```

---

## Project Structure

```text
shearbitebd/
├── prisma/
│   ├── schema.prisma            # PostgreSQL models, enums, and relations
│   ├── migrations/              # Committed SQL migrations (incl. partial unique indexes)
│   └── seed.ts                  # Idempotent demo account seeder
├── public/
│   ├── fonts/                   # Self-hosted Plus Jakarta Sans, Outfit, Hind Siliguri
│   └── images/                  # Brand mark, landing hero assets, sample meal images
├── scripts/                     # Local PostgreSQL lifecycle, admin/CLI helpers, test runners
├── src/
│   ├── proxy.ts                 # Request guard: CSRF origin check, session & role enforcement
│   ├── app/
│   │   ├── (auth)/              # Login, role-selection, registration, onboarding, forgot-password
│   │   ├── (donor)/donor/       # Donor dashboard, donation wizard, tracking, NGOs, addresses
│   │   ├── (ngo)/ngo/           # NGO dashboard, discovery/map, claims, requests, verification
│   │   ├── (volunteer)/volunteer/ # Rider command, dispatches, mission cockpit, history, ID card
│   │   ├── (admin)/admin/       # Admin dashboard, verifications, users, rescues, reports
│   │   └── api/                 # Authenticated REST API route handlers
│   ├── components/              # Shared UI primitives, Leaflet maps, mobile dock, header, shell
│   ├── features/                # Role-scoped feature views, hooks, validation, and forms
│   ├── lib/
│   │   ├── auth/                # Cookie session store & server auth helpers
│   │   ├── db/                  # Transactional PostgreSQL domain modules
│   │   ├── i18n/                # EN/BN translation catalogue and hooks
│   │   └── permissions/         # Role permissions and privacy-preserving projections
│   └── types/                   # Shared domain & navigation TypeScript definitions
├── tests/                       # Integration, unit, and Playwright browser test specs
├── tools/presentation/          # Optional slide generators
├── docs/                        # Architecture, implementation status, and role guides
│   └── archive/                 # Phase notes and historical Git automation
└── run-project.bat              # Single Windows launcher: setup, demo data and cached production server
```

### Presentation and project history

Run the optional slide generators from the repository root. Both write their output in the current directory.

- [PowerPoint](tools/presentation/generate_10_slides_pptx.py) uses Python with the `python-pptx` package.
- [HTML and PDF](tools/presentation/build_10_slides_pdf.py) uses Python and the Chrome installation at the Windows path in the script.

[Phase notes](docs/archive/phases/) document earlier versions. [Archived automation](docs/archive/automation/) contains the old campaign notes and three scripts preserved as text. The `git:daily:*` commands in `package.json` still use the scripts under `scripts/`. The scheduled push requires a local `daily-push.config.json` file.

---

## Important Limitations & Production Readiness Notes

This codebase was developed as a **university civic-tech project and functional pilot demo**. Before deploying to a public production environment, note the following intentional constraints documented in [`docs/REAL_IMPLEMENTATION.md`](docs/REAL_IMPLEMENTATION.md):

1. **Demo credentials.** New passwords use scrypt. Legacy plaintext credentials upgrade on successful password login. Keep demonstration credentials and sample data confined to a separate local installation.
2. **Service configuration.** Google sign-in and password reset emails need provider credentials. In-app support uses PostgreSQL. SMS, push notifications, background GPS and road-routing ETA require additional integrations.
3. **Database Binary Storage:** Uploaded food/evidence photos and verification documents are stored in PostgreSQL `Bytes` columns (`photo_assets` and `verification_documents`) for self-contained demos; migrate to object storage (S3/R2/GCS) for scale.
4. **Food Safety & Impact Estimates:** Temperature/spoilage windows rely on donor declarations and deadlines rather than IoT sensors; CO2e and water-saved figures are illustrative estimates (`2.5 kg CO2e` and `250 L` per kg) rather than measured audits.

---

## Documentation Index

* [`docs/REAL_IMPLEMENTATION.md`](docs/REAL_IMPLEMENTATION.md) — Current PostgreSQL implementation, security controls, and test coverage
* [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture overview
* [`docs/API_CONTRACTS.md`](docs/API_CONTRACTS.md) & [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md) — API endpoints and contracts
* [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — Visual tokens, typography, and component guidelines
* [`docs/ROUTES.md`](docs/ROUTES.md) — Application route map
* Bengali Operational Guides: [`DEMO_GUIDE_BN.md`](docs/DEMO_GUIDE_BN.md), [`ADMIN_GUIDE_BN.md`](docs/ADMIN_GUIDE_BN.md), [`ADMIN_USER_CONTROLS_BN.md`](docs/ADMIN_USER_CONTROLS_BN.md), [`RESCUE_COORDINATION_BN.md`](docs/RESCUE_COORDINATION_BN.md), [`NGO_DISCOVERY_BN.md`](docs/NGO_DISCOVERY_BN.md), [`VERIFICATION_DOCUMENTS_BN.md`](docs/VERIFICATION_DOCUMENTS_BN.md)

---

## License

Developed for educational and humanitarian purposes under the **MIT License**.
