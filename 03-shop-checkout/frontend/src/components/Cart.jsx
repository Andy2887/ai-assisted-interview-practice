import { useState } from "react";
import { api, errorMessage } from "../api.js";

export default function Cart({ lines, onCheckout }) {
  const [email, setEmail] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [discount, setDiscount] = useState(null);
  const [codeError, setCodeError] = useState("");

  const estimatedSubtotal = lines.reduce(
    (sum, { product, quantity }) => sum + Number(product.price) * quantity,
    0
  );

  async function applyCode() {
    setCodeError("");
    setDiscount(null);
    try {
      setDiscount(await api.post("/api/discounts/validate/", { code: codeInput }));
    } catch (err) {
      setCodeError(errorMessage(err));
    }
  }

  function submit(event) {
    event.preventDefault();
    onCheckout({ email, discountCode: discount ? codeInput : "" });
  }

  if (!lines.length) {
    return <p className="card muted">Your cart is empty. Set a quantity to add products.</p>;
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Cart</h2>
      <ul>
        {lines.map(({ product, quantity }) => (
          <li key={product.id}>
            {quantity} × {product.name}
          </li>
        ))}
      </ul>
      <p>
        Estimated subtotal: <strong>${estimatedSubtotal.toFixed(2)}</strong>
        {discount && <span className="muted"> ({discount.percent_off}% off applied at checkout)</span>}
      </p>

      <div className="row" style={{ marginBottom: 12 }}>
        <input
          placeholder="Discount code"
          value={codeInput}
          onChange={(e) => {
            setCodeInput(e.target.value);
            setDiscount(null);
          }}
        />
        <button type="button" onClick={applyCode}>
          Apply
        </button>
        {codeError && <span className="error">{codeError}</span>}
        {discount && <span>✓ {discount.code}</span>}
      </div>

      <div className="row">
        <input
          type="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="primary" type="submit">
          Place order
        </button>
      </div>
    </form>
  );
}
