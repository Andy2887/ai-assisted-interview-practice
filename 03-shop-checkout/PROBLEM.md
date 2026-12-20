# Problem: Shop Checkout

**Type:** Bug fix (money, data integrity) · **Difficulty:** Medium–Hard · **Time limit:** 60 minutes

## Background

Brew Supply Co. is a small online store for coffee gear. Customers pick products, can enter a discount code, and place an order. Finance and customer support have flagged several problems with checkout. Some of them are costing the business money.

## Intended behavior

**Placing an order:** `POST /api/orders/`
- An order has a customer email and at least one line item. Each line item's `quantity` must be **at least 1**.
- Only active products can be ordered, and only if there's enough stock for the requested quantity.
- A successful order reduces each product's stock by the quantity ordered.
- **All or nothing:** if any part of the order is invalid (for example, one item is out of stock), the request returns `400`. In that case **nothing is saved**: no order is created and no stock changes.

**Money**
- All amounts are in dollars with exactly two decimal places. The API returns them as strings such as `"12.50"`.
- `subtotal` = sum of `unit_price × quantity` over all line items.
- `discount_amount` = `subtotal × percent_off / 100`, rounded to the nearest cent. **Half a cent always rounds up** (for example, `1.025 → 1.03`).
- `total` = `subtotal − discount_amount`.

**Discount codes**
- Codes are **case-insensitive**. `save10`, `Save10`, and `SAVE10` are the same code.
- Unknown, inactive, or expired codes are rejected with `400`.
- `POST /api/discounts/validate/` checks a code and returns `{"code": "SAVE10", "percent_off": 10}` using the canonical code.

**Order history**
- An order is a record of what the customer paid. Each line item stores the product's price **at the time of purchase**. Later price changes must not change anything shown for past orders, including line totals.

## Reported issues

- **Support:** "A customer typed their discount code in lowercase and was told it doesn't exist."
- **Finance:** "Some discounts are off by a cent compared to our spreadsheet."
- **Warehouse:** "An order failed with an out-of-stock error, but stock for the *other* items in the cart still went down. There's also an empty order in the admin."
- **QA:** "I was able to place an order with a quantity of 0."
- **Support:** "We raised a product's price and a customer emailed: the line total on their old order confirmation changed, but their order total didn't."

## Your task

Fix the backend so that it follows the intended behavior above.

- Some tests in `backend/shop/tests/` fail at the start. You're done when **all tests pass**.
- **Don't modify the tests.**
- The React frontend is provided so you can try the app by hand. You don't need to change it.

## API reference

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/products/` | Active products, by name. |
| POST | `/api/discounts/validate/` | Body: `{"code": "..."}` |
| POST | `/api/orders/` | Body: `{"email": "...", "items": [{"product": <id>, "quantity": <n>}], "discount_code"?: "..."}` |
| GET | `/api/orders/<id>/` | Order details with line items. |
