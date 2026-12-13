import crypto from "crypto";

const ENC_PREFIX = "enc:v1:";
const MAGIC_BUF_HEADER = Buffer.from("ADVCENC1");

function getMasterKey(): Buffer {
  const secret =
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "advocase_casediary_super_secure_jwt_secret_key_2026";
  return crypto.scryptSync(secret, "advocase_cloud_salt_v1", 32);
}

export function encryptText(plain?: string | null): string | null {
  if (plain === null || plain === undefined || plain === "") return plain ?? null;
  if (plain.startsWith(ENC_PREFIX)) return plain;

  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptText(value?: string | null): string | null {
  if (value === null || value === undefined || value === "") return value ?? null;
  if (!value.startsWith(ENC_PREFIX)) return value;

  try {
    const parts = value.slice(ENC_PREFIX.length).split(":");
    if (parts.length !== 3) return value;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return value;
  }
}

export function encryptBuffer(plain: Buffer): Buffer {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC_BUF_HEADER, iv, tag, encrypted]);
}

export function decryptBuffer(data: Buffer): Buffer {
  if (
    data.length < MAGIC_BUF_HEADER.length + 28 ||
    !data.subarray(0, MAGIC_BUF_HEADER.length).equals(MAGIC_BUF_HEADER)
  ) {
    return data; // Legacy unencrypted buffer
  }
  const offset = MAGIC_BUF_HEADER.length;
  const iv = data.subarray(offset, offset + 12);
  const tag = data.subarray(offset + 12, offset + 28);
  const encrypted = data.subarray(offset + 28);
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

/**
 * Per-share encryption so shared case links never use or expose the owner's master key.
 */
export function encryptWithShareToken(
  plain: string | null | undefined,
  shareToken: string
): string | null {
  if (!plain) return null;
  const key = crypto.scryptSync(shareToken, "advocase_share_salt_v1", 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `shr:v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptWithShareToken(
  value: string | null | undefined,
  shareToken: string
): string | null {
  if (!value || !value.startsWith("shr:v1:")) return null;
  try {
    const [ivB64, tagB64, dataB64] = value.slice("shr:v1:".length).split(":");
    const key = crypto.scryptSync(shareToken, "advocase_share_salt_v1", 32);
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}
