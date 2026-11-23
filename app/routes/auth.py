from flask import Blueprint, request, jsonify
from flask_login import (
    login_user,
    logout_user,
    login_required,
    current_user
)
from flask_wtf.csrf import generate_csrf

from app.models import User


# Create the authentication blueprint.
auth_bp = Blueprint("auth", __name__, url_prefix="/auth")


# --------------------------------------------------
# 1. GET CSRF TOKEN
# --------------------------------------------------

@auth_bp.route("/csrf", methods=["GET"])
def get_csrf_token():

    # Generate a token to protect POST requests.
    token = generate_csrf()

    return jsonify({
        "csrf_token": token
    }), 200


# --------------------------------------------------
# 2. USER LOGIN
# --------------------------------------------------

@auth_bp.route("/login", methods=["POST"])
def login():

    # Read JSON data sent by the client.
    data = request.get_json(silent=True) or {}

    username = data.get("username")
    password = data.get("password")

    # Validate required fields.
    if not isinstance(username, str) or not isinstance(password, str):
        return jsonify({
            "message": "Username and password are required."
        }), 400

    if not username.strip() or not password:
        return jsonify({
            "message": "Username and password are required."
        }), 400

    # Find the user in PostgreSQL.
    user = User.query.filter_by(
        username=username.strip()
    ).first()

    # Check credentials and account status.
    if user is None or not user.check_password(password) or not user.is_active:
        return jsonify({
            "message": "Invalid username or password."
        }), 401

    # Create the user's login session.
    login_user(user)

    return jsonify({
        "message": "Login successful.",
        "user": {
            "id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "role": user.role.name
        }
    }), 200


# --------------------------------------------------
# 3. GET CURRENT USER
# --------------------------------------------------

@auth_bp.route("/me", methods=["GET"])
@login_required
def get_current_user():

    return jsonify({
        "id": current_user.id,
        "username": current_user.username,
        "full_name": current_user.full_name,
        "role": current_user.role.name,
        "is_active": current_user.is_active
    }), 200


# --------------------------------------------------
# 4. USER LOGOUT
# --------------------------------------------------

@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():

    # End the current login session.
    logout_user()

    return jsonify({
        "message": "Logout successful."
    }), 200