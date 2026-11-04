# Firebase Setup Guide for StudyHub

This guide walks you through setting up Firebase for the StudyHub app to enable all cloud features.

## Quick Start

The app now works in **Demo Mode** without Firebase, allowing you to explore the interface. To enable all features (cloud storage, real-time chat, user authentication), follow these steps.

## Step 1: Create a Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Click **"Create a project"**
3. Enter project name: `StudyHub` (or your preferred name)
4. Accept the default settings and click **"Create project"**
5. Wait for the project to be created (2-3 minutes)

## Step 2: Register Your Web App

1. In the Firebase Console, click the **Web icon** (</> symbol)
2. Enter app name: `StudyHub Web`
3. Check **"Also set up Firebase Hosting"** (optional)
4. Click **"Register app"**
5. Copy the Firebase configuration object

## Step 3: Get Your Firebase Credentials

In the Firebase Console, you'll see a configuration object like:

```javascript
const firebaseConfig = {
  apiKey: "AIzaSyDqVq...",
  authDomain: "studyhub-abc123.firebaseapp.com",
  projectId: "studyhub-abc123",
  storageBucket: "studyhub-abc123.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef1234567890",
};
```

## Step 4: Add Credentials to Your App

### Option A: Using Environment Variables (Recommended)

1. Create a `.env.local` file in the project root:

```bash
EXPO_PUBLIC_FIREBASE_API_KEY=AIzaSyDqVq...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=studyhub-abc123.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=studyhub-abc123
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=studyhub-abc123.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789012
EXPO_PUBLIC_FIREBASE_APP_ID=1:123456789012:web:abcdef1234567890
```

2. Restart the development server:

```bash
pnpm dev
```

### Option B: Direct Configuration

Edit `lib/firebase.ts` and replace the placeholder values:

```typescript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
};
```

## Step 5: Enable Authentication

1. In Firebase Console, go to **Authentication**
2. Click **"Get started"**
3. Click **"Google"** under Sign-in providers
4. Toggle **"Enable"**
5. Select a project support email
6. Click **"Save"**

## Step 6: Enable Firestore Database

1. In Firebase Console, go to **Firestore Database**
2. Click **"Create database"**
3. Select **"Start in test mode"** (for development)
4. Choose a location closest to you
5. Click **"Create"**

### Important: Set Security Rules

After creating Firestore, go to **Rules** tab and replace with:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow authenticated users to read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth.uid == userId;
    }
    
    // Allow everyone to read documents
    match /documents/{docId} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    
    // Allow authenticated users to access chats
    match /conversations/{convId} {
      allow read, write: if request.auth != null;
    }
    
    // Allow authenticated users to access workspaces
    match /workspaces/{wsId} {
      allow read, write: if request.auth != null;
    }
    
    // Allow authenticated users to access groups
    match /groups/{groupId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## Step 7: Enable Cloud Storage

1. In Firebase Console, go to **Storage**
2. Click **"Get started"**
3. Select **"Start in test mode"**
4. Choose a location
5. Click **"Done"**

### Important: Set Storage Rules

Go to **Rules** tab and replace with:

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Allow authenticated users to upload files
    match /documents/{userId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth.uid == userId;
    }
    
    // Allow authenticated users to upload profile pictures
    match /profiles/{userId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth.uid == userId;
    }
  }
}
```

## Step 8: Test the Setup

1. Restart your development server
2. Open the app
3. You should see the login screen without the "Demo Mode" warning
4. Click **"Sign In with Google"**
5. Complete the Google sign-in flow
6. You should now be logged in and able to access all features

## Troubleshooting

### "Firebase is not configured" Error

**Problem:** You see a warning that Firebase is not configured.

**Solution:**
- Verify your credentials are correct in `.env.local` or `lib/firebase.ts`
- Make sure you copied the exact values from Firebase Console
- Restart the development server after adding credentials
- Check that your Firebase project is active in the Console

### Google Sign-In Not Working

**Problem:** Google sign-in button doesn't work or shows an error.

**Solution:**
- Make sure Google authentication is enabled in Firebase Console
- Check that your app's domain is authorized (Firebase Console → Authentication → Settings)
- For web apps, add `localhost:8081` to authorized domains
- For Expo Go, you may need to use a different authentication method

### Firestore Rules Error

**Problem:** Can't read/write to Firestore, getting permission denied errors.

**Solution:**
- Check that you're using test mode rules (very permissive) during development
- Verify you're authenticated before trying to write data
- Check the Firestore Rules tab for any syntax errors
- Look at Firestore Logs for detailed error messages

### Storage Upload Fails

**Problem:** File uploads to Storage fail.

**Solution:**
- Verify Storage is enabled in Firebase Console
- Check Storage Rules are correctly set
- Ensure your authenticated user ID matches the path in Storage Rules
- Check available storage quota (free tier has limits)

## Security Best Practices

### For Development

Use test mode rules that allow all authenticated users to read/write. This is fine for development but **NOT for production**.

### For Production

Before deploying:

1. **Restrict Firestore Rules:**
   - Only allow users to access their own data
   - Implement proper authorization checks
   - Validate all input data

2. **Restrict Storage Rules:**
   - Limit file sizes
   - Validate file types
   - Implement quota per user

3. **Enable Authentication:**
   - Require email verification
   - Set up password policies
   - Enable 2FA

4. **Monitor Usage:**
   - Set up billing alerts
   - Monitor database usage
   - Review access logs regularly

## Free Tier Limits

Firebase Free Tier includes:

- **Authentication:** Unlimited users
- **Firestore:** 1 GB storage, 50K reads/day, 20K writes/day
- **Storage:** 5 GB storage, 1 GB/day download
- **Realtime Database:** 100 concurrent connections

For a small study app, the free tier should be sufficient. Monitor your usage and upgrade if needed.

## Environment Variables Reference

| Variable | Description | Example |
|----------|-------------|---------|
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Public API key | `AIzaSyDqVq...` |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Auth domain | `studyhub-abc123.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Project ID | `studyhub-abc123` |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Storage bucket | `studyhub-abc123.appspot.com` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID | `123456789012` |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | App ID | `1:123456789012:web:abcdef1234567890` |

## Next Steps

After setting up Firebase:

1. **Test Authentication** - Sign in with Google and verify you're logged in
2. **Test File Upload** - Upload a document and verify it appears in Storage
3. **Test Chat** - Create a workspace and send messages
4. **Monitor Usage** - Check Firebase Console for usage metrics

## Support

For more information:

- [Firebase Documentation](https://firebase.google.com/docs)
- [Firebase Console](https://console.firebase.google.com)
- [Expo Firebase Integration](https://docs.expo.dev/guides/using-firebase/)

## Demo Mode

If you want to explore the app without Firebase:

1. The app automatically detects missing Firebase credentials
2. Click **"Explore App"** on the login screen
3. You can browse the interface and test UI/UX
4. Cloud features (uploads, chat, sync) won't work in demo mode
5. Add Firebase credentials to enable full functionality
