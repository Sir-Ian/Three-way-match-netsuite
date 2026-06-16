const assert = require('assert');
const fs = require('fs');
const path = require('path');

const suiteletPath = path.join(__dirname, '..', 'AP_Three_Way_Match_Suitelet.js');
const libPath = path.join(__dirname, '..', 'AP_Three_Way_Match_Lib.js');
const suiteletSource = fs.readFileSync(suiteletPath, 'utf8');
const libSource = fs.readFileSync(libPath, 'utf8');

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

test('Suitelet is read-only and does not include record write APIs', function() {
  const blockedPatterns = [
    /record\.save\s*\(/,
    /\.save\s*\(/,
    /record\.submitFields\s*\(/,
    /record\.create\s*\(/,
    /record\.delete\s*\(/,
    /record\.transform\s*\(/,
    /approvalstatus/i,
    /custbody.*hold/i
  ];

  blockedPatterns.forEach(function(pattern) {
    assert.strictEqual(
      pattern.test(suiteletSource),
      false,
      'Suitelet contains blocked write or approval pattern: ' + pattern
    );
  });
});

test('Suitelet exposes the planned filter fields and result columns', function() {
  [
    'custpage_vendor',
    'custpage_start_date',
    'custpage_end_date',
    'custpage_bill_status',
    'custpage_amount_tolerance',
    'custpage_quantity_tolerance',
    'custpage_rate_percent_tolerance',
    'custpage_results',
    'Bill',
    'Vendor',
    'Purchase Order',
    'Item',
    'Bill Qty',
    'Received Qty',
    'PO Rate',
    'Bill Rate',
    'Amount Variance',
    'Status'
  ].forEach(function(expectedText) {
    assert.ok(
      suiteletSource.indexOf(expectedText) !== -1,
      'Suitelet missing expected text: ' + expectedText
    );
  });
});

test('Suitelet loads data through search APIs and delegates matching to the library', function() {
  assert.ok(suiteletSource.indexOf('search.create') !== -1, 'Expected search.create usage');
  assert.ok(suiteletSource.indexOf('matchLib.matchBillLines') !== -1, 'Expected matchLib.matchBillLines usage');
  assert.ok(suiteletSource.indexOf('AP_Three_Way_Match_Lib') !== -1, 'Expected library dependency');
});

test('SuiteScript files use conservative SuiteScript 2.x module and field conventions', function() {
  assert.ok(
    /^\/\*\*[\s\S]*?\*\/\s*define\(\[/m.test(libSource),
    'Library should use a direct SuiteScript define([...], function...) wrapper'
  );
  assert.strictEqual(libSource.indexOf('module.exports'), -1, 'Library should not contain Node module.exports branch');
  assert.strictEqual(libSource.indexOf('typeof define'), -1, 'Library should not contain UMD define detection');
  assert.strictEqual(libSource.indexOf('Number.EPSILON'), -1, 'Library should not depend on ES6 Number.EPSILON');
  assert.strictEqual(
    suiteletSource.indexOf('serverWidget.FieldType.PERCENT'),
    -1,
    'Suitelet should use FLOAT for percent-like input instead of relying on FieldType.PERCENT'
  );
  assert.ok(suiteletSource.indexOf('search.Type.VENDOR_BILL') !== -1, 'Expected search.Type.VENDOR_BILL');
  assert.ok(suiteletSource.indexOf('search.Type.PURCHASE_ORDER') !== -1, 'Expected search.Type.PURCHASE_ORDER');
  assert.ok(suiteletSource.indexOf('search.Type.ITEM_RECEIPT') !== -1, 'Expected search.Type.ITEM_RECEIPT');
});
