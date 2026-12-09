/**
 * Period filter: Today / This FY / MTD / QTD, weekly / monthly / financial-year lists and a custom range.
 * Indian financial year: 1 April → 31 March. A period is { key, label, from, to } in epoch ms
 * (`to` is the end of its last day); `from` / `to` null means all time.
 */

const DAY = 24 * 3600 * 1000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
const fmt = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
const fmtShort = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}`

export const ALL_TIME = { key: 'all', label: 'All time', from: null, to: null }

/** Start year of the financial year containing `d` (April onwards belongs to that year). */
export const fyStartYear = (d) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1)
export const fyLabel = (startYear) => `FY ${startYear}–${String(startYear + 1).slice(-2)}`

export function quickPeriod(key, now = new Date()) {
    const today = endOfDay(now)
    if (key === 'today') return { key, label: 'Today', from: startOfDay(now).getTime(), to: today.getTime() }
    if (key === 'fy') {
        const y = fyStartYear(now)
        return { key, label: `This FY (${fyLabel(y)})`, from: new Date(y, 3, 1).getTime(), to: today.getTime() }
    }
    if (key === 'mtd') return { key, label: 'Month to date', from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: today.getTime() }
    if (key === 'qtd') {
        // FY quarters start in Apr, Jul, Oct, Jan — the same months as calendar quarters.
        const qStartMonth = now.getMonth() - (now.getMonth() % 3)
        return { key, label: 'Quarter to date', from: new Date(now.getFullYear(), qStartMonth, 1).getTime(), to: today.getTime() }
    }
    return ALL_TIME
}

/** Last `count` weeks, Monday → Sunday, newest first. */
export function weekOptions(count = 8, now = new Date()) {
    const monday = startOfDay(new Date(now.getTime() - ((now.getDay() + 6) % 7) * DAY))
    return Array.from({ length: count }, (_, i) => {
        const from = new Date(monday.getTime() - i * 7 * DAY)
        const to = endOfDay(new Date(from.getTime() + 6 * DAY))
        const label = i === 0 ? 'This week' : i === 1 ? 'Last week' : `${fmtShort(from)} – ${fmtShort(to)}`
        return { key: `week:${from.getTime()}`, label, sub: `${fmt(from)} → ${i === 0 ? 'Today' : fmt(to)}`, current: i === 0, from: from.getTime(), to: (i === 0 ? endOfDay(now) : to).getTime() }
    })
}

/** Last `count` months, newest first. */
export function monthOptions(count = 12, now = new Date()) {
    return Array.from({ length: count }, (_, i) => {
        const from = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const last = new Date(from.getFullYear(), from.getMonth() + 1, 0)
        const to = i === 0 ? endOfDay(now) : endOfDay(last)
        return {
            key: `month:${from.getFullYear()}-${from.getMonth()}`,
            label: `${MONTHS_LONG[from.getMonth()]} ${from.getFullYear()}`,
            sub: `${fmt(from)} → ${i === 0 ? 'Today' : fmt(last)}`,
            current: i === 0,
            from: from.getTime(),
            to: to.getTime(),
        }
    })
}

/** Current financial year and the `count - 1` before it, newest first. */
export function fyOptions(count = 4, now = new Date()) {
    const current = fyStartYear(now)
    return Array.from({ length: count }, (_, i) => {
        const y = current - i
        const from = new Date(y, 3, 1)
        const last = new Date(y + 1, 2, 31)
        return {
            key: `fy:${y}`,
            label: fyLabel(y),
            sub: `${fmt(from)} → ${i === 0 ? 'Today' : fmt(last)}`,
            current: i === 0,
            from: from.getTime(),
            to: (i === 0 ? endOfDay(now) : endOfDay(last)).getTime(),
        }
    })
}

/** Custom range from `yyyy-mm-dd` inputs (either side may be empty). */
export function customPeriod(fromStr, toStr) {
    const parse = (s) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '')
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
    }
    const f = parse(fromStr)
    const t = parse(toStr)
    if (!f && !t) return ALL_TIME
    const label = `${f ? fmt(f) : 'Start'} → ${t ? fmt(t) : 'Today'}`
    return { key: `custom:${fromStr}:${toStr}`, label, from: f ? f.getTime() : null, to: t ? endOfDay(t).getTime() : null, custom: { from: fromStr, to: toStr } }
}

/** Record date inside the period? Records without a date only show for all time. */
export function inPeriod(period, ms) {
    if (!period || (period.from == null && period.to == null)) return true
    if (!Number.isFinite(ms)) return false
    if (period.from != null && ms < period.from) return false
    if (period.to != null && ms > period.to) return false
    return true
}
