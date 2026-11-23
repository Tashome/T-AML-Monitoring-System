
// ============================================
// AML SYSTEM - TRANSACTIONS PAGE
// ============================================

const API_URL = "/transactions/";
const PER_PAGE = 10;

let currentPage = 1;
let totalPages = 1;

// Get page elements.
const tableBody = document.getElementById("transactions-table");
const searchInput = document.getElementById("transaction-search");
const typeFilter = document.getElementById("transaction-type");
const senderFilter = document.getElementById("sender-filter");
const receiverFilter = document.getElementById("receiver-filter");
const errorElement = document.getElementById("transaction-error");


// ============================================
// 1. LOAD TRANSACTIONS
// ============================================

async function loadTransactions() {

    errorElement.textContent = "";
    tableBody.textContent = "Loading transactions...";

    // Build API query parameters.
    const params = new URLSearchParams({
        page: currentPage,
        per_page: PER_PAGE
    });

    const search = searchInput.value.trim();
    const type = typeFilter.value;
    const sender = senderFilter.value.trim();
    const receiver = receiverFilter.value.trim();

    if (search) params.set("search", search);
    if (type) params.set("type", type);
    if (sender) params.set("sender", sender);
    if (receiver) params.set("receiver", receiver);

    try {

        const response = await fetch(
            `${API_URL}?${params.toString()}`,
            { credentials: "same-origin" }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Unable to load transactions.");
        }

        // Read the exact response structure from your API.
        const transactions = data.transactions || [];
        const pagination = data.pagination || {};

        totalPages = pagination.total_pages || 0;

        document.getElementById("transaction-results").textContent =
            `${pagination.total_records || 0} records found`;

        document.getElementById("page-number").textContent =
            `Page ${pagination.page || currentPage} of ${totalPages}`;

        renderTransactions(transactions);

        // Update pagination buttons.
        document.getElementById("previous-page").disabled =
            currentPage <= 1;

        document.getElementById("next-page").disabled =
            currentPage >= totalPages;

    } catch (error) {

        tableBody.textContent = "Unable to load transactions.";
        errorElement.textContent = error.message;

    }
}


// ============================================
// 2. DISPLAY TRANSACTION TABLE
// ============================================

function renderTransactions(transactions) {

    tableBody.replaceChildren();

    if (transactions.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 8;
        cell.textContent = "No transactions found.";

        row.appendChild(cell);
        tableBody.appendChild(row);

        return;
    }

    transactions.forEach(transaction => {

        const row = document.createElement("tr");

        const date = transaction.transaction_timestamp
            ? new Date(
                transaction.transaction_timestamp
              ).toLocaleString()
            : "-";

        const values = [
            transaction.external_transaction_id,
            transaction.sender_account,
            transaction.receiver_account,
            `${transaction.currency} ${transaction.amount}`,
            transaction.transaction_type,
            transaction.channel || "-",
            date
        ];

        // Create cells safely using textContent.
        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = value ?? "-";

            row.appendChild(cell);

        });

        // Details button.
        const actionCell = document.createElement("td");
        const button = document.createElement("button");

        button.textContent = "View";
        button.className = "view-button";

        button.addEventListener("click", () => {
            showTransactionDetails(transaction);
        });

        actionCell.appendChild(button);
        row.appendChild(actionCell);

        tableBody.appendChild(row);

    });
}


// ============================================
// 3. SHOW TRANSACTION DETAILS
// ============================================

function showTransactionDetails(transaction) {

    const details = document.getElementById(
        "transaction-details"
    );

    details.replaceChildren();

    const fields = [
        ["Database ID", transaction.id],
        ["Transaction ID", transaction.external_transaction_id],
        ["Sender Account", transaction.sender_account],
        ["Receiver Account", transaction.receiver_account],
        ["Amount", `${transaction.currency} ${transaction.amount}`],
        ["Transaction Type", transaction.transaction_type],
        ["Channel", transaction.channel],
        ["Timestamp", transaction.transaction_timestamp]
    ];

    fields.forEach(([label, value]) => {

        const paragraph = document.createElement("p");
        const strong = document.createElement("strong");

        strong.textContent = `${label}: `;
        paragraph.appendChild(strong);
        paragraph.appendChild(
            document.createTextNode(value ?? "-")
        );

        details.appendChild(paragraph);

    });

    document.getElementById(
        "transaction-modal"
    ).classList.remove("hidden");

}

