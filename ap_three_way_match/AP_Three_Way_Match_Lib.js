/**
 * @NApiVersion 2.x
 * @NModuleScope Public
 * @description Pure AP three-way matching logic for purchase order, item receipt, and vendor bill item lines.
 */
define([], function() {
    var STATUS = {
        MATCHED: 'MATCHED',
        MISSING_PO: 'MISSING_PO',
        MISSING_RECEIPT: 'MISSING_RECEIPT',
        QTY_VARIANCE: 'QTY_VARIANCE',
        RATE_VARIANCE: 'RATE_VARIANCE',
        AMOUNT_VARIANCE: 'AMOUNT_VARIANCE',
        AMBIGUOUS_MATCH: 'AMBIGUOUS_MATCH'
    };
    var ROUNDING_EPSILON = 0.000000000001;

    function cleanString(value) {
        if (value === null || value === undefined) {
            return '';
        }
        return String(value);
    }

    function parseNumber(value, fallback) {
        if (value === null || value === undefined || value === '') {
            return fallback || 0;
        }
        if (typeof value === 'number') {
            return isFinite(value) ? value : (fallback || 0);
        }
        var text = String(value).replace(/[$,%\s,]/g, '');
        var isNegative = /^\(.*\)$/.test(text);
        text = text.replace(/[()]/g, '');
        var parsed = parseFloat(text);
        if (!isFinite(parsed)) {
            return fallback || 0;
        }
        return isNegative ? -parsed : parsed;
    }

    function round(value, places) {
        var factor = Math.pow(10, places || 2);
        return Math.round((parseNumber(value, 0) + ROUNDING_EPSILON) * factor) / factor;
    }

    function makeLineKey(transactionId, lineId) {
        var txn = cleanString(transactionId);
        var line = cleanString(lineId);
        if (!txn || !line) {
            return '';
        }
        return txn + ':' + line;
    }

    function firstPresent(values) {
        for (var i = 0; i < values.length; i++) {
            if (values[i] !== null && values[i] !== undefined && values[i] !== '') {
                return values[i];
            }
        }
        return '';
    }

    function normalizeTolerances(tolerances) {
        tolerances = tolerances || {};
        return {
            amountTolerance: Math.max(0, parseNumber(tolerances.amountTolerance, 0.01)),
            quantityTolerance: Math.max(0, parseNumber(tolerances.quantityTolerance, 0)),
            ratePercentTolerance: Math.max(0, parseNumber(tolerances.ratePercentTolerance, 0))
        };
    }

    function normalizeBillLine(raw) {
        raw = raw || {};
        var poId = firstPresent([raw.poId, raw.purchaseOrderId, raw.createdFromId, raw.createdFrom]);
        var poLineId = firstPresent([raw.poLineId, raw.poLine, raw.orderLine, raw.lineId, raw.line]);
        return {
            billId: cleanString(firstPresent([raw.billId, raw.id, raw.internalId])),
            billTranId: cleanString(firstPresent([raw.billTranId, raw.tranId, raw.transactionNumber])),
            vendorId: cleanString(firstPresent([raw.vendorId, raw.entityId, raw.entity])),
            vendorName: cleanString(firstPresent([raw.vendorName, raw.entityText, raw.vendorText])),
            poId: cleanString(poId),
            poTranId: cleanString(firstPresent([raw.poTranId, raw.purchaseOrderTranId, raw.createdFromText])),
            poLineKey: cleanString(raw.poLineKey) || makeLineKey(poId, poLineId),
            lineId: cleanString(firstPresent([raw.lineId, raw.line, raw.billLineId])),
            itemId: cleanString(firstPresent([raw.itemId, raw.item])),
            itemName: cleanString(firstPresent([raw.itemName, raw.itemText])),
            quantity: parseNumber(raw.quantity, 0),
            rate: parseNumber(raw.rate, 0),
            amount: parseNumber(raw.amount, 0)
        };
    }

    function normalizePoLine(raw) {
        raw = raw || {};
        var poId = firstPresent([raw.poId, raw.purchaseOrderId, raw.id, raw.internalId]);
        var poLineId = firstPresent([raw.poLineId, raw.poLine, raw.orderLine, raw.lineId, raw.line]);
        return {
            poId: cleanString(poId),
            poTranId: cleanString(firstPresent([raw.poTranId, raw.tranId, raw.transactionNumber])),
            poLineKey: cleanString(raw.poLineKey) || makeLineKey(poId, poLineId),
            lineId: cleanString(poLineId),
            itemId: cleanString(firstPresent([raw.itemId, raw.item])),
            itemName: cleanString(firstPresent([raw.itemName, raw.itemText])),
            quantity: parseNumber(raw.quantity, 0),
            rate: parseNumber(raw.rate, 0),
            amount: parseNumber(raw.amount, 0)
        };
    }

    function normalizeReceiptLine(raw) {
        raw = raw || {};
        var poId = firstPresent([raw.poId, raw.purchaseOrderId, raw.createdFromId, raw.createdFrom]);
        var poLineId = firstPresent([raw.poLineId, raw.poLine, raw.orderLine, raw.lineId, raw.line]);
        return {
            receiptId: cleanString(firstPresent([raw.receiptId, raw.id, raw.internalId])),
            receiptTranId: cleanString(firstPresent([raw.receiptTranId, raw.tranId, raw.transactionNumber])),
            poId: cleanString(poId),
            poTranId: cleanString(firstPresent([raw.poTranId, raw.purchaseOrderTranId, raw.createdFromText])),
            poLineKey: cleanString(raw.poLineKey) || makeLineKey(poId, poLineId),
            lineId: cleanString(poLineId),
            itemId: cleanString(firstPresent([raw.itemId, raw.item])),
            itemName: cleanString(firstPresent([raw.itemName, raw.itemText])),
            quantity: parseNumber(raw.quantity, 0)
        };
    }

    function indexByLineKey(lines) {
        var index = {};
        for (var i = 0; i < lines.length; i++) {
            var key = lines[i].poLineKey;
            if (!key) {
                continue;
            }
            if (!index[key]) {
                index[key] = [];
            }
            index[key].push(lines[i]);
        }
        return index;
    }

    function sumReceiptQuantity(receipts) {
        var total = 0;
        for (var i = 0; i < receipts.length; i++) {
            total += receipts[i].quantity;
        }
        return total;
    }

    function receiptIds(receipts) {
        var ids = [];
        for (var i = 0; i < receipts.length; i++) {
            if (receipts[i].receiptId) {
                ids.push(receipts[i].receiptId);
            }
        }
        return ids;
    }

    function calculateRateVariancePercent(billRate, poRate) {
        if (poRate === 0) {
            return billRate === 0 ? 0 : 100;
        }
        return Math.abs((billRate - poRate) / poRate) * 100;
    }

    function createResultLine(bill, poCandidates, receiptCandidates, tolerances) {
        var result = {
            status: STATUS.MATCHED,
            reason: 'Bill line matches PO line, received quantity, rate, and amount within tolerance.',
            billId: bill.billId,
            billTranId: bill.billTranId,
            vendorId: bill.vendorId,
            vendorName: bill.vendorName,
            poId: bill.poId,
            poTranId: bill.poTranId,
            poLineKey: bill.poLineKey,
            itemId: bill.itemId,
            itemName: bill.itemName,
            billQuantity: round(bill.quantity, 5),
            receivedQuantity: 0,
            poQuantity: 0,
            quantityVariance: 0,
            poRate: 0,
            billRate: round(bill.rate, 5),
            rateVariancePercent: 0,
            billAmount: round(bill.amount, 2),
            expectedAmount: 0,
            amountVariance: 0,
            candidateReceiptIds: []
        };

        if (!poCandidates || poCandidates.length === 0) {
            result.status = STATUS.MISSING_PO;
            result.reason = 'No purchase order line candidate matched this vendor bill line.';
            return result;
        }

        if (poCandidates.length > 1) {
            result.status = STATUS.AMBIGUOUS_MATCH;
            result.reason = 'More than one purchase order line candidate matched this vendor bill line.';
            return result;
        }

        var po = poCandidates[0];
        result.poId = po.poId || result.poId;
        result.poTranId = po.poTranId || result.poTranId;
        result.poQuantity = round(po.quantity, 5);
        result.poRate = round(po.rate, 5);

        var receivedQuantity = sumReceiptQuantity(receiptCandidates || []);
        result.receivedQuantity = round(receivedQuantity, 5);
        result.candidateReceiptIds = receiptIds(receiptCandidates || []);

        if (!receiptCandidates || receiptCandidates.length === 0 || Math.abs(receivedQuantity) <= tolerances.quantityTolerance) {
            result.status = STATUS.MISSING_RECEIPT;
            result.reason = 'No item receipt quantity was found for this purchase order line.';
            result.quantityVariance = round(bill.quantity - receivedQuantity, 5);
            result.expectedAmount = round(bill.quantity * po.rate, 2);
            result.amountVariance = round(bill.amount - result.expectedAmount, 2);
            result.rateVariancePercent = round(calculateRateVariancePercent(bill.rate, po.rate), 4);
            return result;
        }

        result.quantityVariance = round(bill.quantity - receivedQuantity, 5);
        if (Math.abs(result.quantityVariance) > tolerances.quantityTolerance) {
            result.status = STATUS.QTY_VARIANCE;
            result.reason = 'Billed quantity is outside the configured received quantity tolerance.';
            result.expectedAmount = round(bill.quantity * po.rate, 2);
            result.amountVariance = round(bill.amount - result.expectedAmount, 2);
            result.rateVariancePercent = round(calculateRateVariancePercent(bill.rate, po.rate), 4);
            return result;
        }

        result.rateVariancePercent = round(calculateRateVariancePercent(bill.rate, po.rate), 4);
        if (result.rateVariancePercent > tolerances.ratePercentTolerance) {
            result.status = STATUS.RATE_VARIANCE;
            result.reason = 'Bill rate is outside the configured purchase order rate tolerance.';
            result.expectedAmount = round(bill.quantity * po.rate, 2);
            result.amountVariance = round(bill.amount - result.expectedAmount, 2);
            return result;
        }

        result.expectedAmount = round(bill.quantity * po.rate, 2);
        result.amountVariance = round(bill.amount - result.expectedAmount, 2);
        if (Math.abs(result.amountVariance) > tolerances.amountTolerance) {
            result.status = STATUS.AMOUNT_VARIANCE;
            result.reason = 'Bill amount is outside the configured amount tolerance.';
            return result;
        }

        return result;
    }

    function summarize(lines) {
        var summary = {
            total: lines.length,
            matched: 0,
            exceptions: 0,
            ambiguous: 0
        };
        for (var i = 0; i < lines.length; i++) {
            if (lines[i].status === STATUS.MATCHED) {
                summary.matched += 1;
            } else {
                summary.exceptions += 1;
            }
            if (lines[i].status === STATUS.AMBIGUOUS_MATCH) {
                summary.ambiguous += 1;
            }
        }
        return summary;
    }

    function matchBillLines(options) {
        options = options || {};
        var tolerances = normalizeTolerances(options.tolerances);
        var billLines = (options.billLines || []).map(normalizeBillLine);
        var poLines = (options.poLines || []).map(normalizePoLine);
        var receiptLines = (options.receiptLines || []).map(normalizeReceiptLine);
        var poIndex = indexByLineKey(poLines);
        var receiptIndex = indexByLineKey(receiptLines);
        var results = [];

        for (var i = 0; i < billLines.length; i++) {
            var bill = billLines[i];
            results.push(createResultLine(
                bill,
                poIndex[bill.poLineKey] || [],
                receiptIndex[bill.poLineKey] || [],
                tolerances
            ));
        }

        return {
            tolerances: tolerances,
            lines: results,
            summary: summarize(results)
        };
    }

    return {
        STATUS: STATUS,
        parseNumber: parseNumber,
        normalizeTolerances: normalizeTolerances,
        normalizeBillLine: normalizeBillLine,
        normalizePoLine: normalizePoLine,
        normalizeReceiptLine: normalizeReceiptLine,
        matchBillLines: matchBillLines
    };
});
