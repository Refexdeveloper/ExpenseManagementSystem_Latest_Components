/**
 * Expense MIS in the P2P "Recent Purchase Requests" style (row-card table, teal tabs and chips).
 * Tabs: Expense All Items / Expense Claim / Expense Advance; each tab keeps its own field set.
 * Record views sit top right; SLA chips and Export under the tabs.
 * Search lives in the page hero; `matchesSearch(row)` checks every MIS field of the record.
 *
 * Selection is across every record in the view (all tabs, all pages); "Select all" and the header
 * checkbox pick them all. Export with nothing selected downloads every record (`exportRecords`).
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import StatusBadge from './StatusBadge.jsx'
import FieldsMenu, { useHiddenColumns } from './FieldsMenu.jsx'
import RecordWorkflowPanel from './RecordWorkflowPanel.jsx'
import { buildColumnsCsv, downloadRecordsCsv } from '../../lib/exportRecordsCsv.js'

const PAGE_SIZE = 10

/** Unique across both processes. */
export const rowKey = (row) => `${row.process}:${row.instanceId || row.id}`

/** Row accent (left border), as P2P's rowTone. */
function rowTone(row) {
    if (row.status === 'rejected' || String(row.workflowStatus).toLowerCase() === 'withdrawn') return 'red'
    if (row.status === 'approved') return 'green'
    return 'teal'
}

/** v12 — arrow next to a record: opens / closes its Workflow Tracker accordion. */
function WorkflowToggle({ open, onClick }) {
    const label = open ? 'Hide workflow tracker' : 'Show workflow tracker'
    return (
        <button
            type="button"
            aria-expanded={open}
            aria-label={label}
            title={label}
            onClick={(e) => {
                e.stopPropagation()
                onClick()
            }}
            style={{
                width: 28,
                height: 28,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                border: `1px solid ${open ? '#0f6b7a' : '#d5e7ec'}`,
                background: open ? '#0f6b7a' : '#f4fbfc',
                color: open ? '#fff' : '#0f6b7a',
                cursor: 'pointer',
            }}
        >
            <i className={open ? 'ri-arrow-down-s-line' : 'ri-arrow-right-s-line'} aria-hidden style={{ fontSize: 18, lineHeight: 1 }} />
        </button>
    )
}

function Checkbox({ checked, indeterminate = false, onChange, label }) {
    const ref = useRef(null)
    useEffect(() => {
        if (ref.current) ref.current.indeterminate = indeterminate
    }, [indeterminate])
    return (
        <input
            ref={ref}
            type="checkbox"
            className="fmis-check"
            aria-label={label}
            checked={checked}
            onClick={(e) => e.stopPropagation()}
            onChange={onChange}
        />
    )
}

