/**
 * v12 — "Fields (n/m)" dropdown under the Expense Claim / Expense Advance tabs.
 * Tick a field to show its MIS column, untick to hide it. At least one field stays visible.
 * The menu renders into <body> so the MIS panel's overflow / transform can't clip it.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export default function FieldsMenu({ columns, hidden, onToggle, onShowAll }) {
    const [pos, setPos] = useState(null)
    const buttonRef = useRef(null)
    const menuRef = useRef(null)

    useEffect(() => {
        if (!pos) return
        const onDown = (e) => {
            if (buttonRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
            setPos(null)
        }
        const close = () => setPos(null)
        document.addEventListener('mousedown', onDown)
        window.addEventListener('resize', close)
        window.addEventListener('scroll', close, true)
        return () => {
            document.removeEventListener('mousedown', onDown)
            window.removeEventListener('resize', close)
            window.removeEventListener('scroll', close, true)
        }
    }, [pos])

    const shown = columns.length - columns.filter((c) => hidden.has(c.key)).length
    const toggleMenu = () => {
        if (pos) {
            setPos(null)
            return
        }
        const r = buttonRef.current.getBoundingClientRect()
        setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) })
    }

    return (
        <>
            <button ref={buttonRef} type="button" className="tfx-btn secondary sm" aria-haspopup="true" aria-expanded={Boolean(pos)} onClick={toggleMenu}>
                <i className="ri-layout-column-line" aria-hidden />
                Fields ({shown}/{columns.length})
                <i className="ri-arrow-down-s-line" aria-hidden />
            </button>
            {pos
                ? createPortal(
                      <div
                          ref={menuRef}
                          role="menu"
                          aria-label="Show or hide fields"
                          style={{
                              position: 'fixed',
                              top: pos.top,
                              right: pos.right,
                              zIndex: 2147483000,
                              width: 260,
                              maxHeight: 'min(420px, 70vh)',
                              display: 'flex',
                              flexDirection: 'column',
                              background: '#fff',
                              border: '1px solid #e2e8f0',
                              borderRadius: 14,
                              boxShadow: '0 18px 40px rgba(15,23,42,.18)',
                              fontFamily: 'Inter, system-ui, sans-serif',
                          }}
                      >
                          <div
                              style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  padding: '10px 14px',
                                  borderBottom: '1px solid #f1f5f9',
                              }}
                          >
                              <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '.08em' }}>Fields</span>
                              <button
                                  type="button"
                                  onClick={onShowAll}
                                  style={{ border: 0, background: 'transparent', color: '#0f6b7a', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                              >
                                  Show all
                              </button>
                          </div>
                          <div style={{ overflowY: 'auto', padding: '6px 6px 8px' }}>
                              {columns.map((c) => {
                                  const visible = !hidden.has(c.key)
                                  const locked = visible && shown <= 1
                                  return (
                                      <label
                                          key={c.key}
                                          style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 10,
                                              padding: '7px 8px',
                                              borderRadius: 8,
                                              fontSize: 13,
                                              color: '#1f2937',
                                              cursor: locked ? 'not-allowed' : 'pointer',
                                              opacity: locked ? 0.6 : 1,
                                          }}
                                      >
                                          <input
                                              type="checkbox"
                                              checked={visible}
                                              disabled={locked}
                                              onChange={() => onToggle(c.key)}
                                              style={{ width: 16, height: 16, accentColor: '#0f6b7a', cursor: 'inherit' }}
                                          />
                                          <span>{typeof c.label === 'string' && c.label.trim() ? c.label : c.key}</span>
                                      </label>
                                  )
                              })}
                          </div>
                      </div>,
                      document.body
                  )
                : null}
        </>
    )
}

const STORAGE_KEY = 'ems_mis_hidden_cols'

/** Hidden-column choice per MIS tab, remembered in this browser. */
export function useHiddenColumns(tabKey, columns) {
    const [byTab, setByTab] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
        } catch {
            return {}
        }
    })
    const save = (next) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        } catch {
            /* private window / storage blocked — keep it for this session only */
        }
        return next
    }
    const hidden = new Set(Array.isArray(byTab[tabKey]) ? byTab[tabKey] : [])
    const visibleColumns = columns.filter((c) => !hidden.has(c.key))
    const toggle = (key) =>
        setByTab((prev) => {
            const set = new Set(Array.isArray(prev[tabKey]) ? prev[tabKey] : [])
            if (set.has(key)) set.delete(key)
            else if (columns.filter((c) => !set.has(c.key)).length > 1) set.add(key)
            return save({ ...prev, [tabKey]: [...set] })
        })
    const showAll = () => setByTab((prev) => save({ ...prev, [tabKey]: [] }))
    return { hidden, visibleColumns, toggle, showAll }
}
