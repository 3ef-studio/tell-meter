"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty">
      <h1>The report couldn&apos;t load</h1>
      <p>The database didn&apos;t answer. Check that it is running, then try again.</p>
      <button type="button" onClick={reset}>Try again</button>
    </div>
  );
}
