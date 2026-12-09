/**
 * v12 — Workflow Tracker for one Expense Claim / Expense Advance record.
 *
 * Reads the record's workflow from Kissflow's progress endpoint (read-only):
 *   GET /process/2/{account}/{Travel_Expense_A00 | Refex_Advance_Management_A00}/{instanceId}/progress
 * and draws it like Kissflow's Status dialog: Start, every parallel branch (Refex / Venwind / RMC …)
 * with its own steps, then Completed. Styled as the Lead Tracker "Status Tracker" card.
 *
 * Styles are inline so the component looks the same regardless of the Tailwind build.
 */
import { useEffect, useMemo, useState } from 'react'
import { getClient } from '../../lib/kfWorkflow.js'
import { ADVANCE_PROCESS, RMC_EXPENSE_PROCESS } from '../../config/rmcProcesses.js'

const processIdFor = (record) => (record?.process === 'advance' ? ADVANCE_PROCESS.processId : RMC_EXPENSE_PROCESS.processId)

/** Kissflow step / branch status → completed | inprogress | skipped | rejected | withdrawn | notstarted */
export function stepKind(status) {
    const s = String(status || '').trim().toLowerCase().replace(/[\s_-]+/g, '')
    if (s.includes('completed') || s === 'approved') return 'completed'
    if (s.includes('inprogress') || s === 'pending') return 'inprogress'
    if (s.includes('skip')) return 'skipped'
    if (s.includes('reject')) return 'rejected'
    if (s.includes('withdraw')) return 'withdrawn'
    return 'notstarted'
}

const LABEL = {
    completed: 'Completed',
    inprogress: 'In Progress',
    skipped: 'Skipped',
    rejected: 'Rejected',
    withdrawn: 'Withdrawn',
    notstarted: 'Not Started',
}
const PILL = {
    completed: { background: '#dcfce7', color: '#15803d' },
    inprogress: { background: '#dbeafe', color: '#1d4ed8' },
    skipped: { background: '#f1f5f9', color: '#64748b' },
    rejected: { background: '#fee2e2', color: '#b91c1c' },
    withdrawn: { background: '#ffedd5', color: '#c2410c' },
    notstarted: { background: '#111827', color: '#fff' },
}

function peopleOf(step, kind) {
    const names = (list) =>
        (Array.isArray(list) ? list : list ? [list] : []).map((p) => String(p?.Name || p?.name || p?.Email || '').trim()).filter(Boolean)
    const acted = names(step?.ActedBy)
    const assigned = names(step?.AssignedTo)
    const done = ['completed', 'rejected', 'withdrawn'].includes(kind)
    return [...new Set(done ? (acted.length ? acted : assigned) : assigned.length ? assigned : acted)]
}

