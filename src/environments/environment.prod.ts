/**
 * Production settings, used by `ng build` (the production configuration).
 *
 * `fileReplacements` in angular.json swaps environment.ts for this file, so nothing here
 * affects `ng serve`. Keep `apiBaseUrl` free of a trailing slash: `auth.interceptor.ts`
 * matches it against every outgoing URL with `startsWith`.
 *
 * The API must allow this UI's origin in `Cors:AllowedOrigins`, or the browser blocks
 * every response.
 */
export const environment = {
  production: true,

  /** Base URL of the EquipFlow API, with no trailing slash. */
  apiBaseUrl: 'https://botanist-envy-reference.ngrok-free.dev'
};
