
from functools import wraps

from flask import jsonify
from flask_login import current_user


def role_required(*allowed_roles):
    """
    Allow access only to authenticated users
    whose role is included in allowed_roles.

    Example:
        @login_required
        @role_required("Administrator")
    """

    def decorator(view_function):

        @wraps(view_function)
        def wrapped_view(*args, **kwargs):

            # STEP 1: Check authentication first.
            if not current_user.is_authenticated:
                return jsonify({
                    "message": "Authentication is required."
                }), 401

            # STEP 2: Get the authenticated user's role.
            user_role = getattr(
                getattr(current_user, "role", None),
                "name",
                None
            )

            # STEP 3: Check role permissions.
            if user_role not in allowed_roles:
                return jsonify({
                    "message": "You do not have permission to perform this action."
                }), 403

            # STEP 4: Allow authorized access.
            return view_function(*args, **kwargs)

        return wrapped_view

    return decorator
