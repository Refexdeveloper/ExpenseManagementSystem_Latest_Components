/** Localhost-only Kissflow stand-in so the expense dashboard can be reviewed outside Kissflow. */

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

function iso(offsetMs) {
    return new Date(Date.now() + offsetMs).toISOString()
}

function claim({ id, code, status, step, type, amount, name, email, daysAgo, deadlineHours, food = 0, local = 0, allowance = 0, receipt = true }) {
    const created = iso(-daysAgo * DAY)
    return {
        _id: id,
        _activity_instance_id: `Act-${id}`,
        _status: status,
        _current_step: step,
        _created_at: created,
        _modified_at: created,
        _created_by: { Name: name, Email: email },
        Expense_ID: code,
        Expense_Date: created.slice(0, 10),
        Expense_Type: type,
        Total_Claimable_Amount: amount,
        SLA_Deadline: iso(deadlineHours * HOUR),
        Column__TAcTPEAKs: food,
        Column_xZXMgYqgvI: local,
        'Column_133Ac5B7-c': allowance,
        Column_POeXx74WyO: receipt,
    }
}

const MY_ROWS = [
    claim({
        id: 'PkExp0001',
        code: 'EXP-2401',
        status: 'InProgress',
        step: 'Manager Approval',
        type: 'Food Claim',
        amount: 2450,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 1,
        deadlineHours: 18,
        food: 2450,
    }),
    claim({
        id: 'PkExp0002',
        code: 'EXP-2402',
        status: 'InProgress',
        step: 'Finance Review',
        type: 'Local Conveyance, Food Claim',
        amount: 1860,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 2,
        deadlineHours: 6,
        food: 640,
        local: 1220,
    }),
    claim({
        id: 'PkExp0003',
        code: 'EXP-2403',
        status: 'InProgress',
        step: 'Manager Approval',
        type: 'Daily Allowance',
        amount: 3200,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 4,
        deadlineHours: -8,
        allowance: 3200,
    }),
    claim({
        id: 'PkExp0004',
        code: 'EXP-2390',
        status: 'Completed',
        step: 'Completed',
        type: 'Food Claim',
        amount: 980,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 9,
        deadlineHours: 48,
        food: 980,
    }),
    claim({
        id: 'PkExp0005',
        code: 'EXP-2384',
        status: 'Completed',
        step: 'Paid',
        type: 'Local Conveyance',
        amount: 1540,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 12,
        deadlineHours: 72,
        local: 1540,
    }),
    claim({
        id: 'PkExp0006',
        code: 'EXP-2377',
        status: 'Rejected',
        step: 'Rejected',
        type: 'Daily Allowance',
        amount: 2100,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 6,
        deadlineHours: -30,
        allowance: 2100,
        receipt: false,
    }),
    claim({
        id: 'PkExp0007',
        code: 'EXP-2410',
        status: 'Draft',
        step: 'Draft',
        type: 'Food Claim',
        amount: 430,
        name: 'Raghul J E',
        email: 'raghul.je@refex.co.in',
        daysAgo: 0,
        deadlineHours: 36,
        food: 430,
        receipt: false,
    }),
]

const TEAM_ROWS = [
    claim({
        id: 'PkExp0101',
        code: 'EXP-3101',
        status: 'InProgress',
        step: 'Manager Approval',
        type: 'Food Claim',
        amount: 3120,
        name: 'Deepika Lakshmi',
        email: 'deepika.lakshmi@refex.co.in',
        daysAgo: 1,
        deadlineHours: 10,
        food: 3120,
    }),
    claim({
        id: 'PkExp0102',
        code: 'EXP-3102',
        status: 'InProgress',
        step: 'Finance Review',
        type: 'Local Conveyance',
        amount: 890,
        name: 'Sakthivel S',
        email: 'sakthivel.s@refex.co.in',
        daysAgo: 3,
        deadlineHours: -4,
        local: 890,
    }),
    claim({
        id: 'PkExp0103',
        code: 'EXP-3103',
        status: 'InProgress',
        step: 'Manager Approval',
        type: 'Daily Allowance, Food Claim',
        amount: 4700,
        name: 'Pravin Kumar Raja',
        email: 'pravin.raja@refex.co.in',
        daysAgo: 2,
        deadlineHours: 20,
        food: 1500,
        allowance: 3200,
    }),
]

function rowsForMyItems(url) {
    const status = String(url).split('/myitems/')[1]?.split('?')[0] || ''
    if (!status) return MY_ROWS
    return MY_ROWS.filter((row) => row._status.toLowerCase() === status.toLowerCase())
}

export function isLocalPreviewHost() {
    if (typeof window === 'undefined') return false
    const host = window.location.hostname
    return host === 'localhost' || host === '127.0.0.1'
}

export function createLocalKissflow() {
    const user = {
        _id: 'UsLocal',
        Name: 'Raghul J E',
        FirstName: 'Raghul',
        Email: 'raghul.je@refex.co.in',
        AppRoles: [{ Name: 'Finance Manager' }],
        Roles: [{ Name: 'Finance Manager' }],
    }

    return {
        user,
        account: { _id: 'local-account', Name: 'Refex Industries Limited' },
        context: {
            user,
            account: { _id: 'local-account', Name: 'Refex Industries Limited' },
        },
        async api(path) {
            const url = String(path || '')
            if (url.includes('/preference/')) return { status: 'ok' }
            if (url.includes('/pending/activity/count')) {
                return { Data: [{ _id: 'ActivityManager', Name: 'Manager Approval', Count: TEAM_ROWS.length }] }
            }
            if (url.includes('/pending/')) return { Data: TEAM_ROWS }
            if (url.includes('/myitems')) return { Data: rowsForMyItems(url) }
            if (url.includes('/process-report/')) return { Data: [...MY_ROWS, ...TEAM_ROWS] }
            if (url.includes('/user/2/')) return user
            return { Data: [] }
        },
        app: {
            async setVariable() {},
            async getVariable() {
                return ''
            },
            page: {
                openPopup(id) {
                    console.info('Local preview popup:', id)
                },
            },
        },
        client: {
            showInfo(message) {
                console.info(message)
            },
        },
    }
}
