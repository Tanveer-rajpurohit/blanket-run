export function config() {
  return {
    region: process.env.AWS_REGION || "ap-south-1",
    table: process.env.TABLE_NAME || "BlanketRunTable",
    endpoint: process.env.DYNAMODB_ENDPOINT || undefined,
    leaseMinutes: Number(process.env.LEASE_MINUTES || 45),
    authMode: process.env.AUTH_MODE || "demo",
    allowedOrigins: (process.env.ALLOWED_ORIGINS || "*")
      .split(",")
      .map((s) => s.trim()),
  };
}
