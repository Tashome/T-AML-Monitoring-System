
from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user
from sqlalchemy.orm import joinedload
from sqlalchemy.exc import SQLAlchemyError
from app.extensions import db
from app.models import Alert, Case, CaseNote, AuditLog, User
from app.permissions import role_required


cases_bp = Blueprint(
    "cases",
    __name__,
    url_prefix="/cases"
)



def case_response(case):
    """Convert a Case database object into JSON."""

    return {
        "id": case.id,
        "alert_id": case.alert_id,
        "title": case.title,
        "priority": case.priority,
        "status": case.status,
        "assigned_to": case.assigned_to,
        # Assigned investigator information
        "assigned_investigator": (
            {
                "id": case.investigator.id,
                "full_name": case.investigator.full_name,
                "username": case.investigator.username
            }
            if case.investigator else None
        ),
        "resolution": case.resolution,

        "created_at": case.created_at.isoformat(),
        "updated_at": case.updated_at.isoformat(),

        "closed_at": (
            case.closed_at.isoformat()
            if case.closed_at else None
        ),

        # Related alert information
        "alert": {
            "id": case.alert.id,
            "rule_code": case.alert.rule.rule_code,
            "subject_account": case.alert.subject_account,
            "severity": case.alert.severity,
            "reason": case.alert.reason
        },

        # Investigation notes
        "notes": [
            {
                "id": note.id,
                "author_user_id": note.author_user_id,
                "author_username": note.author.username,
                "note": note.note,
                "created_at": note.created_at.isoformat()
            }
            for note in sorted(
                case.notes,
                key=lambda item: item.created_at
            )
        ]
    }

# --------------------------------------------------
# POST /cases/from-alert/<alert_id>
# Create an investigation case from an alert.
# --------------------------------------------------

@cases_bp.route("/from-alert/<int:alert_id>", methods=["POST"])
@login_required
@role_required("Administrator", "Analyst/Investigator")
def create_case(alert_id):

    alert = db.session.get(Alert, alert_id)

    if alert is None:
        return jsonify({
            "message": "Alert not found."
        }), 404

    # Each alert can have only one case.
    existing_case = Case.query.filter_by(
        alert_id=alert_id
    ).first()

    if existing_case:
        return jsonify({
            "message": "An investigation case already exists for this alert.",
            "case_id": existing_case.id
        }), 409

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "A valid JSON object is required."
        }), 400

    title = data.get("title")
    priority = data.get("priority", "MEDIUM")

    if not isinstance(title, str) or not title.strip():
        return jsonify({
            "message": "Case title is required."
        }), 400

    if len(title.strip()) > 200:
        return jsonify({
            "message": "Case title cannot exceed 200 characters."
        }), 400

    if not isinstance(priority, str):
        return jsonify({
            "message": "Priority must be a string."
        }), 400

    priority = priority.upper()

    if priority not in {"LOW", "MEDIUM", "HIGH"}:
        return jsonify({
            "message": "Priority must be LOW, MEDIUM, or HIGH."
        }), 400

    new_case = Case(
        alert_id=alert_id,
        title=title.strip(),
        priority=priority,
        status="OPEN"
    )

    db.session.add(new_case)
    db.session.flush()

    audit = AuditLog(
        actor_user_id=current_user.id,
        action="CASE_CREATED",
        entity_type="Case",
        entity_id=new_case.id,
        description=f"Created case from alert {alert_id}."
    )

    db.session.add(audit)
    db.session.commit()

    return jsonify({
        "message": "Investigation case created successfully.",
        "case": case_response(new_case)
    }), 201

# --------------------------------------------------
# PATCH /cases/<case_id>
# Update case assignment, priority, status and resolution.
# --------------------------------------------------

@cases_bp.route("/<int:case_id>", methods=["PATCH"])
@login_required
@role_required("Administrator", "Analyst/Investigator")
def update_case(case_id):

    # Find the investigation case
    case = db.session.get(Case, case_id)

    if case is None:
        return jsonify({"message": "Investigation case not found."}), 404

    # Read JSON data
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A valid JSON object is required."}), 400

    allowed_fields = {"assigned_to", "status", "priority", "resolution"}

    if not data or not set(data.keys()).issubset(allowed_fields):
        return jsonify({"message": "Invalid or missing update fields."}), 400

    is_admin = current_user.role.name == "Administrator"

    # Investigators can update only cases assigned to them
    if not is_admin and case.assigned_to != current_user.id:
        return jsonify({
            "message": "You can only update cases assigned to you."
        }), 403

    changes = []

    # 1. Assign or unassign a case (Administrator only)
    if "assigned_to" in data:

        if not is_admin:
            return jsonify({
                "message": "Only Administrators can assign cases."
            }), 403

        assigned_to = data["assigned_to"]

        if assigned_to is not None:

            if isinstance(assigned_to, bool) or not isinstance(assigned_to, int):
                return jsonify({
                    "message": "assigned_to must be a valid user ID."
                }), 400

            investigator = db.session.get(User, assigned_to)

            if investigator is None or not investigator.is_active:
                return jsonify({
                    "message": "Active investigator not found."
                }), 404

            if investigator.role.name != "Analyst/Investigator":
                return jsonify({
                    "message": "Cases can only be assigned to Analysts/Investigators."
                }), 400

        case.assigned_to = assigned_to
        changes.append("Assignment updated")

    # 2. Update case priority
    if "priority" in data:

        priority = data["priority"]

        if not isinstance(priority, str):
            return jsonify({"message": "Priority must be a string."}), 400

        priority = priority.upper()

        if priority not in {"LOW", "MEDIUM", "HIGH"}:
            return jsonify({
                "message": "Priority must be LOW, MEDIUM, or HIGH."
            }), 400

        case.priority = priority
        changes.append("Priority updated")

    # 3. Update case status
    if "status" in data:

        status = data["status"]

        if not isinstance(status, str):
            return jsonify({"message": "Status must be a string."}), 400

        status = status.upper()

        if status not in {"OPEN", "IN_PROGRESS", "CLOSED"}:
            return jsonify({
                "message": "Status must be OPEN, IN_PROGRESS, or CLOSED."
            }), 400

        if case.status == "CLOSED" and status != "CLOSED" and not is_admin:
            return jsonify({
                "message": "Only Administrators can reopen closed cases."
            }), 403

        case.status = status
        changes.append(f"Status changed to {status}")

    # 4. Update resolution
    if "resolution" in data:

        resolution = data["resolution"]

        if not isinstance(resolution, str):
            return jsonify({
                "message": "Resolution must be a string."
            }), 400

        resolution = resolution.strip()

        if len(resolution) > 5000:
            return jsonify({
                "message": "Resolution cannot exceed 5000 characters."
            }), 400

        case.resolution = resolution or None
        changes.append("Resolution updated")

    # 5. Closing requires a resolution
    if case.status == "CLOSED":

        if not case.resolution:
            return jsonify({
                "message": "A resolution is required before closing a case."
            }), 400

        case.closed_at = datetime.now(timezone.utc)
        changes.append("Case closed")

    else:
        case.closed_at = None

    # Record the update in the audit log
    audit = AuditLog(
        actor_user_id=current_user.id,
        action="CASE_UPDATED",
        entity_type="Case",
        entity_id=case.id,
        description="; ".join(changes)
    )

    db.session.add(audit)

    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({
            "message": "Could not update the investigation case."
        }), 500

    return jsonify({
        "message": "Investigation case updated successfully.",
        "case": case_response(case)
    }), 200
