// Cloudinary config - free file hosting (25GB free, no credit card)
const CLOUD_NAME = "dgn71auou";
const API_KEY = "134515563722386";
const UPLOAD_PRESET = "studyhub_unsigned"; // We'll create this as unsigned preset

export const uploadToCloudinary = async (
  fileUri: string,
  fileName: string,
  mimeType: string,
  onProgress?: (progress: number) => void
): Promise<{ url: string; publicId: string }> => {
  const formData = new FormData();

  // Append file
  formData.append("file", {
    uri: fileUri,
    name: fileName,
    type: mimeType,
  } as any);

  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("folder", "studyhub_documents");
  formData.append("resource_type", "raw"); // for PDFs and docs

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || "Upload failed");
  }

  const data = await response.json();
  return {
    url: data.secure_url,
    publicId: data.public_id,
  };
};

export const getFileUrl = (publicId: string) =>
  `https://res.cloudinary.com/${CLOUD_NAME}/raw/upload/${publicId}`;
