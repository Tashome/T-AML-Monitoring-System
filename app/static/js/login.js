
const loginForm = document.getElementById("login-form");

loginForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const username = document.getElementById("username").value;
    const password = document.getElementById("password").value;

    const errorElement = document.getElementById("login-error");
    const button = document.getElementById("login-button");

    errorElement.textContent = "";
    button.disabled = true;
    button.textContent = "Signing in...";

    try {

        // Step 1: Get CSRF token from Flask
        const csrfResponse = await fetch("/auth/csrf");

        if (!csrfResponse.ok) {
            throw new Error("Could not obtain security token.");
        }

        const csrfData = await csrfResponse.json();

        // Step 2: Send credentials to existing login API
        const loginResponse = await fetch("/auth/login", {
            method: "POST",

            credentials: "same-origin",

            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrfData.csrf_token
            },

            body: JSON.stringify({
                username: username,
                password: password
            })
        });

        const result = await loginResponse.json();

        // Step 3: Check login result
        if (!loginResponse.ok) {
            throw new Error(
                result.message || "Invalid username or password."
            );
        }

        // Step 4: Open dashboard after successful login
        window.location.href = "/";

    } catch (error) {

        errorElement.textContent = error.message;

        button.disabled = false;
        button.textContent = "Sign In";
    }

});