function actedWhen(step) {
    const raw = step?.ActedAt || step?._completed_at || ''
    if (!raw) return ''
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return String(raw)
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** Progress `Steps` → tree of { type: 'step' | 'branch', … } (branches come from a step's `Process` list). */
export function buildWorkflowTree(steps) {
    const out = []
    for (const node of Array.isArray(steps) ? steps : []) {
        if (!node || typeof node !== 'object') continue
        const branches = Array.isArray(node.Process) ? node.Process : []
        if (branches.length) {
            for (const b of branches) {
                out.push({
                    type: 'branch',
                    title: String(b?.ProcessName || b?.Name || b?.Id || 'Branch'),
                    kind: stepKind(b?._status),
                    steps: buildWorkflowTree(b?.Steps),
                })
            }
            continue
        }
        const kind = stepKind(node._status)
        out.push({
            type: 'step',
            title: String(node.Name || node.Id || 'Step'),
            kind,
            nodeType: String(node.NodeType || ''),
            people: peopleOf(node, kind),
            when: kind === 'completed' ? actedWhen(node) : '',
        })
    }
    return out
}

const subtitleOf = (step) =>
    [step.people.length ? step.people.join(', ') : /^(start|end)$/i.test(step.nodeType) ? '' : 'Unassigned', step.when].filter(Boolean).join(' · ')

function StepDot({ kind }) {
    const base = {
        width: 22,
        height: 22,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        position: 'relative',
        zIndex: 1,
    }
    if (kind === 'completed')
        return (
            <span style={{ ...base, background: '#16a34a', color: '#fff' }}>
                <i className="ri-check-line" style={{ fontSize: 14 }} />
            </span>
        )
    if (kind === 'inprogress')
        return (
            <span style={{ ...base, background: '#f59e0b' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#fff' }} />
            </span>
        )
    if (kind === 'rejected')
        return (
            <span style={{ ...base, background: '#dc2626', color: '#fff' }}>
                <i className="ri-close-line" style={{ fontSize: 14 }} />
            </span>
        )
    return (
        <span style={{ ...base, background: '#eef0f3' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: kind === 'skipped' ? '#cbd5e1' : '#6b7280' }} />
        </span>
    )
}

function StatusPill({ kind }) {
    return (
        <span
            style={{
                flexShrink: 0,
                padding: '3px 9px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                lineHeight: '16px',
                whiteSpace: 'nowrap',
                ...PILL[kind],
            }}
        >
            {LABEL[kind]}
        </span>
    )
}

const connector = { position: 'absolute', left: 10, top: 24, bottom: 2, width: 2, background: '#e5e7eb' }

function StepRow({ title, kind, sub, last }) {
    return (
        <li style={{ position: 'relative', display: 'flex', gap: 14, paddingBottom: last ? 0 : 20 }}>
            {last ? null : <span aria-hidden style={connector} />}
            <StepDot kind={kind} />
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#111827', lineHeight: '22px', wordBreak: 'break-word' }}>{title}</p>
                    <StatusPill kind={kind} />
                </div>
                {sub ? <p style={{ margin: '4px 0 0', fontSize: 13, color: '#9ca3af', lineHeight: '19px', wordBreak: 'break-word' }}>{sub}</p> : null}
            </div>
        </li>
    )
}

function BranchRow({ node, last }) {
    const [open, setOpen] = useState(true)
    return (
        <li style={{ position: 'relative', paddingBottom: last ? 0 : 20 }}>
            {last ? null : <span aria-hidden style={connector} />}
            <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                style={{
                    position: 'relative',
                    zIndex: 1,
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px 8px 0',
                    border: 0,
                    background: 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                }}
            >
                <span
                    style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        background: '#eef2f7',
                        color: '#475569',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                    }}
                >
                    <i className={open ? 'ri-arrow-down-s-fill' : 'ri-arrow-right-s-fill'} style={{ fontSize: 15 }} />
                </span>
                <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: '#111827' }}>{node.title}</span>
                <StatusPill kind={node.kind} />
            </button>
            {open && node.steps.length ? (
                <ol style={{ listStyle: 'none', margin: '10px 0 0', padding: '12px 0 12px 14px', marginLeft: 32, borderLeft: '2px solid #eef2f7' }}>
                    {node.steps.map((s, i) =>
                        s.type === 'branch' ? (
                            <BranchRow key={i} node={s} last={i === node.steps.length - 1} />
                        ) : (
                            <StepRow key={i} title={s.title} kind={s.kind} sub={subtitleOf(s)} last={i === node.steps.length - 1} />
                        )
                    )}
                </ol>
            ) : null}
        </li>
    )
}

export function WorkflowList({ tree }) {
    return (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tree.map((n, i) =>
                n.type === 'branch' ? (
                    <BranchRow key={i} node={n} last={i === tree.length - 1} />
                ) : (
                    <StepRow key={i} title={n.title} kind={n.kind} sub={subtitleOf(n)} last={i === tree.length - 1} />
                )
            )}
        </ol>
    )
}

/** Loads the record's workflow (progress endpoint) — { loading, tree, progress, error }. */
export function useWorkflowProgress(record) {
    const [state, setState] = useState({ loading: true, tree: [], progress: null, error: '' })
    useEffect(() => {
        let cancelled = false
        setState({ loading: true, tree: [], progress: null, error: '' })
        ;(async () => {
            const client = getClient()
            const accountId = client?.account?._id
            const instanceId = String(record?.instanceId || '').trim()
            if (!client || typeof client.api !== 'function' || !accountId || !instanceId) {
                if (!cancelled) setState({ loading: false, tree: [], progress: null, error: 'The workflow is available inside Kissflow.' })
                return
            }
            try {
                const resp = await client.api(`/process/2/${accountId}/${processIdFor(record)}/${encodeURIComponent(instanceId)}/progress`, {
                    method: 'GET',
                    headers: { Accept: 'application/json' },
                })
                const progress = resp?.data ?? resp ?? null
                const pct = progress?._progress != null ? Math.round(Number(progress._progress) || 0) : null
                if (!cancelled) setState({ loading: false, tree: buildWorkflowTree(progress?.Steps), progress: pct, error: '' })
            } catch (e) {
                console.warn('[EMS] workflow progress failed', e)
                if (!cancelled) setState({ loading: false, tree: [], progress: null, error: 'Could not load the workflow.' })
            }
        })()
        return () => {
            cancelled = true
        }
    }, [record?.instanceId, record?.process])
    return state
}

/** Start … parallel branches … Completed. Branches stay as chips; the stepper draws one path. */
export function partitionWorkflow(tree) {
    const prefix = []
    const branches = []
    const suffix = []
    let seenBranch = false
    for (const node of Array.isArray(tree) ? tree : []) {
        if (node?.type === 'branch') {
            seenBranch = true
            branches.push(node)
        } else if (!seenBranch) prefix.push(node)
        else suffix.push(node)
    }
    return { prefix, branches, suffix }
}

