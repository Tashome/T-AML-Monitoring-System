from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from flask_login import current_user, login_required
from flask import (Flask, jsonify, render_template,
                   redirect, url_for, request, flash)
from app.extensions import(db, migrate, login_manager, csrf)
from app.routes.search import search_bp
from app.permissions import role_required
from app.routes.audit_logs import audit_logs_bp
from app import models
from app.models import User
from app.commands import register_commands
from app.routes.auth import auth_bp
from config import Config
from app.routes.cases import cases_bp
from app.routes.dashboard import dashboard_bp
from app.routes.link_analysis import links_bp
from app.routes.timeline import timeline_bp
from app.routes.alerts import alerts_bp
from app.routes.transactions import transactions_bp
from app.routes.rules import rules_bp
from app.routes.users import users_bp
def create_app():
    """Create and configure the Flask application.
       Initialize extensions, register blueprints,
       and configure application settings.
    """
    app = Flask(__name__)
    # Load configuration
    app.config.from_object(Config)
    # Initialize extensions
    db.init_app(app)
    migrate.init_app(app, db)
    login_manager.init_app(app)
    # Redirect unauthenticated frontend users to the login page.
    login_manager.login_view = "frontend_login"
    csrf.init_app(app)
    # Register authentication routes.
    app.register_blueprint(auth_bp)
    # Register user management routes.
    app.register_blueprint(users_bp)
    # Register transaction management routes.
    app.register_blueprint(transactions_bp)
    # Register AML rules routes
    app.register_blueprint(rules_bp)
    # Register alert management routes
    app.register_blueprint(alerts_bp)
    # Register investigation case routes
    app.register_blueprint(cases_bp)
    app.register_blueprint(links_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(timeline_bp)
    # Register global search routes.
    app.register_blueprint(search_bp)
    app.register_blueprint(
        audit_logs_bp,
        url_prefix="/audit-logs"
        )
    # Register custom Flask CLI commands.
    register_commands(app)
    # Return JSON instead of redirecting unauthenticated API users.
    @login_manager.unauthorized_handler
    def unauthorized():
        # API requests receive a JSON response.
        if request.path.startswith((
            "/auth/",
            "/transactions/",
            "/alerts/",
            "/cases/",
            "/users/",
            "/rules/",
            "/accounts/",
            "/dashboard/",
            "/audit-logs/"
        )):
            return jsonify({
                "message": "Authentication required. Please log in."
            }), 401
        # Frontend requests redirect to the login page.
        return redirect(url_for("frontend_login"))
    # Retrieve a logged-in user from the database
    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))
        # Test PostgreSQL connection
        # Test PostgreSQL connection
    with app.app_context():
        try:
            db.session.execute(text("SELECT 1"))
            print("PostgreSQL connection successful!")
        except SQLAlchemyError as error:
            db.session.rollback()
            print("PostgreSQL connection failed:", error)
    # =====================================
    # FRONTEND LOGIN PAGE
    # =====================================
    @app.route("/login")
    def frontend_login():
        if current_user.is_authenticated:
            return redirect(url_for("home"))
        return render_template("login.html")
    # =====================================
    # FRONTEND DASHBOARD
    # =====================================
    @app.route("/")
    @login_required
    def home():
        return render_template("dashboard.html")
        # =====================================
    # FRONTEND PAGE ROUTES
    # =====================================
    @app.route("/transactions-page")
    @login_required
    def transactions_page():
        return render_template("pages/transactions.html")
    @app.route("/alerts-page")
    @login_required
    def alerts_page():
        return render_template("pages/alerts.html")
    @app.route("/cases-page")
    @login_required
    def cases_page():
        return render_template("pages/cases.html")
    # Audit Logs frontend page
    @app.route("/audit-logs-page")
    @login_required
    def audit_logs_page():
        return render_template("pages/audit_logs.html")
    # Link Analysis frontend page
    @app.route("/link-analysis-page")
    @login_required
    def link_analysis_page():
        return render_template("pages/link_analysis.html")
    # Timeline Analysis frontend page
    @app.route("/timeline-page")
    @login_required
    def timeline_page():
        return render_template("pages/timeline.html")
    # Administrator-only User Management page.
    @app.route("/users-page")
    @login_required
    @role_required("Administrator")
    def users_page():
        return render_template(
             "pages/users.html"
        )
    # Return Flask application
    return app