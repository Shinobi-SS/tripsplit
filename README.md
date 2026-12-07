# TripSplit

**Live Demo:** https://tripsplit-dun.vercel.app  
**Repository:** https://github.com/Shinobi-SS/tripsplit

**Collaborative Group Travel Planner & Fair Expense Splitter** built with React (Vite), Tailwind CSS, Recharts, Leaflet + Esri World Street Map, and Firebase Firestore.

TripSplit lets travel groups plan multi-stop itineraries together, handle late joiners and early leavers without spreadsheet friction, split bills down to the exact paisa/cent, and settle up with greedy debt simplification guaranteeing at most `n - 1` transfers.

---

## Core Features

- **Real-Time Multi-User Sync**: Uses Firebase Firestore (`onSnapshot`) with subcollections (`members`, `stops`, `expenses`, `settlements`) and atomic `writeBatch` / field-level `updateDoc` writes so concurrent edits by multiple travelers never overwrite each other.
- **Frictionless Group Joining**: Shareable `?trip=<id>` invite links and 6-character join codes (`ABCDEF...`), with lightweight name-based joining stored per browser tab (`sessionStorage`) so evaluators can open two tabs as different travelers immediately.
- **Role & Attendance Management**: Supports **Trip Admin** and **Member** roles, recording exact `joinedAt` timestamps and allowing Admins to mark members as Left/Inactive with an exact `leftAt` timestamp.
- **Multi-Stop Route Planner**: Unlimited intermediate stops between origin and destination, **"+ Add stop between"** insertion between any two legs, drag-free up/down reordering, arrival/departure timestamps, auto-calculated stay duration, notes, and 6 travel modes per leg (`car/cab`, `bus`, `train`, `flight`, `bike/two-wheeler`, `walking`).
- **Smart Expense Tracking**: Quick-add/edit expenses with categories (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), `isFixedUpfront` toggle for pre-booked hotels/tickets, and `Equal` or `Exact amounts` split validation.
- **Live Running Balances & End-of-Trip Analytics**: Always-visible net balance strip, Admin **Close / Reopen Trip** lifecycle toggle, KPI summary cards, Category Spend Donut Chart, Daily Spending Trend Area Chart, Paid vs. Consumed Bar Chart + Table, and Minimized Settlement Plan.
- **One-Click Rajasthan Demo Trip**: Prominent **"Try Demo Trip (Rajasthan)"** button on the home page seeds a fresh 6-day Delhi → Jaipur → Ajmer → Pushkar → Udaipur trip with Aman (Admin, starting from Delhi), Riya (Chennai → Jaipur via Flight), Karan (Mumbai → Jaipur via Train), and Day-4 joiner Neha (Ahmedabad → Pushkar via Bus).

---

## Extra Features Implemented

- **Multi-Step Undo & Real-Time Rollback**: Tracks the user's last 15 actions in memory across expenses, stops, travel modes, journeys, member updates, and settlement toggles; includes a top-right header Undo button with high-contrast active counter badge (`Undo (1)`) and last-action tooltip, `Ctrl+Z` / `Cmd+Z` keyboard shortcut, a 5-second bottom-right floating action toast, and item-level Firestore rollback (preserving concurrent edits from other users).
- **Multi-Traveler Color-Coded Route Map & Journey Log**: Split-panel Leaflet + Esri World Street Map view with clickable per-traveler color pills, parallel subway-style offset paths for shared legs, dashed inbound/outbound home-city connectors, stop join/leave popups, an **Edit Journeys** modal, built-in Indian/global city coordinates + cached Nominatim fallback, and a chronological **Trip Journey Log** filterable by traveler or route events.
- **Stop Local Food & Must-Visit Guide**: Built-in curated city guide (`src/utils/cityGuides.js`) displayed via a collapsible **Local Guide & Food** drawer inside every Route Planner stop card (highlighting **Must-Visit Places**, **Famous Local Food**, and **Travel Tips** for major Indian destinations including all 5 Rajasthan demo stops, with a general checklist fallback and custom stop notes support for any custom city).
- **One-Click WhatsApp Settlement Export**: One-click **"Copy for WhatsApp"** button in the Minimized Settlement Plan header (both closed-trip summary and Analytics tab) copies the trip name, total cost, per-person average, and exact `Payer → Receiver: ₹Amount` transfers to the clipboard and switches to **"Copied!"** for 2.5 seconds.
- **Pay via UPI QR & Deep Link**: For INR trips, each settlement row includes a **"Pay via UPI"** modal with optional saved UPI ID per member, scannable client-side QR code (`upi://pay?...`), and mobile UPI app deep-link.
- **Optional 4-Digit Profile PINs & Verified Settlement Confirmation**: Custom trips support optional 4-digit PINs per member (including an optional Admin PIN on trip creation) to prevent profile impersonation, while Demo Trips stay unlocked (`Demo Mode: Instant role switching enabled`) for frictionless evaluation. Only the **Trip Admin** or the **Creditor** (recipient) can confirm a transfer via **"Mark as Settled"**, recording `Confirmed by [Name]` on the settlement card and in the **Trip Journey Log**.
- **Firestore-Synced "Mark as Settled" Toggle**: Each minimized transfer row can be toggled between Pending and `Settled ✓` in real time across all connected tabs (with Undo support).
- **Shared Trip Notes & Reminders (with real-time completion tracking)**: Dedicated **Trip Notes** tab synced via Firestore `onSnapshot` (`trips/{tripId}/notes`) where any member can post, pin, delete, mark reminders completed (recording `Completed by <Name>`), or reopen them, with pending note counts shown on the tab badge and Undo support.
- **Export Expenses (CSV)**: Downloads an RFC-4180 CSV spreadsheet of all trip expenses, categories, payers, and exact per-member shares.

