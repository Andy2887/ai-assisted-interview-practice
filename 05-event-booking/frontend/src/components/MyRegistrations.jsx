export default function MyRegistrations({ registrations, onCancel }) {
  if (!registrations.length) {
    return <p className="card muted">You haven't registered for anything yet.</p>;
  }

  return (
    <section className="card">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>When</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {registrations.map((registration) => (
            <tr key={registration.id}>
              <td>{registration.event_title}</td>
              <td>{new Date(registration.event_starts_at).toLocaleString()}</td>
              <td>{registration.status}</td>
              <td>
                {registration.status !== "cancelled" && (
                  <button onClick={() => onCancel(registration)}>Cancel</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
