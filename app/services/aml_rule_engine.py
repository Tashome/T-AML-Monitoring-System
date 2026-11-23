
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import or_

from app.extensions import db
from app.models import (
    Rule,
    Transaction,
    Alert
)


def get_transactions_for_account(account, start_time, end_time):
    """
    Retrieve transactions involving an account within a time window.
    """

    return Transaction.query.filter(
        or_(
            Transaction.sender_account == account,
            Transaction.receiver_account == account
        ),
        Transaction.transaction_timestamp >= start_time,
        Transaction.transaction_timestamp <= end_time
    ).order_by(
        Transaction.transaction_timestamp.asc()
    ).all()


def create_alert(rule, account, matched_transactions, reason, severity):
    """
    Create an alert and associate its matching transactions.

    Prevent duplicate alerts using a unique deduplication key.
    """

    if not matched_transactions:
        return False

    # Sort transaction IDs to create a consistent key.
    transaction_ids = sorted(
        transaction.id for transaction in matched_transactions
    )

    deduplication_key = (
        f"{rule.rule_code}:{account}:"
        + ",".join(map(str, transaction_ids))
    )

    # Check whether this alert already exists.
    existing_alert = Alert.query.filter_by(
        deduplication_key=deduplication_key
    ).first()

    if existing_alert:
        return False

    alert = Alert(
        rule_id=rule.id,
        subject_account=account,
        severity=severity,
        status="OPEN",
        reason=reason,
        deduplication_key=deduplication_key,
        transactions=matched_transactions
    )

    db.session.add(alert)

    return True


def run_aml_rules():
    """
    Execute all enabled AML detection rules against
    all transactions stored in PostgreSQL.

    Import batches are used for transaction import tracking,
    not for restricting AML detection.
    """

    # --------------------------------------------------
    # 1. LOAD ENABLED AML RULES
    # --------------------------------------------------

    rules = Rule.query.filter_by(
        is_enabled=True
    ).all()

    created_alerts = 0

    # --------------------------------------------------
    # 2. LOAD ALL TRANSACTIONS FROM POSTGRESQL
    # --------------------------------------------------

    all_transactions = Transaction.query.order_by(
        Transaction.transaction_timestamp.asc()
    ).all()

    # Collect all sender and receiver accounts.
    accounts = set()

    for transaction in all_transactions:
        accounts.add(transaction.sender_account)
        accounts.add(transaction.receiver_account)

    # --------------------------------------------------
    # 3. EXECUTE EACH ENABLED AML RULE
    # --------------------------------------------------

    for rule in rules:

        # --------------------------------------------------
        # AML-01: Large transaction
        # --------------------------------------------------

        if rule.rule_code == "AML-01":

            threshold = Decimal(str(rule.threshold_value))

            for transaction in all_transactions:

                if (
                    transaction.currency == "ETB"
                    and transaction.amount >= threshold
                ):

                    reason = (
                        f"Transaction {transaction.external_transaction_id} "
                        f"has an amount of {transaction.amount} ETB, "
                        f"which meets or exceeds the {threshold} ETB threshold."
                    )

                    created = create_alert(
                        rule=rule,
                        account=transaction.sender_account,
                        matched_transactions=[transaction],
                        reason=reason,
                        severity="HIGH"
                    )

                    if created:
                        created_alerts += 1

        # --------------------------------------------------
        # AML-02: High transaction count within 24 hours
        # Counts outgoing transactions only.
        # --------------------------------------------------

        elif rule.rule_code == "AML-02":

            threshold = rule.threshold_count
            window = timedelta(minutes=rule.window_minutes)

            for account in accounts:

                account_transactions = [
                    transaction
                    for transaction in all_transactions
                    if transaction.sender_account == account
                ]

                for transaction in account_transactions:

                    end_time = transaction.transaction_timestamp
                    start_time = end_time - window

                    matching = [
                        item for item in account_transactions
                        if start_time <= item.transaction_timestamp <= end_time
                    ]

                    if len(matching) >= threshold:

                        reason = (
                            f"Account {account} made {len(matching)} "
                            f"outgoing transactions within a rolling "
                            f"{rule.window_minutes}-minute period. "
                            f"Threshold: {threshold}."
                        )

                        created = create_alert(
                            rule=rule,
                            account=account,
                            matched_transactions=matching,
                            reason=reason,
                            severity="MEDIUM"
                        )

                        if created:
                            created_alerts += 1

                        break

        # --------------------------------------------------
        # AML-03: High total outgoing transfers within 24 hours
        # --------------------------------------------------

        elif rule.rule_code == "AML-03":

            threshold = Decimal(str(rule.threshold_value))
            window = timedelta(minutes=rule.window_minutes)

            for account in accounts:

                outgoing = [
                    transaction
                    for transaction in all_transactions
                    if (
                        transaction.sender_account == account
                        and transaction.transaction_type == "TRANSFER"
                        and transaction.currency == "ETB"
                    )
                ]

                for transaction in outgoing:

                    end_time = transaction.transaction_timestamp
                    start_time = end_time - window

                    matching = [
                        item for item in outgoing
                        if start_time <= item.transaction_timestamp <= end_time
                    ]

                    total_amount = sum(
                        (item.amount for item in matching),
                        Decimal("0.00")
                    )

                    if total_amount >= threshold:

                        reason = (
                            f"Account {account} sent a total of "
                            f"{total_amount} ETB in outgoing transfers "
                            f"within {rule.window_minutes} minutes. "
                            f"Threshold: {threshold} ETB."
                        )

                        created = create_alert(
                            rule=rule,
                            account=account,
                            matched_transactions=matching,
                            reason=reason,
                            severity="HIGH"
                        )

                        if created:
                            created_alerts += 1

                        break

        # --------------------------------------------------
        # AML-04: Repeated transfers to the same beneficiary
        # --------------------------------------------------

        elif rule.rule_code == "AML-04":

            threshold = rule.threshold_count
            window = timedelta(minutes=rule.window_minutes)

            for account in accounts:

                outgoing = [
                    transaction
                    for transaction in all_transactions
                    if (
                        transaction.sender_account == account
                        and transaction.transaction_type == "TRANSFER"
                    )
                ]

                beneficiaries = set(
                    transaction.receiver_account
                    for transaction in outgoing
                )

                for beneficiary in beneficiaries:

                    beneficiary_transactions = [
                        transaction
                        for transaction in outgoing
                        if transaction.receiver_account == beneficiary
                    ]

                    for transaction in beneficiary_transactions:

                        end_time = transaction.transaction_timestamp
                        start_time = end_time - window

                        matching = [
                            item for item in beneficiary_transactions
                            if start_time <= item.transaction_timestamp <= end_time
                        ]

                        if len(matching) >= threshold:

                            reason = (
                                f"Account {account} sent {len(matching)} "
                                f"transfers to beneficiary {beneficiary} "
                                f"within {rule.window_minutes} minutes. "
                                f"Threshold: {threshold} transfers."
                            )

                            created = create_alert(
                                rule=rule,
                                account=account,
                                matched_transactions=matching,
                                reason=reason,
                                severity="MEDIUM"
                            )

                            if created:
                                created_alerts += 1

                            break

    # --------------------------------------------------
    # 4. SAVE GENERATED ALERTS
    # --------------------------------------------------

    db.session.commit()

    # --------------------------------------------------
    # 5. RETURN EXECUTION SUMMARY
    # --------------------------------------------------

    return {
        "message": "AML rule execution completed.",
        "rules_checked": len(rules),
        "transactions_analyzed": len(all_transactions),
        "alerts_created": created_alerts
    }
