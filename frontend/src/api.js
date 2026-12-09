// All calls to the backend are here. Every call sends the user's API key.
// The UI never sends a team and never filters documents itself: the server decides what is visible.

// Sends one request and returns the JSON reply. Throws an Error if something went wrong.
async function request(path, key, options = {}) {
  const res = await fetch('/api' + path, {
    ...options,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
  });

  if (res.status === 401) {
    const error = new Error('Invalid or revoked API key');
    error.unauthorized = true; // the UI signs the user out when it sees this
    throw error;
  }

  const body = await res.json().catch(() => ({})); // empty object if the reply is not JSON
  // 404 is fine: the body then contains the "not found" message to show
  if (!res.ok && res.status !== 404) throw new Error(body.message || `Request failed (${res.status})`);
  return body;
}

// Which team does this key belong to?
export function getMe(key) {
  return request('/me', key);
}

// Ask the assistant a question
export function askQuestion(key, question) {
  return request('/ask', key, { method: 'POST', body: JSON.stringify({ question: question }) });
}

// List the documents this key can see
export function getSources(key) {
  return request('/sources', key);
}

// Get the text of one section
export function getSection(key, docId, sectionId) {
  return request(`/sources/${encodeURIComponent(docId)}/${encodeURIComponent(sectionId)}`, key);
}
