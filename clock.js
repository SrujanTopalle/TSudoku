// Counts playing time from timestamps, leaving out time the phone spent asleep.
const MAX_GAP_MS = 2000;

export function createClock(startMs, now = Date.now) {
  let total = startMs;
  let last = null; // Null while stopped.

  function read() {
    if (last !== null) {
      const time = now();
      const gap = time - last;
      if (gap > 0 && gap <= MAX_GAP_MS) total += gap;
      last = time;
    }
    return total;
  }

  return {
    read,
    start() {
      last ??= now();
    },
    stop() {
      read();
      last = null;
    }
  };
}

// A countdown rounds up, so 0:00 appears only once the time has run out.
export function formatTime(ms, { countdown = false } = {}) {
  const total = (countdown ? Math.ceil : Math.floor)(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const pad = (number) => String(number).padStart(2, '0');
  const rest = pad(total % 60);
  return hours ? `${hours}:${pad(minutes)}:${rest}` : `${minutes}:${rest}`;
}