function linearSteps(nodes) {
    const out = []
    for (const node of Array.isArray(nodes) ? nodes : []) {
        if (node?.type === 'branch') out.push(...linearSteps(node.steps))
        else if (node) out.push(node)
    }
    return out
}

function preferredBranch(branches) {
    return (
        branches.find((b) => b.kind === 'inprogress') ||
        branches.find((b) => b.kind === 'rejected') ||
        branches.find((b) => b.kind !== 'skipped') ||
        branches[0] ||
        null
    )
}

function stepPeople(step) {
    const names = Array.isArray(step?.people) ? step.people.filter(Boolean) : []
    if (!names.length) return ''
    return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]
}

function StepMark({ kind }) {
    if (kind === 'completed') return <i className="ri-check-line" aria-hidden />
    if (kind === 'rejected' || kind === 'withdrawn') return <i className="ri-close-line" aria-hidden />
    if (kind === 'inprogress') return <span className="ems-step-core" />
    return null
}

/** Horizontal status stepper. Only the branch this record is actually on — skipped branches stay hidden. */
export function WorkflowStepper({ record }) {
    const { loading, tree, progress, error } = useWorkflowProgress(record)
    const parts = useMemo(() => partitionWorkflow(tree), [tree])
    const branch = preferredBranch(parts.branches)
    const steps = [...parts.prefix, ...(branch ? linearSteps(branch.steps) : []), ...parts.suffix]
    const pct =
        progress != null
            ? progress
            : steps.length
              ? Math.round((steps.filter((s) => s.kind === 'completed').length / steps.length) * 100)
              : null

    return (
        <div className="ems-stepper">
            <div className="ems-stepper-head">
                <p>Workflow</p>
                {pct != null && !loading && !error ? <span>{pct}% complete</span> : null}
            </div>
            {loading ? (
                <p className="ems-stepper-note">
                    <i className="ri-loader-4-line draft-delete-spinner" aria-hidden /> Loading workflow…
                </p>
            ) : error ? (
                <p className="ems-stepper-note">{error}</p>
            ) : steps.length ? (
                <div className="ems-stepper-track" role="list">
                    {steps.map((step, i) => {
                        const person = stepPeople(step)
                        const prevDone = i > 0 && (steps[i - 1].kind === 'completed' || steps[i - 1].kind === 'skipped')
                        const done = step.kind === 'completed' || step.kind === 'skipped'
                        return (
                            <div key={`${step.title}-${i}`} className={`ems-step is-${step.kind}`} role="listitem">
                                <div className="ems-step-rail">
                                    <span className={`ems-step-line${i === 0 ? ' is-edge' : ''}${prevDone ? ' is-done' : ''}`} />
                                    <span className="ems-step-dot">
                                        <StepMark kind={step.kind} />
                                    </span>
                                    <span className={`ems-step-line${i === steps.length - 1 ? ' is-edge' : ''}${done ? ' is-done' : ''}`} />
                                </div>
                                <p className="ems-step-title">{step.title}</p>
                                <p className="ems-step-status">{LABEL[step.kind]}</p>
                                {person ? <p className="ems-step-meta">{person}</p> : null}
                                {step.when ? <p className="ems-step-when">{step.when}</p> : null}
                            </div>
                        )
                    })}
                </div>
            ) : (
                <p className="ems-stepper-note">No workflow steps found for this record.</p>
            )}
        </div>
    )
}

/** The Workflow Tracker card. */
export default function WorkflowTracker({ record, style }) {
    const { loading, tree, error } = useWorkflowProgress(record)
    const muted = { margin: 0, fontSize: 13, color: '#6b7280' }
    return (
        <div
            style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                boxShadow: '0 10px 26px rgba(76,98,168,.10)',
                minWidth: 0,
                overflow: 'hidden',
                padding: '20px 22px',
                ...style,
            }}
        >
            <p style={{ margin: '0 0 18px', fontSize: 17, fontWeight: 700, color: '#111827' }}>Workflow Tracker</p>
            <div style={{ maxHeight: 560, overflowY: 'auto', paddingRight: 2 }}>
                {loading ? (
                    <div style={{ padding: '26px 0', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                        <i className="ri-loader-4-line draft-delete-spinner" style={{ fontSize: 22, display: 'inline-block' }} />
                        <p style={{ margin: '8px 0 0' }}>Loading workflow…</p>
                    </div>
                ) : error ? (
                    <p style={muted}>{error}</p>
                ) : tree.length ? (
                    <WorkflowList tree={tree} />
                ) : (
                    <p style={muted}>No workflow steps found for this record.</p>
                )}
            </div>
        </div>
    )
}