# --------------------------------------------------
# GET /cases/
# Retrieve investigation cases.
# --------------------------------------------------

@cases_bp.route("/", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_cases():

    query = Case.query.options(
        joinedload(Case.alert).joinedload(Alert.rule)
    )

    status = request.args.get("status")
    priority = request.args.get("priority")
    assigned_to = request.args.get("assigned_to")

    if status:
        query = query.filter(
            Case.status == status.upper()
        )

    if priority:
        query = query.filter(
            Case.priority == priority.upper()
        )

    if assigned_to:
        try:
            assigned_to = int(assigned_to)
        except ValueError:
            return jsonify({
                "message": "assigned_to must be an integer."
            }), 400

        query = query.filter(
            Case.assigned_to == assigned_to
        )

    try:
        page = int(request.args.get("page", 1))
        per_page = int(request.args.get("per_page", 20))

        if page < 1 or per_page < 1:
            raise ValueError

        per_page = min(per_page, 100)

    except ValueError:
        return jsonify({
            "message": "Page and per_page must be positive integers."
        }), 400

    pagination = query.order_by(
        Case.created_at.desc(),
        Case.id.desc()
    ).paginate(
        page=page,
        per_page=per_page,
        error_out=False
    )

    return jsonify({
        "cases": [
            case_response(case)
            for case in pagination.items
        ],
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total_records": pagination.total,
            "total_pages": pagination.pages
        }
    }), 200


# --------------------------------------------------
# GET /cases/<case_id>
# Retrieve one investigation case.
# --------------------------------------------------

@cases_bp.route("/<int:case_id>", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_case(case_id):

    case = Case.query.options(
        joinedload(Case.alert).joinedload(Alert.rule)
    ).filter_by(id=case_id).first()

    if case is None:
        return jsonify({
            "message": "Investigation case not found."
        }), 404

    return jsonify({
        "case": case_response(case)
    }), 200

# --------------------------------------------------
# 5. ADD INVESTIGATION NOTE
# --------------------------------------------------

@cases_bp.route("/<int:case_id>/notes", methods=["POST"])
@login_required
@role_required("Administrator", "Analyst/Investigator")
def add_case_note(case_id):

    # 1. Find the case.
    case = db.session.get(Case, case_id)

    if case is None:
        return jsonify({
            "message": "Case not found."
        }), 404

    # 2. Read JSON request data.
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "A valid JSON object is required."
        }), 400

    note_text = data.get("note")

    # 3. Validate note.
    if not isinstance(note_text, str) or not note_text.strip():
        return jsonify({
            "message": "Note cannot be empty."
        }), 400

    note_text = note_text.strip()

    if len(note_text) > 5000:
        return jsonify({
            "message": "Note cannot exceed 5000 characters."
        }), 400

    # 4. Check authorization.
    is_admin = current_user.role.name == "Administrator"

    if not is_admin and case.assigned_to != current_user.id:
        return jsonify({
            "message": "You can only add notes to your assigned cases."
        }), 403

    # 5. Create the investigation note.
    new_note = CaseNote(
        case_id=case.id,
        author_user_id=current_user.id,
        note=note_text
    )

    try:
        db.session.add(new_note)
        db.session.flush()

        # 6. Record the activity in the audit log.
        audit = AuditLog(
            actor_user_id=current_user.id,
            action="CASE_NOTE_ADDED",
            entity_type="Case",
            entity_id=case.id,
            description=f"Investigation note added to Case {case.id}."
        )

        db.session.add(audit)
        db.session.commit()

        # 7. Return the saved note.
        return jsonify({
            "message": "Investigation note added successfully.",
            "note": {
                "id": new_note.id,
                "case_id": new_note.case_id,
                "author_user_id": new_note.author_user_id,
                "author_username": current_user.username,
                "note": new_note.note,
                "created_at": new_note.created_at.isoformat()
            }
        }), 201

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "message": "Failed to save investigation note."
        }), 500
