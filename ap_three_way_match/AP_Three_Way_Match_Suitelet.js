/**
 * @NApiVersion 2.x
 * @NScriptType Suitelet
 * @NModuleScope Public
 * @description Read-only AP three-way match review Suitelet for purchase orders, item receipts, and vendor bills.
 */
define([
    'N/search',
    'N/ui/serverWidget',
    'N/url',
    'N/log',
    './AP_Three_Way_Match_Lib'
], function(search, serverWidget, url, log, matchLib) {
    var FIELD_IDS = {
        VENDOR: 'custpage_vendor',
        START_DATE: 'custpage_start_date',
        END_DATE: 'custpage_end_date',
        BILL_STATUS: 'custpage_bill_status',
        AMOUNT_TOLERANCE: 'custpage_amount_tolerance',
        QUANTITY_TOLERANCE: 'custpage_quantity_tolerance',
        RATE_PERCENT_TOLERANCE: 'custpage_rate_percent_tolerance',
        SUMMARY: 'custpage_summary',
        RESULTS: 'custpage_results'
    };

    var DEFAULTS = {
        BILL_STATUS: 'OPEN_PENDING',
        AMOUNT_TOLERANCE: '0.01',
        QUANTITY_TOLERANCE: '0',
        RATE_PERCENT_TOLERANCE: '0',
        MAX_BILL_LINES: 1000
    };

    function onRequest(context) {
        var params = context.request.parameters || {};
        var form = buildForm(params);

        try {
            if (context.request.method === 'POST' || params.run === 'T') {
                var filters = readFilters(params);
                var review = runMatchReview(filters);
                addSummary(form, review);
                addResultsSublist(form, review.lines);
            } else {
                addIntro(form);
            }
        } catch (error) {
            log.error({
                title: 'AP Three-Way Match Review Error',
                details: error
            });
            addError(form, error);
        }

        context.response.writePage(form);
    }

    function buildForm(params) {
        var form = serverWidget.createForm({
            title: 'AP Three-Way Match Review'
        });

        form.addFieldGroup({
            id: 'custpage_filter_group',
            label: 'Filters'
        });

        form.addField({
            id: FIELD_IDS.VENDOR,
            type: serverWidget.FieldType.SELECT,
            label: 'Vendor',
            source: 'vendor',
            container: 'custpage_filter_group'
        }).defaultValue = params[FIELD_IDS.VENDOR] || '';

        form.addField({
            id: FIELD_IDS.START_DATE,
            type: serverWidget.FieldType.DATE,
            label: 'Start Date',
            container: 'custpage_filter_group'
        }).defaultValue = params[FIELD_IDS.START_DATE] || '';

        form.addField({
            id: FIELD_IDS.END_DATE,
            type: serverWidget.FieldType.DATE,
            label: 'End Date',
            container: 'custpage_filter_group'
        }).defaultValue = params[FIELD_IDS.END_DATE] || '';

        var billStatus = form.addField({
            id: FIELD_IDS.BILL_STATUS,
            type: serverWidget.FieldType.SELECT,
            label: 'Bill Status',
            container: 'custpage_filter_group'
        });
        billStatus.addSelectOption({ value: 'OPEN_PENDING', text: 'Open / Pending Approval' });
        billStatus.addSelectOption({ value: 'OPEN', text: 'Open' });
        billStatus.addSelectOption({ value: 'PENDING_APPROVAL', text: 'Pending Approval' });
        billStatus.addSelectOption({ value: 'ALL', text: 'All Vendor Bills' });
        billStatus.defaultValue = params[FIELD_IDS.BILL_STATUS] || DEFAULTS.BILL_STATUS;

        form.addFieldGroup({
            id: 'custpage_tolerance_group',
            label: 'Tolerances'
        });

        form.addField({
            id: FIELD_IDS.AMOUNT_TOLERANCE,
            type: serverWidget.FieldType.CURRENCY,
            label: 'Amount Tolerance',
            container: 'custpage_tolerance_group'
        }).defaultValue = params[FIELD_IDS.AMOUNT_TOLERANCE] || DEFAULTS.AMOUNT_TOLERANCE;

        form.addField({
            id: FIELD_IDS.QUANTITY_TOLERANCE,
            type: serverWidget.FieldType.FLOAT,
            label: 'Quantity Tolerance',
            container: 'custpage_tolerance_group'
        }).defaultValue = params[FIELD_IDS.QUANTITY_TOLERANCE] || DEFAULTS.QUANTITY_TOLERANCE;

        form.addField({
            id: FIELD_IDS.RATE_PERCENT_TOLERANCE,
            type: serverWidget.FieldType.FLOAT,
            label: 'Rate Percent Tolerance',
            container: 'custpage_tolerance_group'
        }).defaultValue = params[FIELD_IDS.RATE_PERCENT_TOLERANCE] || DEFAULTS.RATE_PERCENT_TOLERANCE;

        form.addSubmitButton({
            label: 'Run Match Review'
        });

        return form;
    }

    function readFilters(params) {
        return {
            vendorId: params[FIELD_IDS.VENDOR] || '',
            startDate: params[FIELD_IDS.START_DATE] || '',
            endDate: params[FIELD_IDS.END_DATE] || '',
            billStatus: params[FIELD_IDS.BILL_STATUS] || DEFAULTS.BILL_STATUS,
            tolerances: {
                amountTolerance: params[FIELD_IDS.AMOUNT_TOLERANCE] || DEFAULTS.AMOUNT_TOLERANCE,
                quantityTolerance: params[FIELD_IDS.QUANTITY_TOLERANCE] || DEFAULTS.QUANTITY_TOLERANCE,
                ratePercentTolerance: params[FIELD_IDS.RATE_PERCENT_TOLERANCE] || DEFAULTS.RATE_PERCENT_TOLERANCE
            }
        };
    }

    function addIntro(form) {
        var field = form.addField({
            id: FIELD_IDS.SUMMARY,
            type: serverWidget.FieldType.INLINEHTML,
            label: 'Summary'
        });
        field.defaultValue = '<div style="padding:12px 0;color:#444;">Choose filters and click <strong>Run Match Review</strong>. This Suitelet is read-only and does not update vendor bills, purchase orders, item receipts, approvals, or payment records.</div>';
    }

    function addSummary(form, review) {
        var field = form.addField({
            id: FIELD_IDS.SUMMARY,
            type: serverWidget.FieldType.INLINEHTML,
            label: 'Summary'
        });
        var summary = review.summary;
        field.defaultValue = [
            '<div style="padding:12px 0;">',
            '<strong>Summary:</strong> ',
            escapeHtml(summary.total), ' bill item lines reviewed; ',
            '<span style="color:#1f7a3f;">', escapeHtml(summary.matched), ' matched</span>; ',
            '<span style="color:#9b1c1c;">', escapeHtml(summary.exceptions), ' exceptions</span>; ',
            '<span style="color:#7a5a00;">', escapeHtml(summary.ambiguous), ' ambiguous</span>.',
            '<br><span style="color:#555;">Read-only review. No NetSuite records were changed.</span>',
            '</div>'
        ].join('');
    }

    function addError(form, error) {
        var field = form.addField({
            id: FIELD_IDS.SUMMARY,
            type: serverWidget.FieldType.INLINEHTML,
            label: 'Summary'
        });
        field.defaultValue = '<div style="padding:12px;color:#9b1c1c;"><strong>Error:</strong> ' + escapeHtml(error && error.message ? error.message : String(error)) + '</div>';
    }

    function runMatchReview(filters) {
        var billLines = searchVendorBillItemLines(filters);
        var poIds = uniqueValues(billLines, 'poId');
        var poLines = poIds.length ? searchPurchaseOrderItemLines(poIds) : [];
        var receiptLines = poIds.length ? searchItemReceiptLines(poIds) : [];

        return matchLib.matchBillLines({
            billLines: billLines,
            poLines: poLines,
            receiptLines: receiptLines,
            tolerances: filters.tolerances
        });
    }

    function searchVendorBillItemLines(filters) {
        var searchFilters = [
            ['mainline', 'is', 'F'],
            'AND',
            ['taxline', 'is', 'F'],
            'AND',
            ['shipping', 'is', 'F'],
            'AND',
            ['item', 'noneof', '@NONE@']
        ];

        addVendorBillStatusFilter(searchFilters, filters.billStatus);

        if (filters.vendorId) {
            searchFilters.push('AND', ['entity', 'anyof', filters.vendorId]);
        }
        if (filters.startDate) {
            searchFilters.push('AND', ['trandate', 'onorafter', filters.startDate]);
        }
        if (filters.endDate) {
            searchFilters.push('AND', ['trandate', 'onorbefore', filters.endDate]);
        }

        var lineSearch = search.create({
            type: search.Type.VENDOR_BILL,
            filters: searchFilters,
            columns: [
                search.createColumn({ name: 'internalid' }),
                search.createColumn({ name: 'tranid' }),
                search.createColumn({ name: 'entity' }),
                search.createColumn({ name: 'trandate' }),
                search.createColumn({ name: 'statusref' }),
                search.createColumn({ name: 'createdfrom' }),
                search.createColumn({ name: 'line' }),
                search.createColumn({ name: 'orderline' }),
                search.createColumn({ name: 'item' }),
                search.createColumn({ name: 'quantity' }),
                search.createColumn({ name: 'rate' }),
                search.createColumn({ name: 'amount' })
            ]
        });

        return getAllResults(lineSearch, DEFAULTS.MAX_BILL_LINES).map(function(result) {
            var poId = getValue(result, 'createdfrom');
            var poLine = getValue(result, 'orderline') || getValue(result, 'line');
            return matchLib.normalizeBillLine({
                billId: getValue(result, 'internalid'),
                billTranId: getValue(result, 'tranid'),
                vendorId: getValue(result, 'entity'),
                vendorName: getText(result, 'entity'),
                poId: poId,
                poTranId: getText(result, 'createdfrom'),
                poLineId: poLine,
                lineId: getValue(result, 'line'),
                itemId: getValue(result, 'item'),
                itemName: getText(result, 'item'),
                quantity: getValue(result, 'quantity'),
                rate: getValue(result, 'rate'),
                amount: getValue(result, 'amount')
            });
        });
    }

    function searchPurchaseOrderItemLines(poIds) {
        var poSearch = search.create({
            type: search.Type.PURCHASE_ORDER,
            filters: [
                ['internalid', 'anyof', poIds],
                'AND',
                ['mainline', 'is', 'F'],
                'AND',
                ['taxline', 'is', 'F'],
                'AND',
                ['shipping', 'is', 'F'],
                'AND',
                ['item', 'noneof', '@NONE@']
            ],
            columns: [
                search.createColumn({ name: 'internalid' }),
                search.createColumn({ name: 'tranid' }),
                search.createColumn({ name: 'line' }),
                search.createColumn({ name: 'item' }),
                search.createColumn({ name: 'quantity' }),
                search.createColumn({ name: 'rate' }),
                search.createColumn({ name: 'amount' })
            ]
        });

        return getAllResults(poSearch, DEFAULTS.MAX_BILL_LINES * 2).map(function(result) {
            return matchLib.normalizePoLine({
                poId: getValue(result, 'internalid'),
                poTranId: getValue(result, 'tranid'),
                poLineId: getValue(result, 'line'),
                itemId: getValue(result, 'item'),
                itemName: getText(result, 'item'),
                quantity: getValue(result, 'quantity'),
                rate: getValue(result, 'rate'),
                amount: getValue(result, 'amount')
            });
        });
    }

    function searchItemReceiptLines(poIds) {
        var receiptSearch = search.create({
            type: search.Type.ITEM_RECEIPT,
            filters: [
                ['createdfrom', 'anyof', poIds],
                'AND',
                ['mainline', 'is', 'F'],
                'AND',
                ['taxline', 'is', 'F'],
                'AND',
                ['shipping', 'is', 'F'],
                'AND',
                ['item', 'noneof', '@NONE@']
            ],
            columns: [
                search.createColumn({ name: 'internalid' }),
                search.createColumn({ name: 'tranid' }),
                search.createColumn({ name: 'createdfrom' }),
                search.createColumn({ name: 'line' }),
                search.createColumn({ name: 'orderline' }),
                search.createColumn({ name: 'item' }),
                search.createColumn({ name: 'quantity' })
            ]
        });

        return getAllResults(receiptSearch, DEFAULTS.MAX_BILL_LINES * 3).map(function(result) {
            var poId = getValue(result, 'createdfrom');
            var poLine = getValue(result, 'orderline') || getValue(result, 'line');
            return matchLib.normalizeReceiptLine({
                receiptId: getValue(result, 'internalid'),
                receiptTranId: getValue(result, 'tranid'),
                poId: poId,
                poTranId: getText(result, 'createdfrom'),
                poLineId: poLine,
                lineId: getValue(result, 'line'),
                itemId: getValue(result, 'item'),
                itemName: getText(result, 'item'),
                quantity: getValue(result, 'quantity')
            });
        });
    }

    function addVendorBillStatusFilter(filters, status) {
        var selected = status || DEFAULTS.BILL_STATUS;
        if (selected === 'ALL') {
            return;
        }
        if (selected === 'OPEN') {
            filters.push('AND', ['status', 'anyof', ['VendBill:A']]);
            return;
        }
        if (selected === 'PENDING_APPROVAL') {
            filters.push('AND', ['status', 'anyof', ['VendBill:D']]);
            return;
        }
        filters.push('AND', ['status', 'anyof', ['VendBill:A', 'VendBill:D']]);
    }

    function addResultsSublist(form, lines) {
        var sublist = form.addSublist({
            id: FIELD_IDS.RESULTS,
            type: serverWidget.SublistType.LIST,
            label: 'Three-Way Match Results'
        });

        var billUrl = sublist.addField({ id: 'custpage_bill_url', type: serverWidget.FieldType.URL, label: 'Bill' });
        billUrl.linkText = 'Open Bill';
        sublist.addField({ id: 'custpage_bill_text', type: serverWidget.FieldType.TEXT, label: 'Bill Number' });
        sublist.addField({ id: 'custpage_vendor_text', type: serverWidget.FieldType.TEXT, label: 'Vendor' });
        var poUrl = sublist.addField({ id: 'custpage_po_url', type: serverWidget.FieldType.URL, label: 'Purchase Order' });
        poUrl.linkText = 'Open PO';
        sublist.addField({ id: 'custpage_item_text', type: serverWidget.FieldType.TEXT, label: 'Item' });
        sublist.addField({ id: 'custpage_bill_qty', type: serverWidget.FieldType.TEXT, label: 'Bill Qty' });
        sublist.addField({ id: 'custpage_received_qty', type: serverWidget.FieldType.TEXT, label: 'Received Qty' });
        sublist.addField({ id: 'custpage_po_rate', type: serverWidget.FieldType.TEXT, label: 'PO Rate' });
        sublist.addField({ id: 'custpage_bill_rate', type: serverWidget.FieldType.TEXT, label: 'Bill Rate' });
        sublist.addField({ id: 'custpage_amount_variance', type: serverWidget.FieldType.TEXT, label: 'Amount Variance' });
        sublist.addField({ id: 'custpage_status', type: serverWidget.FieldType.TEXT, label: 'Status' });
        sublist.addField({ id: 'custpage_reason', type: serverWidget.FieldType.TEXTAREA, label: 'Reason' });

        for (var i = 0; i < lines.length; i++) {
            setSublistValue(sublist, 'custpage_bill_url', i, resolveRecordUrl('vendorbill', lines[i].billId));
            setSublistValue(sublist, 'custpage_bill_text', i, lines[i].billTranId || lines[i].billId);
            setSublistValue(sublist, 'custpage_vendor_text', i, lines[i].vendorName || lines[i].vendorId);
            setSublistValue(sublist, 'custpage_po_url', i, resolveRecordUrl('purchaseorder', lines[i].poId));
            setSublistValue(sublist, 'custpage_item_text', i, lines[i].itemName || lines[i].itemId);
            setSublistValue(sublist, 'custpage_bill_qty', i, lines[i].billQuantity);
            setSublistValue(sublist, 'custpage_received_qty', i, lines[i].receivedQuantity);
            setSublistValue(sublist, 'custpage_po_rate', i, lines[i].poRate);
            setSublistValue(sublist, 'custpage_bill_rate', i, lines[i].billRate);
            setSublistValue(sublist, 'custpage_amount_variance', i, lines[i].amountVariance);
            setSublistValue(sublist, 'custpage_status', i, lines[i].status);
            setSublistValue(sublist, 'custpage_reason', i, lines[i].reason);
        }
    }

    function getAllResults(searchObj, maxRows) {
        var rows = [];
        var pagedData = searchObj.runPaged({ pageSize: 1000 });
        for (var i = 0; i < pagedData.pageRanges.length; i++) {
            if (rows.length >= maxRows) {
                break;
            }
            var page = pagedData.fetch({ index: pagedData.pageRanges[i].index });
            for (var j = 0; j < page.data.length; j++) {
                if (rows.length >= maxRows) {
                    break;
                }
                rows.push(page.data[j]);
            }
        }
        return rows;
    }

    function uniqueValues(rows, key) {
        var seen = {};
        var values = [];
        for (var i = 0; i < rows.length; i++) {
            var value = rows[i][key];
            if (value && !seen[value]) {
                seen[value] = true;
                values.push(value);
            }
        }
        return values;
    }

    function getValue(result, name) {
        return result.getValue({ name: name });
    }

    function getText(result, name) {
        return result.getText({ name: name });
    }

    function resolveRecordUrl(recordType, recordId) {
        if (!recordId) {
            return '';
        }
        return url.resolveRecord({
            recordType: recordType,
            recordId: recordId,
            isEditMode: false
        });
    }

    function setSublistValue(sublist, fieldId, line, value) {
        if (value === null || value === undefined || value === '') {
            return;
        }
        sublist.setSublistValue({
            id: fieldId,
            line: line,
            value: String(value).substring(0, 300)
        });
    }

    function escapeHtml(value) {
        return String(value === null || value === undefined ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    return {
        onRequest: onRequest
    };
});
