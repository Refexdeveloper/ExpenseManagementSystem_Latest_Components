import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { kf } from '../sdk/index.js'
import '../styles/dashboard-fx.css'
import AnimatedKpiCard from './components/AnimatedKpiCard.jsx'
import FinanceMis from './components/FinanceMis.jsx'
import RecordDetailsModal from './components/RecordDetailsModal.jsx'
import FilterSelect from './components/FilterSelect.jsx'
import { EXPENSE_TYPES, buildTypeDefs } from './typeStyles.js'
import PeriodPicker from './components/PeriodPicker.jsx'
import { EMPTY_MASTER, loadEmployeeMaster, withEmployeeMaster } from '../lib/employeeMaster.js'
import { ALL_TIME, inPeriod } from '../lib/periods.js'
import { buildAdvanceColumns, buildAllItemsColumns, buildExpenseColumns } from './misColumns.jsx'
import { mapExpenseRow } from './mappers/expenseMapper.js'
import { mapAdvanceRow } from './mappers/advanceMapper.js'
import { ADVANCE_PROCESS, RMC_DASHBOARD_SCOPE_VAR, RMC_EXPENSE_PROCESS } from '../config/rmcProcesses.js'
import {
    createApi,
    deleteProcessItems,
    fetchProcessRows,
    getClient,
    openNewRequestForm,
    openRecordForm,
    safeSetVariable,
} from '../lib/kfWorkflow.js'
import { compareByDeadlineThenLatest, formatINR, toNumber } from '../lib/kfValues.js'

const EXPENSE_ACCENT = '#1E88E5'
const ADVANCE_ACCENT = '#43A047'
const ALL_ACCENT = '#0f6b7a'

/** Expense claims: Submitted / Pending / Approved / Rejected (Employee expense dashboard buckets). */
const EMPTY_CLAIM_KPI = {
    submittedCount: 0,
    submittedAmount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    approvedCount: 0,
    approvedAmount: 0,
    rejectedCount: 0,
    rejectedAmount: 0,
}

/** Expense advance: Submitted / Claimed (employee-dashboard-v2 advance card buckets). */
const EMPTY_ADVANCE_KPI = {
    submittedCount: 0,
    submittedAmount: 0,
    claimedCount: 0,
    claimedAmount: 0,
}

/** Employee dashboard rule: an advance is Claimed once approved / completed / paid; everything else is Submitted. */
const isAdvanceClaimed = (row) => row.status === 'approved'

function roundAll(obj) {
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, Math.round(v)]))
}

function computeClaimKpi(rows) {
    const next = { ...EMPTY_CLAIM_KPI }
    for (const item of rows) {
        const amount = toNumber(item.amount)
        const bucket = item.status === 'approved' ? 'approved' : item.status === 'rejected' ? 'rejected' : 'pending'
        next[`${bucket}Count`] += 1
        next[`${bucket}Amount`] += amount
    }
    next.submittedCount = next.pendingCount + next.approvedCount + next.rejectedCount
    next.submittedAmount = next.pendingAmount + next.approvedAmount + next.rejectedAmount
    return roundAll(next)
}

function computeAdvanceKpi(rows) {
    const next = { ...EMPTY_ADVANCE_KPI }
    for (const item of rows) {
        const bucket = isAdvanceClaimed(item) ? 'claimed' : 'submitted'
        next[`${bucket}Count`] += 1
        next[`${bucket}Amount`] += toNumber(item.amount)
    }
    return roundAll(next)
}

/** camelCase KPI key → `snake_case` variable suffix. */
const toSnake = (key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

async function publishKpiVariables(scope, prefix, kpi) {
    await Promise.all(
        Object.entries(kpi).map(([field, value]) => {
            const base = `${prefix}_${toSnake(field)}`
            return safeSetVariable(scope === 'team' ? `team_${base}` : base, value)
        })
    )
}

/** Per-process wiring: data source, mapper, KPI rule, MIS tab and copy. */
const PROCESSES = {
    expense: {
        processDef: RMC_EXPENSE_PROCESS,
        mapRow: mapExpenseRow,
        computeKpi: computeClaimKpi,
        label: 'expense',
        tabLabel: 'Expense Claim',
        tabIcon: 'ri-receipt-line',
        createLabel: 'Expense Claim',
        createHint: 'Raise a new expense claim',
        accent: EXPENSE_ACCENT,
        csvFilenameBase: 'ems-expense-claims',
        showSla: true,
        minTableWidth: 1900,
    },
    advance: {
        processDef: ADVANCE_PROCESS,
        mapRow: mapAdvanceRow,
        computeKpi: computeAdvanceKpi,
        label: 'advance',
        tabLabel: 'Expense Advance',
        tabIcon: 'ri-hand-coin-line',
        createLabel: 'Expense Advance',
        createHint: 'Request a local or project advance',
        accent: ADVANCE_ACCENT,
        csvFilenameBase: 'ems-expense-advances',
        showSla: false,
        minTableWidth: 2150,
    },
}

const columnsFor = (tab, roleCopy) =>
    tab === 'all' ? buildAllItemsColumns(roleCopy) : tab === 'advance' ? buildAdvanceColumns() : buildExpenseColumns(roleCopy)

/** Records switch: Me = the user's own requests (My Items); My Team = everyone's records (admin All Items). */
const SCOPES = [
    { id: 'me', label: 'Me', short: 'Me', view: 'myItems' },
    { id: 'team', label: 'My Team', short: 'Team', view: 'allItems' },
]
const scopeDef = (id) => SCOPES.find((s) => s.id === id) || SCOPES[0]

/**
 * Status bucket used by the KPI cards and their MIS filter. Drafts are not submitted, so they are left out;
 * withdrawn records count in Total Submitted only (they are neither pending nor rejected).
 */
function statusBucket(row) {
    const wf = String(row.workflowStatus || '').toLowerCase()
    if (wf === 'draft') return 'draft'
    if (wf === 'withdrawn') return 'withdrawn'
    if (row.status === 'rejected' || wf === 'rejected') return 'rejected'
    if (row.status === 'approved') return 'approved'
    return 'pending'
}

/**
 * Expense MIS lanes (top right): My Items (default) vs My Tasks.
 * My Items sub-views: Draft / In Progress / Completed (own My Items lists).
 * My Tasks: pending activities assigned to the user.
 */
const MIS_LANES = [
    { key: 'myItems', label: 'My Items' },
    { key: 'myTasks', label: 'My Tasks' },
]
const DEFAULT_MIS_LANE = 'myItems'
const DEFAULT_MIS_VIEW = { myItems: 'inProgress', myTasks: 'myTasks' }

const MIS_VIEWS = [
    { key: 'draft', label: 'Draft', lane: 'myItems', fetchView: 'draft' },
    { key: 'inProgress', label: 'In Progress', lane: 'myItems', fetchView: 'inProgress' },
    { key: 'completed', label: 'Completed', lane: 'myItems', fetchView: 'completed' },
    { key: 'myTasks', label: 'My Tasks', lane: 'myTasks', fetchView: 'myTasks' },
]
const misViewsForLane = (lane) => MIS_VIEWS.filter((v) => v.lane === lane)
const viewFor = (key) => MIS_VIEWS.find((v) => v.key === key) || MIS_VIEWS[1]
const laneForView = (key) => viewFor(key).lane || DEFAULT_MIS_LANE

/** Type cards reuse the summary card (`.tfx-kpi.<variant>` colours) with their own icon. */
const TYPE_CARD_LOOK = {
    advance: { variant: 'all', icon: 'ri-hand-coin-line' },
    site: { variant: 'draft', icon: 'ri-building-2-line' },
    food: { variant: 'approved', icon: 'ri-restaurant-2-line' },
    local: { variant: 'pending_approval', icon: 'ri-taxi-line' },
}

/** Workflow rows for one process + record view, mapped and sorted for the dashboard. */
async function loadRows(def, api, accountId, viewKey) {
    const rawRows = await fetchProcessRows(api, accountId, def.processDef, viewKey)
    return rawRows.map((row, i) => def.mapRow(row, i)).sort(compareByDeadlineThenLatest)
}

/** Loads one process for the scope and publishes its KPI variables. Drafts are left out (not submitted). */
async function loadProcess(def, api, accountId, scope) {
    const rows = (await loadRows(def, api, accountId, scopeDef(scope).view)).filter((row) => statusBucket(row) !== 'draft')
    await publishKpiVariables(scope, def.processDef.kpiVariablePrefix, def.computeKpi(rows))
    return rows
}

/** First app role name — same resolution as employee-dashboard-v2. */
function resolveCurrentRoleName(client) {
    const u = client?.user
    const appRoles = Array.isArray(u?.AppRoles) ? u.AppRoles : Array.isArray(u?.Roles) ? u.Roles : Array.isArray(u?.roles) ? u.roles : []
    const raw = appRoles[0]
    if (typeof raw === 'string') return raw
    if (raw && typeof raw === 'object') return raw.Name || raw.name || ''
    return ''
}

/** Approved wording by Kissflow app role (Treasury pays, Finance Executive validates). */
function resolveRoleCopy(roleName) {
    const r = String(roleName || '').trim().toLowerCase()
    if (r.includes('treasury') && (r.includes('executive') || r.includes('manager'))) return { summaryApprovedLabel: 'Paid' }
    if (r.includes('finance') && r.includes('executive')) return { summaryApprovedLabel: 'Validated' }
    return { summaryApprovedLabel: 'Approved' }
}

function greetingForNow() {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
}

/** Create actions behind the hero "+" (satellite pills), same interaction as the Employee / RMC dashboards. */
const CREATE_ACTIONS = [
    { key: 'expense', label: 'Expense Request', color: '#2879b6', to: '#3a9ad9', glow: '40,121,182', offset: [-105, -24] },
    { key: 'advance', label: 'Expense Advance', color: '#7dc244', to: '#a3d96a', glow: '125,194,68', offset: [-105, 24] },
]

function openCreate(key) {
    const def = PROCESSES[key]
    void openNewRequestForm(def.processDef, def.label)
}

/** Hero "+" hub with orbiting create pills (hover or click opens; the "+" turns into "×"). */
function SatelliteCreate({ onCreate }) {
    const [open, setOpen] = useState(false)
    const [hovered, setHovered] = useState(null)
    /** Narrow pages (e.g. Kissflow's component preview): pills sit closer to the hub. */
    const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 860px)').matches)

    useEffect(() => {
        const mq = window.matchMedia?.('(max-width: 860px)')
        if (!mq) return undefined
        const onChange = (e) => setCompact(e.matches)
        mq.addEventListener?.('change', onChange)
        return () => mq.removeEventListener?.('change', onChange)
    }, [])
    const pillShiftX = compact ? -66 : null

    return (
        <div
            className={`satellite-create ${open ? 'is-open' : ''}`}
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => {
                setOpen(false)
                setHovered(null)
            }}
        >
            <div className={`satellite-orbit relative origin-right ${open ? 'is-open' : ''}`}>
                {CREATE_ACTIONS.map((action, i) => {
                    const isHovered = hovered === i
                    return (
                        <button
                            key={action.key}
                            type="button"
                            onClick={() => {
                                setOpen(false)
                                onCreate(action.key)
                            }}
                            onMouseEnter={() => setHovered(i)}
                            onMouseLeave={() => setHovered(null)}
                            onFocus={() => setOpen(true)}
                            tabIndex={open ? 0 : -1}
                            aria-hidden={!open}
                            data-testid={`ems-create-${action.key}`}
                            className="absolute flex items-center gap-2 cursor-pointer whitespace-nowrap rounded-xl satellite-pill satellite-action"
                            style={{
                                '--satellite-accent': action.color,
                                '--satellite-accent-to': action.to,
                                height: '32px',
                                padding: '0 12px 0 7px',
                                top: '43px',
                                right: '18px',
                                background: `linear-gradient(135deg, ${action.color}, ${action.to})`,
                                boxShadow: isHovered
                                    ? `0 0 0 4px rgba(${action.glow},0.35), 0 0 28px rgba(${action.glow},1)`
                                    : open
                                      ? `0 0 0 3px rgba(${action.glow},0.25), 0 0 20px rgba(${action.glow},0.85)`
                                      : 'none',
                                transform: open
                                    ? `translate(${pillShiftX ?? action.offset[0]}px, ${action.offset[1]}px) scale(${isHovered ? 1.1 : 1})`
                                    : 'translate(0px, 0px) scale(0)',
                                opacity: open ? 1 : 0,
                                transition: 'all 0.45s cubic-bezier(0.34,1.56,0.64,1)',
                                transitionDelay: open ? `${i * 65}ms` : `${(CREATE_ACTIONS.length - 1 - i) * 45}ms`,
                                zIndex: isHovered ? 25 : 20,
                                transformOrigin: 'right center',
                            }}
                        >
                            <span className="satellite-action-label">{action.label}</span>
                        </button>
                    )
                })}

                {open && (
                    <span
                        className="absolute rounded-full pointer-events-none animate-ping-once"
                        style={{ width: '52px', height: '52px', top: '33px', right: '14px', border: '1.5px solid rgba(15,107,122,0.35)' }}
                    />
                )}

                <button
                    type="button"
                    className="satellite-hub absolute rounded-full flex items-center justify-center cursor-pointer"
                    aria-label={open ? 'Close create menu' : 'Create a new request'}
                    aria-expanded={open}
                    onClick={() => setOpen((v) => !v)}
                    data-testid="ems-create"
                    style={{
                        width: '44px',
                        height: '44px',
                        top: '37px',
                        right: '18px',
                        transition: 'all 0.3s cubic-bezier(0.34,1.56,0.64,1)',
                        zIndex: 30,
                    }}
                >
                    <i
                        className="ri-add-line text-white"
                        style={{
                            fontSize: '22px',
                            display: 'block',
                            transition: 'transform 0.35s cubic-bezier(0.34,1.56,0.64,1)',
                            transform: open ? 'rotate(135deg)' : 'rotate(0deg)',
                        }}
                    />
                </button>
            </div>
        </div>
    )
}
/** v11: `lockTeam` greys out My Team (Employee-only users). */
function ScopeSwitch({ scope, onChange, lockTeam = false }) {
    return (
        <div className="fin-scope" role="group" aria-label="Records">
            {SCOPES.map((s) => {
                const locked = lockTeam && s.id === 'team'
                return (
                    <button
                        key={s.id}
                        type="button"
                        aria-pressed={scope === s.id}
                        className={scope === s.id ? 'is-active' : ''}
                        disabled={locked}
                        aria-disabled={locked}
                        title={locked ? 'My Team is not available for the Employee role' : undefined}
                        style={locked ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                        onClick={() => {
                            if (!locked) onChange(s.id)
                        }}
                    >
                        <span className="fin-scope-long">{s.label}</span>
                        <span className="fin-scope-short">{s.short}</span>
                    </button>
                )
            })}
        </div>
    )
}

/** v11: true when every app role of the user is "Employee" (no approver / finance role). */
function isEmployeeOnly(client) {
    const u = client?.user
    const roles = Array.isArray(u?.AppRoles) ? u.AppRoles : Array.isArray(u?.Roles) ? u.Roles : Array.isArray(u?.roles) ? u.roles : []
    const names = roles.map((r) => String(typeof r === 'string' ? r : r?.Name || r?.name || '').trim().toLowerCase()).filter(Boolean)
    return names.length > 0 && names.every((n) => n === 'employee')
}

const emptyData = () => ({ expense: { rows: [], loading: true, error: '' }, advance: { rows: [], loading: true, error: '' } })

export function DefaultLandingComponent() {
    /** `all` = every record (admin item list); `approved` = records the user acted on (Participated). */
    const [scope, setScope] = useState('me')
    const [refreshNonce, setRefreshNonce] = useState(0)
    const [data, setData] = useState(emptyData)
    const [searchQuery, setSearchQuery] = useState('')
    /** Hero filters: company / entity (Org Employee Master), user (MIS requestors) and period (request date). */
    const [master, setMaster] = useState(EMPTY_MASTER)
    const [filterCompany, setFilterCompany] = useState('all')
    const [filterEntity, setFilterEntity] = useState('all')
    const [filterUser, setFilterUser] = useState('all')
    const [period, setPeriod] = useState(ALL_TIME)
    /** MIS: tab (all / expense / advance), record view, KPI-card filter, and rows for views with their own list. */
    const [misTab, setMisTab] = useState('expense')
    const [misView, setMisView] = useState('inProgress')
    const [cardKey, setCardKey] = useState(null)
    /** Type card focus on the MIS: { process: 'expense' | 'advance', typeKey | null, metric: 'submitted' | 'claimed' | null }. */
    const [typeFocus, setTypeFocus] = useState(null)
    const [viewData, setViewData] = useState({ expense: { rows: [], loading: false }, advance: { rows: [], loading: false } })
    const viewSeqRef = useRef(0)
    const [pulse, setPulse] = useState(false)
    const [deleting, setDeleting] = useState(false)
    /** Result of the last delete, shown in the MIS ({ tone: 'success' | 'warning' | 'error', text }). */
    const [deleteNotice, setDeleteNotice] = useState(null)
    /** Record shown read-only when Kissflow will not open its form for this user. */
    const [detailRow, setDetailRow] = useState(null)
    const openingRef = useRef(false)
    const fetchSeqRef = useRef(0)
    const recordsSectionRef = useRef(null)
    const pulseTimerRef = useRef(null)
    /** `kf.user.Company` may be empty — refreshed from the user profile, as in employee-dashboard-v2. */
    const [resolvedCompany, setResolvedCompany] = useState(() => String(getClient()?.user?.Company || '').trim())

    useEffect(() => {
        const client = getClient()
        const accountId = client?.account?._id
        const userId = String(client?.user?._id || '').trim()
        if (!accountId || !userId || typeof client?.api !== 'function') return undefined
        let cancelled = false
        ;(async () => {
            try {
                const resp = await client.api(`/user/2/${accountId}/${userId}`, { method: 'GET', headers: { Accept: 'application/json' } })
                const company = String(resp?.Company ?? '').trim()
                if (!cancelled && company) setResolvedCompany(company)
            } catch {
                /* keep the fallback company name */
            }
        })()
        return () => {
            cancelled = true
        }
    }, [])

    useEffect(() => {
        const seq = ++fetchSeqRef.current
        const client = getClient()
        const accountId = client?.account?._id
        if (typeof client?.api !== 'function' || !accountId) {
            const error = 'Kissflow SDK is not ready — reload the page.'
            setData({ expense: { rows: [], loading: false, error }, advance: { rows: [], loading: false, error } })
            return
        }
        setData((prev) => ({ expense: { ...prev.expense, loading: true }, advance: { ...prev.advance, loading: true } }))
        const api = createApi(client)

        // Both processes load independently so one failing never blanks the other.
        for (const key of Object.keys(PROCESSES)) {
            loadProcess(PROCESSES[key], api, accountId, scope)
                .then((rows) => {
                    if (seq !== fetchSeqRef.current) return
                    setData((prev) => ({ ...prev, [key]: { rows, loading: false, error: '' } }))
                })
                .catch((error) => {
                    console.error(`Failed to fetch ${key} dashboard data`, error)
                    if (seq !== fetchSeqRef.current) return
                    setData((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], loading: false, error: error?.message || 'Failed to fetch live data from workflow APIs' },
                    }))
                })
        }
    }, [scope, refreshNonce])

    /** MIS lane views always load their own Kissflow list (Draft / My Items / My Tasks). */
    const misFetchView = viewFor(misView).fetchView
    useEffect(() => {
        const seq = ++viewSeqRef.current
        if (!misFetchView) return
        const client = getClient()
        const accountId = client?.account?._id
        if (typeof client?.api !== 'function' || !accountId) return
        const api = createApi(client)
        setViewData((prev) => ({ expense: { ...prev.expense, loading: true }, advance: { ...prev.advance, loading: true } }))
        for (const key of Object.keys(PROCESSES)) {
            loadRows(PROCESSES[key], api, accountId, misFetchView)
                .then((rows) => {
                    if (seq !== viewSeqRef.current) return
                    setViewData((prev) => ({ ...prev, [key]: { rows, loading: false } }))
                })
                .catch((error) => {
                    console.error(`Failed to fetch ${key} ${misFetchView} records`, error)
                    if (seq !== viewSeqRef.current) return
                    setViewData((prev) => ({ ...prev, [key]: { rows: [], loading: false } }))
                })
        }
    }, [misFetchView, refreshNonce])

    /** Org Employee Master, once — company / entity lists and lookup for the filters. */
    useEffect(() => {
        const client = getClient()
        const accountId = client?.account?._id
        if (typeof client?.api !== 'function' || !accountId) return undefined
        let cancelled = false
        loadEmployeeMaster(createApi(client), accountId)
            .then((m) => {
                if (!cancelled) setMaster(m)
            })
            .catch((error) => console.warn('Org Employee Master not available — company / entity come from the records', error))
        return () => {
            cancelled = true
        }
    }, [])

    useEffect(() => {
        void safeSetVariable(RMC_DASHBOARD_SCOPE_VAR, scope)
    }, [scope])

    useEffect(() => () => clearTimeout(pulseTimerRef.current), [])

    const roleClient = typeof window !== 'undefined' && window.kf ? window.kf : kf
    const currentRoleName = resolveCurrentRoleName(roleClient)
    const employeeOnly = isEmployeeOnly(roleClient)
    useEffect(() => {
        if (employeeOnly && scope === 'team') setScope('me')
    }, [employeeOnly, scope])
    const roleCopy = useMemo(() => resolveRoleCopy(currentRoleName), [currentRoleName])

    /** Records + Org Employee Master (company / entity), cached per record. */
    const enrichCache = useMemo(() => new WeakMap(), [master])
    const enrich = useCallback(
        (row) => {
            let out = enrichCache.get(row)
            if (!out) {
                out = withEmployeeMaster(row, master)
                enrichCache.set(row, out)
            }
            return out
        },
        [enrichCache, master]
    )
    /** Company + entity + period (the user list is built from records passing these). */
    const passesOrgPeriod = useCallback(
        (r) =>
            (filterCompany === 'all' || r.filterCompany === filterCompany) &&
            (filterEntity === 'all' || r.filterEntity === filterEntity) &&
            inPeriod(period, r.dateMs),
        [filterCompany, filterEntity, period]
    )
    const passesFilters = useCallback((r) => passesOrgPeriod(r) && (filterUser === 'all' || r.employee === filterUser), [passesOrgPeriod, filterUser])
    const fdata = useMemo(
        () => ({
            expense: { ...data.expense, rows: data.expense.rows.map(enrich).filter(passesFilters) },
            advance: { ...data.advance, rows: data.advance.rows.map(enrich).filter(passesFilters) },
        }),
        [data, enrich, passesFilters]
    )
    const fviewData = useMemo(
        () => ({
            expense: { ...viewData.expense, rows: viewData.expense.rows.map(enrich).filter(passesFilters) },
            advance: { ...viewData.advance, rows: viewData.advance.rows.map(enrich).filter(passesFilters) },
        }),
        [viewData, enrich, passesFilters]
    )

    /** Filter options: companies / entities from the Org Employee Master (records as fallback), users from the MIS. */
    const filterOptions = useMemo(() => {
        const loaded = [...data.expense.rows, ...data.advance.rows, ...viewData.expense.rows, ...viewData.advance.rows].map(enrich)
        const distinct = (vals) => [...new Set(vals.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
        const companies = master.loaded ? master.companies : distinct(loaded.map((r) => r.filterCompany))
        const entities =
            filterCompany !== 'all' && master.entitiesByCompany.get(filterCompany)
                ? master.entitiesByCompany.get(filterCompany)
                : master.loaded && filterCompany === 'all'
                  ? master.entities
                  : distinct(loaded.filter((r) => filterCompany === 'all' || r.filterCompany === filterCompany).map((r) => r.filterEntity))
        const userCounts = new Map()
        const seen = new Set()
        for (const r of loaded) {
            const k = `${r.process}:${r.instanceId || r.id}`
            if (seen.has(k) || !passesOrgPeriod(r) || !r.employee) continue
            seen.add(k)
            userCounts.set(r.employee, (userCounts.get(r.employee) || 0) + 1)
        }
        return {
            companies: companies.map((c) => ({ value: c, label: c })),
            entities: entities.map((e) => ({ value: e, label: e })),
            users: distinct([...userCounts.keys()]).map((u) => ({ value: u, label: u, count: userCounts.get(u) })),
        }
    }, [data, viewData, enrich, master, filterCompany, passesOrgPeriod])

    const handleCompanyChange = (v) => {
        setFilterCompany(v)
        setFilterEntity('all')
        setFilterUser('all')
    }
    const handleEntityChange = (v) => {
        setFilterEntity(v)
        setFilterUser('all')
    }

    const claimRows = fdata.expense.rows
    const advanceRows = fdata.advance.rows
    /** Every record in the MIS (both processes) for the current Records scope. */
    const allRecords = useMemo(() => [...claimRows, ...advanceRows].sort(compareByDeadlineThenLatest), [claimRows, advanceRows])

    /** KPI cards — Total Submitted / Pending Requests / Approved / Rejected (claims + advances). */
    const kpi = useMemo(() => {
        const t = { all: [0, 0], pending: [0, 0], approved: [0, 0], rejected: [0, 0] }
        for (const row of allRecords) {
            const amount = toNumber(row.amount)
            t.all[0] += 1
            t.all[1] += amount
            const b = t[statusBucket(row)]
            if (b) {
                b[0] += 1
                b[1] += amount
            }
        }
        return t
    }, [allRecords])
    const kpiCards = [
        { key: 'all', variant: 'all', title: 'Total Submitted', sub: (n) => (n ? 'All expense claims & advances' : 'No requests yet') },
        { key: 'pending', variant: 'pending_approval', title: 'Pending Requests', sub: (n) => (n ? 'Awaiting approval' : 'Nothing in approval'), live: true },
        { key: 'approved', variant: 'approved', title: roleCopy.summaryApprovedLabel, sub: (n) => (n ? 'Cleared for payout' : 'No approvals yet') },
        { key: 'rejected', variant: 'rejected', title: 'Rejected', sub: (n) => (n ? 'Declined requests' : 'No rejected requests') },
    ]

    /** KPI card filter on the MIS (Pending / Approved / Rejected), shown as a removable chip; Total clears it. */
    const CARD_FILTERS = {
        pending: { key: 'pending', label: 'Pending Requests', match: (r) => statusBucket(r) === 'pending' },
        approved: { key: 'approved', label: roleCopy.summaryApprovedLabel, match: (r) => statusBucket(r) === 'approved' },
        rejected: { key: 'rejected', label: 'Rejected', match: (r) => statusBucket(r) === 'rejected' },
    }

    /**
     * Type cards below the summary cards: Expense Advance + Site Expense / Food Claim / Local Conveyance.
     * Submitted = every request of that type (claims: that type's amount); Claimed = the approved ones.
     */
    const claimTypeDefs = useMemo(() => buildTypeDefs(EXPENSE_TYPES), [])
    const typeCards = useMemo(() => {
        const sum = (rows, amountOf) => ({ amount: rows.reduce((s, r) => s + toNumber(amountOf(r)), 0), count: rows.length })
        const approved = (r) => statusBucket(r) === 'approved'
        const advanceCard = {
            key: 'advance',
            process: 'advance',
            typeKey: null,
            title: 'Expense Advance',
            description: 'Advances raised against upcoming expenses',
            colorFrom: '#ecf8f0',
            colorTo: '#e8f5e9',
            titleColor: '#2e7d32',
            descColor: 'rgba(46, 125, 50, 0.62)',
            iconBg: 'rgba(67, 160, 71, 0.14)',
            iconColor: '#43A047',
            accent: ADVANCE_ACCENT,
            border: 'rgba(67, 160, 71, 0.2)',
            metrics: {
                submitted: sum(advanceRows, (r) => r.amount),
                claimed: sum(advanceRows.filter(approved), (r) => r.totalClaimed || r.amount),
            },
        }
        const claimCards = claimTypeDefs.map((def) => {
            const rows = claimRows.filter((r) => r.typeKeys?.includes(def.key))
            const amountOf = (r) => r.typeAmounts?.[def.key]
            return {
                key: def.key,
                process: 'expense',
                typeKey: def.key,
                title: def.type,
                description: def.description,
                icon: def.icon,
                iconSrc: def.iconSrc,
                colorFrom: def.colorFrom,
                colorTo: def.colorTo,
                titleColor: def.titleColor,
                descColor: def.descColor,
                iconBg: def.iconBg,
                iconColor: def.iconColor,
                accent: def.accentVar,
                border: def.borderColor,
                metrics: { submitted: sum(rows, amountOf), claimed: sum(rows.filter(approved), amountOf) },
            }
        })
        return [advanceCard, ...claimCards]
    }, [claimTypeDefs, claimRows, advanceRows])

    /** MIS filter chip: a type card focus wins over a summary card filter. */
    const typeCardFilter = (() => {
        if (!typeFocus) return null
        const card = typeCards.find((c) => c.process === typeFocus.process && c.typeKey === typeFocus.typeKey)
        const label = `${card?.title || 'Type'}${typeFocus.metric === 'claimed' ? ' · Claimed' : ''}`
        return {
            key: `type:${typeFocus.process}:${typeFocus.typeKey || ''}:${typeFocus.metric || ''}`,
            label,
            match: (r) =>
                r.process === typeFocus.process &&
                (!typeFocus.typeKey || r.typeKeys?.includes(typeFocus.typeKey)) &&
                (typeFocus.metric !== 'claimed' || statusBucket(r) === 'approved'),
        }
    })()
    const cardFilter = typeCardFilter || (cardKey ? CARD_FILTERS[cardKey] : null)

    /**
     * Hero search covers every Expense MIS field of a record (its own claim / advance columns, as shown
     * and exported) plus requestor ID and purpose. Text is built once per record and cached.
     */
    const searchTextCache = useMemo(() => new WeakMap(), [roleCopy])
    const searchTextOf = useCallback(
        (row) => {
            let text = searchTextCache.get(row)
            if (text === undefined) {
                const values = columnsFor(row.process === 'advance' ? 'advance' : 'expense', roleCopy).map((c) => c.csv(row))
                values.push(row.id, row.requestorId, row.employee, row.description, row.workflowStatus, row.process === 'advance' ? 'Expense Advance' : 'Expense Claim')
                text = values
                    .filter((v) => v !== null && v !== undefined && v !== '')
                    .join(' \u0001 ')
                    .toLowerCase()
                    .replace(/[,₹]/g, '')
                searchTextCache.set(row, text)
            }
            return text
        },
        [searchTextCache, roleCopy]
    )
    /** Commas and ₹ are ignored, so "₹2,500" finds an amount of 2500. */
    const query = searchQuery.trim().toLowerCase().replace(/[,₹]/g, '')
    const matchesSearch = useCallback((row) => !query || searchTextOf(row).includes(query), [query, searchTextOf])

    /** Records in the current MIS view, per process (both processes = the Expense All Items tab). */
    const view = viewFor(misView)
    const misLane = laneForView(misView)
    const { viewClaims, viewAdvances, viewRecords } = useMemo(() => {
        const claims = fviewData.expense.rows
        const advances = fviewData.advance.rows
        return { viewClaims: claims, viewAdvances: advances, viewRecords: [...claims, ...advances].sort(compareByDeadlineThenLatest) }
    }, [fviewData])
    /** Export with nothing selected: every record loaded — KPI scope rows plus this view's list. */
    const exportAllRecords = useMemo(() => {
        const seen = new Set()
        return [...allRecords, ...viewRecords].filter((r) => {
            const k = `${r.process}:${r.instanceId || r.id}`
            if (seen.has(k)) return false
            seen.add(k)
            return true
        })
    }, [allRecords, viewRecords])
    const tabRowsOf = (tab) => (tab === 'all' ? viewRecords : tab === 'advance' ? viewAdvances : viewClaims)
    const filteredRowsOf = (tab) => tabRowsOf(tab).filter((r) => matchesSearch(r) && (!cardFilter || cardFilter.match(r)))

    const misRows = filteredRowsOf(misTab)
    /** Two MIS tabs: Expense Claim / Expense Advance (no combined "All Items" tab on this dashboard). */
    const tabs = Object.entries(PROCESSES)
        .map(([key, def]) => ({ key, label: def.tabLabel, icon: def.tabIcon, color: def.accent }))
        .map((t) => ({ ...t, count: filteredRowsOf(t.key).length }))

    const misColumns = useMemo(() => columnsFor(misTab, roleCopy), [misTab, roleCopy])
    const misDef = misTab === 'all' ? null : PROCESSES[misTab]

    const scrollToRecords = () => {
        const align = () => {
            const el = recordsSectionRef.current
            if (!el) return
            const root = typeof document !== 'undefined' ? document.querySelector('.rootDiv') : null
            if (root) {
                const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 16
                root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
                return
            }
            el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
        requestAnimationFrame(() => requestAnimationFrame(align))
    }

    /**
     * KPI card → filter the MIS: Pending opens In Progress, Approved / Rejected open Completed.
     * Total Submitted (or the active card again) removes the filter.
     */
    const handleCardSelect = (key) => {
        const next = key === 'all' || cardKey === key ? null : key
        setCardKey(next)
        setTypeFocus(null)
        if (next) setMisView(next === 'pending' ? 'inProgress' : 'completed')
        scrollToRecords()
        setPulse(true)
        clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = setTimeout(() => setPulse(false), 2400)
    }

    const handleMisLaneChange = (lane) => {
        if (lane === misLane) return
        setMisView(DEFAULT_MIS_VIEW[lane] || DEFAULT_MIS_VIEW.myItems)
        setCardKey(null)
        setDeleteNotice(null)
    }

    /**
     * Type card → MIS on that tab, filtered to the type. Claimed also narrows to approved records
     * (Completed view under All Items). Clicking the same card / figure again removes the filter.
     */
    const handleTypeSelect = (card, metric) => {
        const same = typeFocus && typeFocus.process === card.process && typeFocus.typeKey === card.typeKey && typeFocus.metric === metric
        setCardKey(null)
        if (same) {
            setTypeFocus(null)
            return
        }
        setTypeFocus({ process: card.process, typeKey: card.typeKey, metric })
        setMisTab(card.process)
        if (metric === 'claimed') setMisView('completed')
        scrollToRecords()
        setPulse(true)
        clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = setTimeout(() => setPulse(false), 2400)
    }

    /** Row click → Kissflow form when the user can open it; otherwise the record's details in-page. */
    const handleRowClick = async (row) => {
        const def = PROCESSES[row.process]
        if (!def || openingRef.current) return
        openingRef.current = true
        try {
            const opened = await openRecordForm(def.processDef, row, def.label)
            if (!opened) setDetailRow(row)
        } finally {
            openingRef.current = false
        }
    }

    /**
     * Delete selected MIS records (already confirmed in the MIS dialog — browser confirm/alert
     * are blocked inside Kissflow's sandboxed component), grouped by process, then reload.
     */
    const handleDeleteRows = async (rows) => {
        const idsByProcess = {}
        for (const row of rows) {
            const id = String(row.instanceId || '').trim()
            if (!id || !PROCESSES[row.process]) continue
            ;(idsByProcess[row.process] ||= new Set()).add(id)
        }
        const batches = Object.entries(idsByProcess).map(([key, ids]) => ({ processDef: PROCESSES[key].processDef, ids: [...ids] }))
        if (!batches.length || deleting) return false
        setDeleting(true)
        setDeleteNotice(null)
        const report = (tone, text) => {
            setDeleteNotice({ tone, text })
            try {
                getClient()?.client?.showInfo?.(text)
            } catch {
                /* the in-page notice still shows */
            }
        }
        try {
            const deleted = []
            const failed = []
            for (const batch of batches) {
                const result = await deleteProcessItems(batch.processDef, batch.ids)
                deleted.push(...result.deleted)
                failed.push(...result.failed)
            }
            if (deleted.length && !failed.length) report('success', `${deleted.length} record(s) deleted successfully.`)
            else if (deleted.length) report('warning', `${deleted.length} record(s) deleted, ${failed.length} could not be deleted. Kissflow only lets process admins delete other people's records.`)
            else report('error', `The selected record(s) could not be deleted. Kissflow only lets process admins delete other people's records.`)
            if (deleted.length) setRefreshNonce((n) => n + 1)
            return deleted.length > 0
        } catch (error) {
            console.error('Delete failed', error)
            report('error', 'Delete failed. Please try again or contact support.')
            return false
        } finally {
            setDeleting(false)
        }
    }

    const companyDisplayName = resolvedCompany.trim() || 'Refex Group'
    const userName = String(getClient()?.user?.Name || '').trim()
    const handleScopeChange = (next) => {
        if (next === scope) return
        setScope(next)
        setCardKey(null)
        setTypeFocus(null)
        setDeleteNotice(null)
    }
    const handleViewChange = (key) => {
        setMisView(key)
        setCardKey(null)
        setDeleteNotice(null)
    }
    const errors = [...new Set([data.expense.error, data.advance.error].filter(Boolean))]
    const loading = misTab === 'all' ? viewData.expense.loading || viewData.advance.loading : viewData[misTab].loading
    /** v11: only drafts can be deleted. */
    const canDelete = view.key === 'draft'
    const cardsLoading = data.expense.loading && data.advance.loading && !allRecords.length

    return (
        <div className="tasks-fx fin-p2p min-h-screen overflow-y-auto font-sans text-[#0F172A]">
            {/* Hero — P2P requester dashboard: greeting (+ create menu), name, summary, MIS search; Records switch on the right */}
            <section className="tfx-hero tfx-hero--plain">
                <div className="tfx-bubbles" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                </div>
                {/* Small faint airplanes drifting across the hero (decorative) */}
                <div className="fin-planes" aria-hidden="true">
                    <svg className="fin-plane-path" viewBox="0 0 400 120" preserveAspectRatio="none">
                        <path d="M0 96 C80 40, 150 110, 230 58 S350 20, 400 34" />
                    </svg>
                    {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`fin-plane p${n}`}>
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
                            </svg>
                        </span>
                    ))}
                </div>
                <div className="tfx-hero-content">
                    <div className="tfx-hi">
                        {greetingForNow()}, <span className="tfx-wave">{'\u{1F44B}'}</span>
                    </div>
                    {userName ? (
                        <h1>
                            <span className="tfx-shimmer">{userName}</span>
                        </h1>
                    ) : null}
                    <p className="fin-hero-company">{companyDisplayName}</p>
                </div>
                {/* Filters above the summary cards: company / entity (Org Employee Master), user (MIS) and period */}
                <div className="ems-filters" data-testid="ems-filters">
                    <FilterSelect
                        icon="ri-building-4-line"
                        label="Company"
                        allLabel="All Company"
                        value={filterCompany}
                        options={filterOptions.companies}
                        onChange={handleCompanyChange}
                        testId="ems-filter-company"
                    />
                    <FilterSelect
                        icon="ri-git-branch-line"
                        label="Entity"
                        allLabel="All Entity"
                        value={filterEntity}
                        options={filterOptions.entities}
                        onChange={handleEntityChange}
                        testId="ems-filter-entity"
                    />
                    <FilterSelect
                        icon="ri-user-3-line"
                        label="User"
                        allLabel="All Users"
                        value={filterUser}
                        options={filterOptions.users}
                        onChange={setFilterUser}
                        testId="ems-filter-user"
                    />
                    <PeriodPicker value={period} onChange={setPeriod} />
                </div>
                {/* Top-right corner: "+" hub (Expense Claim / Expense Advance pills) beside the Me / My Team switch */}
                <div className="fin-hero-actions">
                    <SatelliteCreate onCreate={openCreate} />
                    <ScopeSwitch scope={scope} onChange={handleScopeChange} lockTeam={employeeOnly} />
                </div>
            </section>

            <section className="tfx-kpis fin-kpis mb-4">
                {cardsLoading ? (
                    <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="min-h-[170px] animate-pulse rounded-[18px] bg-white/90 shadow-[0_10px_30px_rgba(20,90,120,0.08)]" />
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {kpiCards.map((c, i) => {
                            const [count, amount] = kpi[c.key]
                            return (
                                <AnimatedKpiCard
                                    key={c.key}
                                    title={c.title}
                                    value={count}
                                    variant={c.variant}
                                    index={i}
                                    total={kpi.all[0]}
                                    subtitle={c.sub(count)}
                                    live={c.live && count > 0}
                                    selected={c.key === 'all' ? !cardKey : cardKey === c.key}
                                    footText={
                                        <>
                                            <b>{formatINR(amount)}</b> · {kpi.all[0] ? Math.round((count / kpi.all[0]) * 100) : 0}% of {kpi.all[0]}
                                        </>
                                    }
                                    onClick={() => handleCardSelect(c.key)}
                                />
                            )
                        })}
                    </div>
                )}
            </section>

            <div className="p-2 pb-6 pt-0 sm:p-3 sm:pt-0 lg:p-6 lg:pt-0">
                {/* Expense Advance + claim type cards — same card as the summary row; a click filters the Expense MIS */}
                <section className="ems-type-cards mb-5" data-testid="ems-type-cards">
                    <div className="mb-3">
                        <h2 className="text-base font-black text-gray-900">Expense Claim Types</h2>
                        <p className="text-xs text-gray-400 mt-0.5">Click a card to filter claims by type</p>
                    </div>
                    <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {typeCards.map((card, i) => {
                            const { submitted, claimed } = card.metrics
                            return (
                                <AnimatedKpiCard
                                    key={card.key}
                                    title={card.title}
                                    subtitle={card.description}
                                    value={submitted.count}
                                    variant={TYPE_CARD_LOOK[card.key]?.variant || 'all'}
                                    icon={TYPE_CARD_LOOK[card.key]?.icon || card.icon}
                                    index={i + 4}
                                    total={submitted.count}
                                    percent={submitted.amount > 0 ? (claimed.amount / submitted.amount) * 100 : 0}
                                    selected={Boolean(typeFocus && typeFocus.process === card.process && typeFocus.typeKey === card.typeKey)}
                                    footText={
                                        <>
                                            <b>{formatINR(submitted.amount)}</b> submitted · {formatINR(claimed.amount)} claimed ({claimed.count})
                                        </>
                                    }
                                    toastText={`Showing ${card.title} in Expense MIS`}
                                    onClick={() => handleTypeSelect(card, null)}
                                />
                            )
                        })}
                    </div>
                </section>
                {errors.length > 0 && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errors.join(' ')}</div>}

                {detailRow ? (
                    <RecordDetailsModal
                        row={detailRow}
                        columns={columnsFor(detailRow.process === 'advance' ? 'advance' : 'expense', roleCopy)}
                        accent={PROCESSES[detailRow.process]?.accent}
                        onClose={() => setDetailRow(null)}
                    />
                ) : null}

                <FinanceMis
                    sectionRef={recordsSectionRef}
                    subtitle={`${scopeDef(scope).label} · ${misLane === 'myTasks' ? 'My Tasks' : view.label} · expense claims and advances`}
                    recordLanes={MIS_LANES}
                    activeLane={misLane}
                    onLaneChange={handleMisLaneChange}
                    recordViews={misViewsForLane(misLane)}
                    activeView={view.key}
                    onViewChange={handleViewChange}
                    tabs={tabs}
                    activeTab={misTab}
                    onTabChange={setMisTab}
                    columns={misColumns}
                    columnsFor={(tab) => columnsFor(tab, roleCopy)}
                    rows={misRows}
                    allRecords={viewRecords}
                    searchQuery={searchQuery}
                    matchesSearch={matchesSearch}
                    exportRecords={exportAllRecords}
                    cardFilter={cardFilter}
                    onClearCardFilter={() => {
                        setCardKey(null)
                        setTypeFocus(null)
                    }}
                    loading={loading}
                    pulse={pulse}
                    minTableWidth={misDef ? misDef.minTableWidth : 2350}
                    csvFilenameBase={misDef ? misDef.csvFilenameBase : 'ems-expense-mis'}
                    allCsvFilenameBase="ems-expense-mis"
                    onRowClick={handleRowClick}
                    onDeleteSelected={canDelete ? handleDeleteRows : null}
                    deleting={deleting}
                    deleteNotice={deleteNotice}
                    onDismissDeleteNotice={() => setDeleteNotice(null)}
                />
            </div>
        </div>
    )
}
