
// ============================================
// AML DASHBOARD - FRONTEND JAVASCRIPT
// ============================================

// Load dashboard when the page opens.
document.addEventListener("DOMContentLoaded", () => {
    loadDashboard();
    loadRecentTransactions();
    loadOpenAlerts();

    document.getElementById("current-date").textContent =
        new Date().toLocaleDateString();
});


// ============================================
// 1. LOAD DASHBOARD SUMMARY
// ============================================

async function loadDashboard() {
    try {
        const response = await fetch("/dashboard/summary", {
            credentials: "same-origin"
        });

        if (!response.ok) {
            throw new Error(`Dashboard API error: ${response.status}`);
        }

        const data = await response.json();

        // Update summary cards.
        document.getElementById("transaction-count").textContent =
            data.totalTransactions ?? 0;

        document.getElementById("open-alerts").textContent =
            data.openAlerts ?? 0;

        document.getElementById("open-cases").textContent =
            data.openCases ?? 0;

        document.getElementById("high-value-count").textContent =
            data.highValueTransactions ?? 0;

        // Draw charts.
        drawTransactionTrend(data.transactionTrend || []);
        drawTransactionTypes(data.transactionsByType || []);

    } catch (error) {
        showDashboardError(error.message);
    }
}


// ============================================
// 2. LOAD RECENT TRANSACTIONS
// ============================================

async function loadRecentTransactions() {
    const tableBody = document.getElementById(
        "recent-transactions"
    );

    try {
        const response = await fetch(
            "/transactions/?page=1&per_page=5",
            { credentials: "same-origin" }
        );

        if (!response.ok) {
            throw new Error(`Transactions API error: ${response.status}`);
        }

        const data = await response.json();

        const transactions =
            data.transactions || data.items || [];

        if (transactions.length === 0) {
            tableBody.innerHTML =
                '<tr><td colspan="6">No transactions found.</td></tr>';
            return;
        }

        tableBody.innerHTML = "";

        transactions.forEach(transaction => {
            const row = document.createElement("tr");

            const id =
                transaction.external_transaction_id ||
                transaction.id || "-";

            const date = transaction.transaction_timestamp
                ? new Date(
                    transaction.transaction_timestamp
                  ).toLocaleDateString()
                : "-";

            row.innerHTML = `
                <td>${escapeHTML(id)}</td>
                <td>${escapeHTML(transaction.sender_account || "-")}</td>
                <td>${escapeHTML(transaction.receiver_account || "-")}</td>
                <td>${escapeHTML(transaction.currency || "ETB")}
                    ${escapeHTML(transaction.amount || "0")}</td>
                <td>${escapeHTML(transaction.transaction_type || "-")}</td>
                <td>${escapeHTML(date)}</td>
            `;

            tableBody.appendChild(row);
        });

    } catch (error) {
        tableBody.innerHTML =
            '<tr><td colspan="6">Unable to load transactions.</td></tr>';

        showDashboardError(error.message);
    }
}


// ============================================
// 3. LOAD OPEN ALERTS
// ============================================

async function loadOpenAlerts() {
    const tableBody = document.getElementById("recent-alerts");

    try {
        const response = await fetch(
            "/alerts/?status=OPEN&page=1&per_page=5",
            { credentials: "same-origin" }
        );

        if (!response.ok) {
            throw new Error(`Alerts API error: ${response.status}`);
        }

        const data = await response.json();

        const alerts = data.alerts || [];

        if (alerts.length === 0) {
            tableBody.innerHTML =
                '<tr><td colspan="5">No open alerts.</td></tr>';
            return;
        }

        tableBody.innerHTML = "";

        alerts.forEach(alert => {
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(alert.id)}</td>
                <td>${escapeHTML(alert.subject_account || "-")}</td>
                <td>${escapeHTML(alert.rule?.code || "-")}</td>
                <td>
                    <span class="status high">
                        ${escapeHTML(alert.severity || "-")}
                    </span>
                </td>
                <td>
                    <span class="status open">
                        ${escapeHTML(alert.status || "-")}
                    </span>
                </td>
            `;

            tableBody.appendChild(row);
        });

    } catch (error) {
        tableBody.innerHTML =
            '<tr><td colspan="5">Unable to load alerts.</td></tr>';

        showDashboardError(error.message);
    }
}


// ============================================
// 4. DRAW TRANSACTION TREND
// ============================================

function drawTransactionTrend(trendData) {
    const canvas = document.getElementById(
        "transaction-trend-chart"
    );

    if (!canvas) return;

    const context = canvas.getContext("2d");

    const width = canvas.clientWidth;
    const height = 220;

    const pixelRatio = window.devicePixelRatio || 1;

    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;

    context.scale(pixelRatio, pixelRatio);

    context.clearRect(0, 0, width, height);

    if (!trendData.length) {
        context.fillText("No transaction trend data available.", 10, 30);
        return;
    }

    // Expected fields from the API:
    // date and count.
    const values = trendData.map(item =>
        Number(item.count ?? item.total ?? 0)
    );

    const maximum = Math.max(...values, 1);

    const left = 35;
    const right = width - 15;
    const top = 15;
    const bottom = height - 35;

    const step = values.length > 1
        ? (right - left) / (values.length - 1)
        : 0;

    // Draw chart grid.
    context.strokeStyle = "#e4eaf5";
    context.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
        const y = top + (bottom - top) * i / 4;

        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(right, y);
        context.stroke();
    }

    // Draw line.
    context.strokeStyle = "#0875ed";
    context.lineWidth = 3;

    context.beginPath();

    values.forEach((value, index) => {
        const x = left + index * step;
        const y = bottom - (value / maximum) * (bottom - top);

        if (index === 0) {
            context.moveTo(x, y);
        } else {
            context.lineTo(x, y);
        }
    });

    context.stroke();

    // Draw points and dates.
    values.forEach((value, index) => {
        const x = left + index * step;
        const y = bottom - (value / maximum) * (bottom - top);

        context.fillStyle = "#0875ed";
        context.beginPath();
        context.arc(x, y, 4, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = "#10234d";
        context.font = "11px Arial";
        context.textAlign = "center";

        const label = trendData[index].date || "";

        context.fillText(
            String(label).slice(5),
            x,
            height - 10
        );
    });
}


// ============================================
// 5. DRAW TRANSACTION TYPES
// ============================================

function drawTransactionTypes(typeData) {
    const canvas = document.getElementById(
        "transaction-type-chart"
    );

    if (!canvas) return;

    const context = canvas.getContext("2d");

    const width = canvas.clientWidth;
    const height = 220;

    const pixelRatio = window.devicePixelRatio || 1;

    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;

    context.scale(pixelRatio, pixelRatio);

    context.clearRect(0, 0, width, height);

    const values = typeData.map(item => ({
        label: item.type || item.transaction_type || "Other",
        count: Number(item.count || 0)
    }));

    const total = values.reduce(
        (sum, item) => sum + item.count,
        0
    );

    if (total === 0) {
        context.fillText("No transaction type data.", 10, 30);
        return;
    }

    const colors = ["#f49a08", "#8036e9", "#08bd83", "#0875ed" ];

    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * 0.34;

    let startAngle = -Math.PI / 2;

    values.forEach((item, index) => {
        const angle = (item.count / total) * Math.PI * 2;

        context.beginPath();
        context.moveTo(centerX, centerY);

        context.arc(
            centerX,
            centerY,
            radius,
            startAngle,
            startAngle + angle
        );

        context.closePath();
        context.fillStyle = colors[index % colors.length];
        context.fill();

        startAngle += angle;
    });

    // White center creates a doughnut chart.
    context.beginPath();
    context.arc(centerX, centerY, radius * 0.55, 0, Math.PI * 2);
    context.fillStyle = "#ffffff";
    context.fill();

    context.fillStyle = "#10234d";
    context.font = "bold 24px Arial";
    context.textAlign = "center";

    context.fillText(String(total), centerX, centerY + 5);
}


// ============================================
// 6. SECURITY: ESCAPE API TEXT
// ============================================

function escapeHTML(value) {
    const element = document.createElement("span");
    element.textContent = String(value ?? "");
    return element.innerHTML;
}


// ============================================
// 7. DISPLAY ERRORS
// ============================================

function showDashboardError(message) {
    document.getElementById("dashboard-error").textContent =
        message;
}

// ============================================
// 8. RUN AML DETECTION RULES
// ============================================

document.addEventListener("DOMContentLoaded", () => {

    // Get Dashboard HTML elements.
    const runAmlButton =
        document.getElementById("run-aml-rules-btn");

    const resultPanel =
        document.getElementById("aml-run-result");

    const runStatus =
        document.getElementById("aml-run-status");

    const runTime =
        document.getElementById("aml-run-time");
        // Get the AML execution error element.
    const runError =
        document.getElementById("aml-run-error");

    const transactionsAnalyzed =
        document.getElementById("aml-transactions-analyzed");

    const rulesChecked =
        document.getElementById("aml-rules-checked");

    const alertsCreated =
        document.getElementById("aml-alerts-created");

    // Stop if the required HTML elements are missing.
    if (
        !runAmlButton ||
        !resultPanel ||
        !runStatus ||
        !runTime
    ) {
        console.error("AML execution panel elements not found.");
        return;
    }

    // Listen for Dashboard button clicks.
    runAmlButton.addEventListener("click", async function () {

        // Prevent multiple simultaneous executions.
        runAmlButton.disabled = true;

        const originalButtonText = runAmlButton.textContent;

        runAmlButton.textContent = "Running AML Rules...";

        try {

            // STEP 1: Obtain the CSRF security token.
            const csrfResponse = await fetch("/auth/csrf", {
                method: "GET",
                credentials: "same-origin"
            });

            if (!csrfResponse.ok) {
                throw new Error("Could not obtain CSRF token.");
            }

            const csrfData = await csrfResponse.json();

            // STEP 2: Send request to the AML rule engine.
            const response = await fetch("/rules/run", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "X-CSRFToken": csrfData.csrf_token
                }
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "AML rule execution failed."
                );
            }

            // STEP 3: Extract the execution results.
            const execution = result.result || result;

            // STEP 4: Update the result panel.
            runStatus.textContent = "Completed";
            // Clear previous execution errors.
            runError.hidden = true;
            runError.textContent = "";

            runStatus.style.background = "#dcfce7";
            runStatus.style.color = "#166534";

            runTime.textContent =
                "Execution completed at: " +
                new Date().toLocaleString();

            transactionsAnalyzed.textContent =
                execution.transactions_analyzed ?? 0;

            rulesChecked.textContent =
                execution.rules_checked ?? 0;

            alertsCreated.textContent =
                execution.alerts_created ?? 0;

            // Make the result panel visible.
            resultPanel.hidden = false;

            // STEP 5: Refresh dashboard data.
            await loadDashboard();
            await loadOpenAlerts();

            console.log(
                "AML execution completed:",
                execution
            );

    } catch (error) {

        console.error("AML execution error:", error);

        // Show the error inside the AML result panel.
        resultPanel.hidden = false;

        runStatus.textContent = "Failed";

        runStatus.style.background = "#fee2e2";
        runStatus.style.color = "#991b1b";

        runTime.textContent =
            "Execution failed at: " +
            new Date().toLocaleString();

        runError.textContent = error.message;
        runError.hidden = false;

    }  finally {

            // Restore the Dashboard button.
            runAmlButton.disabled = false;
            runAmlButton.textContent = originalButtonText;

        }

    });

});
