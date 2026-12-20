from .base import ShopTestCase


class ProductListTests(ShopTestCase):
    def test_lists_active_products_by_name(self):
        self.make_product("Discontinued", "1.00", is_active=False)

        response = self.client.get("/api/products/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([p["name"] for p in response.data], ["Mug", "Tea"])
        self.assertEqual(response.data[0]["price"], "10.00")
