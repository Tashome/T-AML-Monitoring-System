
from datetime import datetime

from flask import Blueprint, request, jsonify
from flask_login import login_required
from sqlalchemy import func, case

from app.extensions import db
from app.models import Transaction


# Create the blueprint
links_bp = Blueprint(
    "links",
    __name__,
    url_prefix="/accounts"
)


# --------------------------------------------------
# 1. ACCOUNT LINK ANALYSIS
# --------------------------------------------------

@links_bp.route("/<string:account_id>/links", methods=["GET"])
@login_required
def account_links(account_id):

    # Read optional date filters
    start_date = request.args.get("start_date")
    end_date = request.args.get("end_date")

    # --------------------------------------------------
    # 2. VALIDATE DATE FILTERS
    # --------------------------------------------------

    try:
        if start_date:
            start_date = datetime.fromisoformat(start_date)

        if end_date:
            end_date = datetime.fromisoformat(end_date)

    except ValueError:
        return jsonify({
            "message": "Invalid date format. Use ISO format."
        }), 400

    if start_date and end_date:
        try:
            if start_date > end_date:
                return jsonify({
                    "message": "Start date cannot be later than end date."
                }), 400
        except TypeError:
            return jsonify({
                "message": "Start and end dates must use compatible timezone formats."
            }), 400

    # --------------------------------------------------
    # 3. IDENTIFY DIRECT COUNTERPARTIES
    # --------------------------------------------------

    counterparty = case(
        (
            Transaction.sender_account == account_id,
            Transaction.receiver_account
        ),
        else_=Transaction.sender_account
    )

    direction = case(
        (
            Transaction.sender_account == account_id,
            "OUTGOING"
        ),
        else_="INCOMING"
    )

    # --------------------------------------------------
    # 4. BUILD DATABASE QUERY
    # --------------------------------------------------

    query = db.session.query(
        counterparty.label("counterparty"),
        direction.label("direction"),
        Transaction.currency.label("currency"),
        func.count(Transaction.id).label("transaction_count"),  #pylint: disable=not-callable
        func.sum(Transaction.amount).label("total_amount")
    ).filter(
        db.or_(
            Transaction.sender_account == account_id,
            Transaction.receiver_account == account_id
        ),

        # Exclude self-transfers
        Transaction.sender_account != Transaction.receiver_account
    )

    # Apply start date
    if start_date:
        query = query.filter(
            Transaction.transaction_timestamp >= start_date
        )

    # Apply end date
    if end_date:
        query = query.filter(
            Transaction.transaction_timestamp <= end_date
        )

    # --------------------------------------------------
    # 5. GROUP AND AGGREGATE IN POSTGRESQL
    # --------------------------------------------------

    grouped_results = query.group_by(
        counterparty,
        direction,
        Transaction.currency
    ).order_by(
        counterparty,
        direction,
        Transaction.currency
    ).all()

    # --------------------------------------------------
    # 6. PREPARE RESPONSE
    # --------------------------------------------------

    links = []

    totals = {
        "INCOMING": {},
        "OUTGOING": {}
    }

    total_transactions = 0

    for row in grouped_results:

        amount = row.total_amount or 0
        count = row.transaction_count

        links.append({
            "counterparty": row.counterparty,
            "direction": row.direction,
            "currency": row.currency,
            "transaction_count": count,
            "total_amount": str(amount)
        })

        total_transactions += count

        # Calculate totals separately by direction and currency
        currency = row.currency

        if currency not in totals[row.direction]:
            totals[row.direction][currency] = {
                "transaction_count": 0,
                "total_amount": 0
            }

        totals[row.direction][currency]["transaction_count"] += count

        totals[row.direction][currency]["total_amount"] += amount

    # Convert monetary totals to JSON-friendly strings
    for direction_name in totals:
        for currency in totals[direction_name]:
            totals[direction_name][currency]["total_amount"] = str(
                totals[direction_name][currency]["total_amount"]
            )

    # --------------------------------------------------
    # 7. RETURN LINK ANALYSIS
    # --------------------------------------------------
        # Count distinct counterparty accounts.
        unique_counterparties = len({
            row.counterparty for row in grouped_results
        })

        return jsonify({
            "account_id": account_id,
            "total_counterparties": unique_counterparties,
            "total_transactions": total_transactions,
            "totals_by_direction": totals,
            "links": links
        }), 200