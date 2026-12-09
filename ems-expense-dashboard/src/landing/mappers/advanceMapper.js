/** Advance Management row → dashboard record. Field ids from Refex_Advance_Management_A00. */
import {
    dateRawToMs,
    extractCurrentStepText,
    extractTypeList,
    extractWorkflowIds,
    firstNonEmpty,
    firstPositiveNumber,
    normalizeStatus,
    toBool,
    toDateText,
    toNumber,
    refAttr,
    toText,
    userName,
} from '../../lib/kfValues.js'
import { ADVANCE_TYPES, resolveTypeKey, typeLabelFor } from '../typeStyles.js'

/**
 * Requested advance:
 * - exception raised → `Required_Advance_Amount` (amount above policy)
 * - otherwise `Advance_Amount_1` (project advance), then `Advance_Amount`
 */
function resolveRequestedAmount(row, isException) {
    if (isException) {
        const required = firstPositiveNumber(row, ['Required_Advance_Amount', 'Required_Advance_Amount_1'])
        if (required > 0) return required
    }
    return firstPositiveNumber(row, ['Advance_Amount_1', 'Advance_Amount', 'Required_Advance_Amount', 'Required_Advance_Amount_1'])
}

/** `Advance_Id` when Kissflow has filled its sequence; otherwise `ADV-` + `_request_number` (unique per process). */
function advanceId(row) {
    const sequenced = toText(row?.Advance_Id).trim()
    if (sequenced) return sequenced // v11: show Kissflow's Advance_Id exactly as stored
    const n = toNumber(row?._request_number)
    if (n > 0) return `ADV-${String(Math.round(n)).padStart(4, '0')}`
    return firstNonEmpty(row?._id, row?.Name)
}

function periodText(row, multiDay) {
    const from = toDateText(row?.From_Date)
    const to = toDateText(row?.To_Date)
    if (multiDay && (from || to)) return [from, to].filter(Boolean).join(' – ')
    return toDateText(row?.Expense_date)
}

export function mapAdvanceRow(row, rowIndex) {
    const { instanceId, activityId, activityIds } = extractWorkflowIds(row)
    const status = normalizeStatus(row?._status || '')
    const isException = toBool(row?.Do_you_Want_To_raise_Expection)
    const multiDay = toBool(row?.Do_you_claim_for_Multiple_days_)
    const typeKeys = extractTypeList(row?.Request)
        .map((label) => resolveTypeKey(ADVANCE_TYPES, label))
        .filter(Boolean)
        .slice(0, 1)
    const categories = typeKeys.map((k) => typeLabelFor(ADVANCE_TYPES, k))
    const amount = resolveRequestedAmount(row, isException)

    const requestedRaw = row?._submitted_at || row?._created_at
    const listSortMs = dateRawToMs(row?._modified_at) ?? dateRawToMs(row?._created_at) ?? 0

    return {
        process: 'advance',
        id: advanceId(row) || `ROW-${rowIndex + 1}`,
        date: toDateText(requestedRaw),
        dateMs: dateRawToMs(requestedRaw),
        typeKeys,
        categories,
        category: categories.join(', ') || '—',
        description: toText(row?.Purpose).trim(),
        amount,
        typeAmounts: typeKeys.length ? { [typeKeys[0]]: amount } : {},
        approvedAmount: toNumber(row?.L1_Manager_Approved_Amount),
        isException,
        period: periodText(row, multiDay),
        days: toNumber(row?.No_of_Days),
        status,
        workflowStatus: toText(row?._status).trim(),
        employee: firstNonEmpty(userName(row?._created_by)) || 'Employee',
        entity: toText(row?.Created_By_Company).trim(),
        // Finance MIS
        requestorId: firstNonEmpty(refAttr(row?.org_EMDB, ['Name']), row?.Created_By_Email) || '',
        /** Org Employee Master lookup keys (company / entity filters; org_EMDB carries only code + email). */
        employeeCode: refAttr(row?.org_EMDB, ['Name']) || '',
        employeeEmail: firstNonEmpty(refAttr(row?.org_EMDB, ['EMAIL_ADDRESS_2']), row?.Created_By_Email) || '',
        // v11: Org_Employee_Master_1 values take priority over the record's own fields.
        entityName: firstNonEmpty(refAttr(row?.org_EMDB, ['LEGAL_ENTITY_CODE_1']), row?.EntitySCIM, row?.Entity_Org) || '',
        companyName:
            firstNonEmpty(refAttr(row?.org_EMDB, ['Company_Name', 'REFEX_COMPANY_NAME_1']), row?.CompanySCIM, row?.Created_By_Company) || '',
        /** Raised = advance requested (exception amount when an exception was raised). */
        totalRaised: amount,
        /** Claimed = amount approved once the advance is claimed (completed); 0 while it is still in progress. */
        totalClaimed: status === 'approved' ? toNumber(row?.L1_Manager_Approved_Amount) || amount : 0,
        instanceId,
        activityId,
        activityIds,
        // No SLA field on this process.
        deadline: '',
        deadlineAtMs: null,
        listSortMs,
        currentStep: extractCurrentStepText(row),
    }
}
