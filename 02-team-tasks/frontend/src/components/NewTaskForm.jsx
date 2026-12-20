import { useState } from "react";

export default function NewTaskForm({ people, onCreate }) {
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState("");
  const [dueOn, setDueOn] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) return;
    await onCreate({
      title: title.trim(),
      assignee: assignee ? Number(assignee) : null,
      due_on: dueOn || null,
    });
    setTitle("");
    setAssignee("");
    setDueOn("");
  }

  return (
    <form className="card row" onSubmit={submit}>
      <input
        placeholder="New task title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        style={{ flex: 1 }}
      />
      <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
        <option value="">Unassigned</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.username}
          </option>
        ))}
      </select>
      <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
      <button className="primary" type="submit">
        Add task
      </button>
    </form>
  );
}
