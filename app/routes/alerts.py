
from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user
from sqlalchemy.orm import joinedload
from sqlalchemy.exc import SQLAlchemyError
from app import db
from app.models import Alert, AuditLog
from app.permissions import role_required


alerts_bp = Blueprint(
    "alerts",
    __name__,
    url_prefix="/alerts"
)


def alert_response(alert):
    """
    Convert an Alert database object into JSON.
    Include the transactions associated with the alert.
    """

    return {
        "id": alert.id,
        "rule": {
            "code": alert.rule.rule_code,
            "name": alert.rule.name
        },
        "subject_account": alert.subject_account,
        "detected_at": alert.detected_at.isoformat(),
        "severity": alert.severity,
        "status": alert.status,
        "reason": alert.reason,
        "transactions": [
            {
                "id": transaction.id,
                "external_transaction_id": transaction.external_transaction_id,
                "sender_account": transaction.sender_account,
                "receiver_account": transaction.receiver_account,
                "amount": str(transaction.amount),
                "currency": transaction.currency,
                "transaction_type": transaction.transaction_type,
                "transaction_timestamp": (
                    transaction.transaction_timestamp.isoformat()
                )
            }
            for transaction in alert.transactions
        ]
    }


# --------------------------------------------------
# GET /alerts/
# Retrieve and filter AML alerts.
# --------------------------------------------------

@alerts_bp.route("/", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_alerts():

    query = Alert.query.options(
        joinedload(Alert.rule)
    )

    # Filter by alert status.
    status = request.args.get("status")

    if status:
        query = query.filter(
            Alert.status == status.upper()
        )

    # Filter by severity.
    severity = request.args.get("severity")

    if severity:
        query = query.filter(
            Alert.severity == severity.upper()
        )

    # Filter by account.
    account = request.args.get("account")

    if account:
        query = query.filter(
            Alert.subject_account == account
        )

    # Filter by AML rule code.
    rule_code = request.args.get("rule_code")

    if rule_code:
        query = query.join(Alert.rule).filter(
            Alert.rule.has(rule_code=rule_code.upper())
        )

    # Pagination.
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
        Alert.detected_at.desc(),
        Alert.id.desc()
    ).paginate(
        page=page,
        per_page=per_page,
        error_out=False
    )

    return jsonify({
        "alerts": [
            alert_response(alert)
            for alert in pagination.items
        ],
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total_records": pagination.total,
            "total_pages": pagination.pages
        }
    }), 200

# --------------------------------------------------
# PATCH /alerts/<id>
# Update an alert's status and record the change.
# --------------------------------------------------

@alerts_bp.route("/<int:alert_id>", methods=["PATCH"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator"
)
def update_alert_status(alert_id):

    # 1. Get the JSON request body.
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "A valid JSON request body is required."
        }), 400

    # 2. Validate the requested status.
    new_status = data.get("status")

    if not isinstance(new_status, str):
        return jsonify({
            "message": "Status is required and must be a string."
        }), 400

    new_status = new_status.strip().upper()

    allowed_statuses = {
        "OPEN",
        "UNDER_REVIEW",
        "CLOSED"
    }

    if new_status not in allowed_statuses:
        return jsonify({
            "message": "Invalid status.",
            "allowed_statuses": sorted(allowed_statuses)
        }), 400

    # 3. Find the alert.
    alert = Alert.query.filter_by(
        id=alert_id
    ).first()

    if alert is None:
        return jsonify({
            "message": "Alert not found."
        }), 404

    # 4. Remember the previous status.
    old_status = alert.status

    # Avoid creating unnecessary audit records.
    if old_status == new_status:
        return jsonify({
            "message": "Alert already has this status.",
            "alert": {
                "id": alert.id,
                "status": alert.status
            }
        }), 200

    # 5. Update the alert.
    alert.status = new_status

    # 6. Create an audit record.
    audit = AuditLog(
        actor_user_id=current_user.id,
        action="ALERT_STATUS_UPDATED",
        entity_type="Alert",
        entity_id=alert.id,
        description=(
            f"Alert {alert.id} status changed "
            f"from {old_status} to {new_status}."
        )
    )

    db.session.add(audit)

    # 7. Save both changes together.
    try:
        db.session.commit()

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "message": "Could not update alert status."
        }), 500

    # 8. Return the result.
    return jsonify({
        "message": "Alert status updated successfully.",
        "alert": {
            "id": alert.id,
            "previous_status": old_status,
            "new_status": alert.status
        }
    }), 200


# --------------------------------------------------
# GET /alerts/<id>
# Retrieve one alert and its transactions.
# --------------------------------------------------

@alerts_bp.route("/<int:alert_id>", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_alert(alert_id):

    alert = Alert.query.options(
        joinedload(Alert.rule),
        joinedload(Alert.transactions)
    ).filter_by(id=alert_id).first()

    if alert is None:
        return jsonify({
            "message": "Alert not found."
        }), 404

    return jsonify({
        "alert": alert_response(alert)
    }), 200
