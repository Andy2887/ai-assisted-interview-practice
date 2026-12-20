import { useEffect, useState } from "react";
import { api, errorMessage } from "./api.js";
import Cart from "./components/Cart.jsx";
import OrderConfirmation from "./components/OrderConfirmation.jsx";

export default function App() {
  const [products, setProducts] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  async function loadProducts() {
    setProducts(await api.get("/api/products/"));
  }

  useEffect(() => {
    loadProducts().catch((err) => setError(errorMessage(err)));
  }, []);

  function setQuantity(productId, value) {
    setQuantities((current) => ({ ...current, [productId]: Math.max(0, Number(value) || 0) }));
  }

  const cartLines = products
    .filter((product) => quantities[product.id] > 0)
    .map((product) => ({ product, quantity: quantities[product.id] }));

  async function checkout({ email, discountCode }) {
    setError("");
    try {
      const created = await api.post("/api/orders/", {
        email,
        discount_code: discountCode || undefined,
        items: cartLines.map(({ product, quantity }) => ({ product: product.id, quantity })),
      });
      setOrder(created);
      setQuantities({});
      await loadProducts();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (order) {
    return <OrderConfirmation orderId={order.id} onBack={() => setOrder(null)} />;
  }

  return (
    <main>
      <h1>Brew Supply Co.</h1>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Price</th>
              <th>In stock</th>
              <th>Quantity</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>{product.name}</td>
                <td>${product.price}</td>
                <td>{product.stock}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    value={quantities[product.id] ?? 0}
                    onChange={(e) => setQuantity(product.id, e.target.value)}
                    style={{ width: 64 }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Cart lines={cartLines} onCheckout={checkout} />
    </main>
  );
}
