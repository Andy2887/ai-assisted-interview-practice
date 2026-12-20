import { useEffect, useState } from "react";
import { api, errorMessage } from "../api.js";

export default function OrderConfirmation({ orderId, onBack }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get(`/api/orders/${orderId}/`)
      .then(setOrder)
      .catch((err) => setError(errorMessage(err)));
  }, [orderId]);

  return (
    <main>
      <h1>Thanks for your order!</h1>
      {error && <p className="error">{error}</p>}
      {order && (
        <section className="card">
          <p className="muted">
            Order #{order.id} · {order.customer_email}
          </p>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Unit price</th>
                <th>Line total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.product_name}</td>
                  <td>{item.quantity}</td>
                  <td>${item.unit_price}</td>
                  <td>${item.line_total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Subtotal: ${order.subtotal}</p>
          {order.discount_code && (
            <p>
              Discount ({order.discount_code}): −${order.discount_amount}
            </p>
          )}
          <p>
            <strong>Total: ${order.total}</strong>
          </p>
        </section>
      )}
      <button onClick={onBack}>Back to shop</button>
    </main>
  );
}
