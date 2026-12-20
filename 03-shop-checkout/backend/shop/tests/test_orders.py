from decimal import Decimal

from shop.models import Order

from .base import ShopTestCase


class PlaceOrderTests(ShopTestCase):
    def test_order_totals_without_discount(self):
        response = self.place([(self.mug, 2), (self.tea, 1)])

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["subtotal"], "25.50")
        self.assertEqual(response.data["discount_amount"], "0.00")
        self.assertEqual(response.data["total"], "25.50")

    def test_order_records_line_items(self):
        response = self.place([(self.mug, 2), (self.tea, 1)])

        items = response.data["items"]
        self.assertEqual([(i["product_name"], i["quantity"]) for i in items], [("Mug", 2), ("Tea", 1)])
        self.assertEqual([i["unit_price"] for i in items], ["10.00", "5.50"])
        self.assertEqual([i["line_total"] for i in items], ["20.00", "5.50"])

    def test_order_decrements_stock(self):
        self.place([(self.mug, 2), (self.tea, 1)])

        self.mug.refresh_from_db()
        self.tea.refresh_from_db()
        self.assertEqual(self.mug.stock, 8)
        self.assertEqual(self.tea.stock, 2)

    def test_quantity_must_be_at_least_one(self):
        response = self.place([(self.mug, 0)])

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)

    def test_order_must_have_items(self):
        response = self.place([])

        self.assertEqual(response.status_code, 400)

    def test_inactive_products_cannot_be_ordered(self):
        retired = self.make_product("Retired", "3.00", is_active=False)

        response = self.place([(retired, 1)])

        self.assertEqual(response.status_code, 400)

    def test_insufficient_stock_is_rejected(self):
        response = self.place([(self.tea, 4)])

        self.assertEqual(response.status_code, 400)
        self.tea.refresh_from_db()
        self.assertEqual(self.tea.stock, 3)

    def test_failed_order_changes_nothing(self):
        response = self.place([(self.mug, 2), (self.tea, 4)])

        self.assertEqual(response.status_code, 400)
        self.mug.refresh_from_db()
        self.tea.refresh_from_db()
        self.assertEqual(self.mug.stock, 10)
        self.assertEqual(self.tea.stock, 3)
        self.assertEqual(Order.objects.count(), 0)


class DiscountTests(ShopTestCase):
    def test_percentage_discount_is_applied(self):
        response = self.place([(self.mug, 2), (self.tea, 1)], discount_code="SAVE10")

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["discount_code"], "SAVE10")
        self.assertEqual(response.data["discount_amount"], "2.55")
        self.assertEqual(response.data["total"], "22.95")

    def test_discount_rounds_half_cents_up(self):
        notebook = self.make_product("Notebook", "10.25")

        response = self.place([(notebook, 1)], discount_code="SAVE10")

        self.assertEqual(response.data["discount_amount"], "1.03")
        self.assertEqual(response.data["total"], "9.22")

    def test_discount_codes_are_case_insensitive(self):
        response = self.place([(self.mug, 1)], discount_code="save10")

        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["total"], "9.00")

    def test_unknown_code_is_rejected(self):
        response = self.place([(self.mug, 1)], discount_code="NOPE")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)

    def test_expired_code_is_rejected(self):
        self.make_expired_code("OLD50")

        response = self.place([(self.mug, 1)], discount_code="OLD50")

        self.assertEqual(response.status_code, 400)

    def test_validate_endpoint_accepts_any_letter_case(self):
        response = self.client.post("/api/discounts/validate/", {"code": "Save10"}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"code": "SAVE10", "percent_off": 10})


class OrderDetailTests(ShopTestCase):
    def test_order_detail_is_not_affected_by_later_price_changes(self):
        order_id = self.place([(self.mug, 2)]).data["id"]
        self.mug.price = Decimal("12.00")
        self.mug.save()

        response = self.client.get(f"/api/orders/{order_id}/")

        self.assertEqual(response.status_code, 200)
        item = response.data["items"][0]
        self.assertEqual(item["unit_price"], "10.00")
        self.assertEqual(item["line_total"], "20.00")
        self.assertEqual(response.data["total"], "20.00")
