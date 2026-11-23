
from flask import Blueprint, jsonify, request
from flask_login import login_required
from sqlalchemy import or_, cast, String

from app.models import Transaction, Alert, Case
from app.permissions import role_required


search_bp = Blueprint(
    "search",
    __name__,
    url_prefix="/search"
)


@search_bp.route("/", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def global_search():

    # Get the search keyword.
    search_term = request.args.get("q", "").strip()

    if not search_term:
        return jsonify({
            "message": "Please enter a search keyword."
        }), 400

    if len(search_term) > 100:
        return jsonify({
            "message": "Search keyword cannot exceed 100 characters."
        }), 400

    search_pattern = f"%{search_term}%"

    # -----------------------------------------
    # 1. SEARCH TRANSACTIONS
    # -----------------------------------------

    transactions = Transaction.query.filter(
        or_(
            Transaction.external_transaction_id.ilike(search_pattern),
            Transaction.sender_account.ilike(search_pattern),
            Transaction.receiver_account.ilike(search_pattern)
        )
    ).order_by(
        Transaction.transaction_timestamp.desc()
    ).limit(5).all()

    transaction_results = [
        {
            "id": transaction.id,
            "title": transaction.external_transaction_id,
            "description": (
                f"{transaction.sender_account} → "
                f"{transaction.receiver_account} | "
                f"{transaction.transaction_type}"
            ),
            "url": "/transactions-page"
        }
        for transaction in transactions
    ]

    # -----------------------------------------
    # 2. SEARCH ALERTS
    # -----------------------------------------

    alerts = Alert.query.filter(
        or_(
            cast(Alert.id, String).ilike(search_pattern),
            Alert.subject_account.ilike(search_pattern),
            Alert.reason.ilike(search_pattern)
        )
    ).order_by(
        Alert.detected_at.desc()
    ).limit(5).all()

    alert_results = [
        {
            "id": alert.id,
            "title": f"Alert #{alert.id}",
            "description": (
                f"{alert.severity} | "
                f"{alert.status} | "
                f"{alert.subject_account}"
            ),
            "url": "/alerts-page"
        }
        for alert in alerts
    ]

    # -----------------------------------------
    # 3. SEARCH INVESTIGATION CASES
    # -----------------------------------------

    cases = Case.query.filter(
        or_(
            cast(Case.id, String).ilike(search_pattern),
            Case.title.ilike(search_pattern),
            Case.alert.has(
                Alert.subject_account.ilike(search_pattern)
            )
        )
    ).order_by(
        Case.created_at.desc()
    ).limit(5).all()

    case_results = [
        {
            "id": case.id,
            "title": case.title,
            "description": (
                f"{case.priority} | {case.status}"
            ),
            "url": "/cases-page"
        }
        for case in cases
    ]

    # -----------------------------------------
    # 4. RETURN ALL SEARCH RESULTS
    # -----------------------------------------

    return jsonify({
        "query": search_term,
        "results": {
            "transactions": transaction_results,
            "alerts": alert_results,
            "cases": case_results
        },
        "total_results": (
            len(transaction_results)
            + len(alert_results)
            + len(case_results)
        )
    }), 200
