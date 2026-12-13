import crypto from "crypto";

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}

function signParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return crypto
    .createHash("sha1")
    .update(sorted + apiSecret)
    .digest("hex");
}

export async function uploadToCloudinary(
  dataUrl: string,
  folder = "ieee-events"
): Promise<{ url: string; publicId: string }> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error("Cloudinary environment variables are not configured.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signParams({ folder, timestamp }, cfg.apiSecret);

  const form = new FormData();
  form.append("file", dataUrl);
  form.append("folder", folder);
  form.append("timestamp", String(timestamp));
  form.append("api_key", cfg.apiKey);
  form.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`,
    { method: "POST", body: form }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || "Cloudinary upload failed.");
  }

  return {
    url: data.secure_url as string,
    publicId: data.public_id as string,
  };
}

export async function deleteFromCloudinary(publicId: string): Promise<void> {
  const cfg = getCloudinaryConfig();
  if (!cfg || !publicId) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signParams({ public_id: publicId, timestamp }, cfg.apiSecret);

  const form = new FormData();
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", cfg.apiKey);
  form.append("signature", signature);

  await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`,
    { method: "POST", body: form }
  ).catch((err) => {
    console.warn("Cloudinary delete warning:", err);
  });
}
