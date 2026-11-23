
document.addEventListener("DOMContentLoaded", function () {

    // ==========================================
// NOTIFICATION FUNCTION
// ==========================================

function showNotification(message, type = "success") {

    let notification = document.getElementById(
        "app-notification"
    );

    if (!notification) {

        notification = document.createElement("div");

        notification.id = "app-notification";

        document.body.appendChild(notification);

    }

    notification.className = "app-notification " + type;

    notification.textContent = message;

    notification.classList.add("show");

    setTimeout(function () {

        notification.classList.remove("show");

    }, 4000);

}

    // ==========================================
    // 1. LOGOUT
    // ==========================================

    const logoutButton = document.getElementById("logout-button");

    if (logoutButton) {

        logoutButton.addEventListener("click", async function () {

            logoutButton.disabled = true;
            logoutButton.textContent = "Logging out...";

            try {

                // Get CSRF token
                const csrfResponse = await fetch("/auth/csrf", {
                    method: "GET",
                    credentials: "same-origin"
                });

                if (!csrfResponse.ok) {
                    throw new Error("Could not obtain security token.");
                }

                const csrfData = await csrfResponse.json();

                // Send logout request
                const logoutResponse = await fetch("/auth/logout", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: {
                        "X-CSRFToken": csrfData.csrf_token
                    }
                });

                const result = await logoutResponse.json();

                if (!logoutResponse.ok) {
                    throw new Error(result.message || "Logout failed.");
                }

                // Return to login page
                window.location.replace("/login");

            } catch (error) {

                alert(error.message);

                logoutButton.disabled = false;
                logoutButton.textContent = "Log out";

            }

        });

    }


    // ==========================================
    // 2. RUN AML RULES FROM SIDEBAR
    // ==========================================

    const runAmlRulesMenu =
        document.getElementById("run-aml-rules-menu");

    if (runAmlRulesMenu) {

        runAmlRulesMenu.addEventListener("click", async function (event) {

            event.preventDefault();

            const originalText = runAmlRulesMenu.innerHTML;

            runAmlRulesMenu.style.pointerEvents = "none";
            runAmlRulesMenu.style.opacity = "0.6";

            runAmlRulesMenu.innerHTML =
                '<span style="font-size: 16px;">⏳</span> Running AML Rules...';

            try {

                // Get CSRF token
                const csrfResponse = await fetch("/auth/csrf", {
                    method: "GET",
                    credentials: "same-origin"
                });

                if (!csrfResponse.ok) {
                    throw new Error("Could not obtain CSRF token.");
                }

                const csrfData = await csrfResponse.json();

                // Execute AML detection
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

                // Display a simple success notification.
                showNotification(
                    result.message || "AML detection completed successfully.",
                    "success"
                );

            } catch (error) {

                console.error("AML Rule Execution Error:", error);

                alert("AML Rule Execution Failed:\n" + error.message);

            } finally {

                // Restore sidebar link
                runAmlRulesMenu.innerHTML = originalText;
                runAmlRulesMenu.style.pointerEvents = "";
                runAmlRulesMenu.style.opacity = "";

            }

        });

    }


    // ==========================================
    // 3. GLOBAL SEARCH
    // ==========================================

    const searchInput =
        document.getElementById("global-search-input");

    const searchResults =
        document.getElementById("global-search-results");

    const searchContainer =
        document.getElementById("global-search-container");

    if (searchInput && searchResults && searchContainer) {

        let searchTimeout = null;
        let latestSearchRequest = 0;

        // Show or hide the search results.
        function toggleSearchResults(show) {

            searchResults.hidden = !show;

            searchInput.setAttribute(
                "aria-expanded",
                show ? "true" : "false"
            );

        }


        // Display a simple message.
        function showSearchMessage(message) {

            searchResults.replaceChildren();

            const messageElement = document.createElement("p");

            messageElement.className = "search-message";
            messageElement.textContent = message;

            searchResults.appendChild(messageElement);

            toggleSearchResults(true);

        }


        // Create and display one result group.
        function renderSearchGroup(groupTitle, items) {

            if (!items || items.length === 0) {
                return;
            }

            const group = document.createElement("div");
            group.className = "search-result-group";

            const heading = document.createElement("h4");
            heading.textContent = groupTitle;

            group.appendChild(heading);

            items.forEach(function (item) {

                const link = document.createElement("a");

                link.className = "search-result-item";
                link.href = item.url;

                const title = document.createElement("span");
                title.className = "search-result-title";
                title.textContent = item.title || "Search result";

                const description = document.createElement("small");
                description.className = "search-result-description";
                description.textContent = item.description || "";

                link.appendChild(title);
                link.appendChild(description);

                group.appendChild(link);

            });

            searchResults.appendChild(group);

        }


        // Search the backend.
        async function performGlobalSearch(searchTerm) {

            const requestNumber = ++latestSearchRequest;

            if (!searchTerm) {
                toggleSearchResults(false);
                searchResults.replaceChildren();
                return;
            }

            showSearchMessage("Searching...");

            try {

                const queryParameters = new URLSearchParams({
                    q: searchTerm
                });

                const response = await fetch(
                    "/search/?" + queryParameters.toString(),
                    {
                        method: "GET",
                        credentials: "same-origin",
                        headers: {
                            "Accept": "application/json"
                        }
                    }
                );

                const result = await response.json();

                // Ignore older responses.
                if (requestNumber !== latestSearchRequest) {
                    return;
                }

                if (!response.ok) {

                    throw new Error(
                        result.message || "Search failed."
                    );

                }

                searchResults.replaceChildren();

                const groups = result.results || {};

                // Display transactions.
                renderSearchGroup(
                    "Transactions",
                    groups.transactions
                );

                // Display alerts.
                renderSearchGroup(
                    "Alerts",
                    groups.alerts
                );

                // Display investigation cases.
                renderSearchGroup(
                    "Investigation Cases",
                    groups.cases
                );

                // Display result count.
                if (result.total_results === 0) {

                    showSearchMessage("No matching records found.");

                } else {

                    const countElement =
                        document.createElement("p");

                    countElement.className = "search-result-count";

                    countElement.textContent =
                        result.total_results + " result(s) found";

                    searchResults.appendChild(countElement);

                    toggleSearchResults(true);

                }

            } catch (error) {

                if (requestNumber !== latestSearchRequest) {
                    return;
                }

                console.error("Global Search Error:", error);

                showSearchMessage(error.message);

            }

        }


        // Search when the user types.
        searchInput.addEventListener("input", function () {

            clearTimeout(searchTimeout);

            const searchTerm = searchInput.value.trim();

            if (!searchTerm) {

                latestSearchRequest++;

                toggleSearchResults(false);
                searchResults.replaceChildren();

                return;

            }

            if (searchTerm.length > 100) {

                latestSearchRequest++;

                showSearchMessage(
                    "Search keyword cannot exceed 100 characters."
                );

                return;

            }

            // Wait 350 milliseconds before searching.
            searchTimeout = setTimeout(function () {

                performGlobalSearch(searchTerm);

            }, 350);

        });


        // Hide results when clicking outside the search box.
        document.addEventListener("click", function (event) {

            if (!searchContainer.contains(event.target)) {
                toggleSearchResults(false);
            }

        });


        // Close results when Escape is pressed.
        searchInput.addEventListener("keydown", function (event) {

            if (event.key === "Escape") {
                toggleSearchResults(false);
                searchInput.blur();
            }

        });


        // Show results again when the input receives focus.
        searchInput.addEventListener("focus", function () {

            if (searchResults.children.length > 0) {
                toggleSearchResults(true);
            }

        });

    }

});
