const assert = require('assert');
const loadSuiteScriptModule = require('./loadSuiteScriptModule');
const matcher = loadSuiteScriptModule('../AP_Three_Way_Match_Lib.js');

const DEFAULT_TOLERANCES = {
  amountTolerance: 0.01,
  quantityTolerance: 0,
  ratePercentTolerance: 0
};

function billLine(overrides) {
  return Object.assign({
    billId: 'bill-1',
    billTranId: 'VB1001',
    vendorId: 'vendor-1',
    vendorName: 'Acme Supply',
    poId: 'po-1',
    poTranId: 'PO1001',
    poLineKey: 'po-1:10',
    lineId: '10',
    itemId: 'item-1',
    itemName: 'Widget',
    quantity: 5,
    rate: 10,
    amount: 50
  }, overrides || {});
}

function poLine(overrides) {
  return Object.assign({
    poId: 'po-1',
    poTranId: 'PO1001',
    poLineKey: 'po-1:10',
    lineId: '10',
    itemId: 'item-1',
    itemName: 'Widget',
    quantity: 5,
    rate: 10,
    amount: 50
  }, overrides || {});
}

function receiptLine(overrides) {
  return Object.assign({
    receiptId: 'receipt-1',
    receiptTranId: 'IR1001',
    poId: 'po-1',
    poTranId: 'PO1001',
    poLineKey: 'po-1:10',
    lineId: '10',
    itemId: 'item-1',
    itemName: 'Widget',
    quantity: 5
  }, overrides || {});
}

function byStatus(result) {
  const statuses = [];
  for (let i = 0; i < result.lines.length; i++) {
    statuses.push(result.lines[i].status);
  }
  return statuses;
}

function test(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (error) {
    console.error('FAIL ' + name);
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}

test('classifies an exact PO, receipt, and vendor bill line as MATCHED', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine()],
    poLines: [poLine()],
    receiptLines: [receiptLine()],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.MATCHED]);
  assert.strictEqual(result.summary.matched, 1);
  assert.strictEqual(result.summary.exceptions, 0);
});

test('classifies a bill line with no related PO candidate as MISSING_PO', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine({ poLineKey: 'po-99:10', poId: 'po-99' })],
    poLines: [poLine()],
    receiptLines: [receiptLine()],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.MISSING_PO]);
  assert.strictEqual(result.summary.exceptions, 1);
});

test('classifies a bill line with no received quantity as MISSING_RECEIPT', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine()],
    poLines: [poLine()],
    receiptLines: [],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.MISSING_RECEIPT]);
});

test('classifies a bill quantity above received quantity as QTY_VARIANCE', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine({ quantity: 6, amount: 60 })],
    poLines: [poLine()],
    receiptLines: [receiptLine({ quantity: 5 })],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.QTY_VARIANCE]);
  assert.strictEqual(result.lines[0].quantityVariance, 1);
});

test('classifies a bill rate outside percent tolerance as RATE_VARIANCE', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine({ rate: 11, amount: 55 })],
    poLines: [poLine({ rate: 10 })],
    receiptLines: [receiptLine()],
    tolerances: {
      amountTolerance: 10,
      quantityTolerance: 0,
      ratePercentTolerance: 5
    }
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.RATE_VARIANCE]);
});

test('classifies amount variance beyond amount tolerance as AMOUNT_VARIANCE', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine({ amount: 50.50 })],
    poLines: [poLine({ amount: 50 })],
    receiptLines: [receiptLine()],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.AMOUNT_VARIANCE]);
});

test('allows amount variance inside configured tolerance', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine({ amount: 50.50 })],
    poLines: [poLine({ amount: 50 })],
    receiptLines: [receiptLine()],
    tolerances: {
      amountTolerance: 1,
      quantityTolerance: 0,
      ratePercentTolerance: 0
    }
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.MATCHED]);
});

test('classifies duplicate PO candidates as AMBIGUOUS_MATCH', function() {
  const result = matcher.matchBillLines({
    billLines: [billLine()],
    poLines: [
      poLine({ poLineKey: 'po-1:10' }),
      poLine({ poLineKey: 'po-1:10', lineId: '10-duplicate' })
    ],
    receiptLines: [receiptLine()],
    tolerances: DEFAULT_TOLERANCES
  });

  assert.deepStrictEqual(byStatus(result), [matcher.STATUS.AMBIGUOUS_MATCH]);
  assert.strictEqual(result.summary.ambiguous, 1);
});

test('normalizes raw NetSuite-style line values into comparable numbers and keys', function() {
  const normalized = matcher.normalizeBillLine({
    billId: 123,
    billTranId: 'VB1001',
    vendorId: 456,
    poId: 789,
    poTranId: 'PO1001',
    lineId: 3,
    itemId: 55,
    quantity: '2.00',
    rate: '$4.50',
    amount: '9.00'
  });

  assert.strictEqual(normalized.billId, '123');
  assert.strictEqual(normalized.poLineKey, '789:3');
  assert.strictEqual(normalized.quantity, 2);
  assert.strictEqual(normalized.rate, 4.5);
  assert.strictEqual(normalized.amount, 9);
});
