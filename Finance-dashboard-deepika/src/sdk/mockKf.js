/**
 * Local stand-in for the Kissflow client. Dev only — used when the page is not inside Kissflow.
 * Answers the same workflow URLs kfWorkflow.js calls, with sample expense claims and advances.
 */

const ACCOUNT_ID = 'mock-account'
const USER_ID = 'user-deepika'
const EXPENSE = 'Travel_Expense_A00'
const ADVANCE = 'Refex_Advance_Management_A00'

const DAY = 24 * 60 * 60 * 1000
const iso = (offsetMs) => new Date(Date.now() + offsetMs).toISOString()

const user = (id, name) => ({ _id: id, Name: name, Kind: 'User' })

function expenseRow(row) {
    return {
        _activity_instance_id: `act-${row._id}`,
        _created_at: iso(-6 * DAY),
        _modified_at: iso(-1 * DAY),
        _submitted_at: iso(-5 * DAY),
        _current_assigned_to: [{ Name: 'Deepika Nair' }],
        Department: 'Projects',
        Company__SCIM: 'Refex Industries Ltd',
        current_step_status: 'Pending',
        _status: 'InProgress',
        _current_step: 'Finance Approval',
        ...row,
    }
}

function advanceRow(row) {
    return {
        _activity_instance_id: `act-${row._id}`,
        _created_at: iso(-4 * DAY),
        _modified_at: iso(-1 * DAY),
        _submitted_at: iso(-3 * DAY),
        _current_assigned_to: [{ Name: 'Deepika Nair' }],
        Created_By_Company: 'Refex Industries Ltd',
        CompanySCIM: 'Refex Industries Ltd',
        _status: 'InProgress',
        _current_step: 'Finance Approval',
        ...row,
    }
}

