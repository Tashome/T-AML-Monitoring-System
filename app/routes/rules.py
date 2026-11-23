
from flask import Blueprint, jsonify
from flask_login import login_required, current_user
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db
from app.models import AuditLog, Rule
from app.permissions import role_required
from app.services.aml_rule_engine import run_aml_rules


rules_bp = Blueprint(
    "rules",
    __name__,
    url_prefix="/rules"
)


# ==================================================
# 1. GET AVAILABLE AML RULES
# ==================================================

@rules_bp.route("/", methods=["GET"])
@login_required
@role_required(
    "Administrator",
    "Analyst/Investigator",
    "Read-only Reviewer"
)
def get_rules():

    try:
        rules = Rule.query.order_by(
            Rule.rule_code.asc()
        ).all()

        return jsonify({
            "message": "AML rules retrieved successfully.",
            "total_rules": len(rules),
            "rules": [
                {
                    "id": rule.id,
                    "rule_code": rule.rule_code,
                    "name": rule.name,
                    "description": rule.description,
                    "threshold_value": (
                        str(rule.threshold_value)
                        if rule.threshold_value is not None
                        else None
                    ),
                    "threshold_count": rule.threshold_count,
                    "window_minutes": rule.window_minutes,
                    "is_enabled": rule.is_enabled,
                    "created_at": (
                        rule.created_at.isoformat()
                        if rule.created_at
                        else None
                    )
                }
                for rule in rules
            ]
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "message": "An error occurred while retrieving AML rules."
        }), 500


# ==================================================
# 2. EXECUTE AML RULES
# ==================================================

@rules_bp.route("/run", methods=["POST"])
@login_required
@role_required("Administrator", "Analyst/Investigator")
def execute_aml_rules():

    try:
        # Execute AML rules against all database transactions.
        result = run_aml_rules()

        # Record AML execution in the audit log.
        audit = AuditLog(
            actor_user_id=current_user.id,
            action="AML_RULES_EXECUTED",
            entity_type="AML_RULE_ENGINE",
            entity_id=None,
            description=(
                f"AML detection executed against all transactions. "
                f"Rules checked: {result['rules_checked']}. "
                f"Transactions analyzed: "
                f"{result['transactions_analyzed']}. "
                f"Alerts created: {result['alerts_created']}."
            )
        )

        db.session.add(audit)
        db.session.commit()

        return jsonify({
            "message": "AML detection completed successfully.",
            "result": result
        }), 200

    except SQLAlchemyError:
        db.session.rollback()

        return jsonify({
            "message": "An error occurred while executing AML rules."
        }), 500
