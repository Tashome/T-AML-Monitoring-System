
import click
from werkzeug.security import generate_password_hash
from app.extensions import db
from app.models import Role, User

def register_commands(app):
    @app.cli.command("create-admin")
    def create_admin():

        """Create system roles and the first administrator."""

        # Define the three required system roles.
        roles = [
            {
                "name": "Administrator",
                "description": "Manages users and has access to all system features."
            },
            {
                "name": "Analyst/Investigator",
                "description": "Reviews transactions, investigates alerts, and manages cases."
            },
            {
                "name": "Read-only Reviewer",
                "description": "Can view system information but cannot modify records."
            }
        ]

        # Create roles only if they do not already exist.
        for role_data in roles:

            existing_role = Role.query.filter_by(
                name=role_data["name"]
            ).first()

            if existing_role is None:
                new_role = Role(**role_data)
                db.session.add(new_role)

        db.session.flush()

        click.echo("System roles are ready.")

        # Collect administrator information.
        username = click.prompt("Enter administrator username").strip()
        full_name = click.prompt("Enter administrator full name").strip()

        # Check whether the username already exists.
        existing_user = User.query.filter_by(
            username=username
        ).first()

        if existing_user:
            db.session.rollback()
            click.echo("This username already exists.")
            return

        # Ask for a password without displaying it.
        password = click.prompt(
            "Enter administrator password",
            hide_input=True,
            confirmation_prompt=True
        )

        # Apply a minimum password length.
        if len(password) < 12:
            db.session.rollback()
            click.echo("Password must contain at least 12 characters.")
            return

        # Find the Administrator role.
        admin_role = Role.query.filter_by(
            name="Administrator"
        ).first()

        # Create the administrator account.
        admin = User(
            username=username,
            full_name=full_name,
            password_hash=generate_password_hash(password),
            role_id=admin_role.id,
            is_active=True
        )

        db.session.add(admin)
        db.session.commit()

        click.echo("Administrator account created successfully!")
        click.echo(f"Username: {username}")
