from django.contrib import admin

from .models import DiscountCode, Order, OrderItem, Product


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["name", "sku", "price", "stock", "is_active"]
    list_editable = ["price", "stock", "is_active"]


@admin.register(DiscountCode)
class DiscountCodeAdmin(admin.ModelAdmin):
    list_display = ["code", "percent_off", "is_active", "expires_at"]


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ["id", "customer_email", "subtotal", "discount_amount", "total", "created_at"]
    inlines = [OrderItemInline]
