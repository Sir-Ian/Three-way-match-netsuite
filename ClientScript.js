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
                processPayments();
            }
        }).catch(function(error) {
            console.error('Dialog Error:', error);
        });
    }

    function processPayments() {
        // Inform the user that processing has started.
        dialog.alert({
            title: 'Processing',
            message: 'Payment processing has started. Please wait.'
        });

        var suiteletUrl = url.resolveScript({
            scriptId: 'customscript_auto_payment',
            deploymentId: 'customdeploy_auto_payment',
            params: { process: '1' }
        });

        console.log('Suitelet URL:', suiteletUrl);

        https.get({ 
            url: suiteletUrl,
            headers: {
                'Content-Type': 'application/json'
            }
        }).then(function(response) {
            if(response && response.code === 200) {
                console.log('Success Response:', JSON.stringify(response));
                handleResponse(response);
            } else {
                console.log('Failure Response:', JSON.stringify(response));
                handleError('Received non-200 response from suitelet.');
            }
        }).catch(function(error) {
            console.error('HTTP GET Error:', error);
            handleError('Error during processing. See browser console.');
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
        alert('Error during processing. See browser console.');
    }

    return {
        pageInit: pageInit,
        startProcessing: startProcessing
    };
});

// This file is now obsolete. Please use Automate_Payment_Client.js for the ClientScript logic.
