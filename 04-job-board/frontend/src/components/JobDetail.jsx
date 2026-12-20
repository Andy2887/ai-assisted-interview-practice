import { useEffect, useState } from "react";
import { api, errorMessage } from "../api.js";

export default function JobDetail({ jobId, formatSalary }) {
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({ full_name: "", email: "", cover_letter: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setJob(null);
    setMessage("");
    setError("");
    api.get(`/api/jobs/${jobId}/`).then(setJob).catch((err) => setError(errorMessage(err)));
  }, [jobId]);

  async function apply(event) {
    event.preventDefault();
    setError("");
    try {
      await api.post(`/api/jobs/${jobId}/apply/`, form);
      setMessage("Application sent!");
      setForm({ full_name: "", email: "", cover_letter: "" });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!job) return error ? <p className="error">{error}</p> : null;

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{job.title}</h2>
      <p className="muted">
        {job.company.name} · {job.location}
        {job.is_remote ? " · Remote" : ""} · {formatSalary(job)}
      </p>
      <p>{job.description}</p>

      <h3>Apply</h3>
      {message && <p>{message}</p>}
      {error && <p className="error">{error}</p>}
      <form onSubmit={apply} style={{ display: "grid", gap: 8 }}>
        <input
          required
          placeholder="Full name"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
        />
        <input
          required
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <textarea
          rows={4}
          placeholder="Cover letter (optional)"
          value={form.cover_letter}
          onChange={(e) => setForm({ ...form, cover_letter: e.target.value })}
        />
        <button className="primary" type="submit">
          Send application
        </button>
      </form>
    </div>
  );
}
