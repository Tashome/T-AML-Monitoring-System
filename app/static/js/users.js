
/* =====================================================
   AML MONITORING SYSTEM
   USER MANAGEMENT JAVASCRIPT

   Backend APIs:
   GET   /auth/csrf
   GET   /users/
   POST  /users/
   PATCH /users/<id>

   Only Administrators can access this page.
===================================================== */


/* =====================================================
   1. GLOBAL VARIABLES
===================================================== */

// Store all users returned by the backend.
let users = [];

// Store the CSRF token required by Flask-WTF.
let csrfToken = "";

// Store the current editing user ID.
// null means we are creating a new user.
let editingUserId = null;


/* =====================================================
   2. GET HTML ELEMENTS
===================================================== */

const usersTableBody = document.getElementById(
    "users-table-body"
);

const totalUsersElement = document.getElementById(
    "total-users"
);

const activeUsersElement = document.getElementById(
    "active-users"
);

const inactiveUsersElement = document.getElementById(
    "inactive-users"
);

const userMessage = document.getElementById(
    "user-message"
);

const userSearch = document.getElementById(
    "user-search"
);

const userModal = document.getElementById(
    "user-modal"
);

const userForm = document.getElementById(
    "user-form"
);

const modalTitle = document.getElementById(
    "user-modal-title"
);

const editUserIdInput = document.getElementById(
    "edit-user-id"
);

const usernameInput = document.getElementById(
    "username"
);

const fullNameInput = document.getElementById(
    "full-name"
);

const userRoleInput = document.getElementById(
    "user-role"
);

const passwordInput = document.getElementById(
    "user-password"
);

const passwordHelp = document.getElementById(
    "password-help"
);

const saveUserButton = document.getElementById(
    "save-user"
);


/* =====================================================
   3. GET CSRF TOKEN
===================================================== */

/*
Flask-WTF protects POST and PATCH requests.

First, request a CSRF token from Flask.
Then include it in the X-CSRFToken header.
*/

async function getCSRFToken() {

    const response = await fetch("/auth/csrf");

    if (!response.ok) {
        throw new Error("Unable to obtain CSRF token.");
    }

    const data = await response.json();

    csrfToken = data.csrf_token;

    if (!csrfToken) {
        throw new Error("CSRF token was not returned.");
    }
}


/* =====================================================
   4. DISPLAY MESSAGES
===================================================== */

function showMessage(message, type = "success") {

    userMessage.textContent = message;

    userMessage.className = "message " + type;
}


/* =====================================================
   5. API REQUEST HELPER
===================================================== */

/*
This function centralizes API communication.

For POST and PATCH:
- Send JSON data.
- Include the CSRF token.

For GET:
- No CSRF header is necessary.
*/

