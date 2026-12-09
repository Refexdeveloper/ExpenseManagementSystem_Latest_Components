/**
 * Workflow data access — same endpoints as expense-management-og (mis-table My Items / My Tasks),
 * parameterized by process so the Expense and Advance processes share one proven path.
 */
import { kf } from '../sdk/index.js'
import { ADVANCE_PROCESS, APP_ID } from '../config/rmcProcesses.js'
import { cellToId, firstNonEmptyCellId, firstPositiveNumber } from './kfValues.js'

const PAGE_SIZE = 2000
const MAX_PAGES = 20

/** My Items status segments — same casing as mis-table `/myitems/{status}`. */
const MYITEMS_API_STATUSES = ['Draft', 'InProgress', 'Completed', 'Rejected', 'Withdrawn']

export function getClient() {
    return (typeof window !== 'undefined' && window.kf) || kf
}

/** `client.api` with the same `_application_id` retry as the Employee dashboard. */
export function createApi(client) {
    const apiCall = async (url, options) => {
        try {
            return await client.api(url, options)
        } catch {
            const fallbackUrl = url.replace(/([?&])_application_id=[^&]+&?/g, '$1').replace(/[?&]$/, '')
            return await client.api(fallbackUrl, options)
        }
    }
    return { apiCall, apiGet: (url) => apiCall(url) }
}

function rowsOf(resp) {
    return Array.isArray(resp?.Data) ? resp.Data : Array.isArray(resp?.data) ? resp.data : []
}

function normalizeStepsList(resp) {
    return Array.isArray(resp) ? resp : resp?.Data ?? resp?.data ?? []
}

/** Pages through a list endpoint, keeping each instance once. */
async function collectPagedRows(apiGet, buildUrl, seen, into) {
    for (let page = 1; page <= MAX_PAGES; page++) {
        let resp
        try {
            resp = await apiGet(buildUrl(page))
        } catch {
            break
        }
        const rows = rowsOf(resp)
        if (!rows.length) break
        for (const row of rows) {
            const id = cellToId(row?._id)
            if (!id || seen.has(id)) continue
            seen.add(id)
            into.push(row)
        }
        if (rows.length < PAGE_SIZE) break
    }
}

async function postWorkflowStepPreference(apiCall, accountId, processDef, viewId, viewType = 'WorkflowStep') {
    const { processId, preferenceColumns } = processDef
    const prefUrl = `/common/2/${accountId}/preference/${processId}/${viewType}/${viewId}/?_application_id=${APP_ID}`
    try {
        await apiCall(prefUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                AppId: processId,
                ConfigJson: { Columns: preferenceColumns, Filter: {}, Sort: [] },
                ViewId: viewId,
                ViewType: viewType,
            }),
        })
    } catch (e) {
        console.warn(`${viewType} preference failed:`, processId, viewId, e)
    }
}

/** Me scope — myitems for the given workflow statuses (default: all, as mis-table My Items). */
export async function fetchMyItemsRows({ apiGet, apiCall }, accountId, processDef, statuses = MYITEMS_API_STATUSES) {
    const allRows = []
    const seen = new Set()
    for (const status of statuses) {
        await postWorkflowStepPreference(apiCall, accountId, processDef, status)
        await collectPagedRows(
            apiGet,
            (page) =>
                `/process/2/${accountId}/${processDef.processId}/myitems/${status}?page_number=${page}&page_size=${PAGE_SIZE}&apply_preference=true&_application_id=${APP_ID}`,
            seen,
            allRows
        )
    }
    return allRows
}

/** My Team scope — pending tasks from all workflow steps (mis-table My Tasks). */
export async function fetchPendingTaskRows({ apiGet, apiCall }, accountId, processDef) {
    const allRows = []
    const seen = new Set()
    let stepsResp
    try {
        stepsResp = await apiGet(`/process/2/${accountId}/${processDef.processId}/pending/activity/count?_application_id=${APP_ID}`)
    } catch {
        return allRows
    }
    for (const step of normalizeStepsList(stepsResp)) {
        const activityId = cellToId(step?._id)
        if (!activityId) continue
        await postWorkflowStepPreference(apiCall, accountId, processDef, activityId)
        await collectPagedRows(
            apiGet,
            (page) =>
                `/process/2/${accountId}/${processDef.processId}/pending/${activityId}?apply_preference=true&page_number=${page}&page_size=${PAGE_SIZE}&skip_aggregation=true&_application_id=${APP_ID}`,
            seen,
            allRows
        )
    }
    return allRows
}

/** Participated — items the user acted on, from every participated step (employee-dashboard-v2 My Records). */
export async function fetchParticipatedRows({ apiGet, apiCall }, accountId, processDef) {
    const allRows = []
    const seen = new Set()
    let stepsResp
    try {
        stepsResp = await apiGet(`/process/2/${accountId}/${processDef.processId}/participated/activity/count?_application_id=${APP_ID}`)
    } catch {
        return allRows
    }
    for (const step of normalizeStepsList(stepsResp)) {
        const activityId = cellToId(step?._id)
        if (!activityId) continue
        await postWorkflowStepPreference(apiCall, accountId, processDef, activityId, 'Participated')
        await collectPagedRows(
            apiGet,
            (page) =>
                `/process/2/${accountId}/${processDef.processId}/participated/activity/${activityId}?page_number=${page}&page_size=${PAGE_SIZE}&apply_preference=true&skip_aggregation=true&_application_id=${APP_ID}`,
            seen,
            allRows
        )
    }
    return allRows
}

/**
 * All Items — everything the user can reach: My Items, My Tasks and Participated.
 * v11: no longer uses the admin item list, so every record shown opens the user's own form
 * (same approach as the reference project expense-management-og).
 */
export async function fetchAllItemsRows(api, accountId, processDef) {
    const allRows = []
    const seen = new Set()
    const lists = await Promise.all([
        fetchMyItemsRows(api, accountId, processDef),
        fetchPendingTaskRows(api, accountId, processDef),
        fetchParticipatedRows(api, accountId, processDef),
    ])
    for (const row of lists.flat()) {
        const id = cellToId(row?._id)
        if (!id || seen.has(id)) continue
        seen.add(id)
        allRows.push(row)
    }
    return allRows
}

/** MIS record views — Draft / In Progress / Completed (own items by status), My Tasks, Participated, All Items. */
export const RECORD_VIEWS = [
    { key: 'allItems', label: 'All Items', fetch: fetchAllItemsRows },
    /** Every status of the user's own items (Draft, In Progress, Completed, Rejected, Withdrawn). */
    { key: 'myItems', label: 'My Items', ownItems: true, fetch: (api, acc, def) => fetchMyItemsRows(api, acc, def) },
    { key: 'draft', label: 'Draft', ownItems: true, fetch: (api, acc, def) => fetchMyItemsRows(api, acc, def, ['Draft']) },
    { key: 'inProgress', label: 'In Progress', ownItems: true, fetch: (api, acc, def) => fetchMyItemsRows(api, acc, def, ['InProgress']) },
    // Completed also holds finished-but-not-approved items so nothing drops out of the MIS.
    {
        key: 'completed',
        label: 'Completed',
        ownItems: true,
        fetch: (api, acc, def) => fetchMyItemsRows(api, acc, def, ['Completed', 'Rejected', 'Withdrawn']),
    },
    { key: 'myTasks', label: 'My Tasks', fetch: fetchPendingTaskRows },
    { key: 'participated', label: 'Participated', fetch: fetchParticipatedRows },
]

/**
 * Report rows keyed by instance id, re-keyed from report column ids (`Column-…`)
 * to process field ids using the report's own `Columns[].FieldId` map.
 */
export async function fetchReportEnrichmentMap({ apiGet }, accountId, processDef) {
    const map = new Map()
    for (const reportId of processDef.reportIds) {
        for (let page = 1; page <= MAX_PAGES; page++) {
            const url = `/process-report/2/${accountId}/${processDef.processId}/${reportId}?_application_id=${APP_ID}&page_number=${page}&page_size=${PAGE_SIZE}`
            let resp
            try {
                resp = await apiGet(url)
            } catch {
                break
            }
            const rows = rowsOf(resp)
            if (!rows.length) break
            const columnToField = new Map(
                (Array.isArray(resp?.Columns) ? resp.Columns : [])
                    .filter((c) => c?.Id && c?.FieldId)
                    .map((c) => [c.Id, c.FieldId])
            )
            for (const r of rows) {
                const id = cellToId(r?._id)
                if (!id || map.has(id)) continue
                const byField = {}
                for (const [key, value] of Object.entries(r)) {
                    byField[columnToField.get(key) || key] = value
                }
                map.set(id, byField)
            }
            if (rows.length < PAGE_SIZE) break
        }
        if (map.size) break
    }
    return map
}

/** Fill only the workflow row's empty fields from the report row. */
export function enrichWorkflowRowWithReport(workflowRow, reportRow) {
    if (!reportRow || typeof reportRow !== 'object') return workflowRow
    const next = { ...workflowRow }
    for (const [key, fromReport] of Object.entries(reportRow)) {
        const cur = next[key]
        if ((cur === undefined || cur === null || cur === '') && fromReport != null && fromReport !== '') {
            next[key] = fromReport
        }
    }
    return next
}

