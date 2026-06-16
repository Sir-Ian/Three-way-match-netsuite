/**
 * @NApiVersion 2.x
 * @NScriptType Suitelet
 * @description Suitelet for automating customer payment application from CSV in NetSuite.
 */
define(['N/file', 'N/encode', 'N/search', 'N/record', 'N/ui/serverWidget', 'N/url', 'N/runtime', 'N/log', 'N/format'], 
function(file, encode, search, record, serverWidget, url, runtime, log, format) {
    function onRequest(context) {
        log.debug('onRequest started', 'Method: ' + context.request.method);   
        try {
            if (context.request.method === 'GET' && !context.request.parameters.process) {
                var form = serverWidget.createForm({
                    title: 'Automate Make Payments'
                });
                form.addButton({
                    id: 'custpage_process_payments',
                    label: 'Process Payments',
                    functionName: 'startProcessing'
                });
                form.clientScriptModulePath = './Automate_Payment_Client';
                context.response.writePage(form);
            } else {
                var mostRecentFile = findMostRecentFile();
                if (!mostRecentFile) {
                    context.response.write('<script>alert("No recent file found."); window.history.back();</script>');
                    return;
                }
                var csvData = parseCSVData(mostRecentFile);
                var transactionDate = extractDateFromFileName(mostRecentFile.name);
                var unmatchedPayments = createOrUpdatePayments(csvData.data, mostRecentFile, transactionDate, context);
                if (unmatchedPayments.length > 0) {
                    createUnmatchedCSV(unmatchedPayments, mostRecentFile);
                    context.response.write('<script>alert("Payments processed with unmatched payments. Please check the unmatched CSV."); window.history.back();</script>');
                } else {
                    context.response.write('<script>alert("All payments have been processed successfully."); window.history.back();</script>');
                }
            }
        } catch (error) {
            log.error('onRequest Error', error.toString());
            context.response.write('<script>alert("An error occurred. Please check the server-side logs for more details."); window.history.back();</script>');
        }
    }

    function findMostRecentFile() {
        var folderInternalId = '1151660';
        var fileSearchObj = search.create({
            type: 'file',
            columns: [
                search.createColumn({ name: 'name', sort: search.Sort.DESC }),
                'created'
            ],
            filters: [['folder', 'anyof', folderInternalId]]
        });
        var searchResult = fileSearchObj.run().getRange(0, 1);
        if (searchResult.length > 0) {
            var fileId = searchResult[0].id;
            if (fileId) {
                return file.load({id: fileId});
            } else {
                return null;
            }
        } else {
            return null;
        }
    }

    function extractCustomerIdFromTitle(title) {
        var parts = title.split(' ');
        return parts.length > 0 ? parts[0] : null;
    }

    function extractDateFromFileName(fileName) {
        var datePattern = /(\d{4})(\d{2})(\d{2})/;
        var dateMatch = fileName.match(datePattern);
        if (!dateMatch) {
            throw new Error('Unable to extract date from the filename');
        }
        var year = parseInt(dateMatch[1], 10);
        var month = parseInt(dateMatch[2], 10) - 1;
        var day = parseInt(dateMatch[3], 10);
        return new Date(year, month, day);
    }

    function parseCSVData(fileObj) {
        var parsedData = [];
        var csvContent = encode.convert({
            string: fileObj.getContents(),
            inputEncoding: encode.Encoding.UTF_8,
            outputEncoding: encode.Encoding.UTF_8
        });
        var lines = csvContent.trim().split(/\r?\n/);
        var headers = lines[0].split(',');
        var invoiceNumberIndex = headers.indexOf('Invoice Number');
        var amountIndex = headers.indexOf('Amount');
        if (invoiceNumberIndex === -1 || amountIndex === -1) {
            throw new Error('One or more required headers not found in the CSV file.');
        }
        for (var i = 1; i < lines.length; i++) {
            var row = lines[i].split(',');
            parsedData.push({
                rowNumber: i,
                invoiceNumber: row[invoiceNumberIndex],
                amount: parseFloat(row[amountIndex])
            });
        }
        return { headers: headers, data: parsedData };
    }

    function createOrUpdatePayments(payments, mostRecentFile, transactionDate, context) {
        if (!payments || payments.length === 0) {
            throw new Error('No payments provided.');
        }
        var customerId = extractCustomerIdFromTitle(mostRecentFile.name);
        if (!customerId) {
            throw new Error("Couldn't extract customer ID from file title");
        }
        var newPayment = record.create({
            type: record.Type.CUSTOMER_PAYMENT,
            isDynamic: true
        });
        newPayment.setValue({ fieldId: 'customer', value: customerId });
        newPayment.setValue({ fieldId: 'trandate', value: transactionDate });
        var unmatchedPayments = [];
        var invoiceLines = [];
        var lineCount = newPayment.getLineCount({ sublistId: 'apply' });
        for (var i = 0; i < lineCount; i++) {
            newPayment.selectLine({ sublistId: 'apply', line: i });
            var refNum = newPayment.getCurrentSublistValue({ sublistId: 'apply', fieldId: 'refnum' });
            var dueAmount = newPayment.getCurrentSublistValue({ sublistId: 'apply', fieldId: 'due' });
            invoiceLines.push({ refNum: refNum, dueAmount: parseFloat(dueAmount), line: i });
        }
        var invoiceLinesMap = invoiceLines.reduce(function(map, line) {
            var key = line.refNum + "_" + line.dueAmount;
            map[key] = line;
            return map;
        }, {});
        payments.forEach(function(csvPayment) {
            var key = csvPayment.invoiceNumber + "_" + parseFloat(csvPayment.amount);
            var matchedLine = invoiceLinesMap[key];
            if (matchedLine) {
                newPayment.selectLine({ sublistId: 'apply', line: matchedLine.line });
                newPayment.setCurrentSublistValue({ sublistId: 'apply', fieldId: 'apply', value: true });
                newPayment.setCurrentSublistValue({ sublistId: 'apply', fieldId: 'amount', value: csvPayment.amount });
                newPayment.commitLine({ sublistId: 'apply' });
            } else {
                unmatchedPayments.push(csvPayment);
            }
        });
        var paymentId = newPayment.save();
        return unmatchedPayments;
    }

    function createUnmatchedCSV(payments, mostRecentFile) {
        if (payments.length === 0) return;
        var csvString = formatPaymentsToCSV(payments);
        var csvFile = file.create({
            name: 'unmatched_payments_' + mostRecentFile.name,
            fileType: file.Type.CSV,
            contents: csvString,
            folder: mostRecentFile.folder,
            isOnline: false
        });
        csvFile.save();
    }

    function formatPaymentsToCSV(payments) {
        var headers = ['Row Number', 'Invoice Number', 'Amount'];
        var csvString = headers.join(',') + '\n';
        payments.forEach(function(payment) {
            csvString += [payment.rowNumber, payment.invoiceNumber, payment.amount].join(',') + '\n';
        });
        return csvString;
    }

    return {
        onRequest: onRequest
    };
});
