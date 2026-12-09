/**
 * Org Employee Master (Kissflow dataset) → company / legal entity per employee.
 * Feeds the All Company / All Entity filters and fills company / entity on records
 * whose own reference does not carry them (advances: org_EMDB holds only code + email).
 */
import { APP_ID, EMPLOYEE_MASTER } from '../config/rmcProcesses.js'
import { firstNonEmpty, toText } from './kfValues.js'

const PAGE_SIZE = 500
const MAX_PAGES = 20

const norm = (v) => toText(v).trim().toLowerCase()
const byLabel = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })

export const EMPTY_MASTER = { byCode: new Map(), byEmail: new Map(), companies: [], entities: [], entitiesByCompany: new Map(), loaded: false }

/** Loads every employee (paged); resolves to EMPTY_MASTER when the dataset is not readable for this user. */
export async function loadEmployeeMaster({ apiGet }, accountId) {
    const { datasetId, codeField, emailField, companyField, entityField } = EMPLOYEE_MASTER
    const byCode = new Map()
    const byEmail = new Map()
    const entitiesByCompany = new Map()
    const companies = new Set()
    const entities = new Set()
    for (let page = 1; page <= MAX_PAGES; page++) {
        let resp
        try {
            resp = await apiGet(`/dataset/2/${accountId}/${datasetId}/list?page_number=${page}&page_size=${PAGE_SIZE}&_application_id=${APP_ID}`)
        } catch {
            break
        }
        const rows = Array.isArray(resp?.Data) ? resp.Data : Array.isArray(resp?.data) ? resp.data : []
        for (const r of rows) {
            // v11: dataset "Company Name" first, REFEX_COMPANY_NAME_1 while that column is empty.
            const company = firstNonEmpty(r?.Company_Name, r?.[companyField])
            const entity = toText(r?.[entityField]).trim()
            const emp = { company, entity }
            const code = norm(r?.[codeField])
            const email = norm(r?.[emailField])
            if (code) byCode.set(code, emp)
            if (email) byEmail.set(email, emp)
            if (company) companies.add(company)
            if (entity) entities.add(entity)
            if (company && entity) {
                if (!entitiesByCompany.has(company)) entitiesByCompany.set(company, new Set())
                entitiesByCompany.get(company).add(entity)
            }
        }
        if (rows.length < PAGE_SIZE) break
    }
    return {
        byCode,
        byEmail,
        companies: [...companies].sort(byLabel),
        entities: [...entities].sort(byLabel),
        entitiesByCompany: new Map([...entitiesByCompany].map(([c, set]) => [c, [...set].sort(byLabel)])),
        loaded: byCode.size > 0 || byEmail.size > 0,
    }
}

/**
 * Record + master → record with `filterCompany` / `filterEntity` (master first, record fields as fallback),
 * and company / entity filled in for the MIS when the record had none.
 */
export function withEmployeeMaster(row, master) {
    const emp = master.byCode.get(norm(row.employeeCode)) || master.byEmail.get(norm(row.employeeEmail)) || null
    const filterCompany = firstNonEmpty(emp?.company, row.companyName) || ''
    const filterEntity = firstNonEmpty(emp?.entity, row.entityName) || ''
    return {
        ...row,
        filterCompany,
        filterEntity,
        // v11: dataset values take priority over the record's own fields.
        companyName: filterCompany,
        entityName: filterEntity,
    }
}
