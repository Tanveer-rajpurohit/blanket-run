export function config() {
  return {
    region: process.env.AWS_REGION || "ap-south-1",
    table: process.env.TABLE_NAME || "BlanketRunTable",
    endpoint: process.env.DYNAMODB_ENDPOINT || undefined,
    photoBucket: process.env.PHOTO_BUCKET || undefined,
    /** Local S3 container only. Unset on AWS. */
    s3Endpoint: process.env.S3_ENDPOINT || undefined,
    /** Where the browser reaches that container, when it differs from the API's address. */
    s3PublicEndpoint: process.env.S3_PUBLIC_ENDPOINT || undefined,
    leaseMinutes: Number(process.env.LEASE_MINUTES || 45),
    authMode: process.env.AUTH_MODE || "demo",
    allowedOrigins: (process.env.ALLOWED_ORIGINS || "*")
      .split(",")
      .map((s) => s.trim()),
  };
}
