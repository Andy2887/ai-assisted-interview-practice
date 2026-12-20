const STATUS_LABELS = {
  confirmed: "You're going",
  waitlisted: "You're on the waitlist",
};

export default function EventCard({ event, onRegister }) {
  const startsAt = new Date(event.starts_at).toLocaleString();
  const isFull = event.spots_left === 0;

  return (
    <article className="card">
      <div className="row">
        <div style={{ flex: 1 }}>
          <strong>{event.title}</strong>
          <div className="muted">
            {startsAt} · {event.venue}
          </div>
        </div>
        {event.my_status ? (
          <span>{STATUS_LABELS[event.my_status]}</span>
        ) : (
          <button className="primary" onClick={onRegister}>
            {isFull ? "Join waitlist" : "Register"}
          </button>
        )}
      </div>
      {event.description && <p>{event.description}</p>}
      <p className="muted" style={{ marginBottom: 0 }}>
        {event.confirmed_count} / {event.capacity} going · {event.spots_left} spots left
        {event.waitlist_count > 0 && ` · ${event.waitlist_count} on the waitlist`}
      </p>
    </article>
  );
}
