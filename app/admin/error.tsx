"use client";
export default function AdminError({ reset }: { reset: () => void }) {
  return <div className="wrap blank" role="alert">
    <h1>Studio unavailable</h1>
    <p>Check the connection and catalogue setup. Refresh before repeating a save.</p>
    <button className="primary" onClick={reset}>Try again</button>
  </div>;
}
