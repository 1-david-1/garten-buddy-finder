export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <title>Das hat leider nicht geklappt</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #f5f8f3; color: #16241b; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #52645a; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #1c6b3c; color: #fff; }
      .secondary { background: #fff; color: #16241b; border-color: #a9b8ab; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Das hat leider nicht geklappt</h1>
      <p>Die Seite konnte nicht geladen werden. Bitte versuche es noch einmal.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Noch einmal versuchen</button>
        <a class="secondary" href="/">Zur Startseite</a>
      </div>
    </div>
  </body>
</html>`;
}
