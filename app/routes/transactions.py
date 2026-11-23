
from uuid import uuid4
import csv
import io
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError
from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user

from app.extensions import db
from app.models import (
    Transaction,
    TransactionImportBatch,
    AuditLog
)
from app.permissions import role_required
from app.services.transaction_service import (
    create_transaction,
    validate_transaction_data
)

# Create the transactions blueprint.
transactions_bp = Blueprint(
    "transactions",
    __name__,
    url_prefix="/transactions"
)


# --------------------------------------------------
# 1. IMPORT ONE TRANSACTION
# --------------------------------------------------

@transactions_bp.route("/import", methods=["POST"])
@login_required
@role_required("Administrator", "Analyst/Investigator")
def import_transaction():

    # ==================================================
    # OPTION 1: IMPORT ONE TRANSACTION USING JSON
    # ==================================================

    if request.is_json:

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "message": "Request must contain a valid JSON object."
            }), 400

        try:
            transaction = create_transaction(data, commit=False)

            # Create an audit record.
            audit = AuditLog(
                actor_user_id=current_user.id,
                action="TRANSACTION_IMPORTED",
                entity_type="Transaction",
                entity_id=transaction.id,
                description=(
                    f"Imported transaction "
                    f"{transaction.external_transaction_id}."
                )
            )

            db.session.add(audit)
            db.session.commit()

            return jsonify({
                "message": "Transaction imported successfully.",
                "transaction": {
                    "id": transaction.id,
                    "external_transaction_id":
                        transaction.external_transaction_id,
                    "sender_account": transaction.sender_account,
                    "receiver_account": transaction.receiver_account,
                    "amount": str(transaction.amount),
                    "currency": transaction.currency,
                    "transaction_type": transaction.transaction_type,
                    "channel": transaction.channel,
                    "transaction_timestamp":
                        transaction.transaction_timestamp.isoformat()
                }
            }), 201

        except ValueError as error:

            message = str(error)

            if "already exists" in message:
                return jsonify({"message": message}), 409

            return jsonify({"message": message}), 400

        except SQLAlchemyError:
            db.session.rollback()

            return jsonify({
                "message": "An unexpected error occurred while importing the transaction."
            }), 500

    # ==================================================
    # OPTION 2: IMPORT MULTIPLE TRANSACTIONS USING CSV
    # ==================================================

    uploaded_file = request.files.get("file")

    if not uploaded_file or not uploaded_file.filename:
        return jsonify({
            "message": "Please upload a CSV file using the 'file' field."
        }), 400

    try:
        # Read the uploaded CSV file.
        file_content = uploaded_file.read().decode("utf-8-sig")

        # Convert the file content into a readable CSV stream.
        csv_file = io.StringIO(file_content)

        reader = csv.DictReader(csv_file)

        # Define the required CSV columns.
        required_columns = {
            "transaction_id",
            "sender_account",
            "receiver_account",
            "amount",
            "currency",
            "transaction_type",
            "channel",
            "transaction_timestamp"
        }

        # Validate the CSV header.
        if (
            not reader.fieldnames
            or len(reader.fieldnames) != len(required_columns)
            or set(reader.fieldnames) != required_columns
        ):
            return jsonify({
                "message": "Invalid CSV columns. Please use the required eight columns."
            }), 400

        cleaned_transactions = []
        transaction_ids = set()

        # Read and validate every CSV row.
        for row_number, row in enumerate(reader, start=2):

            # Skip completely empty rows.
            if not row or all(
                value is None or not str(value).strip()
                for value in row.values()
            ):
                continue

            # Reject rows containing extra columns.
            if None in row:
                raise ValueError(
                    f"Row {row_number} contains extra columns."
                )

            # Map CSV column names to database/service field names.
            transaction_data = {
                "external_transaction_id": row.get("transaction_id"),
                "sender_account": row.get("sender_account"),
                "receiver_account": row.get("receiver_account"),
                "amount": row.get("amount"),
                "currency": row.get("currency"),
                "transaction_type": row.get("transaction_type"),
                "channel": row.get("channel"),
                "transaction_timestamp": row.get(
                    "transaction_timestamp"
                )
            }

            # Validate using the existing transaction service.
            try:
                cleaned_data = validate_transaction_data(
                    transaction_data
                )
            except ValueError as error:
                raise ValueError(
                    f"Row {row_number}: {error}"
                ) from error

            transaction_id = cleaned_data["external_transaction_id"]

            # Check for duplicate IDs inside the uploaded CSV.
            if transaction_id in transaction_ids:
                raise ValueError(
                    f"Row {row_number}: Duplicate transaction ID "
                    f"{transaction_id} in the CSV file."
                )

            transaction_ids.add(transaction_id)
            cleaned_transactions.append(cleaned_data)

            # Limit one upload to 1,000 transactions.
            if len(cleaned_transactions) > 1000:
                raise ValueError(
                    "CSV file cannot contain more than 1,000 transactions."
                )

        if not cleaned_transactions:
            return jsonify({
                "message": "The CSV file contains no transactions."
            }), 400

        # Check whether any IDs already exist in PostgreSQL.
        existing_ids = {
            result[0]
            for result in db.session.query(
                Transaction.external_transaction_id
            ).filter(
                Transaction.external_transaction_id.in_(
                    list(transaction_ids)
                )
            ).all()
        }

        if existing_ids:
            duplicate_ids = sorted(existing_ids)

            return jsonify({
                "message": "Some transaction IDs already exist in the database.",
                "duplicate_ids": duplicate_ids
            }), 409

        # ==================================================
        # CREATE A NEW CSV IMPORT BATCH
        # ==================================================

        # Generate a unique batch reference.
        batch_reference = f"CSV-BATCH-{uuid4().hex[:8].upper()}"

        # Create the batch record.
        import_batch = TransactionImportBatch(
            batch_reference=batch_reference,
            source_filename=uploaded_file.filename,
            imported_by=current_user.id,
            record_count=len(cleaned_transactions)
        )

        # Add the batch to the database session.
        db.session.add(import_batch)

        # Save temporarily to generate the batch ID.
        db.session.flush()


        # ==================================================
        # CREATE TRANSACTIONS LINKED TO THIS BATCH
        # ==================================================

        new_transactions = [
            Transaction(
                **data,
                import_batch_id=import_batch.id
            )
            for data in cleaned_transactions
        ]

        db.session.add_all(new_transactions)
        # Save temporarily so PostgreSQL generates transaction IDs.
        db.session.flush()

        # Create one audit record for each transaction.
        audit_records = []

        for transaction in new_transactions:

            audit = AuditLog(
                actor_user_id=current_user.id,
                action="TRANSACTION_IMPORTED",
                entity_type="Transaction",
                entity_id=transaction.id,
                description=(
                    f"Imported transaction "
                    f"{transaction.external_transaction_id} "
                    f"from CSV."
                )
            )

            audit_records.append(audit)

        db.session.add_all(audit_records)

        # Commit all transactions and audit records together.
        db.session.commit()
        return jsonify({
            "message": "CSV transactions imported successfully.",

            # Import batch information.
            "batch": {
                "id": import_batch.id,
                "batch_reference": import_batch.batch_reference,
                "source_filename": import_batch.source_filename,
                "record_count": import_batch.record_count,
                "imported_by": import_batch.imported_by,
                "imported_at": import_batch.imported_at.isoformat()
            },

            # Import summary.
            "imported_count": len(new_transactions),

            # Imported transaction information.
            "transactions": [
                {
                    "id": transaction.id,
                    "external_transaction_id":
                        transaction.external_transaction_id
                }
                for transaction in new_transactions
            ]
        }), 201
    except (ValueError, UnicodeDecodeError, csv.Error) as error:

        db.session.rollback()

        return jsonify({
            "message": str(error)
        }), 400

    except SQLAlchemyError:

        db.session.rollback()

        return jsonify({
            "message": "An unexpected error occurred while importing the CSV file."
        }), 500

