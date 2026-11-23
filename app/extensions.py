from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_login import LoginManager
from flask_wtf.csrf import CSRFProtect


# Database connection manager
db = SQLAlchemy()

# Database migration manager
migrate = Migrate()

# User authentication manager
login_manager = LoginManager()

# CSRF protection
csrf = CSRFProtect()