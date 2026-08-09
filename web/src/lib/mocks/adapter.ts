/**
 * Mock adapter for the frontend API client.
 *
 * Activation: `import.meta.env.MODE === 'lovable'` (explicit Vite build mode).
 *
 * Integration point: the central API client only (`web/src/lib/api-config.ts`,
 * consumed by `queryClient.ts`, `auth.tsx`, `useWeatherForecast.ts`).
 * There is NO monkey-patch of `window.fetch`, NO global interceptor, and NO
 * modification of `web/src/lib/sync/**`.
 *
 * When MODE is not 'lovable', `apiFetch()` behaves exactly like `fetch()` and
 * production paths are untouched. Mock handlers are not loaded into the bundle.
 */

export function isDemoMode(): boolean {
  return import.meta.env.MODE === 'lovable';
}

function toURL(input: RequestInfo | URL): URL {
  if (input instanceof URL) return input;
  if (typeof input === 'string') {
    return new URL(input, 'http://demo.local');
  }
  return new URL(input.url, 'http://demo.local');
}

/**
 * Drop-in replacement for `fetch` used inside the API client layer.
 * - In Lovable mode: dynamically loads mock handlers and resolves to a mock
 *   Response (or `UNMOCKED_ENDPOINT` 501).
 * - Otherwise: forwards to global `fetch` unchanged.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isDemoMode()) {
    return fetch(input, init);
  }
  const { handleMockRequest } = await import('./handlers');
  const url = toURL(input);
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const mocked = handleMockRequest(url, method);
  if (mocked) return mocked;
  return fetch(input, init);
}
