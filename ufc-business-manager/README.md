# UMAIR FOREIGN CROCKERY (UFC) — Business Management Software

Complete offline-first wholesale & retail business management suite built specifically for **UMAIR FOREIGN CROCKERY (UFC)** (*Elegance for Every Home*).

---

## 1. Quick Start (100% Offline)

### Prerequisites
- Node.js **v24+** (uses native built-in `node:sqlite`, zero external database server required)

### Run on Windows
- Double-click `START_UFC.bat`, **or** run in terminal:
```bash
npm start
```
Then open **http://127.0.0.1:4800** in your browser.

### Default Accounts
| Role | Username | Password | Access Level |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | Full unrestricted control (Costs, Landed Costs, Profit & Loss, Users, Backups, Settings) |
| **Staff** | `staff` | `staff123` | Restricted showroom/POS permissions (Costs & Profit hidden by default) |

> **Security Note:** Change default passwords immediately under **Users & Permissions**.

---

## 2. Architecture & Project Structure

```
ufc-business-manager/
├── START_UFC.bat                 # One-click Windows offline launcher
├── package.json                  # Root scripts (start, build, test)
├── server/
│   ├── assets/ufc-logo.jpg       # Official unmodified UFC emblem for PDFs
│   ├── data/ufc_business.sqlite  # Local SQLite database (auto-created on first run)
│   ├── backups/                  # Local SQLite backup snapshots (.sqlite)
│   ├── src/
│   │   ├── app.js                # Express app serving REST API + built React SPA
│   │   ├── index.js              # Local HTTP server (127.0.0.1:4800)
│   │   ├── db/database.js        # Schema, WAL mode, scrypt auth, seed data
│   │   ├── middleware/auth.js    # Token auth, RBAC permissions, cost/profit masking
│   │   ├── routes/api.js         # REST API (/api/v1/*)
│   │   └── services/             # Modular domain services (ready for web integration)
│   │       ├── productService.js
│   │       ├── pricingService.js
│   │       ├── purchaseService.js
│   │       ├── salesService.js
│   │       ├── ledgerService.js
│   │       ├── returnsDamagesService.js
│   │       ├── financeService.js
│   │       ├── reportService.js
│   │       ├── backupService.js
│   │       └── websiteSyncService.js
│   └── tests/
│       └── businessWorkflows.test.js
└── client/
    ├── public/assets/
    │   ├── ufc-logo.jpg          # Official unmodified UFC emblem
    │   └── ufc-hero.jpg          # Official UFC luxury crockery backdrop
    └── src/
        ├── App.jsx               # 23-module luxury shell & permission router
        ├── components/           # Login, Royal Ornaments, SVG Barcode generator
        └── pages/                # All 23 working modules
```

---

## 3. Implemented Business Modules (All 23)

1. **Dashboard Management** — Non-sensitive operational summary (Total Products, Categories, Product Count per Category chart, Saleable vs Damaged Stock, Receivables, Payables, Alerts). *Sales Overview* and *Admin Profit Overview* live in separate permission-gated tabs.
2. **Product Management** — SKU, EAN-13/Code128 barcode, unit/pieces, fragile flag, wholesale/retail pricing, Admin-only purchase/landed cost.
3. **Category Management** — Crockery categories with product counts and stock totals.
4. **Barcode Management** — Offline SVG barcode rendering, scanner verification & printable label sheets.
5. **Supplier Management** — Importer/vendor directory and payable balances.
6. **Purchase Management** — Purchase bills with additional expenses (Freight, Customs, Packing) proportionally allocated into **Unit Landed Cost** and weighted-average inventory cost.
7. **Inventory / Stock Management** — Separate `saleable_stock` and `damaged_stock`, stock adjustments, and full audit trail (`stock_movements`).
8. **Retailer / Customer Management** — Wholesale retailers & walk-in customers with credit limits and receivable tracking.
9. **Customer-Wise Pricing Management** — Negotiated prices per retailer + product, automatically applied on future POS/wholesale invoices.
10. **Sales & POS Billing** — Barcode scanning, automatic negotiated rate lookup, optional "Save Agreed Rate" at checkout, discounts/tax/delivery, partial/credit billing, and instant PDF invoice.
11. **Invoice Management** — Searchable archive with **immutable historical snapshots** of prices, landed costs, and profits.
12. **Customer Accounts & Ledger** — Running debit/credit/balance statements with date filters and PDF/Excel export.
13. **Supplier Accounts & Ledger** — Running payable ledger and statement exports.
14. **Payment Management** — Customer installments (auto-allocated or invoice-linked) and supplier payments.
15. **Returns & Exchanges Management** — Return items as **Good / Resellable** (restores `saleable_stock`) or **Damaged / Broken** (routes to `damaged_stock` + `damage_logs`).
16. **Damaged / Broken Stock Management** — Dedicated fragile crockery breakage tracker and disposal workflow.
17. **Expenses Management** — Operating expenses by category and date.
18. **Profit & Loss Management** — Admin-only P&L statement using historical COGS snapshots, returns, breakage write-offs, and operating expenses.
19. **Reports & Analytics** — On-screen preview, **PDF**, and **Excel (.xlsx)** exports for Sales, Purchases, Inventory, Customer Statements, Supplier Statements, Payments, Expenses, and Profit & Loss.
20. **User & Staff Management** — Admin & Staff roles with granular per-user permission checkboxes.
21. **Settings & Configuration** — Business profile, currency, invoice footer, barcode prefix.
22. **Backup & Data Recovery** — Atomic SQLite snapshots (`VACUUM INTO`), download `.sqlite`, and upload/restore with automatic pre-restore safety snapshot.
23. **Future Website Integration** — Isolated API key, webhook URL, product sync flags, and catalog export payload preview (disabled offline by default; sensitive costs/profits excluded).

---

## 4. Verification & Automated Tests

Run the backend business workflow integration test suite:
```bash
npm test
```
Tests verify: customer-wise pricing auto-application & persistence, purchase landed-cost allocation, partial installment ledgers, fragile damaged-stock exclusion & return disposition, historical invoice/profit immutability, staff permission masking, PDF/Excel generation, and SQLite backup/restore.
