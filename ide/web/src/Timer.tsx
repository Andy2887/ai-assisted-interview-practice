import { useEffect, useState } from 'react';

export default function Timer({ startedAt, minutes }: { startedAt: number; minutes: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.round(startedAt + minutes * 60 - now / 1000);
  const abs = Math.abs(left);
  const clock = `${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  const tone = left < 0 ? 'fail' : left <= 600 ? 'warn' : 'muted';
  return (
    <>
      <span className={`timer num tone-${tone}`} role="timer" title="Reset restarts the timer">
        {left < 0 ? `${clock} over` : `${clock} left`}
      </span>
      {/* The ticking clock is silent to screen readers; these two moments are spoken once. */}
      <span className="sr-only" role="status">{left <= 0 ? 'Time is up.' : left <= 600 ? '10 minutes left.' : ''}</span>
    </>
  );
}
