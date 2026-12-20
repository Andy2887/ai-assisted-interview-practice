from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Order, Product
from .serializers import (
    DiscountCodeSerializer,
    OrderCreateSerializer,
    OrderSerializer,
    ProductSerializer,
)
from .services import CheckoutError, find_discount, place_order


class ProductListView(generics.ListAPIView):
    serializer_class = ProductSerializer
    queryset = Product.objects.filter(is_active=True).order_by("name")


class DiscountValidateView(APIView):
    def post(self, request):
        try:
            discount = find_discount(request.data.get("code", ""))
        except CheckoutError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        if discount is None:
            return Response({"detail": "Enter a discount code."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DiscountCodeSerializer(discount).data)


class OrderCreateView(APIView):
    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            order = place_order(data["email"], data["items"], data.get("discount_code"))
        except CheckoutError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderDetailView(generics.RetrieveAPIView):
    serializer_class = OrderSerializer
    queryset = Order.objects.prefetch_related("items__product")
