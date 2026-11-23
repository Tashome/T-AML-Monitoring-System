from app.extensions import db
from app.models import Rule


def initialize_aml_rules():
    """
    Create the four required AML rules.
    Existing rules will not be duplicated.
    """

    rules = [
        {
            "rule_code": "AML-01",
            "name": "Large Transaction",
            "description": "Detect transactions of 100,000 ETB or more.",
            "threshold_value": 100000,
            "threshold_count": None,
            "window_minutes": None
        },
        {
            "rule_code": "AML-02",
            "name": "High Transaction Count",
            "description": "Detect accounts making 5 or more transactions within 24 hours.",
            "threshold_value": None,
            "threshold_count": 5,
            "window_minutes": 1440
        },
        {
            "rule_code": "AML-03",
            "name": "High Total Outflow",
            "description": "Detect outgoing transfers totaling 200,000 ETB or more within 24 hours.",
            "threshold_value": 200000,
            "threshold_count": None,
            "window_minutes": 1440
        },
        {
            "rule_code": "AML-04",
            "name": "Repeated Same Counterparty",
            "description": "Detect 3 or more transfers to the same beneficiary within 7 days.",
            "threshold_value": None,
            "threshold_count": 3,
            "window_minutes": 10080
        }
    ]

    created_count = 0

    for rule_data in rules:

        existing_rule = Rule.query.filter_by(
            rule_code=rule_data["rule_code"]
        ).first()

        if existing_rule is None:
            db.session.add(Rule(**rule_data))
            created_count += 1

    db.session.commit()

    return created_count