from decimal import Decimal

from django.utils import timezone

from .models import DiscountCode, Order, OrderItem
from .money import to_money


class CheckoutError(Exception):
    pass


def find_discount(code):
    if not code:
        return None
    try:
        discount = DiscountCode.objects.get(code=code.strip())
    except DiscountCode.DoesNotExist:
        raise CheckoutError("This discount code is not valid.")
    if not discount.is_active or (discount.expires_at and discount.expires_at <= timezone.now()):
        raise CheckoutError("This discount code has expired.")
    return discount


def place_order(email, items, discount_code=None):
    discount = find_discount(discount_code)

    order = Order.objects.create(
        customer_email=email,
        discount_code=discount,
        subtotal=Decimal("0"),
        discount_amount=Decimal("0"),
        total=Decimal("0"),
    )

    subtotal = Decimal("0")
    for item in items:
        product = item["product"]
        quantity = item["quantity"]

        if not product.is_active:
            raise CheckoutError(f"{product.name} is no longer sold.")
        if product.stock < quantity:
            raise CheckoutError(f"Only {product.stock} of {product.name} left in stock.")

        product.stock -= quantity
        product.save(update_fields=["stock"])
        OrderItem.objects.create(
            order=order, product=product, quantity=quantity, unit_price=product.price
        )
        subtotal += product.price * quantity

    discount_amount = Decimal("0")
    if discount:
        discount_amount = to_money(subtotal * discount.percent_off / 100)

    order.subtotal = to_money(subtotal)
    order.discount_amount = discount_amount
    order.total = order.subtotal - discount_amount
    order.save(update_fields=["subtotal", "discount_amount", "total"])
    return order
