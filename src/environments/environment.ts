/**
 * Development settings. `ng serve` and `npm start` use this file, so a local run keeps
 * talking to the API started by `dotnet run`.
 *
 * The production build swaps this file for environment.prod.ts (see `fileReplacements`
 * in angular.json). Never read `process.env` here: the build has no such thing.
 */
export const environment = {
  production: false,

  /**
   * Base URL of the EquipFlow API, with no trailing slash.
   *
   * `auth.interceptor.ts` decides whether to attach the bearer token with
   * `request.url.startsWith(API_BASE_URL)`, so this value must match the URL every
   * request is built from, exactly. A trailing slash or a different host silently sends
   * every call out unauthenticated, and the 401 handler then signs the user out.
   */
  apiBaseUrl: 'http://localhost:5036'
};
