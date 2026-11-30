
// ==================================================
// LINK ANALYSIS FRONTEND
// Connects the Link Analysis page to the Flask API
// ==================================================


// --------------------------------------------------
// 1. GET HTML ELEMENTS
// --------------------------------------------------

const linkAnalysisForm = document.getElementById(
    "link-analysis-form"
);

const accountIdInput = document.getElementById(
    "account-id"
);

const startDateInput = document.getElementById(
    "start-date"
);

const endDateInput = document.getElementById(
    "end-date"
);

const analyzeButton = document.getElementById(
    "analyze-button"
);

const analysisMessage = document.getElementById(
    "analysis-message"
);

const totalCounterparties = document.getElementById(
    "total-counterparties"
);

const totalTransactions = document.getElementById(
    "total-transactions"
);

const incomingAmount = document.getElementById(
    "incoming-amount"
);

const outgoingAmount = document.getElementById(
    "outgoing-amount"
);

const linkTableBody = document.getElementById(
    "link-table-body"
);

// --------------------------------------------------
// INVESTIGATION HISTORY ELEMENTS
// --------------------------------------------------

const historyBackButton = document.getElementById(
    "history-back-button"
);

const historyForwardButton = document.getElementById(
    "history-forward-button"
);

const investigationHistoryList = document.getElementById(
    "investigation-history-list"
);

// --------------------------------------------------
// INVESTIGATION HISTORY STATE
// --------------------------------------------------

let investigationHistory = [];

let historyIndex = -1;

// --------------------------------------------------
// UPDATE INVESTIGATION HISTORY UI
// --------------------------------------------------

function updateInvestigationHistoryUI() {

    // Update the Back button
    historyBackButton.disabled = historyIndex <= 0;

    // Update the Forward button
    historyForwardButton.disabled =
        historyIndex >= investigationHistory.length - 1;

    // Clear the existing history list
    investigationHistoryList.innerHTML = "";

    // Show message if history is empty
    if (investigationHistory.length === 0) {

        investigationHistoryList.innerHTML =
            "<li>No accounts explored yet.</li>";

        return;
    }

    // Display every account in the history
    investigationHistory.forEach((accountId, index) => {

        const listItem = document.createElement("li");

        const button = document.createElement("button");

        button.type = "button";

        button.textContent = accountId;

        // Highlight the currently explored account
        if (index === historyIndex) {

            button.classList.add("active-history");

        }

        // Navigate to the selected history entry
        button.addEventListener("click", function () {

            navigateToHistoryIndex(index);

        });

        listItem.appendChild(button);

        investigationHistoryList.appendChild(listItem);

    });

}

// --------------------------------------------------
// RECORD ACCOUNT IN INVESTIGATION HISTORY
// --------------------------------------------------

function recordAccountHistory(accountId) {

    // Ignore empty account IDs
    if (!accountId) {
        return;
    }

    // Avoid recording the same current account twice
    if (
        investigationHistory[historyIndex] === accountId
    ) {
        return;
    }

    // Remove forward history if a new path is explored
    if (historyIndex < investigationHistory.length - 1) {

        investigationHistory = investigationHistory.slice(
            0,
            historyIndex + 1
        );

    }

    // Add the new account
    investigationHistory.push(accountId);

    // Move the history pointer to the latest entry
    historyIndex = investigationHistory.length - 1;

    // Refresh the history interface
    updateInvestigationHistoryUI();

}

// --------------------------------------------------
// NAVIGATE THROUGH INVESTIGATION HISTORY
// --------------------------------------------------

function navigateToHistoryIndex(index) {

    // Check whether the requested position is valid
    if (
        index < 0 ||
        index >= investigationHistory.length
    ) {
        return;
    }

    // Update the current history position
    historyIndex = index;

    // Get the account at the selected history position
    const accountId = investigationHistory[historyIndex];

    // Load the selected account's analysis
    loadLinkAnalysis(accountId);

    // Update the history interface
    updateInvestigationHistoryUI();

}


// --------------------------------------------------
// GO BACK IN INVESTIGATION HISTORY
// --------------------------------------------------