// 4. Load transaction summary from the dashboard API
async function loadTransactionSummary() {
    try {
        const response = await fetch("/dashboard/summary", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error("Could not load transaction summary.");
        }

        const data = await response.json();

        // Display total transactions
        document.getElementById("total-transactions").textContent =
            data.totalTransactions ?? 0;

        // Initialize all transaction types
        const counts = {
            TRANSFER: 0,
            PAYMENT: 0,
            DEPOSIT: 0,
            WITHDRAWAL: 0
        };

        // Read transaction counts returned by the backend
        const groups = data.transactionsByType || [];

        if (Array.isArray(groups)) {
            groups.forEach(item => {
                const type = String(
                    item.transactionType ??
                    item.type ??
                    item.transaction_type ??
                    ""
                ).trim().toUpperCase();

                if (Object.prototype.hasOwnProperty.call(counts, type)) {
                    counts[type] = Number(item.count ?? 0);
                }
            });
        }

        // Display each transaction type count
        document.getElementById("transfer-count").textContent =
            counts.TRANSFER;

        document.getElementById("payment-count").textContent =
            counts.PAYMENT;

        document.getElementById("deposit-count").textContent =
            counts.DEPOSIT;

        document.getElementById("withdrawal-count").textContent =
            counts.WITHDRAWAL;

    } catch (error) {
        console.error("Transaction summary error:", error);
    }
}

// ============================================
// 5. SEARCH AND FILTER
// ============================================

document.getElementById("filter-button").addEventListener(
    "click",
    () => {
        currentPage = 1;
        loadTransactions();
    }
);


// Search when Enter is pressed.
searchInput.addEventListener("keydown", event => {

    if (event.key === "Enter") {
        currentPage = 1;
        loadTransactions();
    }

});


// ============================================
// 6. RESET FILTERS
// ============================================

document.getElementById("reset-button").addEventListener(
    "click",
    () => {

        searchInput.value = "";
        typeFilter.value = "";
        senderFilter.value = "";
        receiverFilter.value = "";

        currentPage = 1;

        loadTransactions();

    }
);


// ============================================
// 7. PAGINATION
// ============================================

document.getElementById("previous-page").addEventListener(
    "click",
    () => {

        if (currentPage > 1) {
            currentPage--;
            loadTransactions();
        }

    }
);


document.getElementById("next-page").addEventListener(
    "click",
    () => {

        if (currentPage < totalPages) {
            currentPage++;
            loadTransactions();
        }

    }
);


// ============================================
// 8. CLOSE DETAILS POPUP
// ============================================

document.getElementById("close-modal").addEventListener(
    "click",
    () => {

        document.getElementById(
            "transaction-modal"
        ).classList.add("hidden");

    }
);


// Close popup when clicking outside the content.
document.getElementById("transaction-modal").addEventListener(
    "click",
    event => {

        if (event.target.id === "transaction-modal") {
            event.currentTarget.classList.add("hidden");
        }

    }
);


// ============================================
// 9. INITIALIZE PAGE
// ============================================

document.addEventListener("DOMContentLoaded", () => {

    loadTransactions();
    loadTransactionSummary();

});

// ============================================
// 10. CSV TRANSACTION IMPORT
// ============================================

// Get CSV upload form elements.
const csvUploadForm = document.getElementById("csv-upload-form");
const csvFileInput = document.getElementById("csv-file");
const csvUploadButton = document.getElementById("csv-upload-button");
const csvUploadMessage = document.getElementById("csv-upload-message");


// Handle CSV upload form submission.
csvUploadForm.addEventListener("submit", async (event) => {

    // Prevent the browser from refreshing the page.
    event.preventDefault();

    // Get the selected CSV file.
    const file = csvFileInput.files[0];

    if (!file) {
        csvUploadMessage.textContent = "Please select a CSV file.";
        return;
    }

    // Check the file extension.
    if (!file.name.toLowerCase().endsWith(".csv")) {
        csvUploadMessage.textContent = "Please select a valid CSV file.";
        return;
    }

    // Disable the button while uploading.
    csvUploadButton.disabled = true;
    csvUploadButton.textContent = "Uploading...";
    csvUploadMessage.textContent = "Uploading CSV file...";

    try {

        // Step 1: Get the CSRF token.
        const csrfResponse = await fetch("/auth/csrf", {
            method: "GET",
            credentials: "same-origin"
        });

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok) {
            throw new Error(
                csrfData.message || "Could not obtain CSRF token."
            );
        }

        // Step 2: Prepare the CSV file.
        const formData = new FormData();

        // The field name "file" matches your Flask backend.
        formData.append("file", file);

        // Step 3: Send the CSV file to the existing API.
        const uploadResponse = await fetch("/transactions/import", {
            method: "POST",
            credentials: "same-origin",

            headers: {
                "X-CSRFToken": csrfData.csrf_token
            },

            body: formData
        });

        const result = await uploadResponse.json();

        if (!uploadResponse.ok) {
            throw new Error(
                result.message || "CSV import failed."
            );
        }

        // Step 4: Display the API response.
        csvUploadMessage.textContent =
            result.message || "CSV imported successfully.";

        // Step 5: Clear the selected file.
        csvUploadForm.reset();

        // Step 6: Refresh the transaction table and summary.
        currentPage = 1;

        await loadTransactions();
        await loadTransactionSummary();

    } catch (error) {

        csvUploadMessage.textContent = error.message;

    } finally {

        // Enable the upload button again.
        csvUploadButton.disabled = false;
        csvUploadButton.textContent = "Upload CSV";

    }

});
