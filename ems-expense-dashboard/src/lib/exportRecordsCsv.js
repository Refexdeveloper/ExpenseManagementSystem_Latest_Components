/** Table export — same CSV + BOM download path as Reference_project. */

function csvEscape(value) {
    const s = value == null || value === '—' ? '' : String(value)
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
    return s
}

function sanitizeFilename(name) {
    return (
        String(name || 'records')
            .replace(/[<>:"/\\|?*]+/g, '-')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 80) || 'records'
    )
}

function todayStamp() {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
}

function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function formatSlaExport(deadlineAtMs, deadlineLabel) {
    const when = deadlineLabel && deadlineLabel !== '—' ? String(deadlineLabel) : ''
    if (deadlineAtMs == null || !Number.isFinite(deadlineAtMs)) return when
    const now = Date.now()
    const breached = now > deadlineAtMs
    const totalSec = Math.floor(Math.abs(deadlineAtMs - now) / 1000)
    const days = Math.floor(totalSec / 86400)
    const hours = Math.floor((totalSec % 86400) / 3600)
    const minutes = Math.floor((totalSec % 3600) / 60)
    const seconds = totalSec % 60
    let dur = `${seconds} sec`
    if (days > 0) dur = `${days}d ${hours}h`
    else if (hours > 0) dur = `${hours}h ${minutes}m`
    else if (minutes > 0) dur = `${minutes}m ${seconds}s`
    const status = breached ? `Breached (+${dur})` : `${dur} left`
    return when ? `${when} · ${status}` : status
}

export function downloadRecordsCsv({ filenameBase, headers, rows }) {
    const cols = Array.isArray(headers) ? headers : []
    const lines = [cols.map(csvEscape).join(',')]
    for (const row of Array.isArray(rows) ? rows : []) {
        lines.push(cols.map((h) => csvEscape(row?.[h] ?? '')).join(','))
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' })
    downloadBlob(`${sanitizeFilename(filenameBase)}-${todayStamp()}.csv`, blob)
}

/**
 * One CSV for several MIS tabs (e.g. Expense Claim + Expense Advance).
 * `sets` = [{ label, columns, rows }]. Columns are merged by `key` in tab order; a key whose label differs between
 * tabs gets a joined header ("Expense ID / Advance ID"). A leading "Record Type" column names the tab of each row.
 */
export function buildCombinedColumnsCsv(filenameBase, sets) {
    const list = (Array.isArray(sets) ? sets : []).filter(Boolean)
    const merged = []
    for (const set of list) {
        let insertAt = 0
        for (const col of (set.columns || []).filter((c) => typeof c.csv === 'function')) {
            const at = merged.findIndex((m) => m.key === col.key)
            if (at >= 0) {
                if (!merged[at].labels.includes(col.label)) merged[at].labels.push(col.label)
                insertAt = at + 1
            } else {
                merged.splice(insertAt, 0, { key: col.key, labels: [col.label] })
                insertAt += 1
            }
        }
    }
    const headers = ['Record Type', ...merged.map((m) => m.labels.join(' / '))]
    const rows = []
    for (const set of list) {
        const byKey = new Map((set.columns || []).filter((c) => typeof c.csv === 'function').map((c) => [c.key, c]))
        for (const row of set.rows || []) {
            const out = { 'Record Type': set.label }
            merged.forEach((m, i) => {
                const col = byKey.get(m.key)
                out[headers[i + 1]] = col ? col.csv(row) : ''
            })
            rows.push(out)
        }
    }
    return { filenameBase, headers, rows }
}

/** CSV payload from MIS column definitions: every column with a `csv(row)` becomes one CSV column. */
export function buildColumnsCsv(filenameBase, columns, entries) {
    const cols = (Array.isArray(columns) ? columns : []).filter((c) => typeof c.csv === 'function')
    const list = Array.isArray(entries) ? entries : []
    return {
        filenameBase,
        headers: cols.map((c) => c.label),
        rows: list.map((row) => Object.fromEntries(cols.map((c) => [c.label, c.csv(row)]))),
    }
}
