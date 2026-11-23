
// ==================================================
// AML ALERTS MANAGEMENT
// Connects the Alerts frontend to the Flask API.
// ==================================================


// --------------------------------------------------
// 1. GLOBAL VARIABLES
// --------------------------------------------------

// Store the currently authenticated user's information.
let currentUser = null;

// Current page number.
let currentPage = 1;

// Number of alerts displayed per page.
const perPage = 10;

// Total pages returned by the backend.
let totalPages = 1;

// Store alerts currently displayed.
let alerts = [];

// Store the alert selected by the user.
let selectedAlert = null;


// --------------------------------------------------
// 2. GET HTML ELEMENTS
// --------------------------------------------------

const totalAlertsElement = document.getElementById("total-alerts");
const openAlertsElement = document.getElementById("open-alerts");
const highAlertsElement = document.getElementById("high-alerts");

const alertsTableBody = document.getElementById("alerts-table-body");

const accountFilter = document.getElementById("account-filter");
const statusFilter = document.getElementById("status-filter");
const severityFilter = document.getElementById("severity-filter");
const ruleFilter = document.getElementById("rule-filter");

const applyFiltersButton = document.getElementById("apply-filters");
const resetFiltersButton = document.getElementById("reset-filters");

const previousPageButton = document.getElementById("previous-page");
const nextPageButton = document.getElementById("next-page");
const pageInformation = document.getElementById("page-information");

const alertModal = document.getElementById("alert-modal");
const alertDetails = document.getElementById("alert-details");
const alertTransactionsBody = document.getElementById(
    "alert-transactions-body"
);

const closeAlertModalButton = document.getElementById(
    "close-alert-modal"
);

const createCaseButton = document.getElementById(
    "create-case-button"
);

const alertActionMessage = document.getElementById(
    "alert-action-message"
);
// Alert status management elements.
const alertStatusSection = document.getElementById(
    "alert-status-section"
);

const alertStatusSelect = document.getElementById(
    "alert-status-select"
);

const updateAlertStatusButton = document.getElementById(
    "update-alert-status-button"
);

const alertStatusMessage = document.getElementById(
    "alert-status-message"
);


// --------------------------------------------------
// 3. HELPER FUNCTION: ESCAPE HTML
// --------------------------------------------------

// Prevent unsafe values from being inserted as HTML.
function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];

    });

}


// --------------------------------------------------
// 4. HELPER FUNCTION: FORMAT DATE
// --------------------------------------------------

