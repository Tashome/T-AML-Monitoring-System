
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify
from flask_login import login_required

from app.models import Transaction
from app.extensions import db


# Create the timeline blueprint
timeline_bp = Blueprint(
    "timeline",
    __name__,
    url_prefix="/accounts"
)


@timeline_bp.route(
    "/<string:account_id>/timeline",
    methods=["GET"]
)
@login_required
def account_timeline(account_id):

    # Start with transactions involving the selected account
    query = Transaction.query.filter(
        db.or_(
            Transaction.sender_account == account_id,
            Transaction.receiver_account == account_id
        )
    )

    # Optional start date filter
    start_date = request.args.get("start_date")

    if start_date:
        try:
            start_date = datetime.fromisoformat(start_date)

            # Require timezone-aware dates
            if start_date.tzinfo is None:
                return jsonify({
                    "message": "Start date must include a timezone."
                }), 400

            start_date = start_date.astimezone(timezone.utc)

            query = query.filter(
                Transaction.transaction_timestamp >= start_date
            )

        except ValueError:
            return jsonify({
                "message": "Invalid start_date format."
            }), 400

    # Optional end date filter
    end_date = request.args.get("end_date")

    if end_date:
        try:
            end_date = datetime.fromisoformat(end_date)

            if end_date.tzinfo is None:
                return jsonify({
                    "message": "End date must include a timezone."
                }), 400

            end_date = end_date.astimezone(timezone.utc)

            query = query.filter(
                Transaction.transaction_timestamp <= end_date
            )

        except ValueError:
            return jsonify({
                "message": "Invalid end_date format."
            }), 400


    # Optional transaction direction filter
    direction = request.args.get("direction")

    if direction:
        direction = direction.upper()

        if direction == "INCOMING":
            query = query.filter(
                Transaction.receiver_account == account_id
            )

        elif direction == "OUTGOING":
            query = query.filter(
                Transaction.sender_account == account_id
            )

        else:
            return jsonify({
                "message": "Invalid direction. Use INCOMING or OUTGOING."
            }), 400



    # ------------------------------------------
    # PAGINATION
    # ------------------------------------------

    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 20, type=int)

    # Validate pagination parameters.
    if page < 1 or per_page < 1 or per_page > 100:
        return jsonify({
            "message": "Invalid pagination parameters."
        }), 400

    # Count all matching transactions before pagination.
    total_transactions = query.count()

    # Retrieve only the requested page.
    pagination = query.order_by(
        Transaction.transaction_timestamp.desc(),
        Transaction.id.desc()
    ).paginate(
        page=page,
        per_page=per_page,
        error_out=False
    )

    transactions = pagination.items

    timeline = []

    for transaction in transactions:

        # Determine transaction direction and counterparty
        if transaction.sender_account == account_id:
            direction = "OUTGOING"
            counterparty = transaction.receiver_account
        else:
            direction = "INCOMING"
            counterparty = transaction.sender_account

        # Collect related alerts and investigation cases
        related_alerts = []

        for alert in transaction.alerts:

            case = alert.case

            related_alerts.append({
                "alert_id": alert.id,
                "rule_code": alert.rule.rule_code,
                "severity": alert.severity,
                "status": alert.status,
                "case": {
                    "case_id": case.id,
                    "status": case.status,
                    "priority": case.priority
                } if case else None
            })

        timeline.append({
            "transaction_id": transaction.external_transaction_id,
            "timestamp": transaction.transaction_timestamp.isoformat(),
            "direction": direction,
            "counterparty": counterparty,
            "amount": str(transaction.amount),
            "currency": transaction.currency,
            "transaction_type": transaction.transaction_type,
            "channel": transaction.channel,
            "alerts": related_alerts
        })

    return jsonify({
        "account_id": account_id,
        "total_transactions": total_transactions,
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total_records": pagination.total,
            "total_pages": pagination.pages,
            "has_next": pagination.has_next,
            "has_previous": pagination.has_prev
        },
        "timeline": timeline
    }), 200