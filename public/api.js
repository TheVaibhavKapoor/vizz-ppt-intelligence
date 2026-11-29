// How the app reaches its data when it runs on your own computer. The hosted playground
// replaces this file with one that does the same work inside the browser.
export const hosted = false;

export async function api(method, path, body) {
  const res = await fetch(`/api/${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({ error: `Server answered ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

export async function download(id) {
  location.assign(`/api/decks/${id}/pptx`);
}
