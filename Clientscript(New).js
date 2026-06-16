/**
 * @NApiVersion 2.x
 * @NScriptType ClientScript
 */
define(['N/https', 'N/ui/dialog', 'N/url'], function(https, dialog, url) {

    function pageInit(context) {
        // This function can remain empty if not used, but is required as an entry point.
    }

    function startProcessing() {
        dialog.confirm({
            title: 'Confirm',
            message: 'Are you sure you want to process the payments?'
        }).then(function(result) {
            if (result) {
                // Show this dialog only after the user has confirmed.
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
            headers: {
                'Content-Type': 'application/json'
            }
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
                var csvFileUrl = url.resolveFile({ fileId: responseData.filename }); // Assuming you have the file ID.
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

// This file is now obsolete. Please use Automate_Payment_Client.js for the ClientScript logic.
