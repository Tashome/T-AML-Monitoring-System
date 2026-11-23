
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Transaction


# Supported transaction types.
ALLOWED_TRANSACTION_TYPES = {
    "TRANSFER",
    "DEPOSIT",
    "WITHDRAWAL",
    "PAYMENT"
}


def validate_transaction_data(data):
    """
    Validate incoming transaction data.

    Returns a cleaned dictionary if valid.
    Raises ValueError if validation fails.
    """

    if not isinstance(data, dict):
        raise ValueError("Transaction data must be a JSON object.")

    # Required text fields.
    required_fields = [
        "external_transaction_id",
        "sender_account",
        "receiver_account",
        "currency",
        "transaction_type",
        "transaction_timestamp"
    ]

    for field in required_fields:
        value = data.get(field)

        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field} is required.")

    # Clean text fields.
    transaction_id = data["external_transaction_id"].strip()
    sender = data["sender_account"].strip()
    receiver = data["receiver_account"].strip()
    currency = data["currency"].strip().upper()
    transaction_type = data["transaction_type"].strip().upper()

    # Validate text lengths.
    if len(transaction_id) > 100:
        raise ValueError("Transaction ID is too long.")

    if len(sender) > 50 or len(receiver) > 50:
        raise ValueError("Account ID must not exceed 50 characters.")

    # Validate that sender and receiver are different.
    if sender == receiver:
        raise ValueError("Sender and receiver accounts must be different.")

    # Validate currency.
    if len(currency) != 3 or not currency.isalpha():
        raise ValueError("Currency must contain three letters, such as ETB.")

    # Validate transaction type.
    if transaction_type not in ALLOWED_TRANSACTION_TYPES:
        raise ValueError("Unsupported transaction type.")

    # Validate amount using Decimal.
    amount_value = data.get("amount")

    if isinstance(amount_value, bool) or not isinstance(
        amount_value, (str, int, float, Decimal)
    ):
        raise ValueError("Amount must be a valid number.")
    try:
        amount = Decimal(str(amount_value))

    except (InvalidOperation, ValueError) as exc:
        raise ValueError("Invalid transaction amount.") from exc

    if not amount.is_finite() or amount <= 0:
        raise ValueError("Amount must be greater than zero.") from exc

    # PostgreSQL NUMERIC(18, 2) supports up to 16 integer digits.
    if amount >= Decimal("10000000000000000"):
        raise ValueError("Amount exceeds the supported database limit.")

    # Reject amounts with more than two decimal places.
    if amount.as_tuple().exponent < -2:
        raise ValueError("Amount cannot have more than two decimal places.")

    # Validate timestamp.
    timestamp_value = data["transaction_timestamp"].strip()

    try:
        # Convert ISO 8601 timestamps ending in Z.
        if timestamp_value.endswith("Z"):
            timestamp_value = timestamp_value[:-1] + "+00:00"

        transaction_timestamp = datetime.fromisoformat(timestamp_value)

    except ValueError as e:
        raise ValueError(
            "Invalid timestamp. Use ISO 8601 format with a timezone."
        ) from e

    # Timezone is required to avoid ambiguous timestamps.
    if (
        transaction_timestamp.tzinfo is None
        or transaction_timestamp.utcoffset() is None
    ):
        raise ValueError("Timestamp must include a timezone.")

    # Store timestamps consistently in UTC.
    transaction_timestamp = transaction_timestamp.astimezone(timezone.utc)

    # Validate optional channel.
    channel = data.get("channel")

    if channel is not None:
        if not isinstance(channel, str) or not channel.strip():
            raise ValueError("Channel must be a non-empty string.")

        channel = channel.strip().upper()

        if len(channel) > 50:
            raise ValueError("Channel must not exceed 50 characters.")

    # Return cleaned transaction information.
    return {
        "external_transaction_id": transaction_id,
        "sender_account": sender,
        "receiver_account": receiver,
        "amount": amount,
        "currency": currency,
        "transaction_type": transaction_type,
        "channel": channel,
        "transaction_timestamp": transaction_timestamp
    }



def create_transaction(data, commit=True):
    """
    Validate and save one transaction to PostgreSQL.

    commit=True:
        Save the transaction immediately.

    commit=False:
        Flush the transaction to PostgreSQL without committing.
        This allows another operation, such as audit logging,
        to be committed together with the transaction.
    """

    # Step 1: Validate transaction information.
    cleaned_data = validate_transaction_data(data)

    # Step 2: Check for an existing transaction ID.
    existing_transaction = Transaction.query.filter_by(
        external_transaction_id=cleaned_data["external_transaction_id"]
    ).first()

    if existing_transaction:
        raise ValueError("Transaction ID already exists.")

    # Step 3: Create a transaction model object.
    transaction = Transaction(**cleaned_data)
    # Step 4: Add and save the transaction.
    try:
        db.session.add(transaction)

        if commit:
            # Save permanently when using the default behavior.
            db.session.commit()
        else:
            # Generate the database ID without committing.
            db.session.flush()

    except IntegrityError as exc:
        db.session.rollback()

        # Also handles duplicate IDs submitted concurrently.
        raise ValueError("Transaction ID already exists.") from exc
    except Exception:
        db.session.rollback()
        raise

    return transaction
