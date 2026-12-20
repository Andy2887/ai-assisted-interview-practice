import { useEffect, useState } from "react";
import { api, errorMessage } from "./api.js";
import EventCard from "./components/EventCard.jsx";
import MyRegistrations from "./components/MyRegistrations.jsx";

export default function App() {
  const [me, setMe] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    const [eventData, registrationData] = await Promise.all([
      api.get("/api/events/"),
      api.get("/api/registrations/"),
    ]);
    setEvents(eventData);
    setRegistrations(registrationData);
  }

  useEffect(() => {
    api
      .get("/api/me/")
      .then(async (user) => {
        setMe(user);
        await load();
      })
      .catch(() => setMe(null))
      .finally(() => setAuthChecked(true));
  }, []);

  async function run(action) {
    setError("");
    try {
      await action();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!authChecked) return <main>Loading…</main>;

  if (!me) {
    return (
      <main>
        <h1>Event Booking</h1>
        <p>
          You're not logged in. Log in through the{" "}
          <a href="http://127.0.0.1:8000/admin/login/?next=/admin/">Django admin</a>, then reload
          this page.
        </p>
      </main>
    );
  }

  return (
    <main>
      <div className="row">
        <h1 style={{ flex: 1 }}>Event Booking</h1>
        <span className="muted">Signed in as {me.username}</span>
      </div>
      {error && <p className="error">{error}</p>}

      <h2>Upcoming events</h2>
      {events.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          onRegister={() => run(() => api.post(`/api/events/${event.id}/register/`))}
        />
      ))}

      <h2>My registrations</h2>
      <MyRegistrations
        registrations={registrations}
        onCancel={(registration) => run(() => api.post(`/api/registrations/${registration.id}/cancel/`))}
      />
    </main>
  );
}