/** My Tasks — records waiting on finance. */
const PENDING = {
    expense: [
        expenseRow({
            _id: 'exp-2401',
            _request_number: 2401,
            Expense_ID: 'EXP-2401',
            Expense_Date: '2026-11-18',
            Expense_Type: 'Site Expense',
            Expense_Purpose: 'Chennai site inspection and vendor meeting',
            _created_by: user('u-priya', 'Priya Sharma'),
            Requestor_Name: 'Priya Sharma',
            Requester_Email: 'priya.sharma@refex.co.in',
            Entity_1: 'RIL-CHN',
            Employee_Record: {
                Name: 'EMP1024',
                EMAIL_ADDRESS_2: 'priya.sharma@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            Deadline: iso(36 * 60 * 60 * 1000),
            Final_Total_Amount: 18450,
            Total_Raised_Amount: 19200,
            Total_Claimable_Amount: 18450,
            Total_Site_Bulk_Claimed_Amount: 18450,
        }),
        expenseRow({
            _id: 'exp-2408',
            _request_number: 2408,
            Expense_ID: 'EXP-2408',
            Expense_Date: '2026-11-22',
            Expense_Type: 'Food Claim',
            Expense_Purpose: 'Team meals during the Tuticorin shutdown',
            _created_by: user('u-arun', 'Arun Kumar'),
            Requestor_Name: 'Arun Kumar',
            Requester_Email: 'arun.kumar@refex.co.in',
            Entity_1: 'RIL-TUT',
            Department: 'Operations',
            Employee_Record: {
                Name: 'EMP1102',
                EMAIL_ADDRESS_2: 'arun.kumar@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            Deadline: iso(5 * 60 * 60 * 1000),
            _current_step: 'L1 Manager',
            Final_Total_Amount: 4620,
            Total_Raised_Amount: 4800,
            Total_Claimable_Amount: 4620,
            Claim_Amount_1: 4620,
        }),
        expenseRow({
            _id: 'exp-2412',
            _request_number: 2412,
            Expense_ID: 'EXP-2412',
            Expense_Date: '2026-11-12',
            Expense_Type: 'Local Conveyance',
            Expense_Purpose: 'Cab travel between plants for the audit week',
            _created_by: user('u-meera', 'Meera Iyer'),
            Requestor_Name: 'Meera Iyer',
            Requester_Email: 'meera.iyer@refex.co.in',
            Entity_1: 'RIL-BLR',
            Department: 'Internal Audit',
            Employee_Record: {
                Name: 'EMP1188',
                EMAIL_ADDRESS_2: 'meera.iyer@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            Deadline: iso(-14 * 60 * 60 * 1000),
            Final_Total_Amount: 3180,
            Total_Raised_Amount: 3180,
            Total_Claimable_Amount: 3180,
            Local_Conveyance_Claim_Amount: 3180,
        }),
        expenseRow({
            _id: 'exp-2419',
            _request_number: 2419,
            Expense_ID: 'EXP-2419',
            Expense_Date: '2026-11-25',
            Expense_Type: 'Daily Allowance',
            Expense_Purpose: 'Per diem for the Hyderabad client visit',
            _created_by: user('u-rahul', 'Rahul Menon'),
            Requestor_Name: 'Rahul Menon',
            Requester_Email: 'rahul.menon@refex.co.in',
            Entity_1: 'RIL-HYD',
            Department: 'Business Development',
            Employee_Record: {
                Name: 'EMP1210',
                EMAIL_ADDRESS_2: 'rahul.menon@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            Deadline: iso(3 * DAY),
            Final_Total_Amount: 7500,
            Total_Raised_Amount: 7500,
            Allowance_Amount: 7500,
        }),
    ],
    advance: [
        advanceRow({
            _id: 'adv-0881',
            _request_number: 881,
            Advance_Id: 'ADV-0881',
            Purpose: 'Onsite mobilisation at the Tuticorin yard',
            Request: 'Project Advance',
            Expense_date: '2026-11-28',
            Do_you_claim_for_Multiple_days_: 'Yes',
            From_Date: '2026-11-28',
            To_Date: '2026-12-02',
            No_of_Days: 5,
            Advance_Amount_1: 50000,
            _created_by: user('u-arun', 'Arun Kumar'),
            Created_By_Email: 'arun.kumar@refex.co.in',
            EntitySCIM: 'RIL-TUT',
            org_EMDB: { Name: 'EMP1102', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
            _current_step: 'L1 Manager',
        }),
        advanceRow({
            _id: 'adv-0894',
            _request_number: 894,
            Advance_Id: 'ADV-0894',
            Purpose: 'Local travel advance for the Chennai site week',
            Request: 'Local Advance',
            Expense_date: '2026-11-26',
            Advance_Amount: 12000,
            _created_by: user('u-priya', 'Priya Sharma'),
            Created_By_Email: 'priya.sharma@refex.co.in',
            EntitySCIM: 'RIL-CHN',
            org_EMDB: { Name: 'EMP1024', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
        }),
        advanceRow({
            _id: 'adv-0902',
            _request_number: 902,
            Advance_Id: 'ADV-0902',
            Purpose: 'Exception for extended stay beyond policy',
            Request: 'Onsite Expense',
            Expense_date: '2026-11-20',
            Do_you_Want_To_raise_Expection: 'Yes',
            Required_Advance_Amount: 75000,
            Advance_Amount_1: 50000,
            _created_by: user('u-meera', 'Meera Iyer'),
            Created_By_Email: 'meera.iyer@refex.co.in',
            EntitySCIM: 'RIL-BLR',
            org_EMDB: { Name: 'EMP1188', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
            _current_step: 'Finance Exception Review',
        }),
    ],
}

/** Participated — records finance already acted on. */
const PARTICIPATED = {
    expense: [
        expenseRow({
            _id: 'exp-2310',
            _request_number: 2310,
            Expense_ID: 'EXP-2310',
            Expense_Date: '2026-11-02',
            Expense_Type: 'Travel',
            Expense_Purpose: 'Train fare for the Mumbai review',
            _created_by: user('u-rahul', 'Rahul Menon'),
            Requestor_Name: 'Rahul Menon',
            Requester_Email: 'rahul.menon@refex.co.in',
            Entity_1: 'RIL-HYD',
            Department: 'Business Development',
            Employee_Record: {
                Name: 'EMP1210',
                EMAIL_ADDRESS_2: 'rahul.menon@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            current_step_status: 'Approved',
            _status: 'Completed',
            _current_step: 'Treasury',
            Deadline: iso(-2 * DAY),
            Final_Total_Amount: 8640,
            Total_Raised_Amount: 8640,
            Total_Claimable_Amount: 8640,
            Claim_Amount_2: 8640,
        }),
        expenseRow({
            _id: 'exp-2288',
            _request_number: 2288,
            Expense_ID: 'EXP-2288',
            Expense_Date: '2026-10-28',
            Expense_Type: 'Accommodation',
            Expense_Purpose: 'Hotel for the two-day vendor conference',
            _created_by: user('u-priya', 'Priya Sharma'),
            Requestor_Name: 'Priya Sharma',
            Requester_Email: 'priya.sharma@refex.co.in',
            Entity_1: 'RIL-CHN',
            Employee_Record: {
                Name: 'EMP1024',
                EMAIL_ADDRESS_2: 'priya.sharma@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            current_step_status: 'Approved',
            _status: 'Completed',
            _current_step: 'Paid',
            Deadline: iso(-8 * DAY),
            Final_Total_Amount: 14200,
            Total_Raised_Amount: 15600,
            Total_Claimable_Amount: 14200,
            Claim_Amount: 14200,
        }),
        expenseRow({
            _id: 'exp-2264',
            _request_number: 2264,
            Expense_ID: 'EXP-2264',
            Expense_Date: '2026-10-19',
            Expense_Type: 'Food Claim',
            Expense_Purpose: 'Client dinner — bill above the policy cap',
            _created_by: user('u-karthik', 'Karthik Rao'),
            Requestor_Name: 'Karthik Rao',
            Requester_Email: 'karthik.rao@refex.co.in',
            Entity_1: 'RIL-MUM',
            Department: 'Sales',
            Employee_Record: {
                Name: 'EMP1304',
                EMAIL_ADDRESS_2: 'karthik.rao@refex.co.in',
                LEGAL_ENTITY_CODE_1: 'RIL',
                REFEX_COMPANY_NAME_1: 'Refex Industries Ltd',
            },
            current_step_status: 'Rejected',
            _status: 'Rejected',
            _current_step: 'Finance Approval',
            Deadline: iso(-12 * DAY),
            Final_Total_Amount: 9800,
            Total_Raised_Amount: 9800,
            Total_Claimable_Amount: 9800,
            Claim_Amount_1: 9800,
        }),
    ],
    advance: [
        advanceRow({
            _id: 'adv-0740',
            _request_number: 740,
            Advance_Id: 'ADV-0740',
            Purpose: 'Project advance for the Q3 site survey',
            Request: 'Project Advance',
            Expense_date: '2026-10-15',
            Advance_Amount_1: 40000,
            L1_Manager_Approved_Amount: 40000,
            _created_by: user('u-arun', 'Arun Kumar'),
            Created_By_Email: 'arun.kumar@refex.co.in',
            EntitySCIM: 'RIL-TUT',
            org_EMDB: { Name: 'EMP1102', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
            _status: 'Completed',
            _current_step: 'Claimed',
        }),
        advanceRow({
            _id: 'adv-0712',
            _request_number: 712,
            Advance_Id: 'ADV-0712',
            Purpose: 'Standard advance for the October travel plan',
            Request: 'Standared Advance',
            Expense_date: '2026-10-08',
            Advance_Amount: 18000,
            L1_Manager_Approved_Amount: 18000,
            _created_by: user('u-rahul', 'Rahul Menon'),
            Created_By_Email: 'rahul.menon@refex.co.in',
            EntitySCIM: 'RIL-HYD',
            org_EMDB: { Name: 'EMP1210', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
            _status: 'Completed',
            _current_step: 'Claimed',
        }),
        advanceRow({
            _id: 'adv-0695',
            _request_number: 695,
            Advance_Id: 'ADV-0695',
            Purpose: 'Advance withdrawn after the trip was cancelled',
            Request: 'Local Advance',
            Expense_date: '2026-10-01',
            Advance_Amount: 8000,
            _created_by: user('u-karthik', 'Karthik Rao'),
            Created_By_Email: 'karthik.rao@refex.co.in',
            EntitySCIM: 'RIL-MUM',
            org_EMDB: { Name: 'EMP1304', Company_Name: 'Refex Industries Ltd', LEGAL_ENTITY_CODE_1: 'RIL' },
            _status: 'Rejected',
            _current_step: 'Finance Approval',
        }),
    ],
}

const ALL_ROWS = [...PENDING.expense, ...PENDING.advance, ...PARTICIPATED.expense, ...PARTICIPATED.advance]

/** Sample progress: the record's own branch, plus skipped sibling branches the tracker hides. */
function progressFor(row) {
    const status = String(row._status || '').toLowerCase()
    const done = status === 'completed'
    const rejected = status === 'rejected'
    const names = ['L1 Manager', 'Finance Approval', 'Treasury']
    const current = String(row._current_step || '').toLowerCase()
    const at = names.findIndex((name) => current.includes(name.toLowerCase().split(' ')[0]))
    const cursor = done ? names.length : Math.max(0, at)
    const steps = names.map((name, i) => ({
        Name: name,
        NodeType: 'UserTask',
        _status: i < cursor ? 'Completed' : i === cursor && !done ? (rejected ? 'Rejected' : 'InProgress') : 'NotStarted',
        ActedBy: i < cursor ? [row._created_by] : [],
        AssignedTo: row._current_assigned_to || [],
        ActedAt: i < cursor ? row._submitted_at || row._created_at : '',
    }))
    const skipped = (name) => ({
        ProcessName: name,
        _status: 'Skipped',
        Steps: names.map((step) => ({ Name: step, NodeType: 'UserTask', _status: 'NotStarted', AssignedTo: [] })),
    })
    return {
        _progress: done ? 100 : Math.round((cursor / names.length) * 100),
        Steps: [
            { Name: 'Start', NodeType: 'Start', _status: 'Completed', ActedBy: [row._created_by], ActedAt: row._created_at },
            {
                Name: 'Branches',
                NodeType: 'Parallel',
                _status: done ? 'Completed' : 'InProgress',
                Process: [
                    { ProcessName: 'Refex', _status: done ? 'Completed' : rejected ? 'Rejected' : 'InProgress', Steps: steps },
                    skipped('Venwind'),
                    skipped('RMC'),
                ],
            },
            { Name: 'Completed', NodeType: 'End', _status: done ? 'Completed' : 'NotStarted' },
        ],
    }
}

function processOf(url) {
    if (url.includes(EXPENSE)) return 'expense'
    if (url.includes(ADVANCE)) return 'advance'
    return null
}

function pageNumber(url) {
    const match = url.match(/page_number=(\d+)/)
    return match ? Number(match[1]) : 1
}

function rowsFor(url) {
    const process = processOf(url)
    if (!process || pageNumber(url) > 1) return []
    if (url.includes('/pending/')) return PENDING[process]
    if (url.includes('/participated/')) return PARTICIPATED[process]
    return []
}

function showInfo(message) {
    console.info(message)
    const existing = document.getElementById('mock-kf-toast')
    if (existing) existing.remove()
    const toast = document.createElement('div')
    toast.id = 'mock-kf-toast'
    toast.textContent = message
    toast.setAttribute(
        'style',
        'position:fixed;right:16px;bottom:16px;z-index:9999;max-width:360px;padding:12px 14px;border-radius:12px;background:#0f6b7a;color:#fff;font:500 13px/1.4 Inter,sans-serif;box-shadow:0 10px 30px rgba(15,107,122,.28)'
    )
    document.body.appendChild(toast)
    setTimeout(() => toast.remove(), 3200)
}

function route(url) {
    if (url.startsWith('/user/2/')) {
        return { Company: 'Refex Industries Ltd', Name: 'Deepika Nair', _id: USER_ID }
    }
    if (url.includes('/pending/activity/count')) {
        return [{ _id: 'step-pending', Name: 'Finance Approval' }]
    }
    if (url.includes('/participated/activity/count')) {
        return [{ _id: 'step-done', Name: 'Completed' }]
    }
    if (url.includes('/process-report/')) {
        return { Data: [], Columns: [] }
    }
    if (url.includes('/myitems')) {
        return { Data: [] }
    }
    if (url.includes('/pending/') || url.includes('/participated/')) {
        return { Data: rowsFor(url) }
    }
    const progress = url.match(/\/([^/?]+)\/progress(?:\?|$)/)
    if (progress) {
        const row = ALL_ROWS.find((r) => r._id === decodeURIComponent(progress[1]))
        return row ? progressFor(row) : { Steps: [] }
    }
    const item = url.match(/\/([^/?]+)(?:\?|$)/)
    const id = item ? decodeURIComponent(item[1]) : ''
    const row = ALL_ROWS.find((r) => r._id === id)
    if (row) return row
    return { Data: [] }
}

export function createMockKf() {
    const client = {
        account: { _id: ACCOUNT_ID, Name: 'Refex Group' },
        user: {
            _id: USER_ID,
            Name: 'Deepika Nair',
            Email: 'deepika.nair@refex.co.in',
            Company: 'Refex Industries Ltd',
            AppRoles: [{ Name: 'Finance Executive' }],
        },
        app: {
            setVariable: async () => {},
            page: {},
            getProcess() {
                return {
                    async createItem() {
                        return { _id: 'mock-new', _activity_instance_id: 'act-mock-new' }
                    },
                    openForm(item) {
                        const row = ALL_ROWS.find((r) => r._id === item?._id)
                        const label = row?.Expense_ID || row?.Advance_Id || item?._id || 'record'
                        showInfo(`Mock preview only — ${label} would open in Kissflow.`)
                        return Promise.resolve()
                    },
                    async deleteItem() {
                        return {}
                    },
                }
            },
        },
        client: { showInfo },
        api(url, options = {}) {
            const method = String(options.method || 'GET').toUpperCase()
            if (method !== 'GET') return Promise.resolve({})
            return Promise.resolve(route(url))
        },
    }
    return client
}
