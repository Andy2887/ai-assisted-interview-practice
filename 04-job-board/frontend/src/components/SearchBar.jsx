import { useState } from "react";

export default function SearchBar({ initial, onSearch }) {
  const [form, setForm] = useState(initial);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    onSearch({ ...form, q: form.q.trim(), location: form.location.trim() });
  }

  return (
    <form className="card row" onSubmit={submit}>
      <input
        placeholder="Title or company"
        value={form.q}
        onChange={(e) => update("q", e.target.value)}
        style={{ flex: 1 }}
      />
      <input placeholder="Location" value={form.location} onChange={(e) => update("location", e.target.value)} />
      <input
        type="number"
        placeholder="Min salary"
        value={form.minSalary}
        onChange={(e) => update("minSalary", e.target.value)}
        style={{ width: 120 }}
      />
      <label>
        <input type="checkbox" checked={form.remote} onChange={(e) => update("remote", e.target.checked)} /> Remote
      </label>
      <button className="primary" type="submit">
        Search
      </button>
    </form>
  );
}
