# Firebase Setup Guide for StudyHub

This guide will help you set up Firebase for the StudyHub mobile app.

## Step 1: Create a Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" and enter "StudyHub"
3. Disable Google Analytics (optional)
4. Click "Create project"

## Step 2: Set Up Authentication

1. In Firebase Console, go to **Authentication** → **Sign-in method**
2. Enable **Google** as a sign-in provider
3. Add your app's OAuth redirect URIs:
   - For web: `http://localhost:3000/auth/callback`
   - For production: Your deployed domain

## Step 3: Create Firestore Database

1. Go to **Firestore Database**
2. Click "Create database"
3. Start in **Test mode** (for development)
4. Select a region close to your users
5. Click "Enable"

## Step 4: Set Up Storage

1. Go to **Storage**
2. Click "Get started"
3. Start in **Test mode**
4. Select the same region as Firestore
5. Click "Done"

## Step 5: Get Your Firebase Config

1. Go to **Project Settings** (gear icon)
2. Scroll to "Your apps"
3. Click the web app icon (</> symbol)
4. Copy the Firebase config object

## Step 6: Update Firebase Configuration

Update `lib/firebase.ts` with your Firebase config:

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

## Step 7: Create Firestore Collections

The app will automatically create these collections:

- **documents** - Study materials uploaded by users
- **users** - User profiles and metadata
- **chats** - Conversation threads
- **messages** - Individual messages
- **workspaces** - Study workspaces
- **groups** - Study groups within workspaces

## Step 8: Set Up Firestore Security Rules

Replace the default security rules with:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow authenticated users to read public documents
    match /documents/{document=**} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update, delete: if request.auth.uid == resource.data.uploadedBy;
    }

    // User profiles
    match /users/{document=**} {
      allow read: if request.auth != null;
      allow create, update: if request.auth.uid == document;
    }

    // Chats and messages
    match /chats/{chat=**} {
      allow read: if request.auth.uid in resource.data.participants;
      allow create: if request.auth != null;
    }

    match /messages/{message=**} {
      allow read: if request.auth != null;
      allow create: if request.auth.uid == request.resource.data.senderId;
    }

    // Workspaces and groups
    match /workspaces/{workspace=**} {
      allow read: if request.auth.uid in resource.data.members;
      allow create: if request.auth != null;
      allow update: if request.auth.uid == resource.data.createdBy;
    }

    match /groups/{group=**} {
      allow read: if request.auth.uid in resource.data.members;
      allow create: if request.auth != null;
      allow update: if request.auth.uid == resource.data.createdBy;
    }
  }
}
```

## Step 9: Set Up Storage Security Rules

Replace the default storage rules with:

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /documents/{userId}/{allPaths=**} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == userId;
    }
  }
}
```

## Step 10: Enable Google Sign-In

1. Go to **Authentication** → **Sign-in method**
2. Click on **Google**
3. Enable it and add your OAuth credentials
4. For web, add authorized redirect URIs

## Testing

1. Run the app: `pnpm dev`
2. Click "Sign In with Google"
3. Complete the Google authentication flow
4. You should be redirected to the home screen

## Troubleshooting

### "Invalid API Key" Error
- Make sure your Firebase config is correct
- Check that the API key has the necessary permissions

### "Permission Denied" Error
- Check your Firestore security rules
- Make sure you're authenticated before accessing data

### "CORS Error"
- Add your domain to Firebase's authorized domains
- Go to Authentication → Settings → Authorized domains

## Next Steps

1. Test document upload functionality
2. Test chat and messaging
3. Test workspace and group creation
4. Deploy to production with proper security rules

For more information, visit [Firebase Documentation](https://firebase.google.com/docs)
