# File Download Feature Guide

This guide explains how the file download feature works in StudyHub.

## Overview

The file download feature allows users to download study materials from Firebase Storage to their local device storage. Downloaded files can be accessed offline, shared with other apps, and managed through the Downloads screen.

## Features

**Download Management**
- Download documents from Firebase Storage with progress tracking
- Store files locally on device for offline access
- View download progress with percentage indicator
- Automatic metadata tracking of all downloads

**File Operations**
- Open downloaded files with default app
- Share files with other applications
- Delete downloaded files to free up storage
- View file information (size, download date)

**User Experience**
- Visual download progress indicator
- Download status tracking (pending, downloading, completed, error)
- Confirmation dialogs for destructive actions
- Empty state with helpful guidance

## How It Works

### Download Service (`lib/download-service.ts`)

The download service handles all file operations:

```typescript
// Download a file from Firebase Storage
const localPath = await downloadFile(
  fileUrl,
  fileName,
  (progress) => {
    console.log(`Downloaded: ${progress.progress}%`);
  }
);

// Get all downloaded files
const files = await getDownloadedFiles();

// Delete a downloaded file
await deleteDownloadedFile(fileId);

// Open file with default app
await openFile(filePath);

// Share file with other apps
await shareFile(filePath, fileName);
```

### Document Detail Screen (`app/document-detail.tsx`)

The document detail screen displays:
- Document information (title, description, file size)
- Download button with progress tracking
- Star rating system
- Download and rating statistics
- File metadata

**User Flow:**
1. User taps a document in the library
2. Document detail screen opens
3. User sees download button and file information
4. User taps "Download Document"
5. File downloads with progress indicator
6. Download completes and button shows "✓ Downloaded"

### Downloads Screen (`app/downloads.tsx`)

The downloads screen shows:
- List of all downloaded files
- File information (name, size, download date)
- Action buttons (Open, Share, Delete)
- Empty state when no files are downloaded

**Features:**
- Automatically refreshes when screen is focused
- Validates that files still exist on device
- Handles file deletion with confirmation
- Provides quick access to library for more downloads

## File Storage

### Storage Location

Files are stored in the device's cache directory:
- **iOS**: `Documents/StudyHub/Downloads/`
- **Android**: `cache/StudyHub/Downloads/`
- **Web**: Browser's download directory

### Metadata Storage

File metadata is stored in `.metadata.json`:
- Document ID
- File name and size
- Local file path
- Download timestamp
- Original Firebase URL

## Implementation Details

### Download Process

1. **Initialization**: Create downloads directory if it doesn't exist
2. **Download**: Fetch file bytes from Firebase Storage
3. **Storage**: Write file to local filesystem
4. **Metadata**: Save file information to metadata JSON
5. **Tracking**: Update download count in Firestore

### Error Handling

The service includes comprehensive error handling:
- Network errors during download
- Storage permission errors
- File system errors
- Invalid file paths

### Progress Tracking

Download progress is tracked with:
- Bytes downloaded
- Total bytes
- Progress percentage (0-100)
- Status (pending, downloading, completed, error)
- Error messages

## API Reference

### `downloadFile(fileUrl, fileName, onProgress?)`

Downloads a file from Firebase Storage.

**Parameters:**
- `fileUrl` (string): Firebase Storage file URL
- `fileName` (string): Name for the downloaded file
- `onProgress` (function): Callback for progress updates

**Returns:** Promise<string> - Local file path

**Example:**
```typescript
const path = await downloadFile(
  "gs://bucket/documents/file.pdf",
  "study-guide.pdf",
  (progress) => {
    console.log(`${progress.progress}% downloaded`);
  }
);
```

### `getDownloadedFiles()`

Retrieves all downloaded files.

**Returns:** Promise<DownloadedFile[]>

**Example:**
```typescript
const files = await getDownloadedFiles();
files.forEach(file => {
  console.log(`${file.fileName} (${formatFileSize(file.fileSize)})`);
});
```

### `deleteDownloadedFile(fileId)`

Deletes a downloaded file.

**Parameters:**
- `fileId` (string): Unique file ID

**Returns:** Promise<void>

**Example:**
```typescript
await deleteDownloadedFile("1234567890-doc-id");
```

### `openFile(filePath)`

Opens a file with the default application.

**Parameters:**
- `filePath` (string): Local file path

**Returns:** Promise<void>

**Example:**
```typescript
await openFile("/path/to/document.pdf");
```

### `shareFile(filePath, fileName)`

Shares a file with other applications.

**Parameters:**
- `filePath` (string): Local file path
- `fileName` (string): File name for sharing

**Returns:** Promise<void>

**Example:**
```typescript
await shareFile("/path/to/document.pdf", "study-guide.pdf");
```

### `isFileDownloaded(documentId)`

Checks if a document is already downloaded.

**Parameters:**
- `documentId` (string): Document ID

**Returns:** Promise<boolean>

**Example:**
```typescript
const downloaded = await isFileDownloaded("doc-123");
if (downloaded) {
  console.log("File already downloaded");
}
```

### `formatFileSize(bytes)`

Formats bytes to human-readable format.

**Parameters:**
- `bytes` (number): File size in bytes

**Returns:** string

**Example:**
```typescript
formatFileSize(2048000); // "2 MB"
```

## Security Considerations

**File Permissions**
- Request necessary permissions on iOS/Android
- Respect user's file system restrictions
- Use app's designated storage directories

**Data Privacy**
- Downloaded files are stored locally on device
- Metadata is stored in app's private directory
- No file data is sent to external servers

**Firebase Security Rules**
- Only authenticated users can download files
- Respect document visibility settings
- Validate file ownership before deletion

## Troubleshooting

### File Won't Download

**Problem:** Download fails with network error

**Solutions:**
- Check internet connection
- Verify Firebase Storage URL is correct
- Check Firebase security rules allow download
- Ensure sufficient storage space on device

### Can't Open Downloaded File

**Problem:** "Failed to open file" error

**Solutions:**
- Install appropriate app to open file type
- Check file isn't corrupted during download
- Verify file permissions are correct
- Try sharing instead of opening

### Files Not Appearing in Downloads

**Problem:** Downloaded files don't show up

**Solutions:**
- Refresh downloads screen
- Check if files were actually downloaded
- Verify metadata file exists
- Check file system permissions

### Storage Full

**Problem:** Device storage is full

**Solutions:**
- Delete unused downloaded files
- Clear app cache
- Delete old downloads from metadata
- Check available device storage

## Performance Tips

**Optimize Downloads**
- Download during WiFi when possible
- Avoid downloading very large files
- Clear old downloads periodically
- Monitor device storage usage

**User Experience**
- Show progress for large files
- Allow pause/resume for large downloads
- Provide download history
- Suggest cleanup when storage is low

## Future Enhancements

Potential improvements for the download feature:

- **Pause/Resume**: Allow pausing and resuming downloads
- **Batch Downloads**: Download multiple files at once
- **Download History**: Track download history with timestamps
- **Storage Management**: Automatic cleanup of old files
- **Compression**: Compress files before download
- **Sync**: Sync downloads across devices
- **Preview**: Built-in file preview without opening
- **Notifications**: Notify when downloads complete

## Related Documentation

- [Firebase Storage Guide](https://firebase.google.com/docs/storage)
- [Expo FileSystem Guide](https://docs.expo.dev/versions/latest/sdk/filesystem/)
- [Expo Sharing Guide](https://docs.expo.dev/versions/latest/sdk/sharing/)
