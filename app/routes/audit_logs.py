
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import joinedload
from app.models import AuditLog
from app.permissions import role_required


audit_logs_bp = Blueprint(
    "audit_logs",
    __name__
)

@audit_logs_bp.route("/", methods=["GET"])
@role_required("Administrator")
def get_audit_logs():
    # Pagination
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 20, type=int)

    if page < 1 or per_page < 1 or per_page > 100:
        return jsonify({
            "message": "Invalid pagination parameters."
        }), 400

    # Base database query
    query = AuditLog.query.options(
    joinedload(AuditLog.actor)
    )

    # Filter by action
    action = request.args.get("action")

    if action:
        query = query.filter(
            AuditLog.action == action
        )

    # Filter by entity type
    entity_type = request.args.get("entity_type")

    if entity_type:
        query = query.filter(
            AuditLog.entity_type == entity_type
        )

    # Filter by user ID
    actor_user_id = request.args.get(
        "actor_user_id",
        type=int
    )

    if actor_user_id is not None:
        query = query.filter(
            AuditLog.actor_user_id == actor_user_id
        )

    # Retrieve records, newest first
    pagination = query.order_by(
        AuditLog.created_at.desc(),
        AuditLog.id.desc()
    ).paginate(
        page=page,
        per_page=per_page,
        error_out=False
    )

    # Convert database records to JSON
    audit_records = []

    for log in pagination.items:

        audit_records.append({
            "id": log.id,
            "actor_user_id": log.actor_user_id,
            "actor": (
                {
                    "full_name": log.actor.full_name,
                    "username": log.actor.username
                }
                if log.actor else None
            ),
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "description": log.description,
            "created_at": log.created_at.isoformat()
        })

    return jsonify({
        "audit_logs": audit_records,
        "pagination": {
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total_records": pagination.total,
            "total_pages": pagination.pages
        }
    }), 200
