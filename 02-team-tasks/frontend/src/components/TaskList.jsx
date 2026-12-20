export default function TaskList({ tasks, statuses, onStatusChange, onDelete }) {
  if (!tasks.length) {
    return <p className="card muted">No tasks match these filters.</p>;
  }

  return (
    <section className="card">
      <table>
        <thead>
          <tr>
            <th>Title</th>
            <th>Assignee</th>
            <th>Due</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.id}>
              <td>{task.title}</td>
              <td>{task.assignee_username ?? <span className="muted">Unassigned</span>}</td>
              <td>{task.due_on ?? "—"}</td>
              <td>
                <select value={task.status} onChange={(e) => onStatusChange(task, e.target.value)}>
                  {statuses.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <button onClick={() => onDelete(task)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
