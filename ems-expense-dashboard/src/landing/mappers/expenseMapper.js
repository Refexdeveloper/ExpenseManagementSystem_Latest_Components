/** EMS Expense Management row → dashboard record. Field ids from Travel_Expense_A00. */
import {
    dateRawToMs,
    extractCurrentStepText,
    extractTypeList,
    extractWorkflowIds,
    firstNonEmpty,
    firstPositiveNumber,
    formatDeadlineCell,
    normalizeStatus,
    toBool,
    toDateText,
    toNumber,
    refAttr,
    toText,
    userName,
} from '../../lib/kfValues.js'
import { EXPENSE_TYPES, resolveTypeKey, typeLabelFor } from '../typeStyles.js'

/**
 * Claim total, first positive wins. Site expenses leave `Final_Total_Amount` / `Total_Amount`
 * at 0 and carry the value in the site / single-bill claim fields, so those follow.
 * Raised (requested) amounts come last.
 */
const TOTAL_AMOUNT_FIELDS = [
    'Final_Total_Amount',
    'Total_Claimable_Amount',
    'Total_Claimable_Amount_1',
    'Total_Amount',
    'Total_Amount_1',
    'Total_Reimbursable_Amount_single',
    'Total_bulk_reimbursable_amount',
    'Total_Site_Bulk_Claimed_Amount',
    'Total_Site_Expense_Bill_Amount_claimed',
    'Claim_Amount_7',
    'Total_Raised_Amount',
    'Untitled_Field_2',
    'Total_bulk_expense_amount',
    'Total_Site_Expense_Bulk_Bill_Amount_Raised',
    'Total_Site_Expense_Bill_Amount_raised',
]

/** Finance MIS — amount the employee raised (submitted), first positive wins. */
const RAISED_AMOUNT_FIELDS = [
    'Total_Raised_Amount',
    'Untitled_Field_2',
    'Total_Raised_Single_claim',
    'Total_raised_Single_Bill',
    'Total_Raised_Bulk_Bill',
    'Total_bulk_expense_amount',
    'Total_Site_Expense_Bulk_Bill_Amount_Raised',
    'Total_Site_Expense_Bill_Amount_raised',
]

/** Finance MIS — claimable amount after policy checks, first positive wins. */
const CLAIMED_AMOUNT_FIELDS = [
    'Final_Total_Amount',
    'Total_Claimable_Amount',
    'Total_Claimable_Amount_1',
    'Total_Reimbursable_Amount_single',
    'Total_bulk_reimbursable_amount',
    'Total_Site_Bulk_Claimed_Amount',
    'Total_Site_Expense_Bill_Amount_claimed',
    'Total_Claimable_Single_Bill',
    'Total_Claimed_Bulk_Bill',
    'Claim_Amount_7',
]

/** Per-type amount fields, used when one claim carries several expense types. */
const TYPE_AMOUNT_FIELDS = {
    site: ['Total_Site_Bulk_Claimed_Amount', 'Total_Site_Expense_Bill_Amount_claimed', 'Claim_Amount_7'],
    food: ['Claim_Amount_1', 'Total_Food_Bill_Amount'],
    local: ['Local_Conveyance_Claim_Amount', 'Claim_Amount_3', 'Total_Local_Conveyance_Amount', 'Conveyance_Amount'],
    allowance: ['Allowance_Amount'],
    travel: ['Claim_Amount_2'],
    accommodation: ['Claim_Amount'],
}

const TYPE_FIELDS = ['Expense_Type', 'Expense_Type_1', 'Expense_Typefiled', 'Expense_Type_4', 'Expense_Category_5']

function collectTypeKeys(row) {
    for (const field of TYPE_FIELDS) {
        const keys = []
        for (const label of extractTypeList(row?.[field])) {
            const key = resolveTypeKey(EXPENSE_TYPES, label)
            if (key && !keys.includes(key)) keys.push(key)
        }
        if (keys.length) return keys
    }
    return []
}

/** Fallback total when every total field is empty: the claim's own per-type amounts. */
function sumTypeAmountFields(row, typeKeys) {
    return typeKeys.reduce((sum, key) => sum + (TYPE_AMOUNT_FIELDS[key] ? firstPositiveNumber(row, TYPE_AMOUNT_FIELDS[key]) : 0), 0)
}

