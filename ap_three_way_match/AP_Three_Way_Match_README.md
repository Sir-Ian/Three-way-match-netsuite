# AP Three-Way Match Prototype

This folder contains a separate SuiteScript 2.x prototype for reviewing accounts payable three-way match issues inside NetSuite.

It intentionally does not modify the older customer payment automation in the repository.

## What It Does

The AP matcher compares item lines from:

- Vendor Bills
- Purchase Orders
- Item Receipts

It reports whether each vendor bill item line appears to match the related PO and receipt data within configurable tolerances.

The first version is read-only. It does not approve bills, hold bills, create payments, update purchase orders, or create transactions.

## Files

- `AP_Three_Way_Match_Suitelet.js`
  - NetSuite Suitelet entrypoint.
  - Builds the review form.
  - Searches vendor bill, purchase order, and item receipt item lines.
  - Displays summary counts and line-level exceptions.

- `AP_Three_Way_Match_Lib.js`
  - Pure matching library.
  - Can be loaded by NetSuite with `define()` or by local Node tests with `require()`.
  - Contains the reusable business logic.

- `tests/AP_Three_Way_Match_Lib.test.js`
  - Local Node test harness for the pure matching logic.

- `tests/AP_Three_Way_Match_Static.test.js`
  - Local static safety checks for the Suitelet.

## How This Differs From The Old Payment Automation

The old `Automate_Payment.js` script is accounts receivable logic. It reads a CSV file, creates a Customer Payment, and applies that payment to open customer invoices when invoice number and amount match exactly.

This AP matcher is accounts payable review logic. It reads existing NetSuite transaction records and compares vendor bill item lines against purchase order and item receipt lines.

The shared business pattern is:

1. Gather candidate records.
2. Normalize data into a comparable shape.
3. Apply deterministic match rules.
4. Separate clean matches from exceptions.
5. Present exceptions for human review.

## Match Statuses

- `MATCHED`
  - Bill quantity, received quantity, bill rate, PO rate, and calculated amount are within tolerance.

- `MISSING_PO`
  - The vendor bill line does not have a usable purchase order line candidate.

- `MISSING_RECEIPT`
  - The purchase order line exists, but no item receipt quantity was found.

- `QTY_VARIANCE`
  - Bill quantity differs from received quantity beyond the configured quantity tolerance.

- `RATE_VARIANCE`
  - Bill rate differs from PO rate beyond the configured percent tolerance.

- `AMOUNT_VARIANCE`
  - Bill amount differs from expected amount beyond the configured amount tolerance.

- `AMBIGUOUS_MATCH`
  - More than one PO line candidate matched the same bill line key.

## Suitelet Filters

The Suitelet exposes these filters:

- Vendor: optional NetSuite vendor internal ID.
- Start Date: optional vendor bill transaction start date.
- End Date: optional vendor bill transaction end date.
- Bill Status:
  - Open / Pending Approval, default
  - Open
  - Pending Approval
  - All Vendor Bills
- Amount Tolerance: default `0.01`.
- Quantity Tolerance: default `0`.
- Rate Percent Tolerance: default `0`.

## Deployment Notes

Recommended script IDs:

- Script ID: `customscript_ap_three_way_match`
- Deployment ID: `customdeploy_ap_three_way_match`

Deploy both SuiteScript files to the same NetSuite File Cabinet folder so the Suitelet can load `./AP_Three_Way_Match_Lib`.

The Suitelet expects access to transaction searches for vendor bills, purchase orders, item receipts, vendors, and items. Start in a sandbox with a role that can view those records.

## NetSuite Assumptions

This prototype uses item lines only.

The Suitelet builds the line match key from:

- vendor bill `createdfrom` purchase order
- vendor bill `orderline`, falling back to bill `line`
- purchase order `line`
- item receipt `createdfrom`
- item receipt `orderline`, falling back to receipt `line`

Some NetSuite accounts expose transaction line identifiers differently depending on forms, features, and saved-search behavior. If the report shows many false `MISSING_PO` or `MISSING_RECEIPT` results, the first thing to validate is whether `orderline` and PO `line` values align in that account.

Vendor bill status search values can also vary when approval routing or localization features are enabled. The prototype uses common values:

- `VendBill:A` for Open
- `VendBill:D` for Pending Approval

If no rows appear for known bills, validate the status filter values in the target NetSuite account.

## Safety Boundary

The v1 Suitelet is read-only by design:

- It does not load `N/record`.
- It does not call record write APIs.
- It does not save records.
- It does not submit fields.
- It does not change approval status.
- It does not create payments.

Keep that boundary until the report has been compared against real manual AP review examples in a sandbox.

## Local Verification

Run the local tests with bundled Node:

```bash
/Users/iandeuberry/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node ap_three_way_match/tests/AP_Three_Way_Match_Lib.test.js
/Users/iandeuberry/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node ap_three_way_match/tests/AP_Three_Way_Match_Static.test.js
```

## Sandbox Validation Checklist

Before using this with real AP users:

1. Deploy to NetSuite sandbox under new AP-specific script IDs.
2. Run against 3 to 5 known vendor bills.
3. Compare each Suitelet result against the manual AP review.
4. Confirm line keys correctly connect bill, PO, and receipt item lines.
5. Adjust status filter values if the account uses different vendor bill statuses.
6. Keep the script read-only until the report is trusted.

## Future Improvements

Good next steps after the read-only review is trusted:

- Add CSV export for exception lists.
- Move tolerance defaults into deployment parameters.
- Add support for expense or service lines with separate two-way-match rules.
- Add a custom exception queue for audit history.
- Add a scheduled or Map/Reduce version for higher volume.
- Add controlled bill hold or approval actions only after explicit sandbox validation.
