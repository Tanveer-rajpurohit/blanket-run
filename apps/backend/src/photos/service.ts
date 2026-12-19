import { randomUUID } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "../config.ts";
import { AppError } from "../shared/errors.ts";

/** File types a place photo may have, with the extension its key gets. */
export const photoTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type PhotoType = keyof typeof photoTypes;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const UPLOAD_SECONDS = 300;
const VIEW_SECONDS = 3600;

let cached: { key: string; client: S3Client } | undefined;

/** `endpoint` is set only for the local S3 container; on AWS the SDK finds S3 and the role itself. */
function s3(endpoint: string | undefined): S3Client {
  const { region } = config();
  const key = `${region}|${endpoint ?? ""}`;
  if (cached?.key === key) return cached.client;
  const client = new S3Client({
    region,
    // Otherwise the SDK signs the checksum of an empty body into upload links.
    requestChecksumCalculation: "WHEN_REQUIRED",
    ...(endpoint
      ? { endpoint, forcePathStyle: true, credentials: { accessKeyId: "local", secretAccessKey: "local" } }
      : {}),
  });
  cached = { key, client };
  return client;
}

function bucket(): string {
  const { photoBucket } = config();
  if (!photoBucket) throw new AppError(503, "PHOTOS_OFF", "Photos can't be uploaded right now. Try again later.");
  return photoBucket;
}

// Links are opened by the browser, which may reach the store at a different address than the API does.
const linkClient = () => s3(config().s3PublicEndpoint ?? config().s3Endpoint);

/** A short-lived link the browser uploads to. Type and size are signed, so S3 refuses anything else. */
export async function photoUploadLink(orgId: string, file: { contentType: PhotoType; size: number }) {
  const key = `orgs/${orgId}/${randomUUID()}.${photoTypes[file.contentType]}`;
  const url = await getSignedUrl(
    linkClient(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: file.contentType, ContentLength: file.size }),
    { expiresIn: UPLOAD_SECONDS, signableHeaders: new Set(["content-type", "content-length", "host"]) },
  );
  return { url, key, expiresIn: UPLOAD_SECONDS };
}

/** Refuses a key outside the place's own folder, or one nothing was uploaded to. */
export async function assertUploaded(orgId: string, key: string) {
  const name = key.startsWith(`orgs/${orgId}/`) ? key.slice(`orgs/${orgId}/`.length) : "";
  if (!/^[\w-]+\.(jpg|png|webp)$/.test(name))
    throw new AppError(400, "INVALID", "That photo doesn't belong to this place.");
  try {
    await s3(config().s3Endpoint).send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  } catch (error) {
    // Without list permission S3 answers 403, not 404, for a missing object.
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || status === 403) throw new AppError(400, "INVALID", "Upload the photo first.");
    throw error;
  }
}

/** A link to view a stored photo, or undefined when the place has none. */
export async function photoViewLink(key: string | undefined): Promise<string | undefined> {
  const { photoBucket } = config();
  if (!key || !photoBucket) return undefined;
  return getSignedUrl(linkClient(), new GetObjectCommand({ Bucket: photoBucket, Key: key }), { expiresIn: VIEW_SECONDS });
}