# --------------------------------------------------
# 2. GET TRANSACTIONS
# --------------------------------------------------

@transactions_bp.route("/", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_transactions():

    # Start with all transactions.
    query = Transaction.query

    # Search by transaction ID or account number.
    search = request.args.get("search", "").strip()

    if search:
        search_pattern = f"%{search}%"

        query = query.filter(
            or_(
    Transaction.external_transaction_id.ilike(search_pattern),
                Transaction.sender_account.ilike(search_pattern),
                Transaction.receiver_account.ilike(search_pattern)
            )
       )
    # Optional sender account filter.
    sender = request.args.get("sender")

    if sender:
        query = query.filter(
            Transaction.sender_account == sender
        )

    # Optional receiver account filter.
    receiver = request.args.get("receiver")

    if receiver:
        query = query.filter(
            Transaction.receiver_account == receiver
        )

    # Optional transaction type filter.
    transaction_type = request.args.get("type")

    if transaction_type:
        query = query.filter(
            Transaction.transaction_type == transaction_type.upper()
        )

    # Pagination parameters.
    try:
        page = int(request.args.get("page", 1))
        per_page = int(request.args.get("per_page", 20))

    except ValueError:
        return jsonify({
            "message": "Page and per_page must be integers."
        }), 400

    if page < 1 or per_page < 1 or per_page > 100:
        return jsonify({
            "message": "Invalid pagination values. per_page must be between 1 and 100."
        }), 400

    # Sort newest transactions first.
    pagination = (
        query
        .order_by(Transaction.transaction_timestamp.desc())
        .paginate(
            page=page,
            per_page=per_page,
            error_out=False
        )
    )

    # Convert database records into JSON-safe dictionaries.
    transactions = []

    for transaction in pagination.items:

        transactions.append({
            "id": transaction.id,
            "external_transaction_id": transaction.external_transaction_id,
            "sender_account": transaction.sender_account,
            "receiver_account": transaction.receiver_account,
            "amount": str(transaction.amount),
            "currency": transaction.currency,
            "transaction_type": transaction.transaction_type,
            "channel": transaction.channel,
            "transaction_timestamp": (
                transaction.transaction_timestamp.isoformat()
            )
        })

    return jsonify({
        "transactions": transactions,
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total_records": pagination.total,
            "total_pages": pagination.pages
        }
    }), 200
