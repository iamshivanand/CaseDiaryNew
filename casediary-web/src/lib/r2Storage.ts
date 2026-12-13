import crypto from "crypto";
import fs from "fs";
import path from "path";
import { encryptBuffer, decryptBuffer } from "@/lib/crypto";

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || "";
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "";
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || "";
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "";

export function isR2Configured(): boolean {
  return Boolean(
    R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_NAME
  );
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function signR2Request(params: {
  method: "PUT" | "GET" | "DELETE";
  key: string;
  body?: Buffer;
  contentType?: string;
}) {
  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${R2_BUCKET_NAME}/${params.key.split("/").map(encodeURIComponent).join("/")}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body || Buffer.alloc(0));

  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (params.contentType) headers["content-type"] = params.contentType;

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");
  const canonicalRequest = [
    params.method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      ...headers,
      Authorization: `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

export async function uploadEncryptedFile(params: {
  objectKey: string;
  buffer: Buffer;
  contentType: string;
  localFallbackPath: string;
}): Promise<{ storage: "cloudflare_r2" | "encrypted_local" }> {
  const encrypted = encryptBuffer(params.buffer);

  if (isR2Configured()) {
    const signed = signR2Request({
      method: "PUT",
      key: params.objectKey,
      body: encrypted,
      contentType: "application/octet-stream",
    });
    const res = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(encrypted),
    });
    if (!res.ok) {
      throw new Error(`Cloudflare R2 upload failed (${res.status})`);
    }
    return { storage: "cloudflare_r2" };
  }

  const dir = path.dirname(params.localFallbackPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(params.localFallbackPath, encrypted);
  return { storage: "encrypted_local" };
}

export async function downloadDecryptedFile(params: {
  objectKey: string;
  localFallbackPath: string;
}): Promise<Buffer | null> {
  if (isR2Configured()) {
    const signed = signR2Request({ method: "GET", key: params.objectKey });
    const res = await fetch(signed.url, { method: "GET", headers: signed.headers });
    if (res.ok) {
      const arr = await res.arrayBuffer();
      return decryptBuffer(Buffer.from(arr));
    }
  }

  if (fs.existsSync(params.localFallbackPath)) {
    const raw = fs.readFileSync(params.localFallbackPath);
    return decryptBuffer(raw);
  }

  return null;
}
