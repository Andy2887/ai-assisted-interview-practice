from datetime import timedelta
from decimal import Decimal

from django.utils import timezone
from rest_framework.test import APITestCase

from shop.models import DiscountCode, Product


class ShopTestCase(APITestCase):
    def setUp(self):
        self.mug = Product.objects.create(name="Mug", sku="MUG", price=Decimal("10.00"), stock=10)
        self.tea = Product.objects.create(name="Tea", sku="TEA", price=Decimal("5.50"), stock=3)
        self.save10 = DiscountCode.objects.create(code="SAVE10", percent_off=10)

    def make_product(self, name, price, stock=10, **kwargs):
        return Product.objects.create(name=name, sku=name.upper(), price=Decimal(price), stock=stock, **kwargs)

    def make_expired_code(self, code):
        return DiscountCode.objects.create(
            code=code, percent_off=50, expires_at=timezone.now() - timedelta(days=1)
        )

    def place(self, items, discount_code=None, email="buyer@example.com"):
        payload = {
            "email": email,
            "items": [{"product": product.id, "quantity": quantity} for product, quantity in items],
        }
        if discount_code is not None:
            payload["discount_code"] = discount_code
        return self.client.post("/api/orders/", payload, format="json")
