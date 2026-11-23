
import requests
from getpass import getpass

BASE_URL = "http://127.0.0.1:5000"

# Create a session to preserve authentication cookies.
session = requests.Session()

# Get CSRF token.
csrf_response = session.get(f"{BASE_URL}/auth/csrf")
csrf_response.raise_for_status()

csrf_token = csrf_response.json()["csrf_token"]

headers = {
    "X-CSRFToken": csrf_token
}

# Login as Administrator.
username = input("Username: ")
password = getpass("Password: ")

login_response = session.post(
    f"{BASE_URL}/auth/login",
    json={
        "username": username,
        "password": password
    },
    headers=headers
)

print("\nLogin status:", login_response.status_code)

if not login_response.ok:
    print(login_response.text)
    raise SystemExit("Login failed.")

print("Login successful.")

# Execute the AML rules.
rules_response = session.post(
    f"{BASE_URL}/rules/run",
    headers=headers
)

print("\nAML rule execution status:", rules_response.status_code)
print("AML rule execution response:")

try:
    print(rules_response.json())
except ValueError:
    print(rules_response.text)

# Logout.
logout_response = session.post(
    f"{BASE_URL}/auth/logout",
    headers=headers
)

print("\nLogout status:", logout_response.status_code)