const ADVANCE_AMOUNT_FIELDS = ['Advance_Amount', 'Advance_Amount_1', 'Required_Advance_Amount', 'Required_Advance_Amount_1']

/**
 * v11: Kissflow's list APIs do not return the advance amount fields, so for advances without an amount
 * the amount is read from each advance's own record (6 requests at a time).
 */
async function hydrateAdvanceAmounts(api, accountId, processDef, rows) {
    const pending = rows
        .map((_, i) => i)
        .filter((i) => firstPositiveNumber(rows[i], ADVANCE_AMOUNT_FIELDS) <= 0 && cellToId(rows[i]?._id) && cellToId(rows[i]?._activity_instance_id))
    let next = 0
    const worker = async () => {
        while (next < pending.length) {
            const i = pending[next++]
            const row = rows[i]
            try {
                const item = await api.apiGet(
                    `/process/2/${accountId}/${processDef.processId}/${cellToId(row._id)}/${cellToId(row._activity_instance_id)}?_application_id=${APP_ID}`
                )
                if (item && item._id && !item.ErrorJson) rows[i] = enrichWorkflowRowWithReport(row, item)
            } catch {
                /* keep the list row */
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(6, pending.length) }, worker))
}

/** Workflow rows for a record view (`myItems` | `myTasks` | `participated`), enriched from the process report. */
export async function fetchProcessRows(api, accountId, processDef, viewKey) {
    const view = RECORD_VIEWS.find((v) => v.key === viewKey) || RECORD_VIEWS[0]
    const [workflowRows, reportMap] = await Promise.all([
        view.fetch(api, accountId, processDef),
        fetchReportEnrichmentMap(api, accountId, processDef),
    ])
    const rows = workflowRows.map((rawRow) => {
        const key = cellToId(rawRow?._id)
        return enrichWorkflowRowWithReport(rawRow, key ? reportMap.get(key) : null)
    })
    if (processDef.processId === ADVANCE_PROCESS.processId) await hydrateAdvanceAmounts(api, accountId, processDef, rows)
    return rows
}

/**
 * Deletes process instances — owner route first (drafts), admin route as fallback,
 * the same order as the draft delete in employee-dashboard-v2. Kissflow enforces who may delete.
 * Resolves to { deleted: string[], failed: string[] }.
 */
export async function deleteProcessItems(processDef, instanceIds) {
    const client = getClient()
    const accountId = client?.account?._id
    if (!accountId || typeof client?.api !== 'function') return { deleted: [], failed: [...instanceIds] }
    const options = { method: 'DELETE', headers: { Accept: 'application/json' } }
    /** Kissflow can answer an API call with an error body instead of rejecting — treat those as failures. */
    const assertDeleted = (response) => {
        const status = Number(response?.status ?? response?.statusCode ?? 0)
        const statusText = String(response?.Status ?? response?.status ?? '').toLowerCase()
        const type = String(response?.type ?? response?.ErrorJson?.type ?? '')
        if (
            status >= 400 ||
            statusText === 'error' ||
            statusText === 'not_found' ||
            /error/i.test(type) ||
            response?.ErrorJson ||
            response?.error ||
            response?.errorCode ||
            response?.error_code ||
            response?.Error
        ) {
            throw new Error(response?.ErrorJson?.en_message || response?.en_message || response?.message || response?.error || 'Delete rejected')
        }
        return response
    }
    const process = (() => {
        try {
            const p = client?.app?.getProcess?.(processDef.processId)
            return p && typeof p.deleteItem === 'function' ? p : null
        } catch {
            return null
        }
    })()
    // 1) Kissflow SDK delete (host-handled), 2) owner REST route, 3) admin REST route.
    const deleteOne = async (id) => {
        if (process) {
            try {
                return assertDeleted(await process.deleteItem({ instanceId: id }))
            } catch (sdkError) {
                console.warn('SDK delete failed, trying REST delete', id, sdkError)
            }
        }
        const encodedId = encodeURIComponent(id)
        try {
            return assertDeleted(await client.api(`/process/2/${accountId}/${processDef.processId}/${encodedId}`, options))
        } catch (ownerError) {
            console.warn('Owner delete failed, trying admin delete', id, ownerError)
            return assertDeleted(await client.api(`/process/2/${accountId}/admin/${processDef.processId}/${encodedId}`, options))
        }
    }
    const results = await Promise.allSettled(instanceIds.map(deleteOne))
    const deleted = []
    const failed = []
    results.forEach((r, i) => {
        if (r.status === 'fulfilled') deleted.push(instanceIds[i])
        else {
            failed.push(instanceIds[i])
            console.error('Delete failed', instanceIds[i], r.reason)
        }
    })
    return { deleted, failed }
}

