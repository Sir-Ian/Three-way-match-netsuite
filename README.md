Automate Payment SuiteApp
This project automates the process of applying customer payments in NetSuite using SuiteScript 2.x. It consists of Suitelet and ClientScript modules that work together to process payment CSV files uploaded to a specific NetSuite folder.

*Features
Suitelet (automate_payment (1).js, Automate_Payment(fix).js.js)):

Presents a UI form with a "Process Payments" button.
On button click, finds the most recent CSV file in a configured folder.
Parses the CSV for invoice numbers and amounts.
Attempts to apply payments to matching invoices for a customer.
Generates a CSV of unmatched payments if any are found.
ClientScript (ClientScript.js, Clientscript(New).js.js)):

Handles the button click and user confirmation.
Calls the Suitelet to trigger payment processing.
Displays alerts and handles responses, including opening unmatched payment CSVs if needed.

How It Works
User opens the Suitelet in NetSuite, which displays a form with a "Process Payments" button.
User clicks the button. The ClientScript confirms the action, then calls the Suitelet with a process=1 parameter.
Suitelet locates the latest CSV file in the designated folder, parses it, and attempts to apply payments.
If all payments match, a success message is shown. If not, an unmatched payments CSV is generated and the user is notified.

File Structure
Automate_Payment(fix).js, automate_payment (1).js: Suitelet scripts (main server-side logic).
ClientScript.js, Clientscript(New).js: ClientScript modules (browser-side logic).
.idea: Project settings for JetBrains IDEs.

Configuration
CSV Folder: The Suitelet looks for files in folder internal ID 1151660. Update this in the scripts if your folder ID differs.
CSV Format: The CSV must have headers Invoice Number and Amount.

*Usage

Deploy the Suitelet and ClientScript in NetSuite.
Upload a payment CSV to the configured folder.
Navigate to the Suitelet, review, and click "Process Payments".
Note: The scripts are written for NetSuite’s SuiteScript 2.x API and require deployment as Suitelet and ClientScript script records.