function goBackInInvestigationHistory() {

    if (historyIndex > 0) {

        navigateToHistoryIndex(historyIndex - 1);

    }

}


// --------------------------------------------------
// GO FORWARD IN INVESTIGATION HISTORY
// --------------------------------------------------

function goForwardInInvestigationHistory() {

    if (historyIndex < investigationHistory.length - 1) {

        navigateToHistoryIndex(historyIndex + 1);

    }

}

// --------------------------------------------------
// 2. ESCAPE HTML
// --------------------------------------------------

// Prevent database values from being interpreted as HTML.
function escapeHTML(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}


// --------------------------------------------------
// 3. FORMAT MONEY
// --------------------------------------------------

// Format an amount for display.
// This is only for presentation, not financial calculation.
function formatAmount(amount, currency) {

    const number = Number(amount);

    if (!Number.isFinite(number)) {
        return `${escapeHTML(amount)} ${escapeHTML(currency)}`;
    }

    return `${number.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })} ${escapeHTML(currency)}`;
}


// --------------------------------------------------
// 4. DISPLAY INCOMING AND OUTGOING TOTALS
// --------------------------------------------------

function displayDirectionTotals(totals) {

    // Get incoming totals
    const incoming = totals.INCOMING || {};

    // Get outgoing totals
    const outgoing = totals.OUTGOING || {};

    // Convert currency totals into readable text
    const incomingLines = Object.entries(incoming).map(
        ([currency, data]) => {
            return formatAmount(
                data.total_amount,
                currency
            );
        }
    );

    const outgoingLines = Object.entries(outgoing).map(
        ([currency, data]) => {
            return formatAmount(
                data.total_amount,
                currency
            );
        }
    );

    // Display the results
    incomingAmount.innerHTML = incomingLines.length
        ? incomingLines.map(escapeHTML).join("<br>")
        : "0";

    outgoingAmount.innerHTML = outgoingLines.length
        ? outgoingLines.map(escapeHTML).join("<br>")
        : "0";
}


// --------------------------------------------------
// 5. DISPLAY SUMMARY CARDS
// --------------------------------------------------

function displayLinkSummary(data) {

    totalCounterparties.textContent =
        data.total_counterparties ?? 0;

    totalTransactions.textContent =
        data.total_transactions ?? 0;

    displayDirectionTotals(
        data.totals_by_direction || {}
    );
}


// --------------------------------------------------
// 6. DISPLAY ACCOUNT RELATIONSHIPS
// --------------------------------------------------

