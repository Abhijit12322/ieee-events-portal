import crypto from "crypto";

function getCloudinaryConfig() {
  let cloudName = (
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
    ""
  ).trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  // Support Vercel's Cloudinary integration CLOUDINARY_URL=cloudinary://key:secret@cloud_name
  const cloudinaryUrl = (process.env.CLOUDINARY_URL || "").trim();
  if ((!cloudName || !apiKey || !apiSecret) && cloudinaryUrl) {
    try {
      const parsed = new URL(cloudinaryUrl);
      if (parsed.protocol === "cloudinary:") {
        apiKey = apiKey || decodeURIComponent(parsed.username);
        apiSecret = apiSecret || decodeURIComponent(parsed.password);
        cloudName = cloudName || parsed.hostname;
      }
    } catch {
      // Ignore malformed CLOUDINARY_URL
    }
  }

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

  const body = new URLSearchParams({
    file: dataUrl,
    folder,
    timestamp: String(timestamp),
    api_key: cfg.apiKey,
    signature,
  });

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || `Cloudinary HTTP ${res.status}`);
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

  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: cfg.apiKey,
    signature,
  });

  await fetch(
    `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }
  ).catch((err) => {
    console.warn("Cloudinary delete warning:", err);
  });
}
