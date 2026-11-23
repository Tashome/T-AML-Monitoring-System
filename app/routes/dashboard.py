
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from flask import Blueprint, jsonify
from flask_login import login_required
from sqlalchemy import func

from app.extensions import db
from app.models import Transaction, Alert, Case, Rule


# Dashboard blueprint
dashboard_bp = Blueprint(
    "dashboard",
    __name__,
    url_prefix="/dashboard"
)


@dashboard_bp.route("/summary", methods=["GET"])
@login_required
def dashboard_summary():

    # 1. Total transactions
    total_transactions = (
        db.session.query(func.count(Transaction.id)).scalar() or 0  #pylint: disable=not-callable
    )

    # 2. Open alerts
    open_alerts = Alert.query.filter_by(
        status="OPEN"
    ).count()

    # 3. Open investigation cases
    open_cases = Case.query.filter(
        Case.status.in_(["OPEN", "IN_PROGRESS"])
    ).count()

    # 4. Get AML-01 threshold from the database
    large_transaction_rule = Rule.query.filter_by(
        rule_code="AML-01"
    ).first()

    threshold = (
        large_transaction_rule.threshold_value
        if large_transaction_rule
        and large_transaction_rule.threshold_value is not None
        else Decimal("100000")
    )

    high_value_transactions = Transaction.query.filter(
        Transaction.amount >= threshold,
        Transaction.currency == "ETB"
    ).count()

    # 5. Transactions grouped by type
    type_results = (
        db.session.query(
            Transaction.transaction_type,
            func.count(Transaction.id)  #pylint: disable=not-callable
        )
        .group_by(Transaction.transaction_type)
        .order_by(Transaction.transaction_type)
        .all()
    )

    transactions_by_type = [
        {
            "transactionType": transaction_type,
            "count": count
        }
        for transaction_type, count in type_results
    ]

    # 6. Daily transaction trend for the last 7 days
    now = datetime.now(timezone.utc)
    start_date = now - timedelta(days=30)

    trend_results = (
        db.session.query(
            func.date(
                func.timezone(
                    "UTC",
                    Transaction.transaction_timestamp
                )
            ).label("transaction_date"),
            func.count(Transaction.id).label("count")    #pylint: disable=not-callable
        )
        .filter(
            Transaction.transaction_timestamp >= start_date
        )
        .group_by("transaction_date")
        .order_by("transaction_date")
        .all()
    )

    transaction_trend = [
        {
            "date": transaction_date.isoformat(),
            "count": count
        }
        for transaction_date, count in trend_results
    ]

    # Return dashboard statistics
    return jsonify({
        "totalTransactions": total_transactions,
        "openAlerts": open_alerts,
        "openCases": open_cases,
        "highValueTransactions": high_value_transactions,
        "highValueThreshold": str(threshold),
        "transactionsByType": transactions_by_type,
        "transactionTrend": transaction_trend
    }), 200
