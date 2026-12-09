import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { kf } from '../sdk/index.js'
import '../styles/dashboard-fx.css'
import AnimatedKpiCard from './components/AnimatedKpiCard.jsx'
import FinanceMis from './components/FinanceMis.jsx'
import { buildAdvanceColumns, buildAllItemsColumns, buildExpenseColumns } from './misColumns.jsx'
import { mapExpenseRow } from './mappers/expenseMapper.js'
import { mapAdvanceRow } from './mappers/advanceMapper.js'
import { ADVANCE_PROCESS, RMC_DASHBOARD_SCOPE_VAR, RMC_EXPENSE_PROCESS } from '../config/rmcProcesses.js'
import {
    createApi,
    deleteProcessItems,
    fetchProcessRows,
    getClient,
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
            return safeSetVariable(scope === 'approved' ? `team_${base}` : base, value)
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
        accent: EXPENSE_ACCENT,
        csvFilenameBase: 'rmc-finance-expense-claims',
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
        accent: ADVANCE_ACCENT,
        csvFilenameBase: 'rmc-finance-expense-advances',
        showSla: false,
        minTableWidth: 2150,
    },
}

const columnsFor = (tab, roleCopy) =>
    tab === 'all' ? buildAllItemsColumns(roleCopy) : tab === 'advance' ? buildAdvanceColumns() : buildExpenseColumns(roleCopy)

/**
 * Records switch (in place of Me / My Team): My Pending Items = the user's pending items (records waiting on them,
 * My Tasks) plus their drafts; My Approved Items = records the user acted on (Participated).
 */
const SCOPES = [
    { id: 'all', label: 'My Pending Items', short: 'Pending', view: 'myTasks' },
    { id: 'approved', label: 'My Approved Items', short: 'Approved', view: 'participated' },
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

/** My Approved Items keeps only approved and rejected records. */
const isApprovedOrRejected = (row) => ['approved', 'rejected'].includes(statusBucket(row))

/**
 * Expense MIS record views (top right of the MIS). My Pending Items shows Pending (the scope's records waiting
 * on the user) and Participated (every record the user acted on, loaded on its own); My Approved Items shows
 * Participated, narrowed to approved + rejected records. Draft is kept for delete but not offered.
 */
const MIS_VIEWS = [
    { key: 'draft', label: 'Draft', fetchView: 'draft' },
    { key: 'pending', label: 'Pending', filter: () => true },
    { key: 'participated', label: 'Participated', fetchView: 'participated' },
]
const SCOPE_VIEWS = { all: ['pending', 'participated'], approved: ['participated'] }
const DEFAULT_VIEW = { all: 'pending', approved: 'participated' }
const viewFor = (key) => MIS_VIEWS.find((v) => v.key === key) || MIS_VIEWS[1]

/** Workflow rows for one process + record view, mapped and sorted for the dashboard. */
async function loadRows(def, api, accountId, viewKey) {
    const rawRows = await fetchProcessRows(api, accountId, def.processDef, viewKey)
    return rawRows.map((row, i) => def.mapRow(row, i)).sort(compareByDeadlineThenLatest)
}

/**
 * Loads one process for the scope and publishes its KPI variables. Drafts are left out (not submitted);
 * My Approved Items keeps only approved + rejected records.
 */
async function loadProcess(def, api, accountId, scope) {
    const rows = (await loadRows(def, api, accountId, scopeDef(scope).view)).filter(
        (row) => statusBucket(row) !== 'draft' && (scope !== 'approved' || isApprovedOrRejected(row))
    )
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

function ScopeSwitch({ scope, onChange }) {
    return (
        <div className="fin-scope" role="group" aria-label="Records">
            {SCOPES.map((s) => (
                <button key={s.id} type="button" aria-pressed={scope === s.id} className={scope === s.id ? 'is-active' : ''} onClick={() => onChange(s.id)}>
                    <span className="fin-scope-long">{s.label}</span>
                    <span className="fin-scope-short">{s.short}</span>
                </button>
            ))}
        </div>
    )
}

const emptyData = () => ({ expense: { rows: [], loading: true, error: '' }, advance: { rows: [], loading: true, error: '' } })

export function DefaultLandingComponent() {
    /** `all` = the user's pending items (My Tasks); `approved` = records the user acted on (Participated). */
    const [scope, setScope] = useState('all')
    const [refreshNonce, setRefreshNonce] = useState(0)
    const [data, setData] = useState(emptyData)
    const [searchQuery, setSearchQuery] = useState('')
    /** MIS: tab (all / expense / advance), record view, KPI-card filter, and rows for views with their own list. */
    const [misTab, setMisTab] = useState('all')
    const [misView, setMisView] = useState('pending')
    const [cardKey, setCardKey] = useState(null)
    const [viewData, setViewData] = useState({ expense: { rows: [], loading: false }, advance: { rows: [], loading: false } })
    const viewSeqRef = useRef(0)
    const [pulse, setPulse] = useState(false)
    const [deleting, setDeleting] = useState(false)
    /** Result of the last delete, shown in the MIS ({ tone: 'success' | 'warning' | 'error', text }). */
    const [deleteNotice, setDeleteNotice] = useState(null)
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

    /** Draft (and Participated under My Pending Items) load their own lists; Pending reuses the scope's records. */
    useEffect(() => {
        const seq = ++viewSeqRef.current
        const fetchView = viewFor(misView).fetchView
        // My Approved Items already holds the participated records.
        if (!fetchView || (scope === 'approved' && fetchView === 'participated')) return
        const client = getClient()
        const accountId = client?.account?._id
        if (typeof client?.api !== 'function' || !accountId) return
        const api = createApi(client)
        setViewData((prev) => ({ expense: { ...prev.expense, loading: true }, advance: { ...prev.advance, loading: true } }))
        for (const key of Object.keys(PROCESSES)) {
            loadRows(PROCESSES[key], api, accountId, fetchView)
                .then((rows) => {
                    if (seq !== viewSeqRef.current) return
                    setViewData((prev) => ({ ...prev, [key]: { rows, loading: false } }))
                })
                .catch((error) => {
                    console.error(`Failed to fetch ${key} ${misView} records`, error)
                    if (seq !== viewSeqRef.current) return
                    setViewData((prev) => ({ ...prev, [key]: { rows: [], loading: false } }))
                })
        }
    }, [scope, misView, refreshNonce])

    useEffect(() => {
        void safeSetVariable(RMC_DASHBOARD_SCOPE_VAR, scope)
    }, [scope])

    useEffect(() => () => clearTimeout(pulseTimerRef.current), [])

    const roleClient = typeof window !== 'undefined' && window.kf ? window.kf : kf
    const currentRoleName = resolveCurrentRoleName(roleClient)
    const roleCopy = useMemo(() => resolveRoleCopy(currentRoleName), [currentRoleName])

    const claimRows = data.expense.rows
    const advanceRows = data.advance.rows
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
    const cardFilter = cardKey ? CARD_FILTERS[cardKey] : null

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
    /** Pending (and Participated under My Approved Items) come from the scope's records. */
    const fromScope = Boolean(view.filter) || (scope === 'approved' && view.key === 'participated')
    const { viewClaims, viewAdvances, viewRecords } = useMemo(() => {
        const rowsOf = (key) => {
            const rows = fromScope ? data[key].rows.filter(view.filter || (() => true)) : viewData[key].rows
            return scope === 'approved' ? rows.filter(isApprovedOrRejected) : rows
        }
        const claims = rowsOf('expense')
        const advances = rowsOf('advance')
        return { viewClaims: claims, viewAdvances: advances, viewRecords: [...claims, ...advances].sort(compareByDeadlineThenLatest) }
    }, [data, viewData, view, fromScope, scope])
    /** Export with nothing selected: every record loaded — the scope's records plus this view's own list. */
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
    const tabs = [
        { key: 'all', label: 'Expense All Items', icon: 'ri-stack-line', color: ALL_ACCENT },
        ...Object.entries(PROCESSES).map(([key, def]) => ({ key, label: def.tabLabel, icon: def.tabIcon, color: def.accent })),
    ].map((t) => ({ ...t, count: filteredRowsOf(t.key).length }))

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
     * KPI card → filter the MIS. My Pending Items opens Pending; My Approved Items stays on Participated.
     * Total Submitted (or the active card again) removes the filter.
     */
    const handleCardSelect = (key) => {
        const next = key === 'all' || cardKey === key ? null : key
        setCardKey(next)
        if (next && scope === 'all') setMisView('pending')
        else if (next) setMisView('participated')
        scrollToRecords()
        setPulse(true)
        clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = setTimeout(() => setPulse(false), 2400)
    }

    /** Row click → the same Kissflow form as the "+" Expense Request / Expense Advance when Kissflow lets this user open it; otherwise a Kissflow message. */
    const handleRowClick = async (row) => {
        const def = PROCESSES[row.process]
        if (!def || openingRef.current) return
        openingRef.current = true
        try {
            const opened = await openRecordForm(def.processDef, row, def.label)
            if (!opened) getClient()?.client?.showInfo?.(`You don't have access to open this ${def.label} record.`)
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
    const handleScopeChange = (next) => {
        if (next === scope) return
        setScope(next)
        setMisView(DEFAULT_VIEW[next])
        setCardKey(null)
        setDeleteNotice(null)
    }
    const handleViewChange = (key) => {
        setMisView(key)
        setCardKey(null)
        setDeleteNotice(null)
    }
    const errors = [...new Set([data.expense.error, data.advance.error].filter(Boolean))]
    const viewSource = fromScope ? data : viewData
    const loading = misTab === 'all' ? viewSource.expense.loading || viewSource.advance.loading : viewSource[misTab].loading
    /** Delete is offered only for drafts — never In Progress, Completed, My Tasks or Participated. */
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
                    <p className="fin-hero-company">{companyDisplayName}</p>
                </div>
                {/* Centred search — searches every Expense MIS field */}
                <div className="fin-search">
                    <i className="ri-search-line" aria-hidden />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && scrollToRecords()}
                        placeholder="Search everything — ID, name, type, amount, entity, company, status, step..."
                        aria-label="Search Expense MIS"
                        className="tfx-input"
                    />
                    {searchQuery ? (
                        <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                            <i className="ri-close-circle-fill" aria-hidden />
                        </button>
                    ) : null}
                </div>
                {/* Top-right corner: My Pending Items / My Approved Items */}
                <div className="fin-hero-actions">
                    <ScopeSwitch scope={scope} onChange={handleScopeChange} />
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
                {errors.length > 0 && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errors.join(' ')}</div>}

                <FinanceMis
                    sectionRef={recordsSectionRef}
                    subtitle={`${scopeDef(scope).label} · ${view.label} · expense claims and advances`}
                    recordViews={MIS_VIEWS.filter((v) => SCOPE_VIEWS[scope].includes(v.key))}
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
                    onClearCardFilter={() => setCardKey(null)}
                    loading={loading}
                    pulse={pulse}
                    minTableWidth={misDef ? misDef.minTableWidth : 2350}
                    csvFilenameBase={misDef ? misDef.csvFilenameBase : 'rmc-finance-expense-mis'}
                    allCsvFilenameBase="rmc-finance-expense-mis"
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
