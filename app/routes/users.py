
from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user

from app.extensions import db
from app.models import User, Role
from app.permissions import role_required
# Create the users blueprint.
users_bp = Blueprint("users", __name__, url_prefix="/users")


def user_response(user):
    """Return safe user information without exposing password hashes."""
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role.name,
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat()
    }


# --------------------------------------------------
# 1. GET ALL USERS
# --------------------------------------------------

@users_bp.route("/", methods=["GET"])
@login_required
@role_required("Administrator")
def get_users():

    users = User.query.order_by(User.id).all()

    return jsonify({
        "users": [user_response(user) for user in users]
    }), 200


# --------------------------------------------------
# 2. CREATE A NEW USER
# --------------------------------------------------

@users_bp.route("/", methods=["POST"])
@login_required
@role_required("Administrator")
def create_user():

    data = request.get_json(silent=True) or {}

    username = data.get("username")
    full_name = data.get("full_name")
    password = data.get("password")
    role_name = data.get("role")

    # Validate required fields.
    if not all([
        isinstance(username, str),
        isinstance(full_name, str),
        isinstance(password, str),
        isinstance(role_name, str)
    ]):
        return jsonify({
            "message": "Username, full name, password, and role are required."
        }), 400

    username = username.strip()
    full_name = full_name.strip()
    role_name = role_name.strip()

    if not username or not full_name or not role_name:
        return jsonify({"message": "Fields cannot be empty."}), 400

    if len(password) < 12:
        return jsonify({
            "message": "Password must contain at least 12 characters."
        }), 400

    # Check whether the username already exists.
    existing_user = User.query.filter_by(username=username).first()

    if existing_user:
        return jsonify({
            "message": "Username already exists."
        }), 409

    # Find the requested role.
    role = Role.query.filter_by(name=role_name).first()

    if role is None:
        return jsonify({
            "message": "Invalid role."
        }), 400

    # Create the new user.
    new_user = User(
        username=username,
        full_name=full_name,
        role_id=role.id,
        is_active=True
    )

    # Hash the password before saving.
    new_user.set_password(password)

    db.session.add(new_user)
    db.session.commit()

    return jsonify({
        "message": "User created successfully.",
        "user": user_response(new_user)
    }), 201


# --------------------------------------------------
# 3. UPDATE USER INFORMATION
# --------------------------------------------------

@users_bp.route("/<int:user_id>", methods=["PATCH"])
@login_required
@role_required("Administrator")
def update_user(user_id):

    user = db.session.get(User, user_id)

    if user is None:
        return jsonify({"message": "User not found."}), 404

    data = request.get_json(silent=True) or {}

    if not data:
        return jsonify({"message": "No update data provided."}), 400

    # Update full name.
    if "full_name" in data:

        full_name = data["full_name"]

        if not isinstance(full_name, str) or not full_name.strip():
            return jsonify({"message": "Invalid full name."}), 400

        user.full_name = full_name.strip()

    # Change the user's role.
    if "role" in data:

        role_name = data["role"]

        if not isinstance(role_name, str):
            return jsonify({"message": "Invalid role."}), 400

        role = Role.query.filter_by(name=role_name.strip()).first()

        if role is None:
            return jsonify({"message": "Invalid role."}), 400

        # Do not allow the current administrator to remove their own role.


        if user.id == current_user.id and role.name != "Administrator":
            return jsonify({
                "message": "You cannot remove your own Administrator role."
            }), 400

        user.role_id = role.id

    # Activate or deactivate the account.
    if "is_active" in data:

        is_active = data["is_active"]

        if not isinstance(is_active, bool):
            return jsonify({"message": "is_active must be true or false."}), 400



        if user.id == current_user.id and not is_active:
            return jsonify({
                "message": "You cannot deactivate your own account."
            }), 400

        # Prevent deactivation of the last active administrator.
        if not is_active and user.role.name == "Administrator" and user.is_active:

            active_admin_count = (
                User.query
                .join(Role)
                .filter(
                    Role.name == "Administrator",
                    User.is_active.is_(True)
                )
                .count()
            )

            if active_admin_count <= 1:
                return jsonify({
                    "message": "The last active administrator cannot be deactivated."
                }), 400

        user.is_active = is_active
            # Reset the user's password (Administrator only).
    if "password" in data:

        password = data["password"]

        if not isinstance(password, str) or len(password) < 12:
            return jsonify({
                "message": "Password must contain at least 12 characters."
            }), 400

        # Hash the new password before saving.
        user.set_password(password)

    db.session.commit()

    return jsonify({
        "message": "User updated successfully.",
        "user": user_response(user)
    }), 200