export async function safeSetVariable(name, value) {
    const client = getClient()
    if (!client?.app?.setVariable || !name) return
    try {
        await client.app.setVariable(name, value)
    } catch (e) {
        console.warn(`Unable to set app variable: ${name}`, e)
    }
}

async function resolveActivityIdFromMyitems(client, processId, instanceId) {
    const accountId = client?.account?._id
    if (!accountId || !instanceId || typeof client?.api !== 'function') return ''
    const { apiGet } = createApi(client)
    const needle = String(instanceId).trim()
    for (let page = 1; page <= MAX_PAGES; page++) {
        const url = `/process/2/${accountId}/${processId}/myitems?apply_preference=true&skip_aggregation=true&_application_id=${APP_ID}&page_number=${page}&page_size=${PAGE_SIZE}`
        let resp
        try {
            resp = await apiGet(url)
        } catch {
            break
        }
        const rows = rowsOf(resp)
        if (!rows.length) break
        const hit = rows.find((r) => String(r?._id || '').trim() === needle)
        if (hit) {
            const aid = firstNonEmptyCellId(hit._activity_instance_id, hit._context_activity_instance_id, hit.activity_instance_id)
            if (aid) return aid
        }
        if (rows.length < PAGE_SIZE) break
    }
    return ''
}

function showInfo(client, message) {
    client?.client?.showInfo?.(message)
}

/** Kissflow process handle for the SDK form APIs (`createItem` / `openForm`), or null. */
function getProcessHandle(client, processId) {
    try {
        const process = client?.app?.getProcess?.(processId)
        return process && typeof process.openForm === 'function' ? process : null
    } catch {
        return null
    }
}

/** createItem may resolve to the item itself or wrap it in Data / data. */
function unwrapProcessItem(resp) {
    const item = resp?._id ? resp : resp?.Data?._id ? resp.Data : resp?.data?._id ? resp.data : resp
    return {
        _id: firstNonEmptyCellId(item?._id),
        _activity_instance_id: firstNonEmptyCellId(item?._activity_instance_id, item?._context_activity_instance_id),
    }
}

/**
 * Opens a process form through the SDK; reports failures to the user.
 * v11: does not wait for openForm — Kissflow never reports the form closing, which used to block
 * every click after the first one.
 */
async function openProcessForm(client, process, item, label) {
    const fail = (e) => {
        console.error('openForm failed', e)
        showInfo(client, `Unable to open the ${label} form.`)
    }
    try {
        const pending = process.openForm(item)
        if (pending && typeof pending.catch === 'function') pending.catch(fail)
    } catch (e) {
        fail(e)
    }
}

/**
 * New request: the configured page popup when one is set (Employee dashboard pattern),
 * otherwise the process's own form — `createItem` starts a draft, `openForm` shows it.
 */
export async function openNewRequestForm(processDef, label) {
    const client = getClient()
    if (processDef.popupId && client?.app?.page?.openPopup) {
        try {
            client.app.page.openPopup(processDef.popupId, {})
        } catch (e) {
            console.error('openPopup failed', e)
            showInfo(client, `Unable to open the ${label} form.`)
        }
        return
    }
    const process = getProcessHandle(client, processDef.processId)
    if (!process) {
        console.warn('Kissflow SDK not ready')
        showInfo(client, `Unable to open the ${label} form.`)
        return
    }
    let item
    try {
        item = unwrapProcessItem(await process.createItem({ data: {} }))
    } catch (e) {
        console.error('createItem failed', e)
        showInfo(client, `Unable to start a new ${label} request.`)
        return
    }
    if (!item._id || !item._activity_instance_id) {
        console.warn('createItem returned no instance / activity id', item)
        showInfo(client, `Unable to start a new ${label} request.`)
        return
    }
    await openProcessForm(client, process, item, label)
}

/**
 * First of the record's activity instances the user can load. Kissflow's form loads
 * `/process/2/{acc}/{process}/{instance}/{activity}`; a step assigned to someone else fails there
 * (and the form then shows "please contact support"), so each candidate is checked first.
 */
async function findOpenableActivity(client, processId, instanceId, candidates) {
    const accountId = client?.account?._id
    if (!accountId || typeof client?.api !== 'function') return candidates[0] || ''
    for (const act of candidates) {
        try {
            const resp = await client.api(`/process/2/${accountId}/${processId}/${instanceId}/${act}`)
            const failed = !resp || resp.ErrorJson || resp.error || /error/i.test(String(resp.Status || resp.status || resp.type || ''))
            if (!failed) return act
        } catch {
            /* not accessible — try the next one */
        }
    }
    return ''
}

