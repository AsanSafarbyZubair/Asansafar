import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { storage } from "../config/firebase.js";

export async function uploadMedia(path, file) {
  if (!file) return null;
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const fullPath = `${path}/${safeName}`;
  const snap = await uploadBytes(ref(storage, fullPath), file, { contentType: file.type });
  return {
    storagePath: snap.metadata.fullPath,
    contentType: file.type,
    uploadedAt: Date.now()
  };
}

export async function resolveMediaUrl(refOrLegacy) {
  if (!refOrLegacy) return "";
  if (typeof refOrLegacy === "string") return refOrLegacy;
  if (refOrLegacy.storagePath) return getDownloadURL(ref(storage, refOrLegacy.storagePath));
  return "";
}