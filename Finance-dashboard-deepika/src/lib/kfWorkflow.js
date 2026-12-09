/**
 * Workflow data access — same endpoints as expense-management-og (mis-table My Items / My Tasks),
 * parameterized by process so the Expense and Advance processes share one proven path.
 */
import { kf } from '../sdk/index.js'
import { APP_ID } from '../config/rmcProcesses.js'
import { cellToId, extractWorkflowIds, firstNonEmptyCellId } from './kfValues.js'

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
 * All Items — every submitted instance of the process from the admin item list (needs process admin /
 * finance access). Without admin access it falls back to everything the user can reach:
 * My Items, My Tasks and Participated.
 */
export async function fetchAllItemsRows(api, accountId, processDef) {
    const allRows = []
    const seen = new Set()
    await collectPagedRows(
        api.apiGet,
        (page) => `/process/2/${accountId}/admin/${processDef.processId}/item?page_number=${page}&page_size=${PAGE_SIZE}&_application_id=${APP_ID}`,
        seen,
        allRows
    )
    const extra = allRows.length
        ? []
        : await Promise.all([
              fetchMyItemsRows(api, accountId, processDef),
              fetchPendingTaskRows(api, accountId, processDef),
              fetchParticipatedRows(api, accountId, processDef),
          ])
    for (const row of extra.flat()) {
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

/** `_request_number` per instance id — only the single-item endpoint returns it, so lookups are cached. */
const requestNumberCache = new Map()
const REQUEST_NUMBER_CONCURRENCY = 8

async function fetchRequestNumber({ apiGet }, accountId, processId, instanceId) {
    const cacheKey = `${processId}/${instanceId}`
    if (requestNumberCache.has(cacheKey)) return requestNumberCache.get(cacheKey)
    const id = encodeURIComponent(instanceId)
    let n = null
    for (const url of [`/process/2/${accountId}/admin/${processId}/${id}`, `/process/2/${accountId}/${processId}/${id}`]) {
        try {
            const resp = await apiGet(url)
            const item = resp?._id ? resp : resp?.Data?._id ? resp.Data : resp?.data?._id ? resp.data : resp
            if (item?._request_number != null && item._request_number !== '') {
                n = item._request_number
                break
            }
        } catch {
            /* not accessible — try the next one */
        }
    }
    requestNumberCache.set(cacheKey, n)
    return n
}

/**
 * Fills `_request_number` on rows whose display id field (`processDef.requestNumberFallbackField`) has no
 * sequence yet — list endpoints leave the request number out, so it is read from each item.
 */
async function fillMissingRequestNumbers(api, accountId, processDef, rows) {
    const field = processDef.requestNumberFallbackField
    if (!field) return rows
    const missing = rows.filter((r) => cellToId(r?._id) && (r?._request_number == null || r._request_number === '') && !/\d$/.test(String(r?.[field] ?? '').trim()))
    for (let i = 0; i < missing.length; i += REQUEST_NUMBER_CONCURRENCY) {
        await Promise.all(
            missing.slice(i, i + REQUEST_NUMBER_CONCURRENCY).map(async (row) => {
                const n = await fetchRequestNumber(api, accountId, processDef.processId, cellToId(row._id))
                if (n != null) row._request_number = n
            })
        )
    }
    return rows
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
    return fillMissingRequestNumbers(api, accountId, processDef, rows)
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
    // Every My Items status: the user's own step on a record already with an approver is listed under InProgress etc.
    for (const segment of ['', ...MYITEMS_API_STATUSES.map((st) => `/${st}`)]) {
        for (let page = 1; page <= MAX_PAGES; page++) {
            const url = `/process/2/${accountId}/${processId}/myitems${segment}?apply_preference=true&skip_aggregation=true&_application_id=${APP_ID}&page_number=${page}&page_size=${PAGE_SIZE}`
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
 * Opens a process form through the SDK; reports failures to the user. Not awaited: Kissflow's `openForm`
 * promise does not settle while (or after) the form is open, which would block every later record click.
 */
function openProcessForm(client, process, item, label) {
    const fail = (e) => {
        console.error('openForm failed', e)
        showInfo(client, `Unable to open the ${label} form.`)
    }
    try {
        const p = process.openForm(item)
        if (p && typeof p.catch === 'function') p.catch(fail)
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
    openProcessForm(client, process, item, label)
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
 * Every step's activity instance id from the record's workflow progress — in-progress steps first,
 * then completed ones latest first (nested parallel branches included).
 */
async function resolveActivityIdsFromProgress(client, processId, instanceId) {
    const accountId = client?.account?._id
    if (!accountId || typeof client?.api !== 'function') return []
    let resp
    try {
        resp = await client.api(`/process/2/${accountId}/${processId}/${encodeURIComponent(instanceId)}/progress?_application_id=${APP_ID}`)
    } catch {
        return []
    }
    const steps = []
    const walk = (node) => {
        if (Array.isArray(node)) node.forEach(walk)
        else if (node && typeof node === 'object') {
            const id = cellToId(node._activity_instance_id)
            if (id && node !== resp) steps.push({ id, done: /completed/i.test(String(node._status || '')) })
            Object.values(node).forEach(walk)
        }
    }
    walk(resp)
    const open = steps.filter((st) => !st.done).map((st) => st.id)
    const done = steps.filter((st) => st.done).map((st) => st.id).reverse()
    return [...new Set([...open, ...done])]
}

/**
 * Activity instance ids read from the record itself (admin item first, then the user's own view) —
 * All Items rows come from the admin item list, which does not always carry them.
 */
async function resolveActivityIdsFromItem(client, processId, instanceId) {
    const accountId = client?.account?._id
    if (!accountId || typeof client?.api !== 'function') return []
    const id = encodeURIComponent(instanceId)
    for (const url of [`/process/2/${accountId}/admin/${processId}/${id}`, `/process/2/${accountId}/${processId}/${id}`]) {
        try {
            const resp = await client.api(url)
            const item = resp?._id ? resp : resp?.Data?._id ? resp.Data : resp?.data?._id ? resp.data : resp
            const { activityIds } = extractWorkflowIds(item)
            if (activityIds.length) return activityIds
        } catch {
            /* not accessible — try the next one */
        }
    }
    return []
}

/**
 * Opens an existing record in the same Kissflow process form as the "+" Expense Request / Expense Advance
 * (`openForm`), with workflow context (instance + activity). Kissflow only loads a step that is in the
 * user's queue (or one they acted on); resolves to false when no such step exists — opening any other
 * step shows a blank form, so the caller tells the user they have no access instead.
 */
export async function openRecordForm(processDef, record, label) {
    const client = getClient()
    const instanceId = String(record?.instanceId || '').trim()
    if (!instanceId) {
        showInfo(client, 'Unable to open this record: missing instance id.')
        return false
    }
    const candidates = [...new Set([...(record?.activityIds || []), String(record?.activityId || '').trim()].filter(Boolean))]
    if (!candidates.length) candidates.push(...(await resolveActivityIdsFromItem(client, processDef.processId, instanceId)))
    let actId = await findOpenableActivity(client, processDef.processId, instanceId, candidates)
    if (!actId) {
        // The user's own step (My Items) still opens a record that has moved on to an approver.
        const own = await resolveActivityIdFromMyitems(client, processDef.processId, instanceId)
        if (own && !candidates.includes(own)) {
            candidates.push(own)
            actId = await findOpenableActivity(client, processDef.processId, instanceId, [own])
        }
    }
    if (!actId) {
        // Every other step of the record (e.g. the finance step a Finance Approver acted on or holds).
        const steps = (await resolveActivityIdsFromProgress(client, processDef.processId, instanceId)).filter((a) => !candidates.includes(a))
        if (steps.length) actId = await findOpenableActivity(client, processDef.processId, instanceId, steps)
    }
    if (!actId) return false

    if (!processDef.popupId) {
        const process = getProcessHandle(client, processDef.processId)
        if (!process) {
            console.warn('Kissflow SDK not ready')
            return false
        }
        openProcessForm(client, process, { _id: instanceId, _activity_instance_id: actId }, label)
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
