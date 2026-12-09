/**
 * Read-only record details — shown when Kissflow will not open the record's form for this user
 * (an in-progress step assigned to someone else). Lists the same fields as the Expense MIS tab.
 */
import { useEffect } from 'react'
import StatusBadge from './StatusBadge.jsx'

export default function RecordDetailsModal({ row, columns, accent = '#0f6b7a', onClose }) {
    // v11: bring the details popup into view when it opens.
    useEffect(() => {
        document.getElementById('fin-detail-title')?.closest('.fin-detail')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    }, [row])

    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose()
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [onClose])

    const kind = row.process === 'advance' ? 'Expense Advance' : 'Expense Claim'
    const ctx = { accent }
    return (
        <div className="rmc-confirm-backdrop" role="presentation" onClick={onClose}>
            <div className="fin-detail" role="dialog" aria-modal="true" aria-labelledby="fin-detail-title" onClick={(e) => e.stopPropagation()}>
                <div className="fin-detail-head">
                    <div className="min-w-0">
                        <p className="fin-detail-kind">{kind}</p>
                        <h4 id="fin-detail-title">{row.id}</h4>
                    </div>
                    <StatusBadge status={row.status} size="sm" />
                    <button type="button" className="fin-detail-close" onClick={onClose} aria-label="Close">
                        <i className="ri-close-line" aria-hidden />
                    </button>
                </div>
                <p className="fin-detail-note">
                    <i className="ri-information-line" aria-hidden />
                    {row.currentStep
                        ? `This record is with ${row.currentStep} right now. Kissflow opens the full form only for the person it is assigned to, so its details are shown here.`
                        : 'Kissflow will not open the full form for your account, so the record details are shown here.'}
                </p>
                <dl className="fin-detail-fields">
                    {columns
                        .filter((c) => c.key !== 'id')
                        .map((c) => (
                            <div key={c.key}>
                                <dt>{c.label}</dt>
                                <dd>{c.render(row, ctx)}</dd>
                            </div>
                        ))}
                </dl>
            </div>
        </div>
    )
}
