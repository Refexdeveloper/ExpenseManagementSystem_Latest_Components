/**
 * Period filter (as in the Expense Management dashboard): quick periods (Today / This FY / MTD / QTD),
 * then Weekly / Monthly / Year (financial years) / Custom lists.
 */
import { useEffect, useState } from 'react'
import { usePopover } from './FilterSelect.jsx'
import { ALL_TIME, customPeriod, fyOptions, monthOptions, quickPeriod, weekOptions } from '../../lib/periods.js'

const QUICK = [
    { key: 'today', label: 'Today' },
    { key: 'fy', label: 'This FY' },
    { key: 'mtd', label: 'MTD' },
    { key: 'qtd', label: 'QTD' },
]
const KINDS = [
    { key: 'weekly', label: 'Weekly', hint: 'Monday → Sunday weeks' },
    { key: 'monthly', label: 'Monthly', hint: 'Calendar months' },
    { key: 'year', label: 'Year', hint: 'Indian financial year · 1 April → 31 March next year' },
    { key: 'custom', label: 'Custom', hint: 'Pick any from / to dates' },
]

const kindOf = (period) => {
    const k = period?.key || ''
    if (k.startsWith('week:')) return 'weekly'
    if (k.startsWith('month:')) return 'monthly'
    if (k.startsWith('custom:')) return 'custom'
    return 'year'
}

export default function PeriodPicker({ value = ALL_TIME, onChange }) {
    const { open, setOpen, ref } = usePopover()
    const [kind, setKind] = useState(kindOf(value))
    const [from, setFrom] = useState(value?.custom?.from || '')
    const [to, setTo] = useState(value?.custom?.to || '')
    useEffect(() => {
        if (open) setKind(kindOf(value))
    }, [open, value])

    const pick = (period) => {
        onChange(period)
        setOpen(false)
    }
    const list = kind === 'weekly' ? weekOptions() : kind === 'monthly' ? monthOptions() : kind === 'year' ? fyOptions() : []
    const hint = KINDS.find((k) => k.key === kind)?.hint

    return (
        <div ref={ref} className={`ems-filter ems-period${open ? ' is-open' : ''}${value?.key !== 'all' ? ' is-set' : ''}`}>
            <button type="button" className="ems-filter-btn" onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} data-testid="ems-period">
                <span className="ems-filter-ic" aria-hidden>
                    <i className="ri-calendar-2-line" />
                </span>
                <span className="ems-filter-text">
                    <small>Period</small>
                    <strong title={value?.label}>{value?.label || 'All time'}</strong>
                </span>
                <i className={`ri-arrow-down-s-line ems-filter-chev${open ? ' rotate-180' : ''}`} aria-hidden />
            </button>
            {open ? (
                <div className="ems-pop ems-period-pop" role="dialog" aria-label="Choose period">
                    <div className="ems-period-head">
                        <span>Choose period type</span>
                        {value?.key !== 'all' ? (
                            <button type="button" onClick={() => pick(ALL_TIME)}>
                                All time
                            </button>
                        ) : null}
                    </div>
                    <div className="ems-period-quick">
                        {QUICK.map((q) => (
                            <button key={q.key} type="button" className={value?.key === q.key ? 'is-active' : ''} onClick={() => pick(quickPeriod(q.key))}>
                                {q.label}
                            </button>
                        ))}
                    </div>
                    <div className="ems-period-kinds" role="tablist">
                        {KINDS.map((k) => (
                            <button key={k.key} type="button" role="tab" aria-selected={kind === k.key} className={kind === k.key ? 'is-active' : ''} onClick={() => setKind(k.key)}>
                                {k.label}
                            </button>
                        ))}
                    </div>
                    <p className="ems-period-hint">{hint}</p>
                    {kind === 'custom' ? (
                        <div className="ems-period-custom">
                            <label>
                                From
                                <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                            </label>
                            <label>
                                To
                                <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
                            </label>
                            <button type="button" className="ems-period-apply" disabled={!from && !to} onClick={() => pick(customPeriod(from, to))}>
                                Apply
                            </button>
                        </div>
                    ) : (
                        <div className="ems-period-list">
                            {list.map((o) => (
                                <button key={o.key} type="button" className={value?.key === o.key ? 'is-active' : ''} onClick={() => pick(o)}>
                                    <span className="ems-period-row">
                                        <strong>{o.label}</strong>
                                        {value?.key === o.key ? <i className="ri-check-line" aria-hidden /> : null}
                                    </span>
                                    <small>{o.sub}</small>
                                    {o.current && kind === 'year' ? <em>Current financial year</em> : null}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            ) : null}
        </div>
    )
}
