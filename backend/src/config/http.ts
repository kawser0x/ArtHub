export const httpConfig = {
  bodyLimit: "32kb",
  authWindowMs: 15 * 60 * 1000,
  authLimit: 30,
  emailLimit: 5,
} as const;
