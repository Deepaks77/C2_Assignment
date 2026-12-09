// The login page: the user pastes an API key.
import { useState } from 'react';

export default function KeyLogin({ onSignIn }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault(); // do not reload the page
    setBusy(true);
    setError('');
    try {
      await onSignIn(key.trim());
    } catch {
      setError('That API key was not accepted.');
    }
    setBusy(false);
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="brand big"><span className="logo" aria-hidden>◆</span> Secure Knowledge Assistant</div>
        <p className="muted">Sign in with your team API key. Your team, and so what you can see, comes from the key.</p>
        <label htmlFor="key">API key</label>
        <input
          id="key"
          type="password"
          autoComplete="off"
          placeholder="Your API key"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          autoFocus
        />
        {error && <div className="error">{error}</div>}
        <button className="primary" disabled={!key.trim() || busy}>{busy ? 'Checking…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