function formatDate(dateValue) {

    if (!dateValue) {
        return "N/A";
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    return date.toLocaleString();

}


// --------------------------------------------------
// 5. HELPER FUNCTION: DISPLAY MESSAGES
// --------------------------------------------------

function showMessage(element, message, isError = false) {

    element.textContent = message;

    element.style.color = isError ? "#dc2626" : "#15803d";

}
// --------------------------------------------------
// CHECK ALERT STATUS UPDATE PERMISSION
// --------------------------------------------------

function canManageAlertStatus() {

    return (
        currentUser &&
        [
            "Administrator",
            "Analyst/Investigator"
        ].includes(currentUser.role)
    );

}
// --------------------------------------------------
// LOAD CURRENT USER AND CHECK PERMISSIONS
// --------------------------------------------------

async function loadCurrentUser() {

    try {

        const response = await fetch("/auth/me");

        if (!response.ok) {
            throw new Error("Unable to retrieve current user.");
        }

        currentUser = await response.json();

        // Read-only Reviewers cannot create investigation cases.
        createCaseButton.style.display =
            canManageAlertStatus() ? "inline-block" : "none";

        // Only authorized users can update alert statuses.
        alertStatusSection.style.display =
            canManageAlertStatus() ? "block" : "none";

    } catch (error) {

        console.error("Current user error:", error);

        currentUser = null;

        createCaseButton.style.display = "none";

        alertStatusSection.style.display = "none";

    }

}

// --------------------------------------------------
// 6. LOAD ALERT SUMMARY
// --------------------------------------------------

// This request is not filtered.
// It calculates summary values from the first 100 alerts.

async function loadAlertSummary() {

    try {

        const response = await fetch(
            "/alerts/?page=1&per_page=100"
        );

        if (!response.ok) {
            throw new Error("Unable to load alert summary.");
        }

        const data = await response.json();

        const allAlerts = data.alerts || [];

        const total = data.pagination.total_records || 0;

        const open = allAlerts.filter(
            alert => alert.status === "OPEN"
        ).length;

        const high = allAlerts.filter(
            alert => alert.severity === "HIGH"
        ).length;

        totalAlertsElement.textContent = total;
        openAlertsElement.textContent = open;
        highAlertsElement.textContent = high;

    } catch (error) {

        console.error("Alert summary error:", error);

        totalAlertsElement.textContent = "-";
        openAlertsElement.textContent = "-";
        highAlertsElement.textContent = "-";

    }

}


// --------------------------------------------------
// 7. LOAD ALERTS FROM BACKEND
// --------------------------------------------------

async function loadAlerts() {

    try {

        alertsTableBody.innerHTML = `
            <tr>
                <td colspan="8">Loading alerts...</td>
            </tr>
        `;

        // Create API query parameters.
        const params = new URLSearchParams({

            page: currentPage,
            per_page: perPage

        });

        // Add account filter if provided.
        if (accountFilter.value.trim()) {

            params.append(
                "account",
                accountFilter.value.trim()
            );

        }

        // Add status filter.
        if (statusFilter.value) {

            params.append(
                "status",
                statusFilter.value
            );

        }

        // Add severity filter.
        if (severityFilter.value) {

            params.append(
                "severity",
                severityFilter.value
            );

        }

        // Add AML rule filter.
        if (ruleFilter.value) {

            params.append(
                "rule_code",
                ruleFilter.value
            );

        }

        // Send GET request to Flask.
        const response = await fetch(
            `/alerts/?${params.toString()}`
        );

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.message || "Unable to retrieve alerts."
            );

        }

        // Store alerts and pagination information.
        alerts = data.alerts || [];

        currentPage = data.pagination.page;
        totalPages = data.pagination.total_pages;

        // Display alerts.
        displayAlerts(alerts);

        // Update pagination controls.
        updatePagination();

    } catch (error) {

        console.error("Load alerts error:", error);

        alertsTableBody.innerHTML = `
            <tr>
                <td colspan="8">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

    }

}


// --------------------------------------------------
// 8. DISPLAY ALERTS IN TABLE
// --------------------------------------------------

function displayAlerts(alertList) {

    if (alertList.length === 0) {

        alertsTableBody.innerHTML = `
            <tr>
                <td colspan="8">No alerts found.</td>
            </tr>
        `;

        return;

    }

    alertsTableBody.innerHTML = alertList.map(alert => {

        return `

            <tr>

                <td>#${alert.id}</td>

                <td>
                    ${escapeHTML(alert.subject_account)}
                </td>

                <td>
                    ${escapeHTML(alert.rule.code)}
                </td>

                <td>
                    <span class="status-badge ${escapeHTML(
                        alert.severity.toLowerCase()
                    )}">
                        ${escapeHTML(alert.severity)}
                    </span>
                </td>

                <td>
                    ${escapeHTML(alert.reason)}
                </td>

                <td>
                    <span class="status-badge ${escapeHTML(
                        alert.status.toLowerCase()
                    )}">
                        ${escapeHTML(alert.status)}
                    </span>
                </td>

                <td>
                    ${escapeHTML(formatDate(alert.detected_at))}
                </td>

                <td>
                    <button
                        type="button"
                        class="view-alert-button"
                        data-alert-id="${alert.id}"
                    >
                        View
                    </button>
                </td>

            </tr>

        `;

    }).join("");

}


// --------------------------------------------------
// 9. UPDATE PAGINATION
// --------------------------------------------------

function updatePagination() {

    pageInformation.textContent =
        `Page ${currentPage} of ${totalPages}`;

    previousPageButton.disabled = currentPage <= 1;

    nextPageButton.disabled =
        totalPages === 0 || currentPage >= totalPages;

}


// --------------------------------------------------
// 10. VIEW ALERT DETAILS
// --------------------------------------------------

async function viewAlert(alertId) {

    try {

        alertDetails.innerHTML = "<p>Loading alert details...</p>";

        alertTransactionsBody.innerHTML = `
            <tr>
                <td colspan="6">Loading transactions...</td>
            </tr>
        `;

        alertActionMessage.textContent = "";
        alertStatusMessage.textContent = "";

        // Apply permissions every time an alert is opened.
        createCaseButton.style.display =
            canManageAlertStatus() ? "inline-block" : "none";

        alertStatusSection.style.display =
            canManageAlertStatus() ? "block" : "none";

        createCaseButton.disabled = false;

        updateAlertStatusButton.disabled = false;
        // Open the modal.
        alertModal.classList.remove("hidden");

        // Request one alert from Flask.
        const response = await fetch(`/alerts/${alertId}`);

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.message || "Unable to retrieve alert details."
            );

        }

        selectedAlert = data.alert;

        const alert = selectedAlert;

        // Display the alert's current status in the dropdown.
        alertStatusSelect.value = alert.status;

        // Disable status updates for unauthorized users.
        updateAlertStatusButton.disabled = !canManageAlertStatus();

        // Display alert information.
        alertDetails.innerHTML = `

            <div class="alert-information">

                <p>
                    <strong>Alert ID:</strong>
                    #${alert.id}
                </p>

                <p>
                    <strong>AML Rule:</strong>
                    ${escapeHTML(alert.rule.code)}
                </p>

                <p>
                    <strong>Rule Name:</strong>
                    ${escapeHTML(alert.rule.name)}
                </p>

                <p>
                    <strong>Account:</strong>
                    ${escapeHTML(alert.subject_account)}
                </p>

                <p>
                    <strong>Severity:</strong>
                    ${escapeHTML(alert.severity)}
                </p>

                <p>
                    <strong>Status:</strong>
                    ${escapeHTML(alert.status)}
                </p>

                <p>
                    <strong>Detected At:</strong>
                    ${escapeHTML(formatDate(alert.detected_at))}
                </p>

                <p>
                    <strong>Reason:</strong>
                    ${escapeHTML(alert.reason)}
                </p>

            </div>

        `;

        // Display matched transactions.
        displayAlertTransactions(alert.transactions || []);

        // Prevent duplicate case creation from the frontend
        // when this alert already has a case.
        // The alert API does not currently return case information,
        // so the backend remains responsible for duplicate protection.

    } catch (error) {

        console.error("Alert details error:", error);

        alertDetails.innerHTML = `
            <p>${escapeHTML(error.message)}</p>
        `;

        alertTransactionsBody.innerHTML = `
            <tr>
                <td colspan="6">Unable to load transactions.</td>
            </tr>
        `;

    }

}


// --------------------------------------------------
// 11. DISPLAY MATCHED TRANSACTIONS
// --------------------------------------------------

function displayAlertTransactions(transactions) {

    if (transactions.length === 0) {

        alertTransactionsBody.innerHTML = `
            <tr>
                <td colspan="6">No matched transactions.</td>
            </tr>
        `;

        return;

    }

    alertTransactionsBody.innerHTML = transactions.map(transaction => {

        return `

            <tr>

                <td>
                    ${escapeHTML(
                        transaction.external_transaction_id
                    )}
                </td>

                <td>
                    ${escapeHTML(transaction.sender_account)}
                </td>

                <td>
                    ${escapeHTML(transaction.receiver_account)}
                </td>

                <td>
                    ${escapeHTML(transaction.amount)}
                    ${escapeHTML(transaction.currency)}
                </td>

                <td>
                    ${escapeHTML(transaction.transaction_type)}
                </td>

                <td>
                    ${escapeHTML(
                        formatDate(transaction.transaction_timestamp)
                    )}
                </td>

            </tr>

        `;

    }).join("");

}


// --------------------------------------------------
// 12. CLOSE ALERT DETAILS MODAL
// --------------------------------------------------

function closeAlertModal() {

    alertModal.classList.add("hidden");

    selectedAlert = null;

}
// --------------------------------------------------
// UPDATE ALERT STATUS
// --------------------------------------------------

async function updateAlertStatus() {

    // 1. Check whether an alert is selected.
    if (!selectedAlert) {

        showMessage(
            alertStatusMessage,
            "Please select an alert first.",
            true
        );

        return;

    }

    // 2. Check user permissions.
    if (!canManageAlertStatus()) {

        showMessage(
            alertStatusMessage,
            "You do not have permission to update alerts.",
            true
        );

        return;

    }

    // Save these values before making API requests.
    const alertId = selectedAlert.id;

    const newStatus = alertStatusSelect.value;

    try {

        // Prevent repeated clicks.
        updateAlertStatusButton.disabled = true;

        showMessage(
            alertStatusMessage,
            "Updating alert status..."
        );

        // 3. Get the CSRF token.
        const csrfResponse = await fetch("/auth/csrf");

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.csrf_token) {

            throw new Error("Unable to obtain CSRF token.");

        }

        // 4. Send PATCH request to Flask.
        const response = await fetch(
            `/alerts/${alertId}`,
            {

                method: "PATCH",

                headers: {

                    "Content-Type": "application/json",

                    "X-CSRFToken": csrfData.csrf_token

                },

                body: JSON.stringify({

                    status: newStatus

                })

            }
        );

        const result = await response.json();

        // 5. Handle API errors.
        if (!response.ok) {

            throw new Error(
                result.message || "Alert status update failed."
            );

        }

        // 6. Refresh alert information and dashboard.
        await Promise.all([

            loadAlerts(),

            loadAlertSummary(),

            viewAlert(alertId)

        ]);

        // 7. Display the backend response.
        showMessage(
            alertStatusMessage,
            result.message || "Alert status updated successfully."
        );

    } catch (error) {

        console.error("Alert status update error:", error);

        showMessage(
            alertStatusMessage,
            error.message,
            true
        );

    } finally {

        updateAlertStatusButton.disabled =
            !canManageAlertStatus();

    }

}
// --------------------------------------------------
// CREATE INVESTIGATION CASE
// --------------------------------------------------

async function createInvestigationCase() {

    // Check whether an alert is selected.
    if (!selectedAlert) {

        showMessage(
            alertActionMessage,
            "Please select an alert first.",
            true
        );

        return;

    }

    // Check user permissions.
    if (
        !currentUser ||
        !["Administrator", "Analyst/Investigator"].includes(
            currentUser.role
        )
    ) {

        showMessage(
            alertActionMessage,
            "You do not have permission to create cases.",
            true
        );

        return;

    }

    try {

        createCaseButton.disabled = true;

        showMessage(
            alertActionMessage,
            "Creating investigation case..."
        );

        // Step 1: Get the CSRF token.
        const csrfResponse = await fetch("/auth/csrf");

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.csrf_token) {

            throw new Error("Unable to obtain CSRF token.");

        }

        // Step 2: Prepare case information.
        const caseData = {

            title:
                `Investigation of ${selectedAlert.rule.code} alert for ${selectedAlert.subject_account}`,

            priority: selectedAlert.severity

        };

        // Step 3: Send request to Flask.
        const response = await fetch(
            `/cases/from-alert/${selectedAlert.id}`,
            {

                method: "POST",

                headers: {

                    "Content-Type": "application/json",

                    "X-CSRFToken": csrfData.csrf_token

                },

                body: JSON.stringify(caseData)

            }
        );

        const result = await response.json();

        // Step 4: Handle errors.
        if (!response.ok) {

            if (response.status === 409) {

                showMessage(
                    alertActionMessage,
                    `A case already exists for this alert. Case ID: ${result.case_id}`,
                    true
                );

                return;

            }

            throw new Error(
                result.message || "Case creation failed."
            );

        }

        // Step 5: Display successful result.
        showMessage(
            alertActionMessage,
            `Investigation case #${result.case.id} created successfully.`
        );

        // Prevent duplicate submission from this modal.
        createCaseButton.disabled = true;

    } catch (error) {

        console.error("Create case error:", error);

        showMessage(
            alertActionMessage,
            error.message,
            true
        );

    } finally {

        // Re-enable the button unless creation succeeded.
        if (!alertActionMessage.textContent.includes("created successfully")) {

            createCaseButton.disabled = false;

        }

    }

}


