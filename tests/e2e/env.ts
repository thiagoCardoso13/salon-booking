/** Test-only values for the e2e server. They only exist on localhost, never in real deployments. */
export const E2E_PORT = 3100;
export const E2E_ENV = {
  OWNER_PASSWORD: "e2e-owner-password",
  SESSION_SECRET: "e2e-session-secret-with-more-than-32-characters",
  CRON_SECRET: "e2e-cron-secret",
  SITE_URL: `http://localhost:${E2E_PORT}`,
};
