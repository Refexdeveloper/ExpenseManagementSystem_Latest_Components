/** Dropdown filter with search (All Company / All Entity / All Users) in the dashboard hero. */
import { useEffect, useMemo, useRef, useState } from 'react'

export function usePopover() {
    const [open, setOpen] = useState(false)
    const ref = useRef(null)
    useEffect(() => {
        if (!open) return undefined
        const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
        const onKey = (e) => e.key === 'Escape' && setOpen(false)
        document.addEventListener('pointerdown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('pointerdown', onDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [open])
    return { open, setOpen, ref }
}

export default function FilterSelect({ icon, label, allLabel, value, options, onChange, disabled = false, testId }) {
    const { open, setOpen, ref } = usePopover()
    const [query, setQuery] = useState('')
    useEffect(() => {
        if (!open) setQuery('')
    }, [open])

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase()
        return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options
    }, [options, query])
    const current = options.find((o) => o.value === value)

    const pick = (v) => {
        onChange(v)
        setOpen(false)
    }

    return (
        <div ref={ref} className={`ems-filter${open ? ' is-open' : ''}${value !== 'all' ? ' is-set' : ''}`}>
            <button
                type="button"
                className="ems-filter-btn"
                onClick={() => setOpen((v) => !v)}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                data-testid={testId}
            >
                <span className="ems-filter-ic" aria-hidden>
                    <i className={icon} />
                </span>
                <span className="ems-filter-text">
                    <small>{label}</small>
                    <strong title={current?.label || allLabel}>{current?.label || allLabel}</strong>
                </span>
                <i className={`ri-arrow-down-s-line ems-filter-chev${open ? ' rotate-180' : ''}`} aria-hidden />
            </button>
            {open ? (
                <div className="ems-pop" role="listbox" aria-label={label}>
                    {options.length > 7 ? (
                        <div className="ems-pop-search">
                            <i className="ri-search-line" aria-hidden />
                            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${label.toLowerCase()}…`} />
                        </div>
                    ) : null}
                    <div className="ems-pop-list">
                        {!query ? (
                            <button type="button" role="option" aria-selected={value === 'all'} className={value === 'all' ? 'is-active' : ''} onClick={() => pick('all')}>
                                <span>{allLabel}</span>
                                {value === 'all' ? <i className="ri-check-line" aria-hidden /> : null}
                            </button>
                        ) : null}
                        {shown.map((o) => (
                            <button key={o.value} type="button" role="option" aria-selected={value === o.value} className={value === o.value ? 'is-active' : ''} onClick={() => pick(o.value)}>
                                <span title={o.label}>{o.label}</span>
                                {o.count != null ? <em>{o.count}</em> : null}
                                {value === o.value ? <i className="ri-check-line" aria-hidden /> : null}
                            </button>
                        ))}
                        {!shown.length ? <p className="ems-pop-empty">No matches</p> : null}
                    </div>
                </div>
            ) : null}
        </div>
    )
}