// --------------------------------------------------
// 14. APPLY FILTERS
// --------------------------------------------------

applyFiltersButton.addEventListener("click", function() {

    currentPage = 1;

    loadAlerts();

});


// --------------------------------------------------
// 15. RESET FILTERS
// --------------------------------------------------

resetFiltersButton.addEventListener("click", function() {

    accountFilter.value = "";

    statusFilter.value = "";

    severityFilter.value = "";

    ruleFilter.value = "";

    currentPage = 1;

    loadAlerts();

});


// --------------------------------------------------
// 16. PREVIOUS PAGE
// --------------------------------------------------

previousPageButton.addEventListener("click", function() {

    if (currentPage > 1) {

        currentPage--;

        loadAlerts();

    }

});


// --------------------------------------------------
// 17. NEXT PAGE
// --------------------------------------------------

nextPageButton.addEventListener("click", function() {

    if (currentPage < totalPages) {

        currentPage++;

        loadAlerts();

    }

});


// --------------------------------------------------
// 18. OPEN ALERT DETAILS
// --------------------------------------------------

// Event delegation allows View buttons to work
// even after the table is refreshed.

alertsTableBody.addEventListener("click", function(event) {

    const button = event.target.closest(".view-alert-button");

    if (!button) {
        return;
    }

    const alertId = button.dataset.alertId;

    viewAlert(alertId);

});


// --------------------------------------------------
// 19. MODAL BUTTON EVENTS
// --------------------------------------------------

closeAlertModalButton.addEventListener(
    "click",
    closeAlertModal
);

createCaseButton.addEventListener(
    "click",
    createInvestigationCase
);
// Update alert status when the button is clicked.
updateAlertStatusButton.addEventListener(
    "click",
    updateAlertStatus
);

// Close modal when clicking outside its content.
alertModal.addEventListener("click", function(event) {

    if (event.target === alertModal) {

        closeAlertModal();

    }

});


// --------------------------------------------------
// 20. INITIALIZE ALERTS PAGE
// --------------------------------------------------
document.addEventListener("DOMContentLoaded", async function() {

    // Load the authenticated user's role first.
    await loadCurrentUser();

    // Then load alert information.
    await Promise.all([

        loadAlertSummary(),

        loadAlerts()

    ]);

});