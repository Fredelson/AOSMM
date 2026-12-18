/** Fixed foundation configuration; enabling publishing cannot be done via .env. */
export const SERVICE = Object.freeze({
    name: "aosmm-backend",
    version: "0.16.0",
    phase: 16,
    apiVersion: "v1",
    apiPrefix: "/api/v1",
    businessTimezone: "Asia/Dubai"
});
