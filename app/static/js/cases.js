
// ======================================================
// AML MONITORING SYSTEM
// CASE MANAGEMENT FRONTEND
// ======================================================


// ------------------------------------------------------
// 1. GLOBAL VARIABLES
// ------------------------------------------------------

// Current page number.
let currentCasePage = 1;

// Number of cases displayed per page.
const casesPerPage = 10;

// Total number of pages.
let totalCasePages = 1;

// Currently selected case.
let selectedCase = null;

// Logged-in user information.
let currentUser = null;


// ------------------------------------------------------
// 2. HELPER FUNCTIONS
// ------------------------------------------------------

// Safely display text inside HTML.
function escapeHTML(value) {
    const element = document.createElement("div");

    element.textContent = value ?? "";

    return element.innerHTML;
}


// Format date and time.
function formatCaseDate(value) {
    if (!value) {
        return "Not available";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Not available";
    }

    return date.toLocaleString();
}


// Display success or error messages.
function showCaseMessage(message, isError = false) {
    const element = document.getElementById("case-action-message");

    element.textContent = message;

    element.style.color = isError ? "#dc2626" : "#15803d";
}


// Get the CSRF token required by Flask-WTF.
async function getCSRFToken() {
    const response = await fetch("/auth/csrf");

    if (!response.ok) {
        throw new Error("Unable to retrieve CSRF token.");
    }

    const result = await response.json();

    return result.csrf_token;
}


// Send authenticated requests with the CSRF token.
async function sendCaseRequest(url, method, data) {
    const csrfToken = await getCSRFToken();

    const response = await fetch(url, {
        method: method,

        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken
        },

        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || "The request could not be completed."
        );
    }

    return result;
}


// ------------------------------------------------------
// 3. LOAD CURRENT USER
// ------------------------------------------------------

async function loadCaseCurrentUser() {

    try {

        const response = await fetch("/auth/me");

        if (!response.ok) {
            throw new Error("Unable to retrieve current user.");
        }

        currentUser = await response.json();

    } catch (error) {

        console.error("User loading error:", error);

        currentUser = null;
    }
}


// ------------------------------------------------------
// LOAD ACTIVE INVESTIGATORS FROM THE DATABASE
// ------------------------------------------------------

async function loadInvestigators() {

    const dropdown = document.getElementById(
        "update-case-assignee"
    );

    // Default dropdown option.
    dropdown.innerHTML = `
        <option value="">Unassigned</option>
    `;

    // Only administrators can access GET /users/.
    if (currentUser?.role !== "Administrator") {
        return;
    }

    try {

        // Request users from Flask.
        const response = await fetch("/users/");

        if (!response.ok) {
            throw new Error("Unable to load investigators.");
        }

        const result = await response.json();

        // Keep only active Analyst/Investigator users.
        const investigators = result.users.filter(user =>

            user.role === "Analyst/Investigator" &&
            user.is_active === true

        );

        // Display investigators in the dropdown.
        investigators.forEach(investigator => {

            const option = document.createElement("option");

            // Backend receives the numeric user ID.
            option.value = investigator.id;

            // Administrator sees the investigator's name.
            option.textContent =
                `${investigator.full_name} (${investigator.username})`;

            dropdown.appendChild(option);

        });

        // Display a message if no investigators exist.
        if (investigators.length === 0) {

            dropdown.innerHTML = `
                <option value="">
                    No active investigators available
                </option>
            `;
        }

        console.log(
            "Active investigators loaded:",
            investigators
        );

    } catch (error) {

        console.error("Investigator loading error:", error);

        dropdown.innerHTML = `
            <option value="">
                Failed to load investigators
            </option>
        `;
    }
}


// ------------------------------------------------------
// 4. LOAD CASE SUMMARY
// ------------------------------------------------------

async function loadCaseSummary() {

    try {

        const response = await fetch(
            "/cases/?page=1&per_page=100"
        );

        if (!response.ok) {
            throw new Error("Unable to load case summary.");
        }

        const result = await response.json();

        const cases = result.cases || [];

        // Calculate case counts.
        const total = result.pagination.total_records;

        const open = cases.filter(
            item => item.status === "OPEN"
        ).length;

        const inProgress = cases.filter(
            item => item.status === "IN_PROGRESS"
        ).length;

        const closed = cases.filter(
            item => item.status === "CLOSED"
        ).length;

        // Update summary cards.
        document.getElementById("total-cases").textContent = total;

        document.getElementById("open-cases").textContent = open;

        document.getElementById("progress-cases").textContent =
            inProgress;

        document.getElementById("closed-cases").textContent =
            closed;

    } catch (error) {

        console.error("Case summary error:", error);
    }
}