function resolveTypeAmounts(row, typeKeys, total) {
    if (typeKeys.length === 1) return { [typeKeys[0]]: total }
    const amounts = {}
    for (const key of typeKeys) {
        amounts[key] = TYPE_AMOUNT_FIELDS[key] ? firstPositiveNumber(row, TYPE_AMOUNT_FIELDS[key]) : 0
    }
    return amounts
}

export function mapExpenseRow(row, rowIndex) {
    const { instanceId, activityId, activityIds } = extractWorkflowIds(row)
    const status = normalizeStatus(row?.current_step_status || row?._status || '')
    const typeKeys = collectTypeKeys(row)
    const amount = firstPositiveNumber(row, TOTAL_AMOUNT_FIELDS) || sumTypeAmountFields(row, typeKeys)
    const categories = typeKeys.map((k) => typeLabelFor(EXPENSE_TYPES, k))

    const deadlineRaw = row?.Deadline ?? row?.SLA_Deadline
    const deadlineAtMs = dateRawToMs(deadlineRaw)
    const requestedRaw = row?.Expense_Date || row?.Request_Date || row?.Untitled_Field_3 || row?._submitted_at || row?._created_at
    const listSortMs = dateRawToMs(row?._modified_at) ?? dateRawToMs(row?._created_at) ?? dateRawToMs(requestedRaw) ?? 0

    return {
        process: 'expense',
        // v11: drafts (no Expense ID yet) show "Draft"; the Name's "raised for ..." suffix is dropped.
        id:
            firstNonEmpty(
                row?.Expense_ID,
                toText(row?.Name).split(/\s+raised for\b/i)[0],
                /^draft$/i.test(toText(row?._status).trim()) ? 'Draft' : '',
                row?._id
            ) || `ROW-${rowIndex + 1}`,
        date: toDateText(requestedRaw),
        dateMs: dateRawToMs(requestedRaw),
        typeKeys,
        categories,
        category: categories.join(', ') || '—',
        description: toText(row?.Expense_Purpose).trim(),
        amount,
        typeAmounts: resolveTypeAmounts(row, typeKeys, amount),
        raisedAmount: firstPositiveNumber(row, ['Total_Raised_Amount', 'Untitled_Field_2', 'Total_Site_Expense_Bill_Amount_raised']),
        hasAdvance: toBool(row?.Have_Advance),
        remainingAdvance: toNumber(row?.Remaining_Advance_Amount),
        status,
        workflowStatus: toText(row?._status).trim(),
        // Creator first (as for advances) — the form's Requestor_Name can hold a different employee.
        employee: firstNonEmpty(userName(row?._created_by), row?.Requestor_Name, row?.Requester_Email) || 'Employee',
        department: toText(row?.Department).trim(),
        entity: toText(row?.Entity_1).trim(),
        // Finance MIS
        requestorId: firstNonEmpty(refAttr(row?.Employee_Record, ['Name']), row?.Requester_Email) || '',
        /** Org Employee Master lookup keys (company / entity filters). */
        employeeCode: refAttr(row?.Employee_Record, ['Name']) || '',
        employeeEmail: firstNonEmpty(refAttr(row?.Employee_Record, ['EMAIL_ADDRESS_2']), row?.Requester_Email) || '',
        entityName:
            // v11: Org_Employee_Master_1 values take priority over the record's own fields.
            firstNonEmpty(
                refAttr(row?.Employee_Record, ['LEGAL_ENTITY_CODE_1']),
                row?.Entity_1,
                row?.Entity,
                row?.EntitySCIM,
                row?.employee_entity,
                row?.Req_Entity
            ) || '',
        companyName:
            firstNonEmpty(refAttr(row?.Employee_Record, ['Company_Name', 'REFEX_COMPANY_NAME_1']), row?.Company__SCIM, row?.Employee_Org_Type) ||
            '',
        /** Raised = what the employee submitted; falls back to the claim amount when the raised fields are empty. */
        totalRaised: firstPositiveNumber(row, RAISED_AMOUNT_FIELDS) || amount,
        /** Claimed = what is claimable after policy checks (site claims carry it on the site / single-bill fields). */
        totalClaimed: firstPositiveNumber(row, CLAIMED_AMOUNT_FIELDS),
        instanceId,
        activityId,
        activityIds,
        deadline: formatDeadlineCell(deadlineRaw),
        deadlineAtMs,
        listSortMs,
        currentStep: extractCurrentStepText(row),
    }
}
