from rest_framework import serializers

from .models import DiscountCode, Order, OrderItem, Product
from .money import to_money


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "sku", "price", "stock"]


class DiscountCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiscountCode
        fields = ["code", "percent_off"]


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_name", "quantity", "unit_price", "line_total"]

    def get_line_total(self, item):
        return str(to_money(item.product.price * item.quantity))


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    discount_code = serializers.SlugRelatedField(slug_field="code", read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "customer_email",
            "items",
            "discount_code",
            "subtotal",
            "discount_amount",
            "total",
            "created_at",
        ]


class OrderItemInputSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    quantity = serializers.IntegerField(min_value=0)


class OrderCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    items = OrderItemInputSerializer(many=True, allow_empty=False)
    discount_code = serializers.CharField(required=False, allow_blank=True)
