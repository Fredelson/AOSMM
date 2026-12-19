/** Fixed foundation configuration; enabling publishing cannot be done via .env. */
export const SERVICE = Object.freeze({
    name: "aosmm-backend",
    version: "0.24.0",
    phase: 24,
    apiVersion: "v1",
    apiPrefix: "/api/v1",
    businessTimezone: "Asia/Dubai"
});