function displayLinks(links) {

    // Clear the previous table
    linkTableBody.innerHTML = "";

    // Check whether relationships exist
    if (!links || links.length === 0) {

        linkTableBody.innerHTML = `
            <tr>
                <td colspan="5">
                    No direct account relationships found.
                </td>
            </tr>
        `;

        return;
    }

    // Display every counterparty
    links.forEach(link => {

        const directionClass =
            link.direction === "OUTGOING"
                ? "direction-outgoing"
                : "direction-incoming";

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <button
                    type="button"
                    class="account-link-button"
                    data-account-id="${escapeHTML(link.counterparty)}">
                    ${escapeHTML(link.counterparty)}
                </button>
            </td>

            <td class="${directionClass}">
                ${escapeHTML(link.direction)}
            </td>

            <td>${escapeHTML(link.transaction_count)}</td>

            <td>${escapeHTML(link.currency)}</td>

            <td>
                ${formatAmount(
                    link.total_amount,
                    link.currency
                )}
            </td>
        `;
        // Make the account ID button clickable
        row.querySelector(".account-link-button")
            .addEventListener("click", function () {

                const selectedAccount = this.dataset.accountId;

                navigateToAccount(selectedAccount);
            });

        linkTableBody.appendChild(row);
    });
}



// --------------------------------------------------
// 7. DISPLAY ACCOUNT RELATIONSHIP DIAGRAM
// --------------------------------------------------

function renderLinkDiagram(data) {

    const diagram = document.getElementById("link-diagram");

    const links = data.links || [];

    // Show a message if no relationships exist.
    if (links.length === 0) {
        diagram.innerHTML = `
            <p>No direct relationships to visualize.</p>
        `;
        return;
    }

    // ------------------------------------------
    // 1. DIAGRAM DIMENSIONS
    // ------------------------------------------

    const width = 1000;
    const rowHeight = 125;

    const height = Math.max(300, links.length * rowHeight);

    const centerX = 180;
    const counterpartyX = 790;

    const centerY = height / 2;

    // ------------------------------------------
    // 2. CREATE SVG
    // ------------------------------------------

    let svg = `
        <svg viewBox="0 0 ${width} ${height}"
             width="100%"
             style="min-width: 750px;"
             xmlns="http://www.w3.org/2000/svg">

            <defs>

                <marker id="outgoing-arrow"
                        markerWidth="10"
                        markerHeight="10"
                        refX="8"
                        refY="3"
                        orient="auto">
                    <path d="M0,0 L0,6 L9,3 z"
                          fill="#dc2626"/>
                </marker>

                <marker id="incoming-arrow"
                        markerWidth="10"
                        markerHeight="10"
                        refX="8"
                        refY="3"
                        orient="auto">
                    <path d="M0,0 L0,6 L9,3 z"
                          fill="#16a34a"/>
                </marker>

            </defs>

            <!-- Selected account -->
            <rect x="50"
                  y="${centerY - 40}"
                  width="260"
                  height="80"
                  rx="12"
                  fill="#2563eb"/>

            <text x="${centerX}"
                  y="${centerY + 6}"
                  text-anchor="middle"
                  fill="white"
                  font-size="18"
                  font-weight="bold">
                ${escapeHTML(data.account_id)}
            </text>
    `;

    // ------------------------------------------
    // 3. DRAW COUNTERPARTIES
    // ------------------------------------------

    links.forEach((link, index) => {

        // Calculate vertical position.
        const nodeY = (index + 0.5) * (height / links.length);

        const outgoing = link.direction === "OUTGOING";

        const color = outgoing ? "#dc2626" : "#16a34a";

        const arrow = outgoing
            ? "outgoing-arrow"
            : "incoming-arrow";

        // Correct arrow direction.
        const x1 = outgoing ? 310 : counterpartyX - 130;
        const y1 = outgoing ? centerY : nodeY;

        const x2 = outgoing ? counterpartyX - 130 : 310;
        const y2 = outgoing ? nodeY : centerY;

        // Draw connection line.
        svg += `
            <line
                x1="${x1}"
                y1="${y1}"
                x2="${x2}"
                y2="${y2}"
                stroke="${color}"
                stroke-width="3"
                marker-end="url(#${arrow})"
            />
        `;

        // Draw clickable counterparty node.
        svg += `
            <rect
                class="account-node"
                data-account-id="${escapeHTML(link.counterparty)}"
                x="${counterpartyX - 130}"
                y="${nodeY - 35}"
                width="260"
                height="70"
                rx="10"
                fill="${color}"
                style="cursor: pointer;"
            />

            <text
                class="account-node-label"
                data-account-id="${escapeHTML(link.counterparty)}"
                x="${counterpartyX}"
                y="${nodeY + 6}"
                text-anchor="middle"
                fill="white"
                font-size="17"
                font-weight="bold"
                style="cursor: pointer;">
                ${escapeHTML(link.counterparty)}
            </text>
        `;

        // Display relationship details.
        const amount = formatAmount(
            link.total_amount,
            link.currency
        );

        svg += `
            <text
                x="490"
                y="${nodeY - 10}"
                text-anchor="middle"
                fill="${color}"
                font-size="14"
                font-weight="bold">
                ${escapeHTML(link.direction)}
            </text>

            <text
                x="490"
                y="${nodeY + 13}"
                text-anchor="middle"
                fill="#475569"
                font-size="13">
                ${escapeHTML(String(link.transaction_count))}
                transactions
            </text>

            <text
                x="490"
                y="${nodeY + 34}"
                text-anchor="middle"
                fill="#475569"
                font-size="13">
                ${escapeHTML(amount)}
            </text>
        `;
    });

    // ------------------------------------------
    // 4. CLOSE SVG
    // ------------------------------------------

    svg += "</svg>";

    diagram.innerHTML = svg;

    // Make SVG account nodes clickable
    diagram.querySelectorAll(
        ".account-node, .account-node-label"
    ).forEach(node => {

        node.addEventListener("click", function () {

            const selectedAccount = this.dataset.accountId;

            navigateToAccount(selectedAccount);
        });
    });
}
// --------------------------------------------------
// 7.1 NAVIGATE TO SELECTED ACCOUNT
// --------------------------------------------------

function navigateToAccount(accountId) {

    if (!accountId) {
        return;
    }

    // Update the account input
    accountIdInput.value = accountId;

    // Load the selected account's relationships
    loadLinkAnalysis(accountId);
}
// --------------------------------------------------
// 8. RESET SUMMARY
// --------------------------------------------------

function resetLinkAnalysis() {

    totalCounterparties.textContent = "0";
    totalTransactions.textContent = "0";

    incomingAmount.textContent = "0";
    outgoingAmount.textContent = "0";

    linkTableBody.innerHTML = `
        <tr>
            <td colspan="5">Loading account relationships...</td>
        </tr>
    `;
    document.getElementById("link-diagram").innerHTML =
        "<p>Loading account relationships...</p>";
}


// --------------------------------------------------
// 9. LOAD ACCOUNT LINK ANALYSIS
// --------------------------------------------------

async function loadLinkAnalysis(accountId) {

    // Read date filters
    const startDate = startDateInput.value;
    const endDate = endDateInput.value;

    // Validate date range
    if (startDate && endDate && startDate > endDate) {

        analysisMessage.textContent =
            "Start date cannot be later than end date.";

        return;
    }

    // Build API request URL
    const params = new URLSearchParams();

    if (startDate) {
        params.append("start_date", startDate);
    }

    if (endDate) {
        params.append("end_date", endDate);
    }

    const queryString = params.toString();

    const apiURL =
        `/accounts/${encodeURIComponent(accountId)}/links` +
        (queryString ? `?${queryString}` : "");

    try {

        // Show loading state
        analyzeButton.disabled = true;
        analyzeButton.textContent = "Analyzing...";

        analysisMessage.textContent =
            "Loading account relationships...";

        resetLinkAnalysis();

        // Send GET request to Flask
        const response = await fetch(apiURL, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        // Read JSON response
        const data = await response.json();

        // Handle API errors
        if (!response.ok) {

            throw new Error(
                data.message || "Unable to analyze this account."
            );
        }

        // Display summary information
        displayLinkSummary(data);

        // Display direct relationships
        displayLinks(data.links);
        // Display visual account relationships
        renderLinkDiagram(data);
        // Success message
        analysisMessage.textContent =
            `Analysis completed successfully for ${data.account_id}.`;
        
        // Record successful account investigation
        recordAccountHistory(data.account_id);

    } catch (error) {

        console.error("Link Analysis Error:", error);

        analysisMessage.textContent = error.message;

        linkTableBody.innerHTML = `
            <tr>
                <td colspan="5">
                    Unable to load account relationships.
                </td>
            </tr>
        `;

    } finally {

        // Restore button
        analyzeButton.disabled = false;
        analyzeButton.textContent = "Analyze Account";
    }
}


// --------------------------------------------------
// 10. HANDLE ACCOUNT SEARCH FORM
// --------------------------------------------------

linkAnalysisForm.addEventListener("submit", function(event) {

    // Prevent normal HTML form submission
    event.preventDefault();

    // Get account ID
    const accountId = accountIdInput.value.trim();

    // Validate account ID
    if (!accountId) {

        analysisMessage.textContent =
            "Please enter an account ID.";

        return;
    }

    // Run account analysis
    loadLinkAnalysis(accountId);
});

// --------------------------------------------------
// HISTORY NAVIGATION BUTTON EVENTS
// --------------------------------------------------

historyBackButton.addEventListener("click", function () {

    goBackInInvestigationHistory();

});


historyForwardButton.addEventListener("click", function () {

    goForwardInInvestigationHistory();

});

// --------------------------------------------------
// INITIALIZE INVESTIGATION HISTORY
// --------------------------------------------------

updateInvestigationHistoryUI();