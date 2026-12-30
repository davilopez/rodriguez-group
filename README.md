# Rodriguez Group GmbH — Iberian Food Import & Retail CRM

Full-stack B2B CRM & Food Distribution Operations platform for **Rodriguez Group GmbH** (Germany), importing Spanish food products (EVOO, Jamón Ibérico, D.O.P. Manchego, Rioja wines, Galician conservas, fresh Valencia citrus & gazpacho) and distributing them to major German supermarket chains (**EDEKA, REWE, ALDI SÜD, Kaufland, METRO, FrischeParadies, Alnatura**).

- **Live URL**: `https://rodriguez-group.nodemio.com`
- **Backend**: NestJS + built-in `node:sqlite` (WAL mode, zero native addon compilation on ARM64 Alpine)
- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Lucide icons
- **Hosting**: Homedroid (Alpine proot Node.js service + Caddy reverse proxy + Cloudflare Tunnel)

## Core Features

- **Operations & Margin Overview**: Booked order volume, net gross margin after freight & WKZ rebates, revenue breakdown by German supermarket group, FEFO shelf-life alerts, and active Spain→Germany reefer freight.
- **Clients & Retail Chains Lifecycle**: Lead → Qualified → Listing Negotiation → Active → Key Account pipeline, GS1 GLN codes, EDI status, WKZ annual rebates, minimum remaining shelf-life (Restlaufzeit / MHD %) rules, and account activity timeline.
- **Spanish Food Providers**: Certified Iberian producers, D.O.P./IFS Food/EU-Bio certifications with expiry dates, Incoterms (EXW/FCA/CPT), lead times, and pallet MOQs.
- **Product Catalog & Landed Cost Calculator**: SKUs by Spanish provider with GTIN-13/EAN, storage/temperature regime, palletization (units/case, cases/Euro-pallet), allergens, and live EXW + freight → wholesale gross margin calculation.
- **Supermarket Orders & EDI**: Full order lifecycle, multi-line order creation with automatic WKZ rebate, Euro-pallet, and margin calculation, plus EU export documentation checklist (CMR, Commercial Invoice, Packing List/SSCC, Sanitary Cert).
- **Lots, FEFO Inventory & EU 178/2002 Mock Recall**: Real-time remaining shelf-life percentage vs. 75% EDEKA/REWE threshold, QA quarantine holds, and one-click backward/forward recall tracing.
- **Cold-Chain Freight & Retail Claims**: Spain→Germany carrier & temperature logger monitoring plus supermarket chargeback tracking and Spanish provider debit note recovery.

## Local Development

```bash
# 1. Start NestJS + SQLite API on http://127.0.0.1:8001/api
cd backend
npm install
npm run build
npm start

# 2. Start Vite React frontend on http://localhost:5173 (proxies /api -> :8001)
cd web
npm install
npm run dev
```

## Homedroid Deployment

```bash
./scripts/deploy-homedroid.sh
```
