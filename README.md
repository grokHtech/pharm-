# Pharmacy Inventory (local JSON store)

Simple cross-platform pharmacy inventory and billing demo. Uses local JSON file (`db.json`) as storage and a `rates.json` file for currency conversion (NGN base).

Features
- Inventory CRUD (server-backed JSON file)
- Billing with a cart, invoice creation, and stock decrement
- Currency switcher (NGN + sample international rates)

Requirements
- Node.js 14+

Install & run

1. Install dependencies

```powershell
npm install
```

2. Start the app

```powershell
npm start
```

Open http://localhost:3000

Notes
- Prices are stored in NGN (Nigerian Naira) in the DB. `rates.json` contains `rates` mapping where values are NGN per unit of that currency (e.g. `"USD": 1000` means 1 USD = 1000 NGN). The UI converts display values using these rates.
- For production or multi-user setups, replace the JSON store with a real DB (SQLite, Postgres, etc.).

Cross-platform install notes

- Windows (PowerShell):

```powershell
git clone <repo>
cd pharmacy-inventory
npm install
# copy .env.example to .env and edit if you want custom PORT or DB_PATH
copy .env.example .env
npm start
```

- macOS / Linux (bash):

```bash
git clone <repo>
cd pharmacy-inventory
npm install
# copy .env.example to .env and edit if you want custom PORT or DB_PATH
cp .env.example .env
npm start
```

Background/daemon options

- For a simple cross-platform process manager use `pm2` (npm i -g pm2) and run:

```powershell
pm2 start server.js --name pharmacy-inventory
pm2 save
```

Post-install helper

- The package includes a `postinstall` script that runs `node ./bin/setup.js` to ensure the local JSON DB is created and seeded. If you install via `npm install` this runs automatically.

Security & production notes

- This project uses a local JSON file for storage (single-writer). For multi-user deployments move to SQLite/Postgres and add authentication before exposing the app.