// ------------------------------------------------------
// 5. LOAD CASES FROM BACKEND
// ------------------------------------------------------

async function loadCases() {

    const tableBody = document.getElementById(
        "cases-table-body"
    );

    tableBody.innerHTML = `
        <tr>
            <td colspan="9">Loading cases...</td>
        </tr>
    `;

    try {

        // Read filter values.
        const status = document.getElementById(
            "case-status-filter"
        ).value;

        const priority = document.getElementById(
            "case-priority-filter"
        ).value;

        const assignedTo = document.getElementById(
            "case-assigned-filter"
        ).value;

        // Build API query parameters.
        const params = new URLSearchParams();

        params.append("page", currentCasePage);

        params.append("per_page", casesPerPage);

        if (status) {
            params.append("status", status);
        }

        if (priority) {
            params.append("priority", priority);
        }

        if (assignedTo) {
            params.append("assigned_to", assignedTo);
        }

        // Request cases from Flask.
        const response = await fetch(
            `/cases/?${params.toString()}`
        );

        if (!response.ok) {
            throw new Error("Unable to retrieve cases.");
        }

        const result = await response.json();

        // Save pagination information.
        totalCasePages = result.pagination.total_pages || 1;

        // Display returned cases.
        displayCases(result.cases || []);

        updateCasePagination(result.pagination);

    } catch (error) {

        console.error("Cases loading error:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="9">
                    Failed to load cases. Please try again.
                </td>
            </tr>
        `;
    }
}


// ------------------------------------------------------
// 6. DISPLAY CASES IN TABLE
// ------------------------------------------------------

function displayCases(cases) {

    const tableBody = document.getElementById(
        "cases-table-body"
    );

    if (cases.length === 0) {

        tableBody.innerHTML = `
            <tr>
                <td colspan="9">No cases found.</td>
            </tr>
        `;

        return;
    }

    tableBody.innerHTML = cases.map(item => {

        const alert = item.alert || {};

        return `
            <tr>

                <td>${item.id}</td>

                <td>${escapeHTML(item.title)}</td>

                <td>${item.alert_id}</td>

                <td>${escapeHTML(alert.rule_code || "-")}</td>

                <td>${escapeHTML(alert.subject_account || "-")}</td>

                <td>${escapeHTML(item.priority)}</td>

                <td>${escapeHTML(item.status)}</td>

                <td>
                    ${escapeHTML(
                        item.assigned_investigator?.full_name || "Unassigned"
                    )}
                </td>

                <td>
                    <button
                        class="case-action-button"
                        onclick="viewCase(${item.id})"
                    >
                        View
                    </button>
                </td>

            </tr>
        `;

    }).join("");
}


// ------------------------------------------------------
// 7. UPDATE PAGINATION
// ------------------------------------------------------

function updateCasePagination(pagination) {

    const page = pagination.page || 1;

    const totalPages = pagination.total_pages || 1;

    document.getElementById(
        "case-page-information"
    ).textContent = `Page ${page} of ${totalPages}`;

    document.getElementById(
        "previous-case-page"
    ).disabled = page <= 1;

    document.getElementById(
        "next-case-page"
    ).disabled = page >= totalPages;
}


// ------------------------------------------------------
// 8. VIEW CASE DETAILS
// ------------------------------------------------------

async function viewCase(caseId) {

    try {

        const response = await fetch(
            `/cases/${caseId}`
        );

        if (!response.ok) {
            throw new Error("Unable to retrieve case details.");
        }

        const result = await response.json();

        selectedCase = result.case;

        displayCaseDetails(selectedCase);

        document.getElementById(
            "case-modal"
        ).style.display = "block";

    } catch (error) {

        alert(error.message);

        console.error(error);
    }
}


// ------------------------------------------------------
// 9. DISPLAY CASE DETAILS AND PERMISSIONS
// ------------------------------------------------------

function displayCaseDetails(item) {

    const details = document.getElementById("case-details");

    const alert = item.alert || {};

    details.innerHTML = `

        <div class="case-modal-section">

            <h3>Case Information</h3>

            <p><strong>Case ID:</strong> ${item.id}</p>

            <p><strong>Title:</strong>
                ${escapeHTML(item.title)}
            </p>

            <p><strong>Priority:</strong>
                ${escapeHTML(item.priority)}
            </p>

            <p><strong>Status:</strong>
                ${escapeHTML(item.status)}
            </p>

            <p>
                <strong>Assigned Investigator:</strong>
                ${escapeHTML(
                    item.assigned_investigator?.full_name || "Unassigned"
                )}
            </p>

            <p>
                <strong>Username:</strong>
                ${escapeHTML(
                    item.assigned_investigator?.username || "-"
                )}
            </p>

            <p><strong>Created:</strong>
                ${formatCaseDate(item.created_at)}
            </p>

            <p><strong>Resolution:</strong>
                ${escapeHTML(item.resolution || "Not resolved")}
            </p>

        </div>

        <div class="case-modal-section">

            <h3>Related Alert</h3>

            <p><strong>Alert ID:</strong> ${alert.id}</p>

            <p><strong>Rule:</strong>
                ${escapeHTML(alert.rule_code || "-")}
            </p>

            <p><strong>Account:</strong>
                ${escapeHTML(alert.subject_account || "-")}
            </p>

            <p><strong>Severity:</strong>
                ${escapeHTML(alert.severity || "-")}
            </p>

            <p><strong>Reason:</strong>
                ${escapeHTML(alert.reason || "-")}
            </p>
            <p>
                <strong>Created At:</strong>
                ${escapeHTML(
                    item.created_at
                        ? new Date(item.created_at).toLocaleString()
                        : "-"
                )}
            </p>

            <p>
                <strong>Last Updated:</strong>
                ${escapeHTML(
                    item.updated_at
                        ? new Date(item.updated_at).toLocaleString()
                        : "-"
                )}
            </p>

        </div>
    `;

    // Determine the user's permissions.
    const isAdmin =
        currentUser?.role === "Administrator";

    const isAssignedInvestigator =
        currentUser?.role === "Analyst/Investigator" &&
        item.assigned_to === currentUser.id;

    const canUpdate =
        isAdmin || isAssignedInvestigator;

    const isReviewer =
        currentUser?.role === "Read-only Reviewer";

    const canAssign = isAdmin;

    // Display update section only to authorized users.
    const updateSection = document.querySelector(
        "#update-case-priority"
    ).closest(".case-modal-section");

    updateSection.style.display = canUpdate ? "block" : "none";

    // Assignment is Administrator-only.
    document.getElementById(
        "case-assignment-group"
    ).style.display = canAssign ? "block" : "none";

    // Populate current values.
    document.getElementById(
        "update-case-priority"
    ).value = item.priority;

    document.getElementById(
        "update-case-status"
    ).value = item.status;

    document.getElementById(
        "update-case-assignee"
    ).value = item.assigned_to ?? "";

    document.getElementById(
        "case-resolution"
    ).value = item.resolution || "";

    // Analysts cannot reopen a closed case.
    const statusSelect = document.getElementById(
        "update-case-status"
    );

    statusSelect.disabled =
        !isAdmin && item.status === "CLOSED";

    // Display notes.
    displayCaseNotes(item.notes || []);

    // Hide note form if user is not allowed to add notes.
    const noteSection = document.getElementById(
        "new-case-note"
    ).closest(".case-form-group");

    const addNoteButton = document.getElementById(
        "add-case-note"
    );

    noteSection.style.display = canUpdate ? "block" : "none";

    addNoteButton.style.display = canUpdate ? "inline-block" : "none";

    // Reviewer is read-only.
    if (isReviewer) {
        updateSection.style.display = "none";
        noteSection.style.display = "none";
        addNoteButton.style.display = "none";
    }

    showCaseMessage("");
}


// ------------------------------------------------------
// 10. DISPLAY INVESTIGATION NOTES
// ------------------------------------------------------

function displayCaseNotes(notes) {

    const container = document.getElementById(
        "case-notes-list"
    );

    if (notes.length === 0) {

        container.innerHTML = "No investigation notes yet.";

        return;
    }

    container.innerHTML = notes.map(note => `

        <div class="case-note">

            <p>${escapeHTML(note.note)}</p>

            <small>
                By ${escapeHTML(note.author_username)}
                |
                ${formatCaseDate(note.created_at)}
            </small>

        </div>

    `).join("");
}


// ------------------------------------------------------
// 11. UPDATE CASE
// ------------------------------------------------------


async function updateSelectedCase() {

    if (!selectedCase || !currentUser) {
        return;
    }

    const isAdmin =
        currentUser.role === "Administrator";

    const isAssignedInvestigator =
        currentUser.role === "Analyst/Investigator" &&
        selectedCase.assigned_to === currentUser.id;

    if (!isAdmin && !isAssignedInvestigator) {

        showCaseMessage(
            "You are not authorized to update this case.",
            true
        );

        return;
    }

    const data = {

        priority: document.getElementById(
            "update-case-priority"
        ).value,

        status: document.getElementById(
            "update-case-status"
        ).value,

        resolution: document.getElementById(
            "case-resolution"
        ).value.trim()
    };

    // Only administrators can assign cases.
    let selectedInvestigatorName = null;

    if (isAdmin) {

        const assignee = document.getElementById(
            "update-case-assignee"
        ).value;

        data.assigned_to = assignee
            ? Number(assignee)
            : null;

        // Get the selected investigator's displayed name.
        const selectedOption =
            document.getElementById(
                "update-case-assignee"
            ).selectedOptions[0];

        selectedInvestigatorName =
            assignee && selectedOption
                ? selectedOption.textContent
                : null;
    }

    try {

        const result = await sendCaseRequest(
            `/cases/${selectedCase.id}`,
            "PATCH",
            data
        );

        // Show a specific assignment message.
        if (isAdmin && "assigned_to" in data) {

            if (data.assigned_to === null) {

                showCaseMessage(
                    "Case successfully unassigned."
                );

            } else {

                showCaseMessage(
                    `Case successfully assigned to ${selectedInvestigatorName}.`
                );
            }

        } else {

            showCaseMessage(
                result.message || "Case updated successfully."
            );
        }

        // Refresh details and table.
        await viewCase(selectedCase.id);

        await loadCases();

        await loadCaseSummary();

    } catch (error) {

        showCaseMessage(error.message, true);

        console.error(error);
    }
}


// ------------------------------------------------------
// 12. ADD INVESTIGATION NOTE
// ------------------------------------------------------

async function addCaseNote() {

    if (!selectedCase || !currentUser) {
        return;
    }

    const note = document.getElementById(
        "new-case-note"
    ).value.trim();

    if (!note) {

        showCaseMessage(
            "Please enter an investigation note.",
            true
        );

        return;
    }

    try {

        const result = await sendCaseRequest(
            `/cases/${selectedCase.id}/notes`,
            "POST",
            {
                note: note
            }
        );

        document.getElementById(
            "new-case-note"
        ).value = "";

        showCaseMessage(
            result.message || "Investigation note added successfully."
        );

        // Reload case details to show the saved note.
        await viewCase(selectedCase.id);

    } catch (error) {

        showCaseMessage(error.message, true);

        console.error(error);
    }
}


// ------------------------------------------------------
// 13. CLOSE CASE MODAL
// ------------------------------------------------------

function closeCaseModal() {

    document.getElementById(
        "case-modal"
    ).style.display = "none";

    selectedCase = null;
}


// ------------------------------------------------------
// 14. FILTER CASES
// ------------------------------------------------------

document.getElementById(
    "apply-case-filters"
).addEventListener("click", () => {

    currentCasePage = 1;

    loadCases();
});


// Reset all filters.
document.getElementById(
    "reset-case-filters"
).addEventListener("click", () => {

    document.getElementById(
        "case-status-filter"
    ).value = "";

    document.getElementById(
        "case-priority-filter"
    ).value = "";

    document.getElementById(
        "case-assigned-filter"
    ).value = "";

    currentCasePage = 1;

    loadCases();
});


// ------------------------------------------------------
// 15. PAGINATION BUTTONS
// ------------------------------------------------------

document.getElementById(
    "previous-case-page"
).addEventListener("click", () => {

    if (currentCasePage > 1) {

        currentCasePage--;

        loadCases();
    }
});


document.getElementById(
    "next-case-page"
).addEventListener("click", () => {

    if (currentCasePage < totalCasePages) {

        currentCasePage++;

        loadCases();
    }
});


// ------------------------------------------------------
// 16. CASE ACTION BUTTONS
// ------------------------------------------------------

document.getElementById(
    "save-case-update"
).addEventListener("click", updateSelectedCase);


document.getElementById(
    "add-case-note"
).addEventListener("click", addCaseNote);


document.getElementById(
    "close-case-modal"
).addEventListener("click", closeCaseModal);


// ------------------------------------------------------
// 17. INITIALIZE CASE MANAGEMENT PAGE
// ------------------------------------------------------


async function initializeCasesPage() {

    // Step 1: Identify the logged-in user.
    await loadCaseCurrentUser();

    // Step 2: Load active investigators.
    await loadInvestigators();

    // Step 3: Load case summary.
    await loadCaseSummary();

    // Step 4: Load cases.
    await loadCases();
}

// Run when the page is ready.
document.addEventListener(
    "DOMContentLoaded",
    initializeCasesPage
);
