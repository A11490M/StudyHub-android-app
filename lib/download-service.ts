// Download service — uses Linking to open files in browser
// expo-file-system is not installed so we use direct URL opening
import { Linking, Platform } from "react-native";

export interface DownloadProgress {
  progress: number;
  bytesDownloaded: number;
  totalBytes: number;
  status: "pending" | "downloading" | "completed" | "error";
  error?: string;
}

export interface DownloadedFile {
  id: string;
  documentId: string;
  fileName: string;
  fileSize: number;
  localPath: string;
  downloadedAt: Date;
  fileUrl: string;
}

// In-memory store for this session (no file system available without expo-file-system)
const sessionDownloads: DownloadedFile[] = [];

export async function downloadFile(
  fileUrl: string,
  fileName: string,
  onProgress?: (p: DownloadProgress) => void
): Promise<string> {
  onProgress?.({ progress: 50, bytesDownloaded: 0, totalBytes: 0, status: "downloading" });
  // Open URL directly — works on all platforms
  if (Platform.OS === "web") {
    window.open(fileUrl, "_blank");
  } else {
    await Linking.openURL(fileUrl);
  }
  onProgress?.({ progress: 100, bytesDownloaded: 0, totalBytes: 0, status: "completed" });
  return fileUrl;
}

export async function saveDownloadedFileMetadata(
  documentId: string, fileName: string, fileSize: number, localPath: string, fileUrl: string
): Promise<DownloadedFile> {
  const file: DownloadedFile = {
    id: `${Date.now()}-${documentId}`,
    documentId, fileName, fileSize,
    localPath: fileUrl,
    downloadedAt: new Date(),
    fileUrl,
  };
  // Remove duplicate then add
  const idx = sessionDownloads.findIndex((f) => f.documentId === documentId);
  if (idx >= 0) sessionDownloads.splice(idx, 1);
  sessionDownloads.push(file);
  return file;
}

export async function getDownloadedFiles(): Promise<DownloadedFile[]> {
  return [...sessionDownloads];
}

export async function deleteDownloadedFile(fileId: string): Promise<void> {
  const idx = sessionDownloads.findIndex((f) => f.id === fileId);
  if (idx >= 0) sessionDownloads.splice(idx, 1);
}

export async function openFile(filePath: string): Promise<void> {
  await Linking.openURL(filePath);
}

export async function shareFile(filePath: string, _fileName: string): Promise<void> {
  await Linking.openURL(filePath);
}

export async function isFileDownloaded(documentId: string): Promise<boolean> {
  return sessionDownloads.some((f) => f.documentId === documentId);
}

export async function getDownloadedFileByDocumentId(documentId: string): Promise<DownloadedFile | null> {
  return sessionDownloads.find((f) => f.documentId === documentId) || null;
}

export function formatFileSize(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
