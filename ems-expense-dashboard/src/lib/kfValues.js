/** Value helpers shared by both process mappers — same parsing rules as expense-management-og. */

/** Deadlines (UTC / Z from API) shown in IST so wall-clock time matches the business. */
const DATETIME_DISPLAY_TZ = 'Asia/Kolkata'

export function toNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0
    if (typeof value === 'string') {
        // Handle currency strings like "133 INR", "1,234.50 USD", etc.
        const cleaned = value.replace(/,/g, '').trim()
        const match = cleaned.match(/-?\d+(\.\d+)?/)
        if (!match) return 0
        const n = Number(match[0])
        return Number.isFinite(n) ? n : 0
    }
    if (value && typeof value === 'object') {
        return toNumber(value.Value ?? value.value ?? value.Amount ?? value.amount)
    }
    return 0
}

/** First value in `keys` (read from `row`) that parses to a positive number. */
export function firstPositiveNumber(row, keys) {
    for (const key of keys) {
        const n = toNumber(row?.[key])
        if (n > 0) return n
    }
    return 0
}

export function toText(val) {
    if (val === null || val === undefined) return ''
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val)
    if (Array.isArray(val)) return val.map((v) => toText(v)).filter(Boolean).join(', ')
    if (typeof val === 'object') return Object.values(val).map((v) => toText(v)).filter(Boolean).join(' ')
    return ''
}

export function firstNonEmpty(...values) {
    for (const value of values) {
        const text = toText(value).trim()
        if (text) return text
    }
    return ''
}

/** Kissflow user cells are `{ _id, Name, Kind }` — prefer the display name. */
export function userName(val) {
    if (!val) return ''
    if (typeof val === 'object' && !Array.isArray(val)) return firstNonEmpty(val.Name, val.Email, val._id)
    return toText(val).trim()
}

/**
 * Attribute of a Kissflow Reference cell (e.g. Employee_Record → Org Employee Master):
 * first non-empty of `keys`, also accepting the attribute id without its `_1` suffix.
 */
export function refAttr(ref, keys) {
    const cell = Array.isArray(ref) ? ref[0] : ref
    if (!cell || typeof cell !== 'object') return ''
    for (const key of keys) {
        const value = firstNonEmpty(cell[key], cell[key.replace(/_\d+$/, '')])
        if (value) return value
    }
    return ''
}

export function toBool(val) {
    if (typeof val === 'boolean') return val
    const s = String(val ?? '').trim().toLowerCase()
    return s === 'true' || s === 'yes' || s === '1'
}

/** Report cells are usually strings; Kissflow may return objects for some field types — normalize to one id string. */
export function cellToId(val) {
    if (val === null || val === undefined) return ''
    if (typeof val === 'string' || typeof val === 'number') return String(val).trim()
    if (Array.isArray(val)) {
        for (const item of val) {
            const id = cellToId(item)
            if (id) return id
        }
        return ''
    }
    if (typeof val === 'object') {
        const nested = firstNonEmpty(val._id, val.Id, val.id, val.Value, val.value, val.Name)
        if (nested) return String(nested).trim()
        const joined = toText(val).trim()
        return joined && !/\s{2,}/.test(joined) ? joined : ''
    }
    return ''
}

export function firstNonEmptyCellId(...values) {
    for (const value of values) {
        const id = cellToId(value)
        if (id) return id
    }
    return ''
}

/** Workflow APIs (myitems / pending) expose _id + _activity_instance_id — same as mis-table row click. */
export function extractWorkflowIds(row) {
    const instanceId = firstNonEmptyCellId(row?._id, row?.Instance_ID, row?.This_Process_Instance_ID)

    let activityId = firstNonEmptyCellId(
        row?._activity_instance_id,
        row?._context_activity_instance_id,
        row?.Activity_Instance_ID,
        row?.activity_id,
        row?.ActivityId,
        row?.activityInstanceId,
        row?.activity_instance_id
    )

    if (!activityId) {
        const rowObj = row && typeof row === 'object' ? row : {}
        activityId =
            Object.keys(rowObj)
                .filter((k) => /activity.*instance|instance.*activity/i.test(String(k)))
                .map((k) => cellToId(rowObj?.[k]))
                .find(Boolean) || ''
    }

    /** Every activity instance on the record (parallel steps carry several) — tried in turn when opening it. */
    const activityIds = [
        ...new Set(
            [row?._activity_instance_id, row?._context_activity_instance_id, activityId]
                .flatMap((v) => (Array.isArray(v) ? v : [v]))
                .map(cellToId)
                .filter(Boolean)
        ),
    ]

    return { instanceId, activityId, activityIds }
}

export function normalizeStatus(statusRaw) {
    const s = String(statusRaw || '').toLowerCase().replace(/\s+/g, '')
    if (s.includes('reject')) return 'rejected'
    if (s.includes('approve') || s.includes('complete') || s.includes('paid') || s.includes('booked')) return 'approved'
    return 'pending'
}

/** _current_step — plain string or rare object shape from report. */
export function extractCurrentStepText(row) {
    const raw = row?._current_step ?? row?.Current_step ?? row?.current_step
    if (raw === null || raw === undefined) {
        // Admin item list has no step name — use who it is assigned to (e.g. "L1 Manager").
        const assigned = Array.isArray(row?._current_assigned_to) ? row._current_assigned_to : []
        return assigned
            .map((a) => String(a?.Name ?? a?.name ?? '').trim())
            .filter(Boolean)
            .join(', ')
    }
    if (typeof raw === 'string' || typeof raw === 'number') return String(raw).trim()
    if (typeof raw === 'object') {
        const named = raw.Name ?? raw.name ?? raw.Value ?? raw.value ?? raw.Label ?? raw.label
        if (named != null && typeof named !== 'object') return String(named).trim()
    }
    return toText(raw).trim()
}