---

## Tech Stack & Starter Declaration

- **Frontend**: React 18, Vite 6, Tailwind CSS 3, Lucide icons (`lucide-react`)
- **Charts & Maps**: Recharts (`PieChart`, `AreaChart`, `BarChart`), Leaflet + Esri World Street Map tiles + Nominatim geocoding fallback, `qrcode`
- **Backend / Sync**: Firebase SDK (Firebase Firestore & Anonymous Auth, v11 modular SDK)
- **Starter & Libraries Note**: Bootstrapped from the standard **Vite + React** starter template; all UI, data visualizations, mapping, and persistence rely on the third-party libraries listed above (**Tailwind CSS**, **Firebase SDK**, **Leaflet**, **Recharts**, **Lucide icons**, and **`qrcode`**).

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:
   ```bash
   cp .env.example .env.local
   ```
   > **Note**: `.env.local` is ignored by `.gitignore` and must never be committed. If env variables are missing, TripSplit displays a friendly setup banner instead of crashing.

3. **Start the development server**:
   ```bash
   npm run dev
   ```

4. **Build for production**:
   ```bash
   npm run build
   ```

---

## Environment Variables

All Firebase configuration keys are read strictly from Vite environment variables (matching `.env.example`):

| Variable | Description |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain (`<project>.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | Firestore project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Cloud Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID |

---

## Financial & Settlement Algorithms

All monetary math is implemented in pure deterministic JavaScript inside [`src/utils/settlement.js`](src/utils/settlement.js) — no floating-point share summing and no LLM math.

1. **Late-Joiner & Early-Leaver Eligibility (`isMemberActiveOnDate`)**:
   - Every member records `joinedAt` and optional `leftAt`.
   - For an expense on calendar date `expenseDate`, only members satisfying `joinedAt_date <= expenseDate <= leftAt_date` are auto-selected by default.
   - The **Trip Admin** can manually override participant inclusion/exclusion on any expense (e.g., pre-booked fixed stays or special exceptions).

2. **Integer-Paise Exact Rounding (`splitEqualMinorUnits`)**:
   - Expense totals are converted to integer minor units (`paise` for INR, `cents` for USD/EUR, `yen` for JPY) via `Math.round(amount * 10**decimals)`.
   - When splitting `totalMinor` equally among `N` participants sorted deterministically by ID:
     - `base = Math.floor(totalMinor / N)`
     - `remainder = totalMinor % N`
     - The first `remainder` participants receive `base + 1` minor units and the remaining receive `base`.
   - Sum of individual shares is guaranteed to equal `totalMinor` with zero rounding drift.

3. **Payer Share Exclusion (`computeTripFinancials`)**:
   - Each member's net balance is `netMinor = paidMinor - consumedMinor`.
   - When the payer participates in their own split, their own share is included in `consumedMinor`, canceling against `paidMinor` so they are never counted as owing themselves or being owed their own share.

4. **Greedy Cash-Flow Debt Simplification (`computeMinimalSettlements`)**:
   - Separates members into creditors (`netMinor > 0`) and debtors (`netMinor < 0`).
   - Uses a greedy largest-creditor / largest-debtor matching algorithm, repeatedly transferring `min(creditor, debtor)` until all balances reach `0`.
   - Collapses circular debts (e.g., `A → B → C → A`) deterministically and guarantees at most `n - 1` direct transfers for `n` non-settled balances (note: exact global minimum transfer count via subset-sum partitioning is NP-hard; greedy matching provides a fast, predictable `≤ n - 1` bound).

---

## Design & Security Notes

- **Tab-Scoped Traveler Identity (`sessionStorage`)**: Active traveler selection is stored intentionally in `sessionStorage` rather than shared browser storage so multiple tabs can simulate different group members simultaneously for multi-user testing without clobbering one another.
- **Date-Level Attendance Windows + Sub-Day Overrides**: Late-joiner (`joinedAt`) and early-leaver (`leftAt`) auto-selection compares calendar dates (`YYYY-MM-DD`, i.e., `joinedAt_date <= expenseDate <= leftAt_date`), while manual per-expense participant toggles let users handle sub-day exceptions (such as skipping Day 4 breakfast or pre-booked stays).
- **Lightweight UX PINs & Environment Hygiene**: Optional 4-digit trip/member PINs serve purely as lightweight client-side UX convenience for trusted travel groups to reduce accidental profile switching—not cryptographic backend authentication or enforced server-side access control. Firebase client configuration is loaded strictly via Vite environment variables (documented in `.env.example`), with `.env.local` excluded by `.gitignore`.

---

## Screenshots

### 1. Landing Hero & One-Click Rajasthan Demo
![Landing Hero & Multi-Modal Travel Backdrop](./screenshots/01-landing-hero.jpg)
*Sunlit travel hero with multi-modal transport illustration, floating Trip Vibes badges, and one-click Rajasthan demo launcher.*

### 2. Create Multi-Stop Trip Builder
![Create Multi-Stop Trip Form](./screenshots/02-create-multi-stop-trip.jpg)
*Dynamic multi-city route stops builder with smart comma/arrow parsing, default travel mode selection, and optional 4-digit Admin PIN.*

### 3. Multi-Traveler Route Map & Journey Log
![Multi-Traveler Color-Coded Route Map & Journey Log](./screenshots/03-multi-traveler-route-map.jpg)
*Split-panel Leaflet + Esri World Street Map showing parallel color-coded traveler paths across India, floating Color Legend, and chronological Trip Journey Log.*

### 4. Minimized Settlement Plan, WhatsApp Copy & UPI QR
![Minimized Settlement Plan with WhatsApp, UPI & Verified Confirmation](./screenshots/04-minimized-settlement-plan.jpg)
*Greedy min-cash-flow settlement cards with one-click WhatsApp export, Pay via UPI QR action, CSV export, and creditor/Admin-verified settlement confirmation.*

### 5. Spend Analytics (Category Breakdown & Daily Trend)
![Category-Wise Spend & Day-Wise Spending Trend](./screenshots/05-spend-analytics.jpg)
*Interactive Recharts donut breakdown by expense category and daily/cumulative spending trend chart.*

### 6. Paid vs. Consumed Comparison
![Paid vs. Consumed Comparison Chart & Table](./screenshots/06-paid-vs-consumed.jpg)
*Per-traveler out-of-pocket payments compared against exact split consumption and net balances.*

### 7. Travelers & Attendance Windows
![Travelers, Attendance Windows & Profile PIN Protection](./screenshots/07-travelers-attendance.jpg)
*Member roster tracking exact join/leave timestamps, Demo Mode role switching, and optional 4-digit profile PIN controls.*

### 8. Shared Trip Notes & Reminders
![Shared Trip Notes & Reminders](./screenshots/08-trip-notes.png)
*Real-time Trip Notes tab separating active/pinned reminders from completed items with `Completed by <Name>` attribution and Reopen controls.*

### 9. Right-Aligned Undo Control
![Right-Aligned Undo Control in Trip Header](./screenshots/09-undo-header.png)
*Ocean-teal trip header featuring the far-right Undo control aligned above the right-edge balance badge alongside glass Join Code, Invite Link, Switcher, and Live Balances pills.*

### 10. Stop Local Food & Must-Visit Guide
![Stop Local Food & Must-Visit Guide](./screenshots/10-local-food-guide.jpg)
*Collapsible Local Guide & Food drawer inside Route Planner stop cards highlighting Must-Visit Places, Famous Local Food, and Travel Tips beneath the sticky trip header.*
