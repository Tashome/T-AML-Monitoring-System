# T-AML Monitoring \& Investigation System

A Python Flask and PostgreSQL-based Anti-Money Laundering (AML) Monitoring and Investigation System prototype.

## 1. Project Overview

The T-AML Monitoring \& Investigation System is a software prototype designed to demonstrate how financial institutions can monitor synthetic financial transactions, identify potentially suspicious activities using rule-based detection, generate alerts, and support investigations through case management and transaction analysis.

The system provides a centralized platform for transaction monitoring, alert management, investigation workflows, and audit logging.

Note: This project is an educational and demonstration prototype. It uses synthetic financial transaction data for decision-making.

## 2. Key Features

User Authentication: Secure login and session management.

Role-Based Access Control: Different permissions for administrators, analysts/investigators, and read-only reviewers.

Transaction Management: Import and retrieve financial transaction records.

AML Rule Engine: Execute configurable rule-based transaction monitoring.

Alert Management: Generate and manage alerts from suspicious transaction patterns.

Case Management: Create, assign, update, and investigate cases.

Transaction Timeline: Review account transaction history.

Link Analysis: Explore relationships between financial accounts.

Dashboard: Monitor transaction statistics, alerts, and investigation activity.

Audit Logging: Record important system activities.

## 3. Technology Stack

#### Technology with their purpose

Python: Backend programming language

Flask: Web application framework

PostgreSQL: Relational database

Flask-SQLAlchemy: Database ORM

Flask-Migrate: Database migrations

Flask-Login: User authentication

Flask-WTF: Form handling and CSRF protection

HTML: Web page structure

CSS: Frontend styling

JavaScript: Frontend interaction

pytest: Testing framework

Git and GitHub: Version control and project hosting

## 4. System Architecture

The application follows a layered architecture that separates presentation, application, business logic, data access, and database responsibilities.

#### 4.1 Architecture Layers

##### 1. Presentation Layer

HTML

CSS

JavaScript

Web browser interface

Provides the interface through which users interact with the application.

##### 2. Application Layer

Flask routes

API endpoints

Authentication

Authorization

Request and response handling

Receives user requests, validates access permissions, and coordinates application operations.

##### 3. Business Logic Layer

AML Rule Engine

Transaction Service

Rule Service

Processes financial transactions and executes AML monitoring logic.

##### 4. Data Access Layer

SQLAlchemy ORM

Database Models

Defines database entities and manages communication between the application and PostgreSQL.

##### 5. Database Layer

PostgreSQL

Stores users, transactions, AML rules, alerts, cases, and audit logs.

#### 4.2 Request Processing Flow

A user submits a request through the web interface or an API client.

Flask receives the request through the appropriate route.

Authentication and role-based permissions are checked.

The relevant service or business logic processes the request.

SQLAlchemy performs the required database operations.

PostgreSQL stores or retrieves the requested information.

Flask returns the response to the client.

The frontend displays the results.

## 5. Project Folder Structure

AML-Monitoring-System/

│

├── app/

│   ├── \__init\__.py

│   ├── commands.py

│   ├── extensions.py

│   ├── models.py

│   ├── permissions.py

│   │

│   ├── routes/
│   |   ├── \__init\__.py

│   │   ├── alerts.py

│   │   ├── audit_logs.py

│   │   ├── auth.py

│   │   ├── cases.py

│   │   ├── dashboard.py

│   │   ├── link_analysis.py

│   │   ├── rules.py

│   │   ├── search.py

│   │   ├── timeline.py

│   │   ├── transactions.py

│   │   └── users.py

│   │

│   ├── services/

│   |   ├── \__init\__.py

│   │   ├── aml_rule_engine.py

│   │   ├── rule_service.py

│   │   └── transaction_service.py

│   ├── static/

│   │   ├── css/

│   │   └── js/

│   │

│   └── templates/

│       ├── base.html

│       ├── dashboard.html

│       ├── login.html

│       └── pages/

│

├── migrations/

│   └── versions/

│

├── config.py

├── requirements.txt

├── run.py

├── run_aml_rules.py

├── .gitignore

└── README.md

##### 5.1 Important Directories and Files

Directory/File with their Responsibility

app/routes/ - Flask API endpoints and application routes

app/services/ - Transaction processing and AML business logic

app/models.py - SQLAlchemy database models

app/extensions.py - Shared Flask extensions

app/permissions.py - Role-based access control

app/static/ -  CSS, JavaScript, and frontend assets

app/templates/ - HTML templates

migrations/ - Database schema migration history

config.py - Application and database configuration

requirements.txt - Python dependencies

run.py - Application entry point

run_aml_rules.py - AML rule execution entry point

## 6. User Roles

The application supports role-based access control.

**Administrator:** Manages users and has administrative access to system functionality.

**Analyst/Investigator:** Works with transactions, alerts, AML rules, and investigations.

 **Read-only Reviewer:** Reviews permitted system information without performing restricted modifications.

 Actual permissions are enforced by the application's backend authorization logic.

## 7. Installation and Configuration

##### 7.1 Prerequisites

 Before running the application, install:

Python

PostgreSQL

Git

Visual Studio Code (recommended)

##### 7.2 Clone the Repository

git clone https://github.com/Tashome/T-AML-Monitoring-System.git

Navigate to the project directory:

cd T-AML-Monitoring-System

##### 7.3 Create a Virtual Environment

python -m venv venv

 Activate it on Windows PowerShell:

.\venv\Scripts\Activate.ps1

##### 7.4 Install Dependencies

python -m pip install -r requirements.txt

##### 7.5 Configure Environment Variables

Create a .env file in the project root directory.

Configure the following variables using your own PostgreSQL credentials:

SECRET_KEY=your_secret_key

DB_USER=your_database_username

DB_PASSWORD=your_database_password

DB_HOST=localhost

DB_PORT=5432

DB_NAME=your_database\name

Security: Never upload your .env file, database password, or secret key to GitHub.

##### 7.6 Configure PostgreSQL

Install and start PostgreSQL.

Create a database for the application.

Update the .env file with the correct database connection details.

Apply the database migrations.

python -m flask --app run.py db upgrade

##### 7.7 Run the Application

python run.py

Open the application in your browser using the local address configured by Flask, typically:

http://127.0.0.1:5000/

## 8. API Functionality

The application provides backend endpoints for its modules, including:

Authentication and user management

Transaction import and retrieval

 AML rule management and execution

 Alert management

Case management and investigation notes

Account transaction timelines

Account link analysis

Dashboard statistics

Audit logs

API endpoints use HTTP methods such as GET, POST, and PATCH to retrieve and modify application resources.

## 9. Security Considerations

Security features implemented in the prototype include:

Password-based user authentication.

Role-based access control.

Session management.

CSRF protection.

Environment-based configuration for sensitive credentials.

Backend permission checks.

Audit logging of important system activities.

This prototype is not a production-certified security or AML solution.

## 10. Project Status

 Core application modules have been implemented, including authentication, transaction management, AML rule execution, alerts, cases, link analysis, timelines, and audit logging.

Further work includes documentation and security review.

## 11. Future Improvements

Potential future enhancements include:

Advanced AML detection techniques.

Machine learning-based suspicious activity detection.

Improved reporting and analytics.

Additional API documentation.

Automated integration and security testing.

Production deployment and monitoring.

## 12. Author

Developer: Teshome Dassale

GitHub Repository:

https://github.com/Tashome/T-AML-Monitoring-System
