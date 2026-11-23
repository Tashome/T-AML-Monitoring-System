
// ==================================================
// AML MONITORING SYSTEM
// AUDIT LOGS FRONTEND
// ==================================================


// Current pagination state
let currentAuditPage = 1;

// Number of records displayed per page
const auditPerPage = 10;

// Total available pages
let totalAuditPages = 1;


// ==================================================
// 1. ESCAPE HTML
// ==================================================

// Prevent untrusted API values from being interpreted as HTML.
function escapeAuditHTML(value) {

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


// ==================================================
// 2. LOAD AUDIT LOGS
// ==================================================

async function loadAuditLogs() {

    const action = document.getElementById(
        "audit-action-filter"
    ).value.trim();

    const entityType = document.getElementById(
        "audit-entity-filter"
    ).value.trim();

    const actorUserId = document.getElementById(
        "audit-user-filter"
    ).value.trim();


    // Build API query parameters
    const params = new URLSearchParams({

        page: currentAuditPage,

        per_page: auditPerPage

    });


    // Add optional filters
    if (action) {
        params.append("action", action);
    }

    if (entityType) {
        params.append("entity_type", entityType);
    }

    if (actorUserId) {
        params.append("actor_user_id", actorUserId);
    }


    const tableBody = document.getElementById(
        "audit-table-body"
    );

    tableBody.innerHTML = `
        <tr>
            <td colspan="7" class="audit-empty">
                Loading audit records...
            </td>
        </tr>
    `;


    try {

        // Request audit records from Flask
        const response = await fetch(
            `/audit-logs/?${params.toString()}`,
            {
                method: "GET",
                credentials: "same-origin"
            }
        );


        const result = await response.json();


        // Handle API errors
        if (!response.ok) {

            throw new Error(
                result.message || "Failed to load audit logs."
            );

        }


        // Update pagination information
        totalAuditPages = result.pagination.total_pages;

        currentAuditPage = result.pagination.page;


        // Display records
        displayAuditLogs(result.audit_logs);


        // Update summary cards
        updateAuditSummary(
            result.audit_logs,
            result.pagination
        );


        // Update pagination controls
        updateAuditPagination();


    } catch (error) {

        console.error(
            "Audit logs error:",
            error
        );

        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="audit-empty">
                    ${escapeAuditHTML(error.message)}
                </td>
            </tr>
        `;

    }

}


// ==================================================
// 3. DISPLAY AUDIT LOGS
// ==================================================

function displayAuditLogs(logs) {

    const tableBody = document.getElementById(
        "audit-table-body"
    );


    // Handle empty results
    if (!logs || logs.length === 0) {

        tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="audit-empty">
                    No audit records found.
                </td>
            </tr>
        `;

        return;

    }


    // Generate table rows
    tableBody.innerHTML = logs.map(log => {

        const actorName = log.actor
            ? log.actor.full_name
            : "Unknown User";

        const createdAt = log.created_at
            ? new Date(log.created_at).toLocaleString()
            : "-";


        return `

            <tr>

                <td>${log.id}</td>

                <td>
                    ${escapeAuditHTML(actorName)}
                </td>

                <td class="audit-action">
                    ${escapeAuditHTML(log.action)}
                </td>

                <td>
                    ${escapeAuditHTML(log.entity_type)}
                </td>

                <td>
                    ${log.entity_id ?? "-"}
                </td>

                <td>
                    ${escapeAuditHTML(log.description || "-")}
                </td>

                <td>
                    ${escapeAuditHTML(createdAt)}
                </td>

            </tr>

        `;

    }).join("");

}


// ==================================================
// 4. UPDATE SUMMARY CARDS
// ==================================================

function updateAuditSummary(logs, pagination) {

    // Total matching records across all pages
    document.getElementById(
        "audit-total-count"
    ).textContent = pagination.total_records;


    // Records displayed on the current page
    document.getElementById(
        "audit-page-count"
    ).textContent = logs.length;


    // Count unique actors on the current page
    const uniqueActors = new Set(

        logs
            .filter(log => log.actor_user_id !== null)
            .map(log => log.actor_user_id)

    );


    document.getElementById(
        "audit-actor-count"
    ).textContent = uniqueActors.size;

}


// ==================================================
// 5. UPDATE PAGINATION
// ==================================================

function updateAuditPagination() {

    document.getElementById(
        "audit-page-information"
    ).textContent =
        `Page ${currentAuditPage} of ${totalAuditPages}`;


    document.getElementById(
        "previous-audit-page"
    ).disabled = currentAuditPage <= 1;


    document.getElementById(
        "next-audit-page"
    ).disabled =
        currentAuditPage >= totalAuditPages;

}


// ==================================================
// 6. APPLY FILTERS
// ==================================================

document.getElementById(
    "apply-audit-filters"
).addEventListener("click", function () {

    // Start from the first page after filtering
    currentAuditPage = 1;

    loadAuditLogs();

});


// ==================================================
// 7. RESET FILTERS
// ==================================================

document.getElementById(
    "reset-audit-filters"
).addEventListener("click", function () {

    document.getElementById(
        "audit-action-filter"
    ).value = "";

    document.getElementById(
        "audit-entity-filter"
    ).value = "";

    document.getElementById(
        "audit-user-filter"
    ).value = "";


    currentAuditPage = 1;

    loadAuditLogs();

});


// ==================================================
// 8. PREVIOUS PAGE
// ==================================================

document.getElementById(
    "previous-audit-page"
).addEventListener("click", function () {

    if (currentAuditPage > 1) {

        currentAuditPage--;

        loadAuditLogs();

    }

});


// ==================================================
// 9. NEXT PAGE
// ==================================================

document.getElementById(
    "next-audit-page"
).addEventListener("click", function () {

    if (currentAuditPage < totalAuditPages) {

        currentAuditPage++;

        loadAuditLogs();

    }

});


// ==================================================
// 10. INITIALIZE AUDIT LOGS PAGE
// ==================================================

document.addEventListener(
    "DOMContentLoaded",
    function () {

        loadAuditLogs();

    }
);
