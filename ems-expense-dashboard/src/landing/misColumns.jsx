/**
 * Finance MIS columns (see MisTable for the shape):
 * record ID, Requested Date, Requestor Name, Expense/Advance Type, [Expense Claim tab only: Food Claim,
 * Local Conveyance, Site Expense amounts], Amount, Total Raised,
 * Total Claimed, [advances: Advance Period, L1 Approved, Exception], Entity Name, Company Name, Status, Current Step,
 * SLA (claims only — advances have no SLA field).
 * CSV export writes amounts as plain numbers so finance can total them in Excel.
 */
import CurrentStepBadges from './components/CurrentStepBadges.jsx'
import SlaCell from './components/SlaCell.jsx'
import StatusBadge from './components/StatusBadge.jsx'
import { AmountCell, RecordIdCell, RecordTypeCell, RequestorCell, TextCell } from './components/MisTable.jsx'
import { formatSlaExport } from '../lib/exportRecordsCsv.js'

/** Plain number for CSV (no ₹ / thousands separators), up to 2 decimals. */
const csvAmount = (value) => {
    const n = Number(value)
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : ''
}

/** Status wording: `labels` = { approved, pending, rejected }; drafts always read "Draft". */
function rowStatusLabel(labels, row) {
    const wf = String(row.workflowStatus || '').toLowerCase()
    if (wf === 'draft') return 'Draft'
    if (wf === 'withdrawn') return 'Withdrawn'
    if (row.status === 'approved') return labels.approved
    if (row.status === 'rejected') return labels.rejected
    return labels.pending
}

const ADVANCE_STATUS_LABELS = { approved: 'Claimed', pending: 'Submitted', rejected: 'Rejected' }

const amountColumn = (key, label, field) => ({
    key,
    label,
    align: 'right',
    render: (row) => <AmountCell value={row[field]} />,
    mobile: key !== 'amount',
    csv: (row) => csvAmount(row[field]),
})

/** Advance-only columns (same cells as the RMC dashboard's Advance MIS), shown after Total Claimed. */
const ADVANCE_EXTRA_COLUMNS = [
    {
        key: 'period',
        label: 'Advance Period',
        render: (row) => (
            <span className="block whitespace-nowrap text-[11px] sm:text-xs text-slate-600">
                {row.period || '—'}
                {row.days > 0 ? <span className="ml-1 text-slate-400">({row.days}d)</span> : null}
            </span>
        ),
        mobile: true,
        csv: (row) => [row.period, row.days > 0 ? `${row.days} days` : ''].filter(Boolean).join(' · '),
    },
    {
        key: 'approvedAmount',
        label: 'L1 Approved',
        align: 'right',
        render: (row) => (row.approvedAmount > 0 ? <AmountCell value={row.approvedAmount} /> : <span className="text-[11px] text-gray-400">—</span>),
        mobile: true,
        csv: (row) => (row.approvedAmount > 0 ? csvAmount(row.approvedAmount) : ''),
    },
    {
        key: 'exception',
        label: 'Exception',
        render: (row) =>
            row.isException ? (
                <span
                    className="workflow-step-badge text-[11px] px-2 py-0.5"
                    style={{ '--step-bg': 'rgba(124,58,237,.09)', '--step-color': '#6d28d9', '--step-dot': '#7c3aed', '--step-border': 'rgba(124,58,237,.22)' }}
                >
                    <span className="workflow-step-dot" />
                    Raised
                </span>
            ) : (
                <span className="text-[11px] text-slate-400">No</span>
            ),
        mobile: true,
        csv: (row) => (row.isException ? 'Yes' : 'No'),
    },
]

/** All Items tab: claims and advances together, so the record type and status wording come from each row. */
const RECORD_TYPE_COLUMN = {
    key: 'recordType',
    label: 'Record Type',
    render: (row) => (
        <span
            className="fin-record-type"
            style={{ '--rt-color': row.process === 'advance' ? '#2e7d32' : '#1565c0' }}
        >
            {row.process === 'advance' ? 'Expense Advance' : 'Expense Claim'}
        </span>
    ),
    mobile: true,
    csv: (row) => (row.process === 'advance' ? 'Expense Advance' : 'Expense Claim'),
}

/**
 * Expense claims: Food Claim amount right after Expense Type (advances show "—").
 * `typeAmounts` holds the claim's own per-type amounts (see expenseMapper).
 */
const CLAIM_TYPE_AMOUNT_COLUMNS = [{ key: 'food', label: 'Food Claim' }].map(({ key, label }) => {
    const amountOf = (row) => (row.process === 'expense' ? Number(row.typeAmounts?.[key]) || 0 : 0)
    return {
        key: `type_${key}`,
        label,
        align: 'right',
        render: (row) => (amountOf(row) > 0 ? <AmountCell value={amountOf(row)} /> : <span className="text-[11px] text-gray-400">—</span>),
        mobile: true,
        csv: (row) => (amountOf(row) > 0 ? csvAmount(amountOf(row)) : ''),
    }
})

function buildFinanceColumns({
    idLabel,
    typeLabel,
    statusLabels,
    withSla,
    extraAfterClaimed = [],
    leading = [],
    afterType = [],
    amountLabel = 'Amount',
    omit = [],
}) {
    const labelsFor = (row) => (typeof statusLabels === 'function' ? statusLabels(row) : statusLabels)
    const columns = [
        {
            key: 'id',
            label: idLabel,
            render: (row) => <RecordIdCell row={row} />,
            csv: (row) => row.id,
        },
        ...leading,
        {
            key: 'date',
            label: 'Requested Date',
            render: (row) => <span className="text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">{row.date || '—'}</span>,
            mobile: true,
            csv: (row) => row.date,
        },
        {
            key: 'requestorName',
            label: 'Requestor Name',
            width: 170,
            render: (row) => <RequestorCell row={row} />,
            mobile: true,
            csv: (row) => row.employee,
        },
        {
            key: 'type',
            label: typeLabel,
            render: (row, ctx) => <RecordTypeCell row={row} accent={ctx.accent} />,
            csv: (row) => row.category,
        },
        ...afterType,
        amountColumn('amount', amountLabel, 'amount'),
        amountColumn('totalRaised', 'Total Raised', 'totalRaised'),
        amountColumn('totalClaimed', 'Total Claimed', 'totalClaimed'),
        ...extraAfterClaimed,
        {
            key: 'entityName',
            label: 'Entity Name',
            width: 170,
            render: (row) => <TextCell value={row.entityName} />,
            mobile: true,
            csv: (row) => row.entityName,
        },
        {
            key: 'companyName',
            label: 'Company Name',
            width: 190,
            render: (row) => <TextCell value={row.companyName} />,
            mobile: true,
            csv: (row) => row.companyName,
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => <StatusBadge status={row.status} label={rowStatusLabel(labelsFor(row), row)} size="sm" />,
            mobile: true,
            csv: (row) => rowStatusLabel(labelsFor(row), row),
        },
        {
            key: 'step',
            label: 'Current Step',
            width: 190,
            valign: 'top',
            render: (row, ctx) => (
                <CurrentStepBadges text={row.currentStep || (row.status === 'approved' ? 'Completed' : '')} size="sm" accent={ctx.accent} />
            ),
            mobile: 'stacked',
            csv: (row) => row.currentStep,
        },
    ]
    if (withSla) {
        columns.push({
            key: 'sla',
            label: 'SLA',
            valign: 'top',
            render: (row) => <SlaCell deadlineAtMs={row.deadlineAtMs} deadlineLabel={row.deadline} size="sm" />,
            mobile: 'stacked',
            csv: (row) => formatSlaExport(row.deadlineAtMs, row.deadline),
        })
    }
    return columns.filter((col) => !omit.includes(col.key))
}

export function buildExpenseColumns(roleCopy) {
    return buildFinanceColumns({
        idLabel: 'Expense ID',
        typeLabel: 'Expense Type',
        afterType: CLAIM_TYPE_AMOUNT_COLUMNS,
        // v11: Expense Claim tab hides Food Claim, Amount and Total Claimed.
        omit: ['type_food', 'amount', 'totalClaimed'],
        statusLabels: { approved: roleCopy?.summaryApprovedLabel || 'Approved', pending: 'Pending', rejected: 'Rejected' },
        withSla: true,
    })
}

export function buildAllItemsColumns(roleCopy) {
    const claimLabels = { approved: roleCopy?.summaryApprovedLabel || 'Approved', pending: 'Pending', rejected: 'Rejected' }
    return buildFinanceColumns({
        idLabel: 'Record ID',
        typeLabel: 'Expense / Advance Type',
        statusLabels: (row) => (row.process === 'advance' ? ADVANCE_STATUS_LABELS : claimLabels),
        withSla: true,
        leading: [RECORD_TYPE_COLUMN],
        // Advance-only fields stay in the All Items view (and its export); claims show "—" there.
        extraAfterClaimed: ADVANCE_EXTRA_COLUMNS.map((col) => ({
            ...col,
            render: (row, ctx) => (row.process === 'advance' ? col.render(row, ctx) : <span className="text-[11px] text-gray-400">—</span>),
            csv: (row) => (row.process === 'advance' ? col.csv(row) : ''),
        })),
    })
}

export function buildAdvanceColumns() {
    return buildFinanceColumns({
        idLabel: 'Advance ID',
        typeLabel: 'Advance Type',
        amountLabel: 'Requested Amount',
        statusLabels: ADVANCE_STATUS_LABELS,
        withSla: false,
        extraAfterClaimed: ADVANCE_EXTRA_COLUMNS,
        // v11: Expense Advance tab hides Total Raised, Total Claimed and Advance Period.
        omit: ['totalRaised', 'totalClaimed', 'period'],
    })
}
