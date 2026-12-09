import { useState, useMemo, useEffect } from 'react'
import RecordsExportMenu from './RecordsExportMenu.jsx'
import { ExpenseTypeGlyph } from './ExpenseGlyphs.jsx'
import { buildColumnsCsv, buildCombinedColumnsCsv, downloadRecordsCsv } from '../../lib/exportRecordsCsv.js'
import { compareByDeadlineThenLatest, formatINR } from '../../lib/kfValues.js'

const PAGE_SIZE = 8

export function rowMatchesTab(row, key) {
    if (!key || key === 'all') return true
    return Array.isArray(row?.typeKeys) && row.typeKeys.includes(key)
}

function initialsOf(name) {
    return String(name || 'User')
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
}

/** Shared cells — same markup as the Employee dashboard records table. */
export function RecordIdCell({ row }) {
    return (
        <span className="record-id-badge inline-block max-w-[130px] truncate align-middle" title={row.id}>
            {row.id}
        </span>
    )
}

export function RecordTypeCell({ row, accent }) {
    return (
        <div className="flex items-center gap-2 min-w-0">
            <div className="record-type-icon" style={{ '--type-accent': accent }}>
                <ExpenseTypeGlyph typeKey={row.typeKeys?.[0]} process={row.process} />
            </div>
            <span className="record-type-label truncate min-w-0">{row.category || '—'}</span>
        </div>
    )
}

export function RequestorCell({ row }) {
    const name = row.employee || 'User'
    return (
        <div className="flex items-center gap-2">
            <div
                className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold text-white shadow-sm"
                style={{ background: 'linear-gradient(135deg, #1E88E5, #42A5F5)' }}
            >
                {initialsOf(name)}
            </div>
            <span className="text-[11px] sm:text-xs font-semibold text-slate-700 truncate block" title={name}>
                {name}
            </span>
        </div>
    )
}

export function AmountCell({ value }) {
    return <span className="record-amount">{formatINR(value)}</span>
}

export function TextCell({ value, title }) {
    const text = value === null || value === undefined || value === '' ? '—' : value
    return (
        <span className="block truncate text-[11px] sm:text-xs text-slate-600" title={title || (typeof text === 'string' ? text : undefined)}>
            {text}
        </span>
    )
}

function TabIcon({ tab }) {
    if (tab.iconSrc) return <img src={tab.iconSrc} alt="" />
    return <i className={`${tab.icon || 'ri-file-list-3-line'} records-process-remix`} style={{ color: tab.color }} />
}

function MobileField({ label, children, stacked = false }) {
    if (stacked) {
        return (
            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                <span className="mb-1 block text-slate-500">{label}</span>
                <div className="min-w-0">{children}</div>
            </div>
        )
    }
    return (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
            <span className="shrink-0 text-slate-500">{label}</span>
            <div className="min-w-0 truncate text-right font-medium text-slate-800">{children}</div>
        </div>
    )
}

function RowSelectBox({ id, checked, onToggle, label }) {
    return (
        <input
            type="checkbox"
            className="draft-checkbox"
            aria-label={label}
            checked={checked}
            disabled={!id}
            onClick={(event) => event.stopPropagation()}
            onChange={() => onToggle(id)}
        />
    )
}

function MisRecordCard({ row, columns, ctx, onOpen, selected = false, selectSlot = null }) {
    return (
        <div className={`expense-record-card${selected ? ' is-selected' : ''}`} style={{ '--type-accent': ctx.accent }}>
            {selectSlot ? <div className="expense-record-card-select">{selectSlot}</div> : null}
            <button type="button" className="expense-record-card-body" onClick={() => onOpen?.(row)}>
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="min-w-0 flex-1">
                        <span className="record-id-badge inline-block max-w-full truncate" title={row.id}>
                            {row.id}
                        </span>
                        <div className="mt-2 flex min-w-0 items-center gap-2">
                            <div className="record-type-icon" style={{ '--type-accent': ctx.accent }}>
                                <ExpenseTypeGlyph typeKey={row.typeKeys?.[0]} process={row.process} />
                            </div>
                            <p className="truncate text-sm font-semibold text-slate-800">{row.category || '—'}</p>
                        </div>
                    </div>
                    <span className="record-amount shrink-0 pt-0.5">{formatINR(row.amount)}</span>
                </div>

                <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11px]">
                    {columns
                        .filter((c) => c.mobile)
                        .map((c) => (
                            <MobileField key={c.key} label={c.label} stacked={c.mobile === 'stacked'}>
                                {c.render(row, ctx)}
                            </MobileField>
                        ))}
                </div>
            </button>
        </div>
    )
}

/**
 * Records panel (MIS) — same layout, filters, export and pagination as the Employee
 * dashboard's ExpenseTable. Process tabs (Expense Claim / Expense Advance) sit under the
 * heading, with that process's category chips below them, as in My Records.
 *
 * processTabs: [{ key, label, short, iconSrc, color, glow, count }]
 * categories:  [{ key, type, accentVar }] for the active process
 * statusFilter: { key, label, match(row) } from a dashboard card, or null
 * allProcessSets: [{ key, label, columns, rows }] — every process tab's rows (card + category filters applied);
 *   when given, "Select all" selects the records of every tab and Export / Delete act on all of them.
 * Column: { key, label, align?, width?, mobile?: true | 'stacked', render(row, ctx), csv?(row) }
 */
export default function MisTable({
    title,
    subtitle,
    headerIconSrc,
    processTabs,
    activeProcess,
    onProcessChange,
    categories = [],
    columns,
    rows = [],
    categoryFilter = 'all',
    onCategoryChange,
    statusFilter = null,
    insightPulse = false,
    onClearInsight,
    onRowClick,
    showSlaFilter = false,
    searchPlaceholder = 'Search by ID, requestor, or description...',
    noun = 'records',
    csvFilenameBase = 'records',
    minTableWidth = 980,
    recordViews = [],
    activeView,
    onViewChange,
    loading = false,
    onDeleteSelected = null,
    deleting = false,
    deleteNotice = null,
    onDismissDeleteNotice,
    allProcessSets = null,
    combinedCsvFilenameBase = 'records',
    statusOptions = [],
    activeStatus = 'all',
    onStatusChange,
}) {
    /** Rows waiting for delete confirmation (in-page dialog; browser confirm() is blocked inside Kissflow). */
    const [confirmRows, setConfirmRows] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [currentPage, setCurrentPage] = useState(1)
    const [slaFilter, setSlaFilter] = useState('all') // 'all' | 'nearing' | 'breached'
    const [selectedRowIds, setSelectedRowIds] = useState(() => new Set())
    const [exportingCsv, setExportingCsv] = useState(false)
    /** "Select all" across every process tab (Expense Claim + Expense Advance); kept while switching tabs. */
    const [crossSelectAll, setCrossSelectAll] = useState(false)
    /** Delete confirmation groups per process when deleting a cross-tab selection. */
    const [confirmGroups, setConfirmGroups] = useState(null)

    useEffect(() => {
        setCurrentPage(1)
        setSelectedRowIds(new Set())
    }, [activeProcess, activeView, statusFilter, categoryFilter, slaFilter, searchQuery, rows])

    useEffect(() => {
        setCrossSelectAll(false)
    }, [activeView, slaFilter, searchQuery])

    useEffect(() => {
        if (!showSlaFilter) setSlaFilter('all')
    }, [showSlaFilter])

    const categoryCounts = useMemo(() => {
        const counts = { all: rows.length }
        categories.forEach((c) => {
            counts[c.key] = rows.filter((r) => rowMatchesTab(r, c.key)).length
        })
        return counts
    }, [rows, categories])

    const activeKey = categories.some((c) => c.key === categoryFilter) ? categoryFilter : 'all'
    const currentProcessTab = processTabs.find((t) => t.key === activeProcess) || processTabs[0]
    const currentCategory = categories.find((c) => c.key === activeKey)
    const tableAccent = currentCategory?.accentVar || currentProcessTab?.color || '#1E88E5'
    const ctx = { accent: tableAccent }

    /** Status chip counts: rows matching search, category and SLA (every status). */
    const statusCounts = useMemo(() => {
        if (!statusOptions.length) return {}
        const now = Date.now()
        const q = searchQuery.trim().toLowerCase()
        const base = rows.filter((r) => {
            const matchSearch =
                !q ||
                [r.id, r.requestorId, r.employee, r.description, r.category, r.currentStep, r.department, r.entityName, r.companyName]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(q))
            let matchSla = true
            if (slaFilter === 'breached') matchSla = r.deadlineAtMs > 0 && r.deadlineAtMs < now
            else if (slaFilter === 'nearing') {
                const diff = (r.deadlineAtMs || 0) - now
                matchSla = diff > 0 && diff < 48 * 3600 * 1000
            }
            return matchSearch && matchSla && rowMatchesTab(r, activeKey)
        })
        return Object.fromEntries(statusOptions.map((o) => [o.key, o.match ? base.filter(o.match).length : base.length]))
    }, [rows, searchQuery, slaFilter, activeKey, statusOptions])

    const filteredRows = useMemo(() => {
        const now = Date.now()
        const q = searchQuery.trim().toLowerCase()
        return rows.filter((r) => {
            const matchSearch =
                !q ||
                [r.id, r.requestorId, r.employee, r.description, r.category, r.currentStep, r.department, r.entityName, r.companyName]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(q))

            let matchSla = true
            if (slaFilter === 'breached') {
                matchSla = r.deadlineAtMs > 0 && r.deadlineAtMs < now
            } else if (slaFilter === 'nearing') {
                const diff = (r.deadlineAtMs || 0) - now
                matchSla = diff > 0 && diff < 48 * 3600 * 1000
            }

            const matchStatus = !statusFilter || statusFilter.match(r)
            return matchSearch && rowMatchesTab(r, activeKey) && matchSla && matchStatus
        })
    }, [rows, searchQuery, activeKey, slaFilter, statusFilter])

    const sortedRows = useMemo(() => [...filteredRows].sort(compareByDeadlineThenLatest), [filteredRows])

    const totalPages = Math.ceil(sortedRows.length / PAGE_SIZE) || 1
    const paginatedRows = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE
        return sortedRows.slice(start, start + PAGE_SIZE)
    }, [sortedRows, currentPage])

    const resolveRowId = (row, idx = 0) => String(row?.instanceId || row?.id || `${noun}-${idx}`)
    const pageRowIds = paginatedRows.map((row, idx) => resolveRowId(row, idx)).filter(Boolean)
    const showRowSelect = sortedRows.length > 0

    const allRowIds = sortedRows.map((row, idx) => resolveRowId(row, idx))
    const crossSets = Array.isArray(allProcessSets) && allProcessSets.length > 1 ? allProcessSets : null
    const crossActive = Boolean(crossSets && crossSelectAll)
    const crossTotal = crossSets ? crossSets.reduce((sum, set) => sum + (set.rows?.length || 0), 0) : 0
    /** Selection shown on this tab: everything while "Select all" spans every tab. */
    const effectiveSelected = crossActive ? new Set(allRowIds) : selectedRowIds
    const selectedCount = crossActive ? crossTotal : selectedRowIds.size
    const totalSelectable = crossSets ? crossTotal : allRowIds.length
    const allRowsSelected = crossActive || (!crossSets && allRowIds.length > 0 && allRowIds.every((id) => selectedRowIds.has(id)))
    const allPageSelected = pageRowIds.length > 0 && pageRowIds.every((id) => effectiveSelected.has(id))

    const toggleAllRows = () => {
        if (allRowsSelected) {
            setCrossSelectAll(false)
            setSelectedRowIds(new Set())
        } else if (crossSets) {
            setCrossSelectAll(true)
        } else {
            setSelectedRowIds(new Set(allRowIds))
        }
    }

    const clearSelection = () => {
        setCrossSelectAll(false)
        setSelectedRowIds(new Set())
    }

    /** Leaving cross-tab mode by editing the selection keeps this tab's rows selected. */
    const editableSelection = (previous) => (crossActive ? new Set(allRowIds) : new Set(previous))

    const toggleRowSelection = (id) => {
        if (!id) return
        setCrossSelectAll(false)
        setSelectedRowIds((previous) => {
            const next = editableSelection(previous)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const toggleAllOnPage = (checked) => {
        setCrossSelectAll(false)
        setSelectedRowIds((previous) => {
            const next = editableSelection(previous)
            pageRowIds.forEach((id) => {
                if (checked) next.add(id)
                else next.delete(id)
            })
            return next
        })
    }

    const handleExportCsv = () => {
        if (exportingCsv) return
        if (crossActive) {
            if (!crossTotal) return
            setExportingCsv(true)
            try {
                downloadRecordsCsv(buildCombinedColumnsCsv(combinedCsvFilenameBase, crossSets))
            } catch (error) {
                console.warn('CSV export failed', error)
            } finally {
                setExportingCsv(false)
            }
            return
        }
        const chosen = selectedRowIds.size ? sortedRows.filter((row) => selectedRowIds.has(resolveRowId(row))) : sortedRows
        if (!chosen.length) return
        setExportingCsv(true)
        try {
            downloadRecordsCsv(buildColumnsCsv(csvFilenameBase, columns, chosen))
        } catch (error) {
            console.warn('CSV export failed', error)
        } finally {
            setExportingCsv(false)
        }
    }

    const hasActiveFilters = Boolean(searchQuery || activeKey !== 'all' || slaFilter !== 'all' || statusFilter)

    const clearAllFilters = () => {
        setSearchQuery('')
        onCategoryChange?.('all')
        setSlaFilter('all')
        onClearInsight?.()
        setCurrentPage(1)
        clearSelection()
    }

    const openDeleteConfirm = () => {
        if (crossActive) {
            setConfirmGroups(crossSets.map((set) => ({ key: set.key, rows: set.rows || [] })).filter((g) => g.rows.length))
            setConfirmRows(crossSets.flatMap((set) => set.rows || []))
        } else {
            setConfirmGroups(null)
            setConfirmRows(sortedRows.filter((row) => selectedRowIds.has(resolveRowId(row))))
        }
    }

    return (
        <div
            className={`records-panel overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_12px_30px_rgba(76,98,168,0.12)] sm:rounded-2xl lg:rounded-3xl${insightPulse ? ' is-insight-pulse' : ''}`}
            style={{ '--records-accent': tableAccent }}
        >
            {/* ─── Header: 3D Icon, Title, Process Tabs and Category Chips ─────────── */}
            <div className="records-header flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-r from-white to-[#EEF4FF] px-3.5 py-3.5 sm:px-5 sm:py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                        <div className="records-title-icon flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-white sm:h-12 sm:w-12">
                            <img src={headerIconSrc} alt="" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-[15px] font-bold text-slate-900 sm:text-base leading-tight">{title}</h3>
                            <p className="text-[11px] text-slate-500 sm:text-xs mt-0.5">
                                {hasActiveFilters ? `Showing filtered ${noun} (${sortedRows.length} total)` : subtitle}
                            </p>
                        </div>
                        {hasActiveFilters && (
                            <button type="button" className="records-insight-clear btn-press" onClick={clearAllFilters}>
                                Clear filters
                            </button>
                        )}
                    </div>
                {/* Draft / In Progress / Completed / My Tasks / Participated — top-right of the MIS title row */}
                {recordViews.length ? (
                    <div className="w-full overflow-x-auto hide-scrollbar sm:w-auto shrink-0">
                        <div
                            className="inline-flex w-full min-w-max items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/95 p-1 shadow-sm sm:w-auto sm:rounded-xl"
                            role="tablist"
                            aria-label="Records view"
                        >
                            {recordViews.map((view) => {
                                const isActive = activeView === view.key
                                return (
                                    <button
                                        key={view.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={() => onViewChange?.(view.key)}
                                        className={`records-scope-tab btn-press flex-1 cursor-pointer whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:flex-none sm:rounded-lg sm:px-3 sm:py-1.5${isActive ? ' is-active' : ''}`}
                                        style={isActive ? undefined : { color: '#64748b', background: 'transparent' }}
                                    >
                                        {view.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                ) : null}
                </div>

                <div className="w-full overflow-x-auto hide-scrollbar">
                    <div
                        className="records-process-tabs inline-flex w-full min-w-max items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/95 p-1 shadow-sm sm:rounded-xl"
                        role="tablist"
                        aria-label="Process"
                    >
                        {processTabs.map((tab) => {
                            const isActive = currentProcessTab?.key === tab.key
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => onProcessChange?.(tab.key)}
                                    className={`records-process-tab btn-press ${isActive ? 'is-active' : ''}`}
                                    style={{ '--tab-color': tab.color, '--tab-glow': tab.glow }}
                                >
                                    <span className="records-process-icon" aria-hidden="true">
                                        <span className="records-process-glow" />
                                        <span className="records-process-shine" />
                                        <TabIcon tab={tab} />
                                    </span>
                                    <span className="sm:hidden">{tab.short}</span>
                                    <span className="hidden sm:inline">{tab.label}</span>
                                    <span className="ml-1 opacity-80 text-[10px]">({tab.count ?? 0})</span>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {categories.length ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto hide-scrollbar" role="group" aria-label="Category">
                    {[{ key: 'all', type: 'All', accentVar: currentProcessTab?.color }, ...categories].map((c) => (
                        <button
                            key={c.key}
                            type="button"
                            onClick={() => onCategoryChange?.(c.key)}
                            aria-pressed={activeKey === c.key}
                            className={`records-status-chip whitespace-nowrap ${activeKey === c.key ? 'is-active' : ''}`}
                            style={{ '--records-accent': c.accentVar }}
                        >
                            {c.key !== 'all' ? <span className="w-1.5 h-1.5 rounded-full" style={{ background: c.accentVar }} /> : null}
                            {c.type} {categoryCounts[c.key] ?? 0}
                        </button>
                    ))}
                    {statusFilter && !statusOptions.length ? (
                        <button
                            type="button"
                            onClick={() => onClearInsight?.()}
                            className="records-status-chip is-active whitespace-nowrap"
                            title="Remove card filter"
                        >
                            {statusFilter.label}
                            <i className="ri-close-line" aria-hidden="true" />
                        </button>
                    ) : null}
                </div>

                </div>
                ) : null}
            </div>

            {/* ─── Toolbar: Search, SLA chips, Export ──────────────────────────────── */}
            <div className="p-3.5 sm:p-4 lg:p-5">
                {deleteNotice ? (
                    <div className={`rmc-delete-notice is-${deleteNotice.tone} mb-3`} role="status">
                        <i
                            className={
                                deleteNotice.tone === 'success'
                                    ? 'ri-checkbox-circle-line'
                                    : deleteNotice.tone === 'warning'
                                      ? 'ri-error-warning-line'
                                      : 'ri-close-circle-line'
                            }
                            aria-hidden="true"
                        />
                        <span className="flex-1">{deleteNotice.text}</span>
                        <button type="button" onClick={() => onDismissDeleteNotice?.()} aria-label="Dismiss message">
                            <i className="ri-close-line" aria-hidden="true" />
                        </button>
                    </div>
                ) : null}
                {confirmRows ? (
                    <div className="rmc-confirm-backdrop" role="presentation" onClick={() => !deleting && setConfirmRows(null)}>
                        <div
                            className="rmc-confirm-dialog"
                            role="alertdialog"
                            aria-modal="true"
                            aria-labelledby="rmc-confirm-title"
                            aria-describedby="rmc-confirm-text"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="rmc-confirm-icon" aria-hidden="true">
                                <i className="ri-delete-bin-6-line" />
                            </div>
                            <h4 id="rmc-confirm-title">Delete {confirmRows.length} record{confirmRows.length === 1 ? '' : 's'}?</h4>
                            <p id="rmc-confirm-text">
                                {confirmRows
                                    .slice(0, 3)
                                    .map((r) => r.id)
                                    .join(', ')}
                                {confirmRows.length > 3 ? ` and ${confirmRows.length - 3} more` : ''} will be permanently deleted from Kissflow.
                                This cannot be undone.
                            </p>
                            <div className="rmc-confirm-actions">
                                <button type="button" className="draft-clear-button" onClick={() => setConfirmRows(null)} disabled={deleting} autoFocus>
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="draft-delete-button"
                                    disabled={deleting}
                                    onClick={async () => {
                                        const ok = await onDeleteSelected?.(confirmRows, confirmGroups)
                                        setConfirmRows(null)
                                        setConfirmGroups(null)
                                        if (ok) clearSelection()
                                    }}
                                >
                                    <i className={deleting ? 'ri-loader-4-line draft-delete-spinner' : 'ri-delete-bin-6-line'} aria-hidden="true" />
                                    {deleting ? 'Deleting…' : 'Delete'}
                                </button>
                            </div>
                        </div>
                    </div>
                ) : null}
                {selectedCount > 0 ? (
                    <div className="draft-bulk-toolbar mb-3" role="status">
                        <div className="draft-selection-count">
                            <span className="draft-selection-icon" aria-hidden="true">
                                <i className="ri-checkbox-multiple-line" />
                            </span>
                            <span>
                                <strong>{selectedCount}</strong> of {totalSelectable} selected
                                {crossActive ? (
                                    <span className="ml-1 text-slate-500">
                                        ({crossSets.map((set) => `${set.label} ${set.rows?.length || 0}`).join(' · ')})
                                    </span>
                                ) : null}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <button type="button" className="draft-clear-button" onClick={toggleAllRows}>
                                <i className={allRowsSelected ? 'ri-checkbox-indeterminate-line' : 'ri-checkbox-multiple-line'} aria-hidden="true" />
                                {allRowsSelected ? 'Unselect all' : `Select all (${totalSelectable})`}
                            </button>
                            <button type="button" className="draft-clear-button" onClick={clearSelection}>
                                Clear
                            </button>
                            <button type="button" className="draft-export-button" onClick={handleExportCsv} disabled={exportingCsv}>
                                <i className="ri-file-excel-2-line" aria-hidden />
                                {exportingCsv ? 'Exporting…' : 'Export CSV'}
                            </button>
                            {onDeleteSelected ? (
                                <button
                                    type="button"
                                    className="draft-delete-button"
                                    disabled={deleting}
                                    onClick={openDeleteConfirm}
                                >
                                    <i className={deleting ? 'ri-loader-4-line draft-delete-spinner' : 'ri-delete-bin-6-line'} aria-hidden="true" />
                                    {deleting ? 'Deleting…' : `Delete (${selectedCount})`}
                                </button>
                            ) : null}
                        </div>
                    </div>
                ) : null}
                <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between flex-wrap">
                    <div className="flex items-center gap-2 rounded-xl sm:rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2 sm:py-2.5 shadow-sm focus-within:border-[#1E88E5] focus-within:ring-2 focus-within:ring-[#1E88E5]/20 flex-1 min-w-[220px]">
                        <i className="ri-search-line text-base text-slate-400 sm:text-sm" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="w-full bg-transparent text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 outline-none"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                                aria-label="Clear search"
                            >
                                <i className="ri-close-circle-fill text-sm" />
                            </button>
                        )}
                    </div>

                    {statusOptions.length ? (
                        <div className="flex min-w-0 items-center gap-2 overflow-x-auto hide-scrollbar" role="group" aria-label="Status">
                            {statusOptions.map((o) => {
                                const active = activeStatus === o.key
                                return (
                                    <button
                                        key={o.key}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => onStatusChange?.(o.key)}
                                        className={`fin-status-chip btn-press${active ? ' is-active' : ''}`}
                                    >
                                        {o.label}
                                        <span className="fin-status-chip-count">{statusCounts[o.key] ?? 0}</span>
                                    </button>
                                )
                            })}
                        </div>
                    ) : null}

                    <div className="flex items-center gap-2 flex-wrap">
                        {showSlaFilter && (
                            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                                {[
                                    { id: 'all', label: statusOptions.length ? 'All SLA' : 'All' },
                                    { id: 'nearing', label: 'Nearing SLA', dot: 'bg-amber-500' },
                                    { id: 'breached', label: 'Breached', dot: 'bg-red-500 animate-pulse' },
                                ].map((chip) => (
                                    <button
                                        key={chip.id}
                                        type="button"
                                        onClick={() => setSlaFilter(chip.id)}
                                        className={`records-status-chip ${slaFilter === chip.id ? 'is-active' : ''}`}
                                    >
                                        {chip.dot ? <span className={`w-1.5 h-1.5 rounded-full ${chip.dot}`} /> : null}
                                        {chip.label}
                                    </button>
                                ))}
                            </div>
                        )}
                        <RecordsExportMenu
                            exporting={exportingCsv}
                            selectedCount={selectedCount}
                            totalCount={crossActive ? crossTotal : sortedRows.length}
                            onExportCsv={handleExportCsv}
                        />
                    </div>
                </div>

                {loading && paginatedRows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-12 text-center" role="status">
                        <i className="ri-loader-4-line draft-delete-spinner inline-block text-2xl text-slate-400" aria-hidden="true" />
                        <p className="mt-2 text-sm font-semibold text-slate-700">Loading {noun}…</p>
                    </div>
                ) : paginatedRows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-12 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 bg-white shadow-sm sm:h-14 sm:w-14">
                            <i className="ri-inbox-2-line text-xl text-slate-400 sm:text-2xl" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">No matching {noun}</p>
                        <p className="mt-1 text-xs text-slate-500">Try adjusting your search criteria or clearing filters.</p>
                        {hasActiveFilters && (
                            <button type="button" onClick={clearAllFilters} className="mt-3 text-xs font-bold text-[#1E88E5] hover:underline">
                                Reset all filters
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        <div
                            className="records-desktop-table overflow-x-auto overflow-y-auto rounded-xl border border-slate-200/90 shadow-sm"
                            style={{ maxHeight: 5 * 52 + 52 }}
                        >
                            <table className="w-full" style={{ borderCollapse: 'collapse', minWidth: minTableWidth }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid #EAECF0' }}>
                                        {showRowSelect ? (
                                            <th className="draft-select-cell">
                                                <input
                                                    type="checkbox"
                                                    className="draft-checkbox"
                                                    aria-label="Select all rows on this page"
                                                    checked={allPageSelected}
                                                    onChange={(event) => toggleAllOnPage(event.target.checked)}
                                                />
                                            </th>
                                        ) : null}
                                        {columns.map((c) => (
                                            <th
                                                key={c.key}
                                                className="text-[10px] sm:text-xs font-semibold text-[#475569] uppercase tracking-wider whitespace-nowrap px-3.5 py-2.5"
                                                style={{
                                                    textAlign: c.align || 'left',
                                                    background: 'rgba(248, 250, 252, 0.95)',
                                                    position: 'sticky',
                                                    top: 0,
                                                    zIndex: 2,
                                                }}
                                            >
                                                {c.label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedRows.map((row, idx) => {
                                        const rowId = resolveRowId(row, idx)
                                        const isSelected = effectiveSelected.has(rowId)
                                        return (
                                            <tr
                                                key={rowId}
                                                onClick={() => onRowClick?.(row)}
                                                className={`records-data-row cursor-pointer ${isSelected ? 'is-selected' : ''}`}
                                            >
                                                {showRowSelect ? (
                                                    <td className="draft-select-cell">
                                                        <RowSelectBox
                                                            id={rowId}
                                                            checked={isSelected}
                                                            onToggle={toggleRowSelection}
                                                            label={`Select ${row.id || rowId}`}
                                                        />
                                                    </td>
                                                ) : null}
                                                {columns.map((c) => (
                                                    <td
                                                        key={c.key}
                                                        className={`px-3.5 py-2.5 ${c.valign === 'top' ? 'align-top' : 'align-middle'}${c.align === 'right' ? ' text-right whitespace-nowrap' : ''}`}
                                                        style={c.width ? { maxWidth: c.width } : undefined}
                                                    >
                                                        {c.render(row, ctx)}
                                                    </td>
                                                ))}
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="records-mobile-cards space-y-2.5">
                            {paginatedRows.map((row, idx) => {
                                const rowId = resolveRowId(row, idx)
                                const isSelected = effectiveSelected.has(rowId)
                                return (
                                    <MisRecordCard
                                        key={rowId}
                                        row={row}
                                        columns={columns}
                                        ctx={ctx}
                                        selected={isSelected}
                                        selectSlot={
                                            showRowSelect ? (
                                                <RowSelectBox
                                                    id={rowId}
                                                    checked={isSelected}
                                                    onToggle={toggleRowSelection}
                                                    label={`Select ${row.id || rowId}`}
                                                />
                                            ) : null
                                        }
                                        onOpen={onRowClick}
                                    />
                                )
                            })}
                        </div>
                    </>
                )}

                {sortedRows.length > 0 && (
                    <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <p className="text-[11px] sm:text-xs text-slate-500">
                            Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, sortedRows.length)} of {sortedRows.length}
                        </p>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                aria-label="Previous page"
                                className="btn-press flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-xs text-slate-600 disabled:opacity-40 cursor-pointer"
                            >
                                <i className="ri-arrow-left-s-line" />
                            </button>
                            <span className="px-2 text-[11px] sm:text-xs text-slate-600 font-semibold">
                                {currentPage} / {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                aria-label="Next page"
                                className="btn-press flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-xs text-slate-600 disabled:opacity-40 cursor-pointer"
                            >
                                <i className="ri-arrow-right-s-line" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
