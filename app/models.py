from datetime import datetime, timezone
from flask_login import UserMixin
from sqlalchemy import Numeric
from werkzeug.security import generate_password_hash, check_password_hash

from app.extensions import db

class Role(db.Model):

    __tablename__ = "roles"

    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(
        db.String(50),
        unique=True,
        nullable=False
    )

    description = db.Column(
        db.String(255)
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    def __repr__(self):
        return f"<Role {self.name}>"



class User(UserMixin, db.Model):

    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)

    username = db.Column(
        db.String(80),
        unique=True,
        nullable=False,
        index=True
    )

    full_name = db.Column(
        db.String(150),
        nullable=False
    )

    password_hash = db.Column(
        db.String(255),
        nullable=False
    )

    role_id = db.Column(
        db.Integer,
        db.ForeignKey("roles.id"),
        nullable=False
    )

    is_active = db.Column(
        db.Boolean,
        default=True,
        nullable=False
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationship with Role
    role = db.relationship(
        "Role",
        backref="users"
    )

    # Hash password before storing it
    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    # Verify password during login
    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def __repr__(self):
        return f"<User {self.username}>"

class TransactionImportBatch(db.Model):

    __tablename__ = "transaction_import_batches"

    id = db.Column(
        db.Integer,
        primary_key=True
    )

    # Unique reference for each CSV import operation.
    batch_reference = db.Column(
        db.String(50),
        unique=True,
        nullable=False,
        index=True
    )

    # Original CSV filename.
    source_filename = db.Column(
        db.String(255),
        nullable=False
    )

    # User who performed the import.
    imported_by = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=True
    )

    # Date and time of import.
    imported_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Number of transactions in this batch.
    record_count = db.Column(
        db.Integer,
        default=0,
        nullable=False
    )

    # Relationship with imported transactions.
    transactions = db.relationship(
        "Transaction",
        back_populates="import_batch"
    )

class Transaction(db.Model):

    __tablename__ = "transactions"

    id = db.Column(db.Integer, primary_key=True)

    # Identifies the CSV import batch.
    # Nullable so existing transactions remain valid.
    import_batch_id = db.Column(
        db.Integer,
        db.ForeignKey("transaction_import_batches.id"),
        nullable=True,
        index=True
    )


    # Unique transaction reference from the source system
    external_transaction_id = db.Column(
        db.String(100),
        unique=True,
        nullable=False,
        index=True
    )

    # Sender and receiver account identifiers
    sender_account = db.Column(
        db.String(50),
        nullable=False,
        index=True
    )

    receiver_account = db.Column(
        db.String(50),
        nullable=False,
        index=True
    )

    # Transaction amount: use Numeric for financial accuracy
    amount = db.Column(
        Numeric(18, 2),
        nullable=False
    )

    currency = db.Column(
        db.String(3),
        default="ETB",
        nullable=False
    )

    transaction_type = db.Column(
        db.String(30),
        nullable=False
    )

    channel = db.Column(
        db.String(50)
    )

    transaction_timestamp = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        index=True
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationship with the import batch.
    import_batch = db.relationship(
        "TransactionImportBatch",
        back_populates="transactions"
    )

    def __repr__(self):
        return (
            f"<Transaction "
            f"{self.external_transaction_id}: "
            f"{self.amount} {self.currency}>"
        )

