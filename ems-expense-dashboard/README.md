# EMS Expense Dashboard — v12 (React + Vite source)

Kissflow custom page for Expense Claims (`Travel_Expense_A00`) and Expense Advances
(`Refex_Advance_Management_A00`), app `EMS_001_A00`.

This is the original React project (`ems-expense-dashboard-source.zip`, 4 Nov build) with every v11 and v12
change applied as real source code. The 4 Nov source rebuilds byte-for-byte the bundle that v11 was
hand-edited from, so nothing from v11 is lost. See `CHANGES.md` for the full list and
`changes-v11-v12.diff` for the exact source changes.

## Folder layout

Keep these three folders side by side (same as the original source zip). The project imports
the expense icons from `../expense_icons`:

```
ems-expense-dashboard-v12-node/
├── ems-expense-dashboard/      ← this project (run the commands here)
├── expense_icons/
├── raghul_icons/
└── ems-expense-dashboard-final-v12.zip   ← ready-to-upload build
```

## Requirements

Node.js 18 or newer (`.npmrc` has `engine-strict=true`).

## Commands

```
npm ci                  # install the exact dependency versions (package-lock.json)
npm run build           # build into dist/
npm run zip             # build + create ems-expense-dashboard.zip for Kissflow (max 1 MB)
npm run preview:mock    # build + open http://localhost:5651/ with sample data (no Kissflow needed)
```

`npm run dev` expects HTTPS certificates in `cert/` (as in the original project); use
`npm run preview:mock` to look at the page locally instead.

## Upload to Kissflow

Run `npm run zip` and upload `ems-expense-dashboard.zip` to the custom page.
`../ems-expense-dashboard-final-v12.zip` is that same build, ready to upload.

## Where things are

| File | What it does |
|---|---|
| `src/landing/index.jsx` | Page: hero, filters, cards, Me / My Team, record views |
| `src/landing/components/FinanceMis.jsx` | Expense MIS table (tabs, chips, Fields, Export, rows, View, accordion) |
| `src/landing/components/WorkflowTracker.jsx` | **v12** Workflow Tracker card (reads the record's Kissflow progress) |
| `src/landing/components/RecordWorkflowPanel.jsx` | **v12** accordion: record details left, Workflow Tracker right, View button |
| `src/landing/components/FieldsMenu.jsx` | **v12** Fields dropdown + per-tab hidden columns |
| `src/landing/misColumns.jsx` | MIS columns per tab |
| `src/landing/mappers/*.js` | Kissflow record → dashboard row |
| `src/lib/kfWorkflow.js` | Kissflow list APIs, open form, delete |
| `src/config/rmcProcesses.js` | Process / app / dataset ids |
| `preview/mock-kf.js` | Sample data for `npm run preview:mock` (not uploaded) |
