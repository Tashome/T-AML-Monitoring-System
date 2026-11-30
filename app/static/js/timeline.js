
"use strict";

// ==================================================
// 1. DOM ELEMENTS
// ==================================================

const timelineForm = document.getElementById("timeline-form");

const timelineAccountId = document.getElementById("timeline-account-id");
const timelineStartDate = document.getElementById("timeline-start-date");
const timelineEndDate = document.getElementById("timeline-end-date");
const timelineDirection = document.getElementById("timeline-direction");
const timelinePerPage = document.getElementById("timeline-per-page");

const timelineLoadButton = document.getElementById("timeline-load-button");

const timelineMessage = document.getElementById("timeline-message");

const timelineTotalTransactions =
    document.getElementById("timeline-total-transactions");

const timelineCurrentPage =
    document.getElementById("timeline-current-page");

const timelineTotalPages =
    document.getElementById("timeline-total-pages");

const timelineList = document.getElementById("timeline-list");

const timelineChart = document.getElementById("timeline-chart");

const timelineHistorySearch =
    document.getElementById("timeline-history-search");

const timelinePreviousButton =
    document.getElementById("timeline-previous-button");

const timelineNextButton =
    document.getElementById("timeline-next-button");

const timelinePageInformation =
    document.getElementById("timeline-page-information");


// ==================================================
// 2. STATE VARIABLES
// ==================================================

let currentTimelineAccountId = null;
let currentTimelinePage = 1;
let totalTimelinePages = 0;

let currentTimelineTransactions = [];


// ==================================================
// 3. ESCAPE HTML
// ==================================================

function escapeHTML(value) {

    const characters = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    };

    return String(value ?? "").replace(
        /[&<>"']/g,
        character => characters[character]
    );
}

// ==================================================
// 4. FORMAT DATE AND TIME
// ==================================================

function formatTimelineDateTime(timestamp) {

    if (!timestamp) {
        return "Unknown date";
    }

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    return date.toLocaleString(undefined, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
}
// ==================================================
// 5. FORMAT AMOUNT
// ==================================================

function formatTimelineAmount(amount) {

    const number = Number(amount);

    if (!Number.isFinite(number)) {
        return String(amount ?? "0");
    }

    return number.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// ==================================================
// 6. DISPLAY MESSAGE
// ==================================================

function displayTimelineMessage(message, type = "info") {

    timelineMessage.textContent = message;

    if (type === "error") {
        timelineMessage.style.color = "#ff526f";
    } else if (type === "success") {
        timelineMessage.style.color = "#081b15";
    } else {
        timelineMessage.style.color = "#aeb3ba";
    }
}


// ==================================================
// 7. RESET SUMMARY
// ==================================================

function resetTimelineSummary() {

    timelineTotalTransactions.textContent = "0";
    timelineCurrentPage.textContent = "0";
    timelineTotalPages.textContent = "0";

    timelinePageInformation.textContent = "Page 0 of 0";

    timelinePreviousButton.disabled = true;
    timelineNextButton.disabled = true;
}


// ==================================================
// 8. UPDATE PAGINATION
// ==================================================

function updateTimelinePagination(pagination) {

    currentTimelinePage = pagination.page;
    totalTimelinePages = pagination.total_pages;

    timelineCurrentPage.textContent = currentTimelinePage;
    timelineTotalPages.textContent = totalTimelinePages;

    timelinePageInformation.textContent =
        `Page ${currentTimelinePage} of ${totalTimelinePages}`;

    timelinePreviousButton.disabled = !pagination.has_previous;
    timelineNextButton.disabled = !pagination.has_next;
}


// ==================================================
// 9. DISPLAY SUMMARY
// ==================================================

function displayTimelineSummary(data) {

    timelineTotalTransactions.textContent =
        data.total_transactions ?? 0;

    updateTimelinePagination(data.pagination);
}


// ==================================================
// 10. DISPLAY TIMELINE CHART
// ==================================================

function renderTimelineChart(transactions) {

    if (!transactions || transactions.length === 0) {

        timelineChart.innerHTML = `
            <div class="chart-empty">
                No transactions available for visualization.
            </div>
        `;

        return;
    }

    // Sort chart transactions from oldest to newest.
    const sortedTransactions = [...transactions].sort(
        (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
    );

    const width = 760;
    const height = 390;

    const left = 45;
    const right = 15;
    const centerY = 180;

    const chartWidth = width - left - right;

    const maximumAmount = Math.max(
        ...sortedTransactions.map(
            transaction => Math.abs(Number(transaction.amount) || 0)
        ),
        1
    );

    const maximumBarHeight = 135;

    const count = sortedTransactions.length;

    const slotWidth = chartWidth / count;

    const barWidth = Math.max(
        3,
        Math.min(30, slotWidth * 0.68)
    );

    let svg = `
        <svg
            viewBox="0 0 ${width} ${height}"
            role="img"
            aria-label="Incoming and outgoing transaction chart"
            preserveAspectRatio="xMidYMid meet"
        >
    `;

    // Horizontal grid lines.
    [55, 115, 180, 245, 305].forEach(y => {

        svg += `
            <line
                x1="${left}"
                y1="${y}"
                x2="${width - right}"
                y2="${y}"
                class="chart-grid-line"
            />
        `;
    });

    // Zero baseline.
    svg += `
        <line
            x1="${left}"
            y1="${centerY}"
            x2="${width - right}"
            y2="${centerY}"
            class="chart-zero-line"
        />
    `;

    // Transaction bars.
    sortedTransactions.forEach((transaction, index) => {

        const amount = Math.abs(Number(transaction.amount) || 0);

        const barHeight =
            (amount / maximumAmount) * maximumBarHeight;

        const x =
            left + (index * slotWidth) + (slotWidth - barWidth) / 2;

        const isIncoming =
            transaction.direction === "INCOMING";

        const y = isIncoming
            ? centerY - barHeight
            : centerY;

        const barClass = isIncoming
            ? "chart-incoming"
            : "chart-outgoing";

        svg += `
            <rect
                x="${x.toFixed(2)}"
                y="${y.toFixed(2)}"
                width="${barWidth.toFixed(2)}"
                height="${Math.max(barHeight, 2).toFixed(2)}"
                rx="5"
                class="${barClass}"
            >
                <title>
                    ${escapeHTML(transaction.transaction_id)}
                    - ${escapeHTML(transaction.direction)}
                    - ${escapeHTML(transaction.amount)}
                    ${escapeHTML(transaction.currency)}
                </title>
            </rect>
        `;

        // Show amount labels when the chart is not too crowded.
        if (count <= 14) {

            const labelY = isIncoming
                ? Math.max(16, y - 8)
                : Math.min(height - 43, y + barHeight + 13);

            svg += `
                <text
                    x="${(x + barWidth / 2).toFixed(2)}"
                    y="${labelY.toFixed(2)}"
                    text-anchor="middle"
                    class="chart-label"
                >
                    ${escapeHTML(formatTimelineAmount(amount))}
                </text>
            `;
        }

        // Show date labels for a limited number of bars.
        if (count <= 20 || index % Math.ceil(count / 12) === 0) {

            const date = new Date(transaction.timestamp);

            const dateLabel = Number.isNaN(date.getTime())
                ? "Unknown"
                : date.toLocaleDateString(undefined, {
                    day: "2-digit",
                    month: "short"
                });

            svg += `
                <text
                    x="${(x + barWidth / 2).toFixed(2)}"
                    y="365"
                    text-anchor="middle"
                    class="chart-date"
                >
                    ${escapeHTML(dateLabel)}
                </text>
            `;
        }
    });

    svg += `</svg>`;

    timelineChart.innerHTML = svg;
}


// ==================================================
// 11. DISPLAY ASSOCIATED ALERTS
// ==================================================

function displayTimelineAlerts(alerts) {

    if (!alerts || alerts.length === 0) {
        return "";
    }

    let html = `
        <div class="timeline-transaction-info">
            ${alerts.length} associated AML alert(s)
    `;

    alerts.forEach(alert => {

        html += `
            <br>
            ${escapeHTML(alert.rule_code)}
            — ${escapeHTML(alert.severity)}
            (${escapeHTML(alert.status)})
        `;

        if (alert.case) {

            html += `
                <br>
                Case #${escapeHTML(alert.case.case_id)}
                — ${escapeHTML(alert.case.status)}
                — ${escapeHTML(alert.case.priority)}
            `;
        }
    });

    html += `</div>`;

    return html;
}


// ==================================================
// 12. DISPLAY TRANSACTION HISTORY TABLE
// ==================================================

function displayTimeline(transactions) {

    currentTimelineTransactions = transactions || [];

    if (currentTimelineTransactions.length === 0) {

        timelineList.innerHTML = `
            <p class="timeline-no-results">
                No transactions found.
            </p>
        `;

        renderTimelineChart([]);

        return;
    }

    let html = `
        <table class="timeline-table">

            <thead>
                <tr>
                    <th>Transaction</th>
                    <th>Date</th>
                    <th>Direction</th>
                    <th>Amount</th>
                </tr>
            </thead>

            <tbody>
    `;

    currentTimelineTransactions.forEach(transaction => {

        const incoming =
            transaction.direction === "INCOMING";

        const directionClass = incoming
            ? "incoming"
            : "outgoing";

        const directionLabel = incoming
            ? "● Incoming"
            : "● Outgoing";

        html += `
            <tr>

                <td>
                    ${escapeHTML(transaction.transaction_id)}

                    <div class="timeline-transaction-info">
                        ${escapeHTML(transaction.transaction_type)}
                        · ${escapeHTML(transaction.channel)}
                    </div>

                    ${displayTimelineAlerts(transaction.alerts)}
                </td>

                <td>
                    ${escapeHTML(
                        formatTimelineDateTime(transaction.timestamp)
                    )}
                </td>
                <td>
                    <span class="timeline-direction-badge ${directionClass}">
                        ${directionLabel}
                    </span>
                </td>

                <td>
                    ${escapeHTML(
                        formatTimelineAmount(transaction.amount)
                    )}
                    <br>
                    <span class="timeline-transaction-info">
                        ${escapeHTML(transaction.currency)}
                    </span>
                </td>

            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
    `;

    timelineList.innerHTML = html;

    // Update the visual chart.
    renderTimelineChart(currentTimelineTransactions);
}


// ==================================================
// 13. BUILD API URL
// ==================================================

function buildTimelineURL(accountId, page) {

    const params = new URLSearchParams();

    params.append("page", page);

    params.append("per_page", timelinePerPage.value);

    if (timelineStartDate.value) {

        const startDate = new Date(timelineStartDate.value);

        params.append(
            "start_date",
            startDate.toISOString()
        );
    }

    if (timelineEndDate.value) {

        const endDate = new Date(timelineEndDate.value);

        params.append(
            "end_date",
            endDate.toISOString()
        );
    }

    if (timelineDirection.value) {

        params.append(
            "direction",
            timelineDirection.value
        );
    }

    return `/accounts/${encodeURIComponent(accountId)}/timeline?${params.toString()}`;
}


// ==================================================
// 14. LOAD TIMELINE FROM FLASK API
// ==================================================

async function loadTimeline(accountId, page = 1) {

    if (!accountId) {

        displayTimelineMessage(
            "Please enter an account ID.",
            "error"
        );

        return;
    }

    currentTimelineAccountId = accountId;

    timelineLoadButton.disabled = true;
    timelineLoadButton.textContent = "Loading...";

    displayTimelineMessage(
        "Loading transaction history..."
    );

    try {

        const url = buildTimelineURL(accountId, page);

        const response = await fetch(url, {
            method: "GET",
            headers: {
                "Accept": "application/json"
            },
            credentials: "same-origin"
        });

        if (response.redirected) {

            throw new Error(
                "Your login session may have expired. Please log in again."
            );
        }

        const contentType =
            response.headers.get("content-type") || "";

        if (!contentType.includes("application/json")) {

            throw new Error(
                "The server returned an unexpected response."
            );
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.message || "Unable to load transaction history."
            );
        }

        displayTimelineSummary(data);

        displayTimeline(data.timeline);

        displayTimelineMessage(
            `Timeline loaded successfully for ${accountId}.`,
            "success"
        );

    } catch (error) {

        console.error("Timeline error:", error);

        displayTimelineMessage(
            error.message || "An unexpected error occurred.",
            "error"
        );

    } finally {

        timelineLoadButton.disabled = false;
        timelineLoadButton.textContent = "Analyze";
    }
}


// ==================================================
// 15. VALIDATE DATES
// ==================================================

function validateTimelineDates() {

    const startValue = timelineStartDate.value;
    const endValue = timelineEndDate.value;

    if (startValue && endValue) {

        const startDate = new Date(startValue);
        const endDate = new Date(endValue);

        if (startDate > endDate) {

            displayTimelineMessage(
                "Start date cannot be later than end date.",
                "error"
            );

            return false;
        }
    }

    return true;
}


// ==================================================
// 16. FORM SUBMISSION
// ==================================================

timelineForm.addEventListener("submit", function(event) {

    event.preventDefault();

    const accountId = timelineAccountId.value.trim();

    if (!accountId) {

        displayTimelineMessage(
            "Please enter an account ID.",
            "error"
        );

        return;
    }

    if (!validateTimelineDates()) {
        return;
    }

    currentTimelinePage = 1;

    loadTimeline(accountId, 1);
});


// ==================================================
// 17. PREVIOUS PAGE
// ==================================================

timelinePreviousButton.addEventListener("click", function() {

    if (currentTimelinePage > 1) {

        loadTimeline(
            currentTimelineAccountId,
            currentTimelinePage - 1
        );
    }
});


// ==================================================
// 18. NEXT PAGE
// ==================================================

timelineNextButton.addEventListener("click", function() {

    if (currentTimelinePage < totalTimelinePages) {

        loadTimeline(
            currentTimelineAccountId,
            currentTimelinePage + 1
        );
    }
});


// ==================================================
// 19. SEARCH CURRENT TRANSACTION HISTORY
// ==================================================

timelineHistorySearch.addEventListener("input", function() {

    const searchValue = this.value.trim().toLowerCase();

    const filteredTransactions =
        currentTimelineTransactions.filter(transaction => {

            const searchableText = [
                transaction.transaction_id,
                transaction.counterparty,
                transaction.direction,
                transaction.amount,
                transaction.currency,
                transaction.transaction_type,
                transaction.channel,
                ...(transaction.alerts || []).map(alert =>
                    `${alert.rule_code} ${alert.severity} ${alert.status}`
                )
            ].join(" ").toLowerCase();

            return searchableText.includes(searchValue);
        });

    // Filter the displayed table only.
    // The chart continues to represent the full current API page.
    const previousTransactions = currentTimelineTransactions;

    currentTimelineTransactions = filteredTransactions;

    // Render only the table without changing the chart.
    if (filteredTransactions.length === 0) {

        timelineList.innerHTML = `
            <p class="timeline-no-results">
                No matching transactions found.
            </p>
        `;

    } else {

        let html = `
            <table class="timeline-table">
                <thead>
                    <tr>
                        <th>Transaction</th>
                        <th>Date</th>
                        <th>Direction</th>
                        <th>Amount</th>
                    </tr>
                </thead>
                <tbody>
        `;

        filteredTransactions.forEach(transaction => {

            const incoming =
                transaction.direction === "INCOMING";

            html += `
                <tr>
                    <td>
                        ${escapeHTML(transaction.transaction_id)}
                        <div class="timeline-transaction-info">
                            ${escapeHTML(transaction.transaction_type)}
                            · ${escapeHTML(transaction.channel)}
                        </div>
                        ${displayTimelineAlerts(transaction.alerts)}
                    </td>

                    <td>
                        ${escapeHTML(
                            formatTimelineDateTime(transaction.timestamp)
                        )}
                    </td>
                    <td>
                        <span class="timeline-direction-badge ${
                            incoming ? "incoming" : "outgoing"
                        }">
                            ${incoming ? "● Incoming" : "● Outgoing"}
                        </span>
                    </td>

                    <td>
                        ${escapeHTML(
                            formatTimelineAmount(transaction.amount)
                        )}
                        <br>
                        <span class="timeline-transaction-info">
                            ${escapeHTML(transaction.currency)}
                        </span>
                    </td>
                </tr>
            `;
        });

        html += `
                </tbody>
            </table>
        `;

        timelineList.innerHTML = html;
    }

    currentTimelineTransactions = previousTransactions;
});


// ==================================================
// 20. INITIALIZE PAGE
// ==================================================

resetTimelineSummary();

console.log(
    "Timeline Analysis loaded successfully."
);
