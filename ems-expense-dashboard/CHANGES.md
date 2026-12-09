# EMS Expense Dashboard – change log (v11 + v12)

v11 was made by hand-editing the built JavaScript because its React source wasn't at hand. The original
React project (`ems-expense-dashboard-source.zip`, 4 Nov) has since been found: it rebuilds byte-for-byte
the bundle v11 was edited from. In this project every change below is real source code
(see `changes-v11-v12.diff`). The "After:" snippets refer to the old hand-edited bundle and are kept
for reference only.

---

## 1. Expense MIS – removed columns
- Expense Claim tab: removed **Food Claim, Amount, Total Claimed**.
- Expense Advance tab: removed **Total Raised, Total Claimed, Advance Period**.
- The "All" tab is unchanged.

After:
- `amountLabel:o="Amount",omit:_om=[]}){`
- `c.filter(x=>!_om.includes(x.key))}function ky`
- `omit:["type_food","amount","totalClaimed"]`
- `omit:["totalRaised","totalClaimed","period"]`

## 2. Expense Advance – Requested Amount
Kissflow's list APIs do not return the advance amount fields, so the amount is
read from each advance's own record.

After: `async function _ad(e,t,n,m){` and `return n.processId===_s&&await _ad(e,t,n,m),m}`

## 3. Records open the Kissflow form on every click
Opening a form no longer waits for Kissflow to report that it closed. Kissflow
never reports that, which used to block every click after the first one.

Before: `try{await t.openForm(n)}`
After:  `try{const i=t.openForm(n);i&&typeof i.catch=="function"&&i.catch(l)}`

## 4. Record opening uses the user's own activity ID
If the record's current step isn't the user's, the dashboard looks for the
user's own activity on it (My Items / My Tasks / Participated). If Kissflow
still refuses, the dashboard's details popup is shown and scrolled into view.

After: `async function _oa(e,t,n){`,
`(await _oa(r,e.processId,i)).filter(o=>!l.includes(o))`,
`scrollIntoView?.({block:"center",behavior:"smooth"})`

## 5. Expense ID / Advance ID
- Advance ID shows Kissflow's `Advance_Id` exactly as stored.
  After: `function Uy(e){const t=ae(e?.Advance_Id).trim();if(t)return t;`
- Full IDs are shown (no truncation).
  After: `record-id-badge inline-block whitespace-nowrap align-middle`
- Draft expense claims (no Expense ID yet) show "Draft".
  After: `split(/\s+raised for\b/i)[0]`

## 6. Company Name and Entity Name from Org_Employee_Master_1
- Company Name = dataset "Company Name" (`Company_Name`), falling back to
  `REFEX_COMPANY_NAME_1` while that column is empty.
- Entity Name = dataset `LEGAL_ENTITY_CODE_1`.
- Dataset values take priority over the record's own fields.

After: `const R=ve(C?.Company_Name,C?.[l])`, `companyName:r,entityName:i}`,
`vt(e?.Employee_Record,["LEGAL_ENTITY_CODE_1"])`,
`vt(e?.org_EMDB,["Company_Name","REFEX_COMPANY_NAME_1"])`

## 7. Cards – bar graphs removed
The small bar graphs are removed from all 8 cards (Total Submitted, Pending,
Approved, Rejected, Expense Advance, Site Expense, Food Claim, Local Conveyance).

Removed: the `tfx-kpi-bars` element (the text `tfx-kpi-bars` no longer appears).

## 8. Me / My Team
- My Team opens on **My Tasks**. After: `cI={me:"inProgress",team:"myTasks"}`
- Employee-only users see Me and a greyed-out, unclickable My Team.
  After: `u.jsx(yI,{scope:e,onChange:Ip,lockTeam:_emp})`, `k==="employee"`

## 9. Delete only in Draft
Before: `xp=dn.key==="draft"||!!dn.filter,`
After:  `xp=dn.key==="draft",`

## 10. In Progress / Completed load the user's own records
Records come from the user's own Kissflow lists (My Items, My Tasks,
Participated) instead of the admin list, like the reference project
`expense-management-og`, so every record shown opens the correct form.

After: `async function Yy(e,t,n){const r=[],i=new Set,l=await Promise.all([Sr(e,t,n),Kf(e,t,n),Qf(e,t,n)]);`

## 11. Workflow Tracker, View button, Fields dropdown (v12)
Source: `WorkflowTracker.jsx`, `RecordWorkflowPanel.jsx`, `FieldsMenu.jsx`, `FinanceMis.jsx`, `landing/index.jsx`.

- **Workflow Tracker**: an arrow column after the checkbox opens an accordion under the record:
  the record's details (the visible MIS fields) on the left and the Workflow Tracker on the right,
  showing its workflow as a vertical step list in the Status Tracker card style (green tick =
  Completed, orange dot = In Progress, black "Not Started" pill). Each branch (Refex, Venwind, RMC)
  is a heading with its status and lists its own steps underneath; steps with nobody assigned show "Unassigned".
  Click a branch heading to collapse or expand it.
  Data: `GET /process/2/{account}/{Travel_Expense_A00 | Refex_Advance_Management_A00}/{instance}/progress`
  (read-only Kissflow progress endpoint). Close with the arrow or Close.
- **View**: new last column **Action** with a **View** button (also inside the Workflow Tracker).
  It calls the dashboard's existing record-open handler (same as a row click), which opens the real
  Expense Claim / Expense Advance form.
- **Fields**: a "Fields (n/m)" dropdown next to Export, under the Expense Claim / Expense Advance tabs.
  Tick/untick fields to show/hide MIS columns. Each tab has its own choice, remembered in the
  browser (localStorage key `ems_mis_hidden_cols`). At least one field always stays visible.
  CSV export is unchanged (still exports all fields).
- **Me / My Team views**: Me shows Draft / In Progress / Completed (your own items).
  My Team shows only My Tasks (records pending with you, from Kissflow's pending lists) and
  Participated (records from Kissflow's participated lists, showing only those with the
  dashboard's "Approved" status).
  In v11 all five view tabs were shown for both Me and My Team.
- Row click, cards, filters, tabs, export and delete are unchanged.

