/**
 * Accordion opened from a record row.
 * One card the width of the visible table: workflow of the active branch, then the record's fields.
 * Opening it also reads the Kissflow item so purpose, amounts and assignee fill the row.
 */
import { useEffect, useState } from 'react'
import { getClient } from '../../lib/kfWorkflow.js'
import { formatINR, userName } from '../../lib/kfValues.js'
import { mapAdvanceRow } from '../mappers/advanceMapper.js'
import { mapExpenseRow } from '../mappers/expenseMapper.js'
import { ADVANCE_PROCESS, RMC_EXPENSE_PROCESS } from '../../config/rmcProcesses.js'
import { WorkflowStepper } from './WorkflowTracker.jsx'

export function ViewButton({ onClick, label }) {
    return (
        <button
            type="button"
            className="tfx-btn primary sm"
            aria-label={label}
            onClick={(e) => {
                e.stopPropagation()
                onClick()
            }}
        >
            <i className="ri-external-link-line" aria-hidden />
            View
        </button>
    )
}

function processIdFor(record) {
    return record?.process === 'advance' ? ADVANCE_PROCESS.processId : RMC_EXPENSE_PROCESS.processId
}

function assignedTo(item) {
    const list = item?._current_assigned_to
    const people = (Array.isArray(list) ? list : list ? [list] : [])
        .map((p) => userName(p) || String(p?.Email || p?.email || '').trim())
        .filter(Boolean)
    return [...new Set(people)].join(', ')
}

function itemOf(resp) {
    if (!resp || typeof resp !== 'object') return null
    if (Array.isArray(resp.Data)) return resp.Data[0] || null
    if (resp.data && typeof resp.data === 'object' && !Array.isArray(resp.data)) return resp.data
    return resp
}

/** Prefer a filled value from the item fetch, keep the list value when the item field is empty. */
function mergeRecord(base, next) {
    if (!next) return base
    const out = { ...base }
    for (const [key, value] of Object.entries(next)) {
        if (value == null || value === '' || value === '—') continue
        if (key === 'typeAmounts' && value && typeof value === 'object') {
            const kept = { ...(base.typeAmounts || {}) }
            for (const [typeKey, amount] of Object.entries(value)) {
                if (Number(amount) > 0) kept[typeKey] = amount
            }
            out.typeAmounts = kept
            continue
        }
        if (typeof value === 'number' && value === 0 && Number(base[key]) > 0) continue
        out[key] = value
    }
    return out
}

function useRecordItem(record) {
    const [detail, setDetail] = useState(null)
    useEffect(() => {
        let cancelled = false
        setDetail(null)
        ;(async () => {
            const client = getClient()
            const accountId = client?.account?._id
            const instanceId = String(record?.instanceId || '').trim()
            if (!client || typeof client.api !== 'function' || !accountId || !instanceId) return
            const processId = processIdFor(record)
            const activityId = String(record?.activityId || '').trim()
            const paths = [
                activityId
                    ? `/process/2/${accountId}/${processId}/${encodeURIComponent(instanceId)}/${encodeURIComponent(activityId)}`
                    : '',
                `/process/2/${accountId}/${processId}/${encodeURIComponent(instanceId)}`,
            ].filter(Boolean)
            for (const path of paths) {
                try {
                    const resp = await client.api(path, { method: 'GET', headers: { Accept: 'application/json' } })
                    const item = itemOf(resp)
                    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
                    if (!item._id && !item.Expense_ID && !item.Advance_Id && !item.Name) continue
                    const mapped = record?.process === 'advance' ? mapAdvanceRow(item) : mapExpenseRow(item)
                    mapped.assignedTo = assignedTo(item)
                    if (!cancelled) setDetail(mapped)
                    return
                } catch (e) {
                    console.warn('[EMS] record item failed', e)
                }
            }
        })()
        return () => {
            cancelled = true
        }
    }, [record?.instanceId, record?.process, record?.activityId])
    return detail
}

function money(value) {
    return Number(value) > 0 ? formatINR(value) : ''
}

/** Fields the table does not already show, taken from the list row and the item fetch. */
function extraFields(row) {
    if (!row) return []
    const fields = []
    const add = (label, value, wide = false) => {
        const text = value == null ? '' : String(value).trim()
        if (!text || text === '—') return
        fields.push({ label, text, wide })
    }
    add('Purpose', row.description, true)
    add('Department', row.department)
    add('Employee ID', row.requestorId || row.employeeCode)
    add('Email', row.employeeEmail)
    add('Assigned To', row.assignedTo)
    if (row.process === 'advance') {
        add('Advance Period', row.period)
        if (Number(row.days) > 0) add('Days', String(row.days))
        add('L1 Approved', money(row.approvedAmount))
        if (row.isException) add('Exception', 'Raised')
    } else {
        add('Total Claimed', money(row.totalClaimed))
        add('Food', money(row.typeAmounts?.food))
        add('Local Conveyance', money(row.typeAmounts?.local))
        add('Site Expense', money(row.typeAmounts?.site))
        add('Daily Allowance', money(row.typeAmounts?.allowance))
        add('Travel', money(row.typeAmounts?.travel))
        add('Accommodation', money(row.typeAmounts?.accommodation))
        if (row.hasAdvance) {
            add('Advance Taken', 'Yes')
            add('Remaining Advance', formatINR(row.remainingAdvance || 0))
        }
    }
    return fields
}

export default function RecordWorkflowPanel({ record, columns, ctx, onView, onClose }) {
    const detail = useRecordItem(record)
    const row = mergeRecord(record, detail)
    const kind = row?.process === 'advance' ? 'Expense Advance' : 'Expense Claim'
    const who = String(row?.employee || '').trim()
    const initial = (who || kind).charAt(0).toUpperCase()
    const extras = extraFields(row)
    return (
        <div className="ems-acc" onClick={(e) => e.stopPropagation()}>
            <div className="ems-acc-head">
                <span className="ems-acc-avatar" aria-hidden>
                    {initial}
                </span>
                <div className="ems-acc-id">
                    <p className="ems-acc-kind">{kind}</p>
                    <p className="ems-acc-sub">
                        <span>{row?.id || '—'}</span>
                        {who ? <span>{who}</span> : null}
                    </p>
                </div>
                <div className="ems-acc-actions">
                    <ViewButton onClick={onView} label={`Open ${kind} form`} />
                    <button
                        type="button"
                        className="tfx-btn secondary sm"
                        onClick={(e) => {
                            e.stopPropagation()
                            onClose()
                        }}
                    >
                        Close
                    </button>
                </div>
            </div>
            <WorkflowStepper record={row} />
            <div className="ems-acc-fields">
                {columns.map((c) => (
                    <div key={c.key} className="ems-acc-field">
                        <p>{c.label}</p>
                        <div>{c.render(row, ctx)}</div>
                    </div>
                ))}
                {extras.map((field) => (
                    <div key={field.label} className={`ems-acc-field${field.wide ? ' is-wide' : ''}`}>
                        <p>{field.label}</p>
                        <div>{field.text}</div>
                    </div>
                ))}
            </div>
        </div>
    )
}