export default function FinanceMis({
    title = 'Expense MIS',
    subtitle,
    tabs,
    activeTab,
    onTabChange,
    columns,
    rows,
    allRecords,
    columnsFor,
    searchQuery = '',
    matchesSearch = () => true,
    exportRecords = [],
    recordLanes = [],
    activeLane,
    onLaneChange,
    recordViews = [],
    activeView,
    onViewChange,
    cardFilter = null,
    onClearCardFilter,
    loading = false,
    pulse = false,
    minTableWidth = 1600,
    csvFilenameBase,
    allCsvFilenameBase,
    onRowClick,
    onDeleteSelected = null,
    deleting = false,
    deleteNotice = null,
    onDismissDeleteNotice,
    sectionRef,
}) {
    const [page, setPage] = useState(1)
    const [slaFilter, setSlaFilter] = useState('all')
    const [selected, setSelected] = useState(() => new Set())
    const [confirmRows, setConfirmRows] = useState(null)
    const [exporting, setExporting] = useState(false)
    /** v12 — record whose Workflow Tracker accordion is open (rowKey). */
    const [openKey, setOpenKey] = useState(null)
    /** v12 — Fields dropdown: hidden MIS columns per tab. */
    const { hidden: hiddenColumns, visibleColumns, toggle: toggleColumn, showAll: showAllColumns } = useHiddenColumns(activeTab, columns)
    const tableMinWidth =
        visibleColumns.length === columns.length
            ? minTableWidth
            : Math.max(900, Math.round((minTableWidth * (visibleColumns.length + 2)) / (columns.length + 2)))

    useEffect(() => setPage(1), [activeTab, activeLane, activeView, cardFilter, slaFilter, searchQuery, rows])
    // A new view, scope (Me / My Team) or reload drops a stale selection.
    useEffect(() => setSelected(new Set()), [allRecords])
    useEffect(() => setOpenKey(null), [activeLane, activeView])

    const viewRows = useMemo(() => {
        const now = Date.now()
        return rows.filter((r) => {
            if (slaFilter === 'breached' && !(r.deadlineAtMs > 0 && r.deadlineAtMs < now)) return false
            if (slaFilter === 'nearing') {
                const diff = (r.deadlineAtMs || 0) - now
                if (!(diff > 0 && diff < 48 * 3600 * 1000)) return false
            }
            return true
        })
    }, [rows, slaFilter])

    const totalPages = Math.max(1, Math.ceil(viewRows.length / PAGE_SIZE))
    const pageRows = viewRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

    /** Everything "Select all" covers: every record in this view (both processes) matching the search and card filter. */
    const selectableRows = useMemo(
        () => allRecords.filter((r) => matchesSearch(r) && (!cardFilter?.match || cardFilter.match(r))),
        [allRecords, matchesSearch, cardFilter]
    )
    const selectedRows = useMemo(() => allRecords.filter((r) => selected.has(rowKey(r))), [allRecords, selected])
    const allSelected = selectableRows.length > 0 && selectableRows.every((r) => selected.has(rowKey(r)))
    const someSelected = selected.size > 0 && !allSelected

    const toggleRow = (row) =>
        setSelected((prev) => {
            const next = new Set(prev)
            const k = rowKey(row)
            if (next.has(k)) next.delete(k)
            else next.add(k)
            return next
        })
    const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectableRows.map(rowKey)))
    const clearSelection = () => setSelected(new Set())

    const selectionSplit = (list) => {
        const claims = list.filter((r) => r.process === 'expense').length
        return { claims, advances: list.length - claims }
    }

    /** CSV: one process → that process's fields; both → All Items fields (claim + advance fields, Record Type first). */
    const exportRows = (list, filenameBase) => {
        if (!list.length || exporting) return
        setExporting(true)
        try {
            const processes = [...new Set(list.map((r) => r.process))]
            if (processes.length === 1) {
                downloadRecordsCsv(buildColumnsCsv(filenameBase || `ems-${processes[0] === 'advance' ? 'expense-advances' : 'expense-claims'}`, columnsFor(processes[0]), list))
            } else {
                downloadRecordsCsv(buildColumnsCsv(allCsvFilenameBase, columnsFor('all'), list))
            }
        } catch (error) {
            console.warn('CSV export failed', error)
        } finally {
            setExporting(false)
        }
    }

    /** Export: the selected records, or — with nothing selected — every record (claims + advances). */
    const exportList = selected.size ? selectedRows : exportRecords
    const handleExport = () => exportRows(exportList, selected.size ? null : allCsvFilenameBase)

    const ctx = { accent: tabs.find((t) => t.key === activeTab)?.color || '#0f6b7a' }
    const split = selectionSplit(selectedRows)

    return (
        <div ref={sectionRef} id="finance-expense-mis" className={`tfx-panel fmis relative scroll-mt-4 overflow-hidden rounded-2xl border border-white/70 bg-white${pulse ? ' is-pulse' : ''}`}>
            <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 100% 0%, rgba(23, 162, 180, 0.08) 0%, rgba(255,255,255,0) 55%)' }} />

            {/* Header: title, tabs, status chips, category / SLA chips, export */}
            <div className="relative z-[2] border-b border-slate-100/80 px-3 py-3 sm:px-4 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
                    <div className="flex items-center gap-3.5">
                        <div className="tfx-panel-ic flex h-12 w-12 items-center justify-center rounded-xl">
                            <i className="ri-file-list-3-line text-xl" aria-hidden />
                        </div>
                        <div>
                            <h2 className="tfx-panel-title text-lg font-semibold text-slate-900">{title}</h2>
                            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
                        </div>
                    </div>
                    {/* My Items / My Tasks — primary MIS lane; Draft · In Progress · Completed under My Items */}
                    <div className="fmis-view-stack">
                        {recordLanes.length ? (
                            <div className="fmis-lanes" role="tablist" aria-label="Records lane">
                                {recordLanes.map((lane) => (
                                    <button
                                        key={lane.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={activeLane === lane.key}
                                        onClick={() => onLaneChange?.(lane.key)}
                                        className={`fmis-lane${activeLane === lane.key ? ' is-active' : ''}`}
                                    >
                                        {lane.label}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                        {recordViews.length > 1 ? (
                            <div className="fmis-views" role="tablist" aria-label="Records view">
                                {recordViews.map((v) => (
                                    <button
                                        key={v.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={activeView === v.key}
                                        onClick={() => onViewChange(v.key)}
                                        className={`fmis-subview${activeView === v.key ? ' is-active' : ''}`}
                                    >
                                        {v.label}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </div>
                </div>

                <div className="fmis-tabs" role="tablist" aria-label="Expense MIS">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === t.key}
                            onClick={() => onTabChange(t.key)}
                            className={`fmis-tab${activeTab === t.key ? ' is-active' : ''}`}
                            style={{ '--tab-c': t.color }}
                        >
                            <i className={t.icon} aria-hidden />
                            <span>{t.label}</span>
                            <span className="tfx-cnt">{t.count}</span>
                        </button>
                    ))}
                </div>

                {/* Under the tabs, above the records: All / Nearing SLA / Breached and Export */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'nearing', label: 'Nearing SLA', dot: '#f59e0b' },
                            { id: 'breached', label: 'Breached', dot: '#ef4444' },
                        ].map((chip) => (
                            <button
                                key={chip.id}
                                type="button"
                                onClick={() => setSlaFilter(chip.id)}
                                className={`fmis-chip${slaFilter === chip.id ? ' is-active' : ''}`}
                                style={{ '--chip-c': chip.dot || '#0f6b7a' }}
                            >
                                {chip.dot ? <i className="fmis-dot" aria-hidden /> : null}
                                {chip.label}
                            </button>
                        ))}
                        {cardFilter ? (
                            <button type="button" className="fmis-chip is-active" style={{ '--chip-c': '#0f6b7a' }} onClick={onClearCardFilter} title="Remove card filter">
                                {cardFilter.label}
                                <i className="ri-close-line" aria-hidden />
                            </button>
                        ) : null}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {/* v12 — show / hide MIS fields for this tab */}
                        <FieldsMenu columns={columns} hidden={hiddenColumns} onToggle={toggleColumn} onShowAll={showAllColumns} />
                        <button type="button" className="tfx-btn secondary sm" disabled={!exportList.length || exporting} onClick={handleExport}>
                            <i className={`ri-download-2-line ${exporting ? 'animate-pulse' : ''}`} aria-hidden />
                            {exporting ? 'Exporting…' : `Export (${exportList.length})`}
                        </button>
                    </div>
                </div>
            </div>

            <div className="relative z-[1] px-3 pb-4 pt-3 sm:px-4">
                {deleteNotice ? (
                    <div className={`rmc-delete-notice is-${deleteNotice.tone} mb-3`} role="status">
                        <i className={deleteNotice.tone === 'success' ? 'ri-checkbox-circle-line' : deleteNotice.tone === 'warning' ? 'ri-error-warning-line' : 'ri-close-circle-line'} aria-hidden="true" />
                        <span className="flex-1">{deleteNotice.text}</span>
                        <button type="button" onClick={() => onDismissDeleteNotice?.()} aria-label="Dismiss message">
                            <i className="ri-close-line" aria-hidden="true" />
                        </button>
                    </div>
                ) : null}

                {confirmRows ? (
                    <div className="rmc-confirm-backdrop" role="presentation" onClick={() => !deleting && setConfirmRows(null)}>
                        <div className="rmc-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="fmis-confirm-title" onClick={(e) => e.stopPropagation()}>
                            <div className="rmc-confirm-icon" aria-hidden="true">
                                <i className="ri-delete-bin-6-line" />
                            </div>
                            <h4 id="fmis-confirm-title">
                                Delete {confirmRows.length} record{confirmRows.length === 1 ? '' : 's'}?
                            </h4>
                            <p>
                                {confirmRows
                                    .slice(0, 3)
                                    .map((r) => r.id)
                                    .join(', ')}
                                {confirmRows.length > 3 ? ` and ${confirmRows.length - 3} more` : ''} will be permanently deleted from Kissflow. This cannot be undone.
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
                                        const ok = await onDeleteSelected?.(confirmRows)
                                        setConfirmRows(null)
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

                {selected.size > 0 ? (
                    <div className="fmis-bulk mb-3" role="status">
                        <div className="flex min-w-0 items-center gap-2.5">
                            <span className="fmis-bulk-ic" aria-hidden="true">
                                <i className="ri-checkbox-multiple-line" />
                            </span>
                            <span className="text-sm text-slate-700">
                                <strong>{selected.size}</strong> of {selectableRows.length} selected
                                <span className="ml-1 text-xs text-slate-500">
                                    ({split.claims} claim{split.claims === 1 ? '' : 's'} · {split.advances} advance{split.advances === 1 ? '' : 's'})
                                </span>
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <button type="button" className="tfx-btn secondary sm" onClick={toggleAll}>
                                <i className={allSelected ? 'ri-checkbox-indeterminate-line' : 'ri-checkbox-multiple-line'} aria-hidden />
                                {allSelected ? 'Unselect all' : `Select all (${selectableRows.length})`}
                            </button>
                            <button type="button" className="tfx-btn secondary sm" onClick={clearSelection}>
                                Clear
                            </button>
                            <button type="button" className="tfx-btn primary sm" onClick={() => exportRows(selectedRows, null)} disabled={exporting}>
                                <i className="ri-file-excel-2-line" aria-hidden />
                                Export selected
                            </button>
                            {onDeleteSelected ? (
                                <button type="button" className="tfx-btn sm fmis-danger" disabled={deleting} onClick={() => setConfirmRows(selectedRows)}>
                                    <i className="ri-delete-bin-6-line" aria-hidden />
                                    Delete ({selected.size})
                                </button>
                            ) : null}
                        </div>
                    </div>
                ) : null}

                {loading && !pageRows.length ? (
                    <div className="p-12 text-center" role="status">
                        <i className="ri-loader-4-line draft-delete-spinner inline-block text-3xl text-slate-300" aria-hidden />
                        <p className="mt-2 text-sm text-slate-400">Loading records…</p>
                    </div>
                ) : !pageRows.length ? (
                    <div className="p-12 text-center">
                        <i className="ri-file-list-3-line mb-4 text-5xl text-slate-200" aria-hidden />
                        <p className="text-sm text-slate-400">No matching records</p>
                    </div>
                ) : (
                    <>
                        {/* Desktop — P2P row-card table, scrolls sideways for the finance fields */}
                        <div className="fmis-desktop fmis-scroll hidden min-[1024px]:block">
                            <table className="rfx-table fmis-table border-separate border-spacing-x-0 border-spacing-y-2.5" style={{ minWidth: tableMinWidth }}>
                                <thead>
                                    <tr>
                                        <th className="tfx-th fmis-check-cell px-3 py-3">
                                            <Checkbox checked={allSelected} indeterminate={someSelected} onChange={toggleAll} label="Select all records" />
                                        </th>
                                        <th className="tfx-th px-1 py-3" aria-label="Workflow" />
                                        {visibleColumns.map((c) => (
                                            <th
                                                key={c.key}
                                                className={`tfx-th px-3 py-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 last:pr-5 ${c.align === 'right' ? 'text-right' : 'text-left'}`}
                                            >
                                                {c.label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageRows.map((row, i) => {
                                        const isSel = selected.has(rowKey(row))
                                        const isOpen = openKey === rowKey(row)
                                        return (
                                            <Fragment key={rowKey(row)}>
                                                <tr className={`rfx-row tone-${rowTone(row)} cursor-pointer${isSel ? ' is-selected' : ''}`} style={{ '--r': i }} onClick={() => onRowClick?.(row)}>
                                                    <td className="fmis-check-cell px-3">
                                                        <Checkbox checked={isSel} onChange={() => toggleRow(row)} label={`Select ${row.id}`} />
                                                    </td>
                                                    <td className="px-1 align-middle" onClick={(e) => e.stopPropagation()}>
                                                        <WorkflowToggle open={isOpen} onClick={() => setOpenKey(isOpen ? null : rowKey(row))} />
                                                    </td>
                                                    {visibleColumns.map((c) => (
                                                        <td
                                                            key={c.key}
                                                            className={`px-3 last:pr-5 ${c.valign === 'top' ? 'align-top' : 'align-middle'}${c.align === 'right' ? ' text-right whitespace-nowrap' : ''}`}
                                                            style={c.width ? { maxWidth: c.width } : undefined}
                                                        >
                                                            {c.render(row, ctx)}
                                                        </td>
                                                    ))}
                                                </tr>
                                                {isOpen ? (
                                                    <tr>
                                                        <td colSpan={visibleColumns.length + 2} style={{ padding: '0 4px' }}>
                                                            <RecordWorkflowPanel
                                                                record={row}
                                                                columns={visibleColumns}
                                                                ctx={ctx}
                                                                onView={() => onRowClick?.(row)}
                                                                onClose={() => setOpenKey(null)}
                                                            />
                                                        </td>
                                                    </tr>
                                                ) : null}
                                            </Fragment>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Phone — soft cards listing every field of the tab */}
                        <div className="fmis-mobile space-y-3 min-[1024px]:hidden">
                            {pageRows.map((row, i) => {
                                const isSel = selected.has(rowKey(row))
                                const isOpen = openKey === rowKey(row)
                                return (
                                    <div key={rowKey(row)} className={`tfx-card fmis-card tone-${rowTone(row)}${isSel ? ' is-selected' : ''}`} style={{ '--r': i }}>
                                        <div className="flex items-start gap-3">
                                            <WorkflowToggle open={isOpen} onClick={() => setOpenKey(isOpen ? null : rowKey(row))} />
                                            <Checkbox checked={isSel} onChange={() => toggleRow(row)} label={`Select ${row.id}`} />
                                            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onRowClick?.(row)}>
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                                                            {row.process === 'advance' ? 'Expense Advance' : 'Expense Claim'}
                                                        </p>
                                                        <p className="mt-1 break-all text-sm font-bold text-[#0f6b7a]">{row.id}</p>
                                                    </div>
                                                    <StatusBadge status={row.status} size="sm" />
                                                </div>
                                                <dl className="fmis-card-fields">
                                                    {columns
                                                        .filter((c) => c.key !== 'id' && c.key !== 'status')
                                                        .map((c) => (
                                                            <div key={c.key}>
                                                                <dt>{c.label}</dt>
                                                                <dd>{c.render(row, ctx)}</dd>
                                                            </div>
                                                        ))}
                                                </dl>
                                            </button>
                                        </div>
                                        {isOpen ? (
                                            <RecordWorkflowPanel
                                                record={row}
                                                columns={columns.filter((c) => c.key !== 'id')}
                                                ctx={ctx}
                                                onView={() => onRowClick?.(row)}
                                                onClose={() => setOpenKey(null)}
                                            />
                                        ) : null}
                                    </div>
                                )
                            })}
                        </div>
                    </>
                )}
            </div>

            {viewRows.length > 0 && (
                <div className="relative z-[1] flex flex-col gap-3 border-t border-slate-100/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <p className="text-xs text-slate-500">
                        Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, viewRows.length)} of {viewRows.length}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="fmis-page">
                            Previous
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                            .reduce((acc, p, idx, arr) => {
                                if (idx > 0 && p - arr[idx - 1] > 1) acc.push('…')
                                acc.push(p)
                                return acc
                            }, [])
                            .map((p, idx) =>
                                p === '…' ? (
                                    <span key={`e-${idx}`} className="px-2 text-xs text-slate-400">
                                        …
                                    </span>
                                ) : (
                                    <button key={p} type="button" onClick={() => setPage(p)} className={`fmis-page num${page === p ? ' is-active' : ''}`}>
                                        {p}
                                    </button>
                                )
                            )}
                        <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="fmis-page">
                            Next
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
