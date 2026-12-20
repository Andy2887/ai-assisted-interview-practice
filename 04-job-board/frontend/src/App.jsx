import { useEffect, useState } from "react";
import { api, errorMessage } from "./api.js";
import SearchBar from "./components/SearchBar.jsx";
import JobDetail from "./components/JobDetail.jsx";

const EMPTY_FILTERS = { q: "", location: "", remote: false, minSalary: "" };

function formatSalary(job) {
  const k = (n) => `$${Math.round(n / 1000)}k`;
  return `${k(job.salary_min)}–${k(job.salary_max)}`;
}

export default function App() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page) });
    if (filters.q) params.set("q", filters.q);
    if (filters.location) params.set("location", filters.location);
    if (filters.remote) params.set("remote", "true");
    if (filters.minSalary) params.set("min_salary", filters.minSalary);

    setError("");
    api
      .get(`/api/jobs/?${params}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [filters, page]);

  function search(nextFilters) {
    setFilters(nextFilters);
    setPage(1);
  }

  return (
    <main>
      <h1>Job Board</h1>
      <SearchBar initial={EMPTY_FILTERS} onSearch={search} />
      {error && <p className="error">{error}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16 }}>
        <section>
          {data && (
            <p className="muted">
              {data.count} job{data.count === 1 ? "" : "s"} found
            </p>
          )}
          {data?.results?.map((job) => (
            <article
              key={job.id}
              className="card"
              onClick={() => setSelectedId(job.id)}
              style={{ cursor: "pointer", borderColor: job.id === selectedId ? "#1f6feb" : undefined }}
            >
              <strong>{job.title}</strong>
              <div className="muted">
                {job.company.name} · {job.location}
                {job.is_remote ? " · Remote" : ""} · {formatSalary(job)}
              </div>
            </article>
          ))}
          {data && data.total_pages > 1 && (
            <div className="row">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span>
                Page {data.page} of {data.total_pages}
              </span>
              <button disabled={page >= data.total_pages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </section>

        <section>{selectedId && <JobDetail jobId={selectedId} formatSalary={formatSalary} />}</section>
      </div>
    </main>
  );
}
