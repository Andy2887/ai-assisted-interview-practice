import { useEffect, useState } from "react";
import { api, errorMessage } from "./api.js";
import TaskList from "./components/TaskList.jsx";
import NewTaskForm from "./components/NewTaskForm.jsx";

const STATUSES = [
  ["todo", "To do"],
  ["in_progress", "In progress"],
  ["done", "Done"],
];

export default function App() {
  const [me, setMe] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/me/")
      .then(async (user) => {
        setMe(user);
        const projectData = await api.get("/api/projects/");
        setProjects(projectData);
        if (projectData.length) setProjectId(String(projectData[0].id));
      })
      .catch(() => setMe(null))
      .finally(() => setAuthChecked(true));
  }, []);

  async function loadTasks() {
    if (!projectId) return;
    const params = new URLSearchParams({ project: projectId });
    if (statusFilter) params.set("status", statusFilter);
    if (mineOnly) params.set("assignee", "me");
    const [taskData, statsData] = await Promise.all([
      api.get(`/api/tasks/?${params}`),
      api.get(`/api/projects/${projectId}/stats/`),
    ]);
    setTasks(taskData);
    setStats(statsData);
  }

  useEffect(() => {
    loadTasks().catch((err) => setError(errorMessage(err)));
  }, [projectId, statusFilter, mineOnly]);

  async function run(action) {
    setError("");
    try {
      await action();
      await loadTasks();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!authChecked) return <main>Loading…</main>;

  if (!me) {
    return (
      <main>
        <h1>Team Tasks</h1>
        <p>
          You're not logged in. Log in through the{" "}
          <a href="http://127.0.0.1:8000/admin/login/?next=/admin/">Django admin</a>, then reload
          this page.
        </p>
      </main>
    );
  }

  const project = projects.find((p) => String(p.id) === projectId);
  const people = project ? [project.owner, ...project.members] : [];

  return (
    <main>
      <div className="row">
        <h1 style={{ flex: 1 }}>Team Tasks</h1>
        <span className="muted">Signed in as {me.username}</span>
      </div>
      {error && <p className="error">{error}</p>}

      <section className="card row">
        <label>
          Project{" "}
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status{" "}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All</option>
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />{" "}
          Assigned to me
        </label>
        {stats && (
          <span className="muted" style={{ marginLeft: "auto" }}>
            {STATUSES.map(([value, label]) => `${label}: ${stats[value] ?? "?"}`).join(" · ")} · Total:{" "}
            {stats.total}
          </span>
        )}
      </section>

      {project && (
        <NewTaskForm
          people={people}
          onCreate={(data) => run(() => api.post("/api/tasks/", { ...data, project: project.id }))}
        />
      )}

      <TaskList
        tasks={tasks}
        statuses={STATUSES}
        onStatusChange={(task, status) => run(() => api.patch(`/api/tasks/${task.id}/`, { status }))}
        onDelete={(task) => run(() => api.delete(`/api/tasks/${task.id}/`))}
      />
    </main>
  );
}
