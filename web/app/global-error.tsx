'use client';

export default function GlobalError() {
  return (
    <html lang="en"><body style={{ fontFamily: "sans-serif", textAlign: "center", padding: "6rem 1rem" }}>
      <h1>Something went wrong</h1>
      <p>The marketplace could not load this page. It may be starting up, so try again in a few seconds.</p>
      <button type="button" onClick={() => window.location.reload()}>Try again</button>
    </body></html>
  );
}
