from decimal import Decimal

CENT = Decimal("0.01")


def to_money(value):
    """Round a Decimal amount to whole cents."""
    return Decimal(value).quantize(CENT)
