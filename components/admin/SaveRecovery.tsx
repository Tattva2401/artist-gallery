export default function SaveRecovery() {
  return <div className="fields">
    <p>Keep this tab open. Check Paintings in a second tab and sign in there if needed.
      Return here and retry only if the change is missing. Reloading or leaving loses unsaved edits and photo selections.</p>
    <div className="actions">
      <a className="text-link" target="_blank" rel="noopener" href="/admin/login">Sign in again in a new tab</a>
      <a className="text-link" target="_blank" rel="noopener" href="/admin/artworks">Check paintings in a new tab</a>
    </div>
  </div>;
}
