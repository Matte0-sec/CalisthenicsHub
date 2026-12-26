import { getStorageInstance } from "../firebase.js";

const MAX_CHAT_MEDIA_BYTES = 20 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const chatMediaUrlCache = new Map();

async function getChatStorage() {
  const [storageApi, storage] = await Promise.all([
    import("firebase/storage"),
    getStorageInstance()
  ]);
  return { ...storageApi, storage };
}

function getMediaKind(type) {
  if (ALLOWED_IMAGE_TYPES.has(type)) return "image";
  if (ALLOWED_VIDEO_TYPES.has(type)) return "video";
  return null;
}

function extensionFromType(type) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "video/webm") return "webm";
  if (type === "video/quicktime") return "mov";
  return type.startsWith("video/") ? "mp4" : "jpg";
}

export async function uploadGroupChatMedia(groupId, uid, file) {
  const kind = getMediaKind(file?.type || "");
  if (!kind) {
    throw new Error("Im Chat sind nur JPG, PNG, WebP, MP4, WebM oder MOV erlaubt.");
  }
  if (file.size > MAX_CHAT_MEDIA_BYTES) {
    throw new Error("Dateien im Gruppenchat dürfen maximal 20 MB groß sein.");
  }

  const normalizedGroupId = String(groupId || "").trim();
  const normalizedUid = String(uid || "").trim();
  if (!normalizedGroupId || !normalizedUid) {
    throw new Error("Datei konnte keinem Gruppenchat zugeordnet werden.");
  }

  const { ref, uploadBytes, storage } = await getChatStorage();
  const extension = extensionFromType(file.type);
  const path = `groupChatMedia/${normalizedGroupId}/${normalizedUid}/${crypto.randomUUID()}.${extension}`;
  await uploadBytes(ref(storage, path), file, { contentType: file.type });

  return {
    path,
    kind,
    mimeType: file.type,
    fileName: file.name ? String(file.name).slice(0, 120) : null
  };
}

export async function getGroupChatMediaUrl(path) {
  if (!path) return null;
  const normalizedPath = String(path).trim();
  if (!normalizedPath) return null;
  if (chatMediaUrlCache.has(normalizedPath)) return chatMediaUrlCache.get(normalizedPath);
  const { getDownloadURL, ref, storage } = await getChatStorage();
  const url = await getDownloadURL(ref(storage, normalizedPath));
  chatMediaUrlCache.set(normalizedPath, url);
  return url;
}

export function clearGroupChatMediaCache() {
  chatMediaUrlCache.clear();
}
