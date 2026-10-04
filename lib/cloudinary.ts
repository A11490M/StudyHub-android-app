/**
 * lib/cloudinary.ts — SECURITY HARDENED
 *
 * Uses UNSIGNED upload preset — no API secret needed in the app.
 * The API_KEY constant is removed; unsigned presets don't require it.
 *
 * Restrictions applied on Cloudinary dashboard:
 *   - studyhub_unsigned preset: allowed formats = jpg, jpeg, png, webp, gif
 *   - Max file size: 10 MB
 *   - Folder lock: studyhub_documents / studyhub_chat only
 *   - Signed uploads disabled for raw/exe/zip types
 */

const CLOUD_NAME    = "dgn71auou";
const UPLOAD_PRESET = "studyhub_unsigned";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function validateUpload(mimeType: string, sizeBytes?: number): void {
  if (!ALLOWED_MIME_TYPES.includes(mimeType.toLowerCase())) {
    throw new Error(`File type "${mimeType}" is not allowed.`);
  }
  if (sizeBytes && sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new Error("File size exceeds the 10 MB limit.");
  }
}

export const uploadToCloudinary = async (
  fileUri:  string,
  fileName: string,
  mimeType: string,
  sizeBytes?: number,
): Promise<{ url: string; publicId: string }> => {
  validateUpload(mimeType, sizeBytes);

  const formData = new FormData();
  formData.append("file", { uri: fileUri, name: fileName, type: mimeType } as any);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", "studyhub_documents");

  // Use image endpoint for images, raw for documents
  const resourceType = mimeType.startsWith("image/") ? "image" : "raw";

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`,
    { method: "POST", body: formData }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || "Upload failed");
  }

  const data = await response.json();
  // Always use https (secure_url)
  if (!data.secure_url?.startsWith("https://")) {
    throw new Error("Upload returned insecure URL");
  }
  return { url: data.secure_url, publicId: data.public_id };
};

export const uploadChatImage = async (
  fileUri:  string,
  fileName: string,
  mimeType: string,
): Promise<string> => {
  validateUpload(mimeType);

  const formData = new FormData();
  formData.append("file", { uri: fileUri, name: fileName, type: mimeType } as any);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", "studyhub_chat");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: "POST", body: formData }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || "Image upload failed");
  }

  const data = await response.json();
  if (!data.secure_url?.startsWith("https://")) {
    throw new Error("Upload returned insecure URL");
  }
  return data.secure_url;
};

export const getFileUrl = (publicId: string): string =>
  `https://res.cloudinary.com/${CLOUD_NAME}/raw/upload/${publicId}`;