/**
 * v11: every activity instance the user has on a record — from My Items, My Tasks (pending) and
 * Participated — so a record whose current step belongs to someone else can still open the user's own step.
 */
async function findUserActivityIds(client, processId, instanceId) {
    const accountId = client?.account?._id
    if (!accountId || typeof client?.api !== 'function') return []
    const { apiGet } = createApi(client)
    const needle = String(instanceId).trim()
    const ids = []
    const collect = (resp) => {
        for (const row of rowsOf(resp)) {
            if (String(row?._id || '').trim() !== needle) continue
            ids.push(...[row._activity_instance_id, row._context_activity_instance_id].flat().map((v) => cellToId(v)).filter(Boolean))
        }
    }
    try {
        collect(
            await apiGet(
                `/process/2/${accountId}/${processId}/myitems?apply_preference=true&skip_aggregation=true&_application_id=${APP_ID}&page_number=1&page_size=${PAGE_SIZE}`
            )
        )
    } catch {
        /* no own items */
    }
    const lists = [
        ['pending', (act) => `/process/2/${accountId}/${processId}/pending/${act}?page_number=1&page_size=${PAGE_SIZE}&skip_aggregation=true&_application_id=${APP_ID}`],
        [
            'participated',
            (act) =>
                `/process/2/${accountId}/${processId}/participated/activity/${act}?page_number=1&page_size=${PAGE_SIZE}&skip_aggregation=true&_application_id=${APP_ID}`,
        ],
    ]
    for (const [kind, listUrl] of lists) {
        let steps
        try {
            steps = await apiGet(`/process/2/${accountId}/${processId}/${kind}/activity/count?_application_id=${APP_ID}`)
        } catch {
            continue
        }
        for (const step of normalizeStepsList(steps)) {
            const act = cellToId(step?._id)
            if (!act) continue
            try {
                collect(await apiGet(listUrl(act)))
            } catch {
                /* step not readable */
            }
        }
    }
    return [...new Set(ids)]
}

/**
 * Opens an existing record in its process form with workflow context (instance + activity).
 * Resolves to true when the form was opened, false when Kissflow will not open it for this user
 * (e.g. an in-progress step assigned to someone else) — the caller then shows the record itself.
 */
export async function openRecordForm(processDef, record, label) {
    const client = getClient()
    const instanceId = String(record?.instanceId || '').trim()
    if (!instanceId) {
        showInfo(client, 'Unable to open this record: missing instance id.')
        return false
    }
    const candidates = [...new Set([...(record?.activityIds || []), String(record?.activityId || '').trim()].filter(Boolean))]
    if (!candidates.length) {
        const own = await resolveActivityIdFromMyitems(client, processDef.processId, instanceId)
        if (own) candidates.push(own)
    }
    const actId =
        (await findOpenableActivity(client, processDef.processId, instanceId, candidates)) ||
        // v11: fall back to the user's own activity on the record (My Items / My Tasks / Participated).
        (await findOpenableActivity(
            client,
            processDef.processId,
            instanceId,
            (await findUserActivityIds(client, processDef.processId, instanceId)).filter((id) => !candidates.includes(id))
        ))
    if (!actId) return false

    if (!processDef.popupId) {
        const process = getProcessHandle(client, processDef.processId)
        if (!process) {
            console.warn('Kissflow SDK not ready')
            return false
        }
        await openProcessForm(client, process, { _id: instanceId, _activity_instance_id: actId }, label)
        return true
    }

    try {
        // Same parameter shape as the Employee dashboard popup (instance_id + activity_id variants).
        const p = client.app.page.openPopup(processDef.popupId, {
            instance_id: instanceId,
            activity_instance_id: actId,
            activity_id: actId,
            ActivityID: actId,
            InstanceId: instanceId,
            ActivityInstanceId: actId,
            ActivityId: actId,
            activityId: actId,
            InstanceID: instanceId,
            width: 960,
            height: 720,
            popupWidth: '960px',
            popupHeight: '720px',
        })
        if (p && typeof p.catch === 'function') {
            p.catch((err) => {
                console.error('openPopup (record) rejected', err)
                showInfo(client, `Unable to open the ${label} record.`)
            })
        }
    } catch (e) {
        console.error('openPopup (record) failed', e)
        showInfo(client, `Unable to open the ${label} record.`)
    }
    return true
}
