"use client";
export default function GlobalError() {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>ArtHub couldn’t load</h1>
          <button onClick={() => location.reload()}>Reload page</button>
        </main>
      </body>
    </html>
  );
}