export function toDateText(value) {
    const raw = extractDateTimeRaw(value)
    if (!raw) return ''
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return String(raw)
    return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

/** Raw value from report DateTime cells (string, epoch, or Kissflow { Value, DisplayValue }). */
export function extractDateTimeRaw(value) {
    if (value === null || value === undefined || value === '') return null
    if (typeof value === 'string' || typeof value === 'number') return value
    if (typeof value === 'object') {
        const nested =
            value.Value ??
            value.value ??
            value.DisplayValue ??
            value.displayValue ??
            value.Name ??
            value.name ??
            value._isostring ??
            value._display_value
        if (nested != null && typeof nested !== 'object') return nested
        if (typeof value._year === 'number') {
            const y = value._year
            const mo = value._month ?? 1
            const day = value._date ?? 1
            const h = value._hour ?? 0
            const mi = value._minute ?? 0
            const s = value._second ?? 0
            return new Date(y, mo - 1, day, h, mi, s).toISOString()
        }
    }
    return null
}

let _deadlineDateTimeFormatter
function getDeadlineDisplayFormatter() {
    if (!_deadlineDateTimeFormatter) {
        _deadlineDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
            timeZone: DATETIME_DISPLAY_TZ,
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
        })
    }
    return _deadlineDateTimeFormatter
}

/** Deadline cell: India wall time (no IST label); 12-hour with uppercase AM/PM. */
export function formatDeadlineCell(value) {
    const raw = extractDateTimeRaw(value)
    if (raw == null) return ''
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) {
        if (typeof raw === 'string' && raw.trim()) return raw.trim()
        return toText(value).trim()
    }
    let s = getDeadlineDisplayFormatter().format(d)
    s = s.replace(/\b([ap]m)\b/gi, (_, ap) => ap.toUpperCase())
    s = s.replace(/\s+(?:IST|GMT[+-][\d:]+|UTC)\b/gi, '').trim()
    return s
}

/** Epoch ms for countdown / sorting, from report date or DateTime raw cell. */
export function dateRawToMs(raw) {
    if (raw === null || raw === undefined || raw === '') return null
    const extracted = extractDateTimeRaw(raw)
    const candidate = extracted !== null && extracted !== undefined ? extracted : raw
    if (candidate === null || candidate === undefined || candidate === '') return null
    const d = new Date(typeof candidate === 'object' ? toText(candidate) : candidate)
    return Number.isNaN(d.getTime()) ? null : d.getTime()
}

/** Select / multiselect cells → list of option labels. */
export function extractTypeList(rawTypeValue) {
    if (rawTypeValue === null || rawTypeValue === undefined || rawTypeValue === '') return []
    if (Array.isArray(rawTypeValue)) {
        return rawTypeValue.flatMap((v) => extractTypeList(v)).filter(Boolean)
    }
    if (typeof rawTypeValue === 'object') {
        const named =
            rawTypeValue.Name ||
            rawTypeValue.name ||
            rawTypeValue.Label ||
            rawTypeValue.label ||
            rawTypeValue.Value ||
            rawTypeValue.value ||
            rawTypeValue.Text ||
            rawTypeValue.text
        if (named) return extractTypeList(named)
        if (Array.isArray(rawTypeValue.Values) || Array.isArray(rawTypeValue.values)) {
            return extractTypeList(rawTypeValue.Values || rawTypeValue.values)
        }
        return extractTypeList(toText(rawTypeValue))
    }
    const text = String(rawTypeValue).trim()
    if (!text) return []
    if ((text.startsWith('[') && text.endsWith(']')) || (text.startsWith('{') && text.endsWith('}'))) {
        try {
            return extractTypeList(JSON.parse(text))
        } catch {
            /* fall through and split as text */
        }
    }
    return text
        .split(/[,;|\n]+/)
        .map((x) => x.replace(/^["'\s]+|["'\s]+$/g, '').trim())
        .filter(Boolean)
}

export function titleCase(text) {
    return String(text || '')
        .trim()
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function formatINR(amount) {
    return `₹${Math.round(toNumber(amount)).toLocaleString('en-IN')}`
}

/** SLA ordering used by the list: live deadlines soonest first, breached after, then latest activity. */
export function compareByDeadlineThenLatest(a, b) {
    const now = Date.now()
    const rawA = a?.deadlineAtMs > 0 ? a.deadlineAtMs : 0
    const rawB = b?.deadlineAtMs > 0 ? b.deadlineAtMs : 0
    const breachedA = rawA > 0 && rawA < now
    const breachedB = rawB > 0 && rawB < now
    if (breachedA !== breachedB) return breachedA ? 1 : -1
    if (breachedA && breachedB) return (b?.listSortMs || 0) - (a?.listSortMs || 0)
    const na = rawA > 0 ? rawA : Number.POSITIVE_INFINITY
    const nb = rawB > 0 ? rawB : Number.POSITIVE_INFINITY
    if (na !== nb) return na - nb
    return (b?.listSortMs || 0) - (a?.listSortMs || 0)
}
