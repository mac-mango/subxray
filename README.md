# SubXray

A **100% browser-local, zero-login** bank & credit card CSV subscription, silent price-hike, zombie charge, and 48-hour duplicate X-Ray built with Next.js (App Router), TypeScript, Tailwind CSS, PapaParse, and Lucide Icons.

- **Live Demo**: https://subxray.vercel.app
- **Zero Uploads**: All parsing and analysis run strictly in-memory in React state — zero API routes, zero external network requests, zero `localStorage`/`IndexedDB` persistence.

## Features

- **Universal Bank CSV Parser**: Auto-detects delimiter (comma, semicolon, tab), skips up to 15 leading bank banner/metadata rows, supports single signed Amount or split Debit/Credit columns, handles both spend-sign conventions, European number formats, flexible dates (`YYYY-MM-DD`, `MM/DD/YYYY`, `DD/MM/YYYY`, `DD-MMM-YYYY`), `$`/`£`/`€`/`₹` currency detection, and includes a manual column-mapping override drawer.
- **Deterministic Merchant Clustering**: Strips processor prefixes (`PAYPAL *`, `SQ *`, `TST*`, `GOOGLE *`, `APPLE.COM/BILL`, `AMZN MKTP`, `UPI/`, `POS`, `ACH`, `RECURRING`), store numbers, phone numbers, hex/reference IDs, and US city/state codes.
- **Detection Rules**:
  - Weekly, Bi-weekly, Monthly, Quarterly, and Annual recurring subscriptions (`Confirmed` vs `Likely`)
  - Silent price hikes with percentage jump and annualized extra cost
  - Identical-amount duplicate charges within 48 hours
  - Zombie subscriptions (`< 25` billed `4+` times)
- **Interactive Savings Simulator**: Mark subscriptions to cancel to compute real-time projected yearly/monthly savings, inspect raw underlying CSV rows, and export your cancel list as `.md` or `.csv`.
- **1-Click Sample Statement**: Built-in 12-month (~110-row) realistic bank statement for instant testing.

## Local Development

```bash
npm install
npm run dev
```

## Tests & Build

```bash
npm test
npm run lint
npm run build
```