class Rule(db.Model):

    __tablename__ = "rules"

    id = db.Column(db.Integer, primary_key=True)

    rule_code = db.Column(
        db.String(20),
        unique=True,
        nullable=False
    )

    name = db.Column(
        db.String(150),
        nullable=False
    )

    description = db.Column(
        db.Text
    )

    threshold_value = db.Column(
        db.Numeric(18, 2), nullable=True
    )
    threshold_count = db.Column(db.Integer, nullable=True)

    window_minutes = db.Column(
        db.Integer, nullable=True
    )

    is_enabled = db.Column(
        db.Boolean,
        default=True,
        nullable=False
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    def __repr__(self):
        return f"<Rule {self.rule_code}: {self.name}>"

# Many-to-many relationship between alerts and transactions.
# One alert can contain multiple transactions.
# One transaction can be associated with multiple alerts.

alert_transactions = db.Table(
    "alert_transactions",

    db.Column(
        "alert_id",
        db.Integer,
        db.ForeignKey("alerts.id", ondelete="CASCADE"),
        primary_key=True
    ),

    db.Column(
        "transaction_id",
        db.Integer,
        db.ForeignKey("transactions.id", ondelete="CASCADE"),
        primary_key=True
    )
)
class Alert(db.Model):

    __tablename__ = "alerts"

    id = db.Column(db.Integer, primary_key=True)

    # Rule responsible for generating this alert
    rule_id = db.Column(
        db.Integer,
        db.ForeignKey("rules.id"),
        nullable=False
    )
        # Transactions that triggered this alert
    transactions = db.relationship(
        "Transaction",
        secondary=alert_transactions,
        backref="alerts"
    )

    # Account associated with the detected pattern
    subject_account = db.Column(
        db.String(50),
        nullable=False,
        index=True
    )

    detected_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    severity = db.Column(
        db.String(20),
        nullable=False
    )

    status = db.Column(
        db.String(20),
        default="OPEN",
        nullable=False
    )

    reason = db.Column(
        db.Text,
        nullable=False
    )

    # Prevent duplicate alerts when rules run repeatedly
    deduplication_key = db.Column(
        db.String(255),
        unique=True,
        nullable=False
    )

    # Relationship with Rule
    rule = db.relationship(
        "Rule",
        backref="alerts"
    )

    def __repr__(self):
        return f"<Alert {self.id}: {self.severity}>"

class Case(db.Model):

    __tablename__ = "cases"

    id = db.Column(db.Integer, primary_key=True)

    # Alert that initiated this investigation
    alert_id = db.Column(
        db.Integer,
        db.ForeignKey("alerts.id"),
        unique=True,
        nullable=False
    )

    title = db.Column(
        db.String(200),
        nullable=False
    )

    priority = db.Column(
        db.String(20),
        default="MEDIUM",
        nullable=False
    )

    status = db.Column(
        db.String(30),
        default="OPEN",
        nullable=False
    )

    # Investigator assigned to this case
    assigned_to = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=True
    )

    resolution = db.Column(
        db.Text,
        nullable=True
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    updated_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    closed_at = db.Column(
        db.DateTime(timezone=True),
        nullable=True
    )

    # Relationships
    alert = db.relationship(
        "Alert",
        backref=db.backref("case", uselist=False)
    )

    investigator = db.relationship(
        "User",
        backref="assigned_cases"
    )

    def __repr__(self):
        return f"<Case {self.id}: {self.title}>"

class CaseNote(db.Model):

    __tablename__ = "case_notes"

    id = db.Column(
        db.Integer,
        primary_key=True
    )

    # Investigation this note belongs to
    case_id = db.Column(
        db.Integer,
        db.ForeignKey("cases.id"),
        nullable=False,
        index=True
    )

    # User who wrote the note
    author_user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=False
    )

    # Note content
    note = db.Column(
        db.Text,
        nullable=False
    )

    # Note creation time
    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationships
    case = db.relationship(
        "Case",
        backref=db.backref(
            "notes",
            cascade="all, delete-orphan"
        )
    )

    author = db.relationship(
        "User",
        backref="written_notes"
    )

    def __repr__(self):
        return f"<CaseNote {self.id}: Case {self.case_id}>"
class AuditLog(db.Model):

    __tablename__ = "audit_logs"

    id = db.Column(
        db.Integer,
        primary_key=True
    )

    # User who performed the action
    actor_user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id"),
        nullable=True
    )

    # Action performed
    action = db.Column(
        db.String(100),
        nullable=False
    )

    # Type of affected record
    entity_type = db.Column(
        db.String(50),
        nullable=False
    )

    # ID of affected record
    entity_id = db.Column(
        db.Integer,
        nullable=True
    )

    # Additional action details
    description = db.Column(
        db.Text
    )

    # Action timestamp
    created_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True
    )

    # Relationship with User
    actor = db.relationship(
        "User",
        backref="audit_logs"
    )

    def __repr__(self):
        return f"<AuditLog {self.id}: {self.action}>"