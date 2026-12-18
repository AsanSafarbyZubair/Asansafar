const CLOUD_NAME = "wbh2mpog";
const UPLOAD_PRESET = "asansafar_unsigned";

export async function uploadMedia(path, file) {
  if (!file) return null;

  const cleanFolder = String(path || "asansafar").replace(/^\/+|\/+$/g, "");
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", `asansafar/${cleanFolder}`);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`,
    {
      method: "POST",
      body: formData
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || "Cloudinary upload failed.");
  }

  const data = await response.json();

  return {
    provider: "cloudinary",
    url: data.secure_url,
    publicId: data.public_id,
    storagePath: data.public_id,
    contentType: file.type || data.resource_type || "application/octet-stream",
    uploadedAt: Date.now()
  };
}

export async function resolveMediaUrl(refOrLegacy) {
  if (!refOrLegacy) return "";
  if (typeof refOrLegacy === "string") return refOrLegacy;
  if (refOrLegacy.url) return refOrLegacy.url;
  if (refOrLegacy.secure_url) return refOrLegacy.secure_url;
  if (refOrLegacy.storagePath && refOrLegacy.storagePath.startsWith("http")) {
    return refOrLegacy.storagePath;
  }
  return "";
}
