from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from shop.models import DiscountCode, Order, Product


class Command(BaseCommand):
    help = "Load sample products and discount codes."

    def handle(self, *args, **options):
        Order.objects.all().delete()
        Product.objects.all().delete()
        DiscountCode.objects.all().delete()

        Product.objects.create(name="Pour-over Kettle", sku="KET-01", price=Decimal("34.99"), stock=5)
        Product.objects.create(name="Ceramic Dripper", sku="DRP-01", price=Decimal("21.50"), stock=8)
        Product.objects.create(name="Paper Filters (100)", sku="FIL-100", price=Decimal("6.25"), stock=40)
        Product.objects.create(name="Single-origin Beans 250g", sku="BEAN-250", price=Decimal("14.75"), stock=12)
        Product.objects.create(name="Burr Grinder", sku="GRD-01", price=Decimal("89.00"), stock=2)

        DiscountCode.objects.create(code="WELCOME10", percent_off=10)
        DiscountCode.objects.create(code="BREW15", percent_off=15)
        DiscountCode.objects.create(code="SUMMER25", percent_off=25, expires_at=timezone.now() - timedelta(days=30))

        self.stdout.write(self.style.SUCCESS("Seeded sample data. Try codes WELCOME10 and BREW15."))