async function apiRequest(url, method = "GET", body = null) {

    const options = {
        method: method,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (method === "POST" || method === "PATCH") {

        options.headers["X-CSRFToken"] = csrfToken;

    }

    if (body !== null) {

        options.body = JSON.stringify(body);

    }

    const response = await fetch(url, options);

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {

        throw new Error(
            data.message || "The server request failed."
        );

    }

    return data;
}


/* =====================================================
   6. LOAD USERS FROM FLASK API
===================================================== */

async function loadUsers() {

    try {

        usersTableBody.textContent = "Loading users...";

        // Call GET /users/
        const data = await apiRequest("/users/");

        // Store the returned users.
        users = data.users || [];

        // Update statistics.
        updateUserStatistics();

        // Display users.
        renderUsers(users);

    } catch (error) {

        usersTableBody.textContent = error.message;

        showMessage(error.message, "error");

    }
}


/* =====================================================
   7. UPDATE USER STATISTICS
===================================================== */

function updateUserStatistics() {

    // Count all users.
    const total = users.length;

    // Count active accounts.
    const active = users.filter(
        user => user.is_active === true
    ).length;

    // Count inactive accounts.
    const inactive = total - active;

    totalUsersElement.textContent = total;

    activeUsersElement.textContent = active;

    inactiveUsersElement.textContent = inactive;

}


/* =====================================================
   8. RENDER USER TABLE
===================================================== */

function renderUsers(userList) {

    // Remove existing table rows.
    usersTableBody.replaceChildren();

    // Show message when there are no users.
    if (userList.length === 0) {

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 7;

        cell.textContent = "No users found.";

        row.appendChild(cell);

        usersTableBody.appendChild(row);

        return;
    }

    // Create one table row for each user.
    userList.forEach(user => {

        const row = document.createElement("tr");

        // ID
        addTableCell(row, user.id);

        // Username
        addTableCell(row, user.username);

        // Full name
        addTableCell(row, user.full_name);

        // Role
        addTableCell(row, user.role);

        // Account status
        const statusCell = document.createElement("td");

        const statusBadge = document.createElement("span");

        statusBadge.classList.add("status-badge");

        if (user.is_active) {

            statusBadge.classList.add("status-active");

            statusBadge.textContent = "Active";

        } else {

            statusBadge.classList.add("status-inactive");

            statusBadge.textContent = "Inactive";

        }

        statusCell.appendChild(statusBadge);

        row.appendChild(statusCell);

        // Creation date
        const dateCell = document.createElement("td");

        dateCell.textContent = user.created_at
            ? new Date(user.created_at).toLocaleString()
            : "N/A";

        row.appendChild(dateCell);

        // Action buttons
        const actionCell = document.createElement("td");

        // Edit button
        const editButton = document.createElement("button");

        editButton.type = "button";

        editButton.textContent = "Edit";

        editButton.className = "user-action edit-user";

        editButton.addEventListener("click", () => {
            openEditModal(user);
        });

        actionCell.appendChild(editButton);

        // Activate/deactivate button
        const toggleButton = document.createElement("button");

        toggleButton.type = "button";

        toggleButton.textContent = user.is_active
            ? "Deactivate"
            : "Activate";

        toggleButton.className = "user-action toggle-user";

        toggleButton.addEventListener("click", () => {
            toggleUserStatus(user);
        });

        actionCell.appendChild(toggleButton);

        row.appendChild(actionCell);

        usersTableBody.appendChild(row);

    });

}


/* =====================================================
   9. HELPER: CREATE TABLE CELL
===================================================== */

function addTableCell(row, value) {

    const cell = document.createElement("td");

    // textContent prevents user data from being interpreted
    // as HTML or executable JavaScript.
    cell.textContent = value ?? "";

    row.appendChild(cell);

}


/* =====================================================
   10. SEARCH USERS
===================================================== */

userSearch.addEventListener("input", function () {

    const searchTerm = userSearch.value
        .trim()
        .toLowerCase();

    const filteredUsers = users.filter(user => {

        const username = user.username.toLowerCase();

        const fullName = user.full_name.toLowerCase();

        const role = user.role.toLowerCase();

        return (
            username.includes(searchTerm) ||
            fullName.includes(searchTerm) ||
            role.includes(searchTerm)
        );

    });

    renderUsers(filteredUsers);

});


/* =====================================================
   11. OPEN CREATE USER MODAL
===================================================== */

document.getElementById(
    "open-create-user"
).addEventListener("click", function () {

    // Clear previous form values.
    userForm.reset();

    editingUserId = null;

    editUserIdInput.value = "";

    // Username can be entered for a new user.
    usernameInput.disabled = false;

    // Password is required when creating a user.
    passwordInput.required = true;

    passwordHelp.textContent =
        "Required. Minimum 12 characters.";

    modalTitle.textContent = "Create User";

    saveUserButton.textContent = "Create User";

    userModal.hidden = false;

});


/* =====================================================
   12. OPEN EDIT USER MODAL
===================================================== */

function openEditModal(user) {

    userForm.reset();

    editingUserId = user.id;

    editUserIdInput.value = user.id;

    usernameInput.value = user.username;

    fullNameInput.value = user.full_name;

    userRoleInput.value = user.role;

    // Username is not editable through the existing API.
    usernameInput.disabled = true;

    // Password is optional during editing.
    passwordInput.required = false;

    passwordHelp.textContent =
        "Leave empty to keep the existing password.";

    modalTitle.textContent = "Edit User";

    saveUserButton.textContent = "Update User";

    userModal.hidden = false;

}


/* =====================================================
   13. CLOSE MODAL
===================================================== */

function closeUserModal() {

    userModal.hidden = true;

    userForm.reset();

    editingUserId = null;

}

document.getElementById(
    "close-user-modal"
).addEventListener("click", closeUserModal);


document.getElementById(
    "cancel-user-form"
).addEventListener("click", closeUserModal);


/* =====================================================
   14. CREATE OR UPDATE USER
===================================================== */

userForm.addEventListener("submit", async function (event) {

    // Prevent normal browser form submission.
    event.preventDefault();

    const fullName = fullNameInput.value.trim();

    const role = userRoleInput.value;

    const password = passwordInput.value;

    // Validate full name.
    if (!fullName) {

        showMessage("Full name is required.", "error");

        return;

    }

    // Prepare JSON data.
    const userData = {

        full_name: fullName,

        role: role

    };

    // Add username only when creating a user.
    if (editingUserId === null) {

        userData.username = usernameInput.value.trim();

        if (!userData.username) {

            showMessage("Username is required.", "error");

            return;

        }

    }

    // Password is required for creation.
    if (editingUserId === null && password.length < 12) {

        showMessage(
            "Password must contain at least 12 characters.",
            "error"
        );

        return;

    }

    // During editing, send a password only if provided.
    if (password.length > 0) {

        if (password.length < 12) {

            showMessage(
                "Password must contain at least 12 characters.",
                "error"
            );

            return;

        }

        userData.password = password;

    }

    try {

        saveUserButton.disabled = true;

        if (editingUserId === null) {

            // CREATE USER
            await apiRequest(
                "/users/",
                "POST",
                userData
            );

            showMessage("User created successfully.");

        } else {

            // UPDATE USER
            await apiRequest(
                `/users/${editingUserId}`,
                "PATCH",
                userData
            );

            showMessage("User updated successfully.");

        }

        closeUserModal();

        // Refresh the user table.
        await loadUsers();

    } catch (error) {

        showMessage(error.message, "error");

    } finally {

        saveUserButton.disabled = false;

    }

});


/* =====================================================
   15. ACTIVATE OR DEACTIVATE USER
===================================================== */

async function toggleUserStatus(user) {

    const newStatus = !user.is_active;

    const action = newStatus
        ? "activate"
        : "deactivate";

    const confirmed = confirm(
        `Are you sure you want to ${action} ${user.username}?`
    );

    if (!confirmed) {
        return;
    }

    try {

        await apiRequest(
            `/users/${user.id}`,
            "PATCH",
            {
                is_active: newStatus
            }
        );

        showMessage(
            `User ${user.username} ${action}d successfully.`
        );

        await loadUsers();

    } catch (error) {

        showMessage(error.message, "error");

    }

}


/* =====================================================
   16. INITIALIZE USER MANAGEMENT PAGE
===================================================== */

async function initializeUserManagement() {

    try {

        // Get CSRF token before API operations.
        await getCSRFToken();

        // Load users from PostgreSQL through Flask.
        await loadUsers();

    } catch (error) {

        showMessage(error.message, "error");

    }

}


// Start the page.
initializeUserManagement();
