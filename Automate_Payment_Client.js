/**
 * @NApiVersion 2.x
 * @NScriptType ClientScript
 * @description ClientScript for Automate Payment Suitelet
 */
define(['N/https', 'N/ui/dialog', 'N/url'], function(https, dialog, url) {
    function pageInit(context) {
        // Required entry point, can be left empty.
    }

    function startProcessing() {
        dialog.confirm({
            title: 'Confirm',
            message: 'Are you sure you want to process the payments?'
        }).then(function(result) {
            if (result) {
                dialog.alert({
                    title: 'Processing',
                    message: 'Payment processing has started. Please wait.'
                });
                processPayments();
            }
        }).catch(function(error) {
            console.error('Dialog Error:', error.toString());
            alert('An error occurred during confirmation. See browser console.');
        });
    }

    function processPayments() {
        var suiteletUrl = url.resolveScript({
            scriptId: 'customscript_auto_payment',
            deploymentId: 'customdeploy_auto_payment',
            params: { process: '1' }
        });
        https.get({
            url: suiteletUrl,
            headers: { 'Content-Type': 'application/json' }
        }).then(function(response) {
            if(response && response.code === 200) {
                handleResponse(response);
            } else {
                handleError('Received non-200 response from suitelet: ' + response.code);
            }
        }).catch(function(error) {
            handleError('HTTP GET Error: ' + error.toString());
        });
    }

    function handleResponse(response) {
        var responseData = JSON.parse(response.body);
        switch (responseData.status) {
            case 'success':
                alert(responseData.message);
                break;
            case 'warning':
                var csvFileUrl = url.resolveFile({ fileId: responseData.filename });
                window.open(csvFileUrl, '_blank');
                alert(responseData.message);
                break;
            case 'error':
            default:
                console.error('HandleResponse Error:', responseData.message);
                alert('An error occurred during processing: ' + responseData.message);
                break;
        }
    }

    function handleError(error) {
        console.error('Error:', error);
        alert('Error during processing: ' + error);
    }

    return {
        pageInit: pageInit,
        startProcessing: startProcessing
    };
});
