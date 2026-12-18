import { getStorageInstance } from "../firebase.js";
import { getProfile, updateAvatarPath } from "./data.js";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const objectUrlCache = new Map();

async function getAvatarStorage() {
  const [storageApi, storage] = await Promise.all([
    import("firebase/storage"),
    getStorageInstance()
  ]);
  return { ...storageApi, storage };
}

export async function uploadAvatar(uid, file) {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Bitte ein JPG-, PNG- oder WebP-Bild auswählen.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Das Profilbild darf höchstens 2 MB groß sein.");
  }

  const [previousProfile, { deleteObject, ref, uploadBytes, storage }] = await Promise.all([
    getProfile(uid),
    getAvatarStorage()
  ]);
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `avatars/${uid}/${crypto.randomUUID()}.${extension}`;
  const imageRef = ref(storage, path);
  await uploadBytes(imageRef, file, { contentType: file.type });

  try {
    await updateAvatarPath(uid, path);
  } catch (error) {
    await deleteObject(imageRef).catch((cleanupError) => {
      console.warn("Das nicht verknüpfte neue Profilbild konnte nicht entfernt werden.", cleanupError);
    });
    throw error;
  }

  if (previousProfile.avatarPath) {
    await deleteObject(ref(storage, previousProfile.avatarPath)).catch((error) => {
      console.warn("Das vorherige Profilbild konnte nicht entfernt werden.", error);
    });
    const previousUrl = objectUrlCache.get(previousProfile.avatarPath);
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    objectUrlCache.delete(previousProfile.avatarPath);
  }
  return path;
}

export async function getAvatarObjectUrl(path) {
  if (!path) return null;
  if (objectUrlCache.has(path)) return objectUrlCache.get(path);
  const { getBytes, ref, storage } = await getAvatarStorage();
  const bytes = await getBytes(ref(storage, path), MAX_AVATAR_BYTES);
  const extension = path.split(".").pop();
  const contentType = extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
  const url = URL.createObjectURL(new Blob([bytes], { type: contentType }));
  objectUrlCache.set(path, url);
  return url;
}

export function clearAvatarCache() {
  for (const url of objectUrlCache.values()) URL.revokeObjectURL(url);
  objectUrlCache.clear();
}
