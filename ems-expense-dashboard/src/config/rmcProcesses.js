/**
 * EMS Expense Dashboard — Kissflow process wiring (RMC Finance Dashboard UI on the EMS Expense Management process).
 *
 * Field ids below were read from `/process/2/{account}/{process}/fields` and
 * `/dataset/2/{account}/Org_Employee_Master_1/fields` on the development-refexgroup account.
 * Keep this file the single place to change ids.
 */

export const APP_ID = 'EMS_001_A00'

/**
 * New / open-record actions open each process's own Kissflow form through the SDK
 * (`kf.app.getProcess(id).createItem()` + `openForm()`), so no page setup is needed.
 * Optional: set a page popup id (a Form component bound to the process, with
 * `instance_id` / `activity_id` parameters, like `Popup_vyIXSXCaRN`) to use that instead.
 */
export const RMC_EXPENSE_POPUP_ID = ''
export const ADVANCE_POPUP_ID = ''

/** Kissflow page variable: `me` | `team`. Separate from the RMC, Finance and Employee dashboards' variables. */
export const RMC_DASHBOARD_SCOPE_VAR = 'ems_dashboard_scope'

const RMC_EXPENSE_PROCESS_ID = 'Travel_Expense_A00'
const ADVANCE_PROCESS_ID = 'Refex_Advance_Management_A00'

/** Org Employee Master dataset — company / legal entity per employee (filters + advance company/entity). */
export const EMPLOYEE_MASTER = {
    datasetId: 'Org_Employee_Master_1',
    codeField: 'Name',
    emailField: 'EMAIL_ADDRESS_2',
    companyField: 'REFEX_COMPANY_NAME_1',
    entityField: 'LEGAL_ENTITY_CODE_1',
    firstNameField: 'FIRST_NAME_1',
    lastNameField: 'LAST_NAME_1',
}

function preferenceColumns(processId, fieldIds) {
    return fieldIds.map((Id) => ({ Id, Model: processId }))
}

const SYSTEM_PREFERENCE_FIELDS = [
    'Name',
    '_created_by',
    '_created_at',
    '_modified_at',
    '_submitted_at',
    '_request_number',
    '_current_step',
    '_current_assigned_to',
    '_status',
]

export const RMC_EXPENSE_PROCESS = {
    key: 'expense',
    processId: RMC_EXPENSE_PROCESS_ID,
    popupId: RMC_EXPENSE_POPUP_ID,
    reportIds: [`${RMC_EXPENSE_PROCESS_ID}_All_Items`, 'All_Items_A02'],
    kpiVariablePrefix: 'ems_expense',
    /** Columns requested from myitems / pending (WorkflowStep preference). */
    preferenceColumns: preferenceColumns(RMC_EXPENSE_PROCESS_ID, [
        ...SYSTEM_PREFERENCE_FIELDS,
        'Expense_ID',
        'Expense_Date',
        'Request_Date',
        'Expense_Type',
        'Expense_Type_1',
        'Expense_Typefiled',
        'Expense_Category',
        'Expense_Purpose',
        'Expense_By',
        'Requestor_Name',
        'Requester_Email',
        'Department',
        'Entity_1',
        // Requestor / entity / company (Employee_Record → Org Employee Master attributes)
        'Employee_Record',
        'Entity',
        'EntitySCIM',
        'employee_entity',
        'Req_Entity',
        'Company__SCIM',
        'Employee_Org_Type',
        'Deadline',
        'current_step_status',
        'Bulk_Expense',
        'Remaining_Advance_Amount',
        'Linked_advance_amount',
        // Totals (first positive wins — see expenseMapper)
        'Final_Total_Amount',
        'Total_Claimable_Amount',
        'Total_Claimable_Amount_1',
        'Total_Amount',
        'Total_Amount_1',
        'Total_Reimbursable_Amount_single',
        'Total_bulk_reimbursable_amount',
        'Total_Site_Bulk_Claimed_Amount',
        'Total_Claimed_Bulk_Bill',
        'Total_Raised_Amount',
        'Untitled_Field_2',
        'Total_Raised_Single_claim',
        'Total_raised_Single_Bill',
        'Total_Raised_Bulk_Bill',
        'Total_Food_Bill_Amount_Raised',
        'Total_Site_Expense_Bulk_Bill_Amount_Raised',
        'Total_bulk_expense_amount',
        // Per-type amounts
        'Claim_Amount',
        'Claim_Amount_1',
        'Claim_Amount_2',
        'Claim_Amount_3',
        'Claim_Amount_4',
        'Bill_Amount',
        'Total_Food_Bill_Amount',
        'Local_Conveyance_Claim_Amount',
        'Total_Local_Conveyance_Amount',
        'Total_Local_Conveyance_Amount_1',
        'Conveyance_Amount',
        'Allowance_Amount',
    ]),
}

export const ADVANCE_PROCESS = {
    key: 'advance',
    processId: ADVANCE_PROCESS_ID,
    popupId: ADVANCE_POPUP_ID,
    reportIds: [`${ADVANCE_PROCESS_ID}_All_Items`],
    kpiVariablePrefix: 'ems_advance',
    preferenceColumns: preferenceColumns(ADVANCE_PROCESS_ID, [
        ...SYSTEM_PREFERENCE_FIELDS,
        'Request',
        'Purpose',
        'Expense_date',
        'Do_you_claim_for_Multiple_days_',
        'From_Date',
        'To_Date',
        'No_of_Days',
        'Advance_Amount',
        'Required_Advance_Amount',
        'Advance_Amount_1',
        'L1_Manager_Approved_Amount',
        'Do_you_Want_To_raise_Expection',
        'Created_By_Company',
        // Advance id / requestor / entity / company (org_EMDB → Org Employee Master)
        'Advance_Id',
        'Required_Advance_Amount_1',
        'Created_By_Email',
        'org_EMDB',
        'CompanySCIM',
        'EntitySCIM',
        'Entity_Org',
    ]),
}
