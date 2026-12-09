/** KPI card ported from P2P-main (components/feature/AnimatedKpiCard.tsx); styles in styles/dashboard-fx.css. */
import { useEffect, useState } from 'react'
import { allFx, confetti, fxToast, installRipple, pendingFx, rejectFx } from '../../lib/fx.js'

installRipple()

const svg = (className, children, strokeWidth = 2) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {children}
    </svg>
)

/** Variant → `.tfx-kpi.<variant>` colours and icon. */
const ICONS = {
    all: svg(
        'tfx-ico-doc',
        <>
            <path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z" />
            <path d="M14 2.5V8h5.5" />
            <path className="line" d="M8.5 13h7" />
            <path className="line l2" d="M8.5 17h5" />
        </>
    ),
    pending_approval: svg(
        'tfx-ico-clock',
        <>
            <circle cx="12" cy="12" r="9" />
            <line className="hand" x1="12" y1="12" x2="12" y2="6.5" />
            <line className="hand fast" x1="12" y1="12" x2="15.5" y2="12" />
        </>
    ),
    approved: svg(
        'tfx-ico-check',
        <>
            <path d="M12 2.8 14.4 4.6 17.3 4.5 18.2 7.3 20.6 9 19.7 11.8 20.6 14.6 18.2 16.3 17.3 19.1 14.4 19 12 20.8 9.6 19 6.7 19.1 5.8 16.3 3.4 14.6 4.3 11.8 3.4 9 5.8 7.3 6.7 4.5 9.6 4.6Z" />
            <path className="tick" d="m8.3 12 2.5 2.5 5-5.2" />
        </>,
        2.2
    ),
    rejected: svg(
        'tfx-ico-x',
        <>
            <path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z" />
            <path d="M14 2.5V8h5.5" />
            <path d="m9.5 12 5 5M14.5 12l-5 5" />
        </>,
        2.2
    ),
}

const CLICK_FX = {
    all: allFx,
    pending_approval: pendingFx,
    approved: (el) => confetti(el),
    rejected: rejectFx,
}


/** Animates 0 → target once per target change. */
function useCountUp(target, duration = 900) {
    const [n, setN] = useState(0)
    useEffect(() => {
        if (!target) {
            setN(0)
            return undefined
        }
        let raf = 0
        const start = performance.now()
        const tick = (now) => {
            const t = Math.min(1, (now - start) / duration)
            setN(Math.round(target * (1 - Math.pow(1 - t, 3))))
            if (t < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [target, duration])
    return n
}

/**
 * `icon` (Remix class) replaces the variant's drawn icon; `percent` overrides the share-of-total figure
 * (type cards show claimed ÷ submitted); `toastText` null turns the click toast off.
 */
export default function AnimatedKpiCard({ title, value, variant, index, total, subtitle, live = false, selected = false, footText, onClick, icon, percent, toastText }) {
    const safeValue = Number(value) || 0
    const shown = useCountUp(safeValue)
    // Once the entrance has played, drop it so click pulses don't make it replay.
    const [entered, setEntered] = useState(false)
    useEffect(() => {
        const t = window.setTimeout(() => setEntered(true), index * 90 + 850)
        return () => window.clearTimeout(t)
    }, [index])
    const pct =
        percent != null
            ? Math.max(0, Math.min(100, Math.round(percent)))
            : total > 0
              ? Math.min(100, Math.round((safeValue / total) * 100))
              : 0

    const handleClick = (e) => {
        if (!onClick) return
        CLICK_FX[variant]?.(e.currentTarget)
        if (toastText !== null) fxToast(toastText ?? `Showing ${title.toLowerCase()} in Expense MIS`, variant === 'rejected' ? 'error' : 'info')
        // Let the card's animation play before the page scrolls to the table.
        window.setTimeout(onClick, CLICK_FX[variant] && variant !== 'approved' ? 750 : 0)
    }

    // Spotlight that follows the cursor (pointer devices only).
    // Do not translate/tilt the card — that shifts the hitbox and flickers at the bottom edge.
    const handleMove = (e) => {
        if (!window.matchMedia('(hover: hover)').matches) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const el = e.currentTarget
        const r = el.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width
        const y = (e.clientY - r.top) / r.height
        el.style.setProperty('--mx', `${x * 100}%`)
        el.style.setProperty('--my', `${y * 100}%`)
    }
    const handleLeave = (e) => {
        e.currentTarget.style.removeProperty('--mx')
        e.currentTarget.style.removeProperty('--my')
    }

    return (
        <button
            type="button"
            onClick={handleClick}
            onMouseMove={handleMove}
            onMouseLeave={handleLeave}
            aria-pressed={selected}
            title={`View ${title} in Expense MIS`}
            className={`tfx-kpi ${variant}${selected ? ' selected' : ''}${entered ? ' tfx-entered' : ''}`}
            style={{ '--i': index }}
        >
            <span className="tfx-kpi-shine" />
            <span className="tfx-kpi-spot" />
            <div className="tfx-kpi-head">
                <div className="tfx-kpi-icon">{icon ? <i className={`${icon} text-2xl`} aria-hidden /> : ICONS[variant]}</div>
                <div className="tfx-kpi-title">
                    <h3>{title}</h3>
                    <span>
                        {live && <i className="tfx-live-dot" />}
                        {subtitle}
                    </span>
                </div>
                <span className="tfx-kpi-chip" title="Share of total">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M14 7l5 5-5 5" />
                    </svg>
                    {pct}%
                </span>
            </div>
            <div className="tfx-kpi-body">
                <div>
                    <div className="tfx-kpi-num">{shown.toLocaleString('en-IN')}</div>
                    <div className="tfx-kpi-foot">
                        {footText ?? (
                            <>
                                <b>{pct}%</b> of {total} total
                            </>
                        )}
                    </div>
                </div>
                {/* v11: small bar graphs removed from all cards */}
            </div>
            <div className="tfx-kpi-progress">
                <div className="track">
                    <span className="fill" style={{ '--p': `${pct}%` }} />
                </div>
                <em>{pct}%</em>
            </div>
            <span className="sr-only">Click to view {title}</span>
        </button>
    )
}
