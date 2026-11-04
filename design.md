# StudyHub Mobile App - Design Document

## Overview
StudyHub is a mobile study application designed for students to access educational content, connect with peers, and contribute to a growing library of study materials. The app prioritizes one-handed usage and mobile portrait orientation (9:16).

## Screen List

1. **Home Screen** - Main dashboard with quick access to library, student corner, and uploads
2. **Library Screen** - Browse and search notes, books, and papers
3. **Document Detail Screen** - View full document content with metadata
4. **Student Corner Screen** - Hub for social features (chat, workspaces, groups)
5. **Chat Screen** - Direct messaging between students
6. **Workspaces Screen** - List of study workspaces created by user
7. **Workspace Detail Screen** - View workspace members, groups, and shared content
8. **Groups Screen** - Create/join study groups (clans) within workspaces
9. **Group Detail Screen** - Group chat, members, and shared resources
10. **Upload Screen** - Upload new study materials (notes, books, papers)
11. **Profile Screen** - User profile, settings, and account management

## Primary Content and Functionality

### Home Screen
- **Content**: Welcome message, quick stats (documents viewed, groups joined, messages)
- **Functionality**: Navigation cards to Library, Student Corner, and Upload features
- **Layout**: Vertical scroll with large action buttons

### Library Screen
- **Content**: Grid/list of study materials (notes, books, papers) with thumbnails
- **Functionality**: Search bar, category filters, sort options (newest, most popular, rating)
- **Layout**: Scrollable list with card items showing title, author, category, and rating

### Document Detail Screen
- **Content**: Full document preview, metadata (author, date, category, rating), comments section
- **Functionality**: Download/save for offline, share, rate, comment
- **Layout**: Header with document info, scrollable content area, action buttons at bottom

### Student Corner Screen
- **Content**: Tabs for Chat, Workspaces, and Groups
- **Functionality**: Quick access to all social features, notifications badge
- **Layout**: Tab navigation with content below

### Chat Screen
- **Content**: List of active conversations with latest message preview
- **Functionality**: Start new chat, delete conversations, search chats
- **Layout**: Scrollable list of chat threads with timestamps

### Workspaces Screen
- **Content**: List of workspaces user has created or joined
- **Functionality**: Create workspace, join workspace, leave workspace
- **Layout**: Card-based list with workspace name, member count, and action buttons

### Workspace Detail Screen
- **Content**: Workspace name, member list, groups within workspace, shared documents
- **Functionality**: Add members, create groups, upload workspace documents, manage workspace
- **Layout**: Tabs for Members, Groups, and Documents

### Groups Screen
- **Content**: List of study groups (clans) within selected workspace
- **Functionality**: Create group, join group, leave group, view group details
- **Layout**: Card-based list with group name, member count, and description

### Group Detail Screen
- **Content**: Group name, members, group chat, shared resources
- **Functionality**: Group chat messaging, add members, upload group resources
- **Layout**: Tabs for Chat and Resources

### Upload Screen
- **Content**: Form to upload new study material
- **Functionality**: Select file, add title/description/category/subject, set visibility (public/private)
- **Layout**: Form with file picker, text inputs, and submit button

### Profile Screen
- **Content**: User avatar, name, email, statistics (documents uploaded, groups joined)
- **Functionality**: Edit profile, change password, logout, app settings
- **Layout**: Vertical scroll with profile header and settings list

## Key User Flows

### Flow 1: Browse and View Study Materials
1. User opens app → Home Screen
2. Taps "Library" card → Library Screen
3. Scrolls through materials or uses search/filter
4. Taps a document → Document Detail Screen
5. Reads content, rates, and comments
6. Returns to Library Screen

### Flow 2: Connect with Peers
1. User opens app → Home Screen
2. Taps "Student Corner" → Student Corner Screen
3. Selects "Chat" tab → Chat Screen
4. Taps existing conversation or starts new chat
5. Sends/receives messages in Chat Screen
6. Returns to Student Corner

### Flow 3: Create and Manage Workspace
1. User in Student Corner → Workspaces tab
2. Taps "Create Workspace" → Creates workspace with name
3. Invites peers by username/email
4. Creates groups (clans) within workspace
5. Shares study materials within workspace
6. Members can access shared content and chat

### Flow 4: Upload Study Material
1. User opens app → Home Screen
2. Taps "Upload" card → Upload Screen
3. Selects file from device
4. Fills in title, description, category, subject
5. Sets visibility (public for library, private for workspace)
6. Submits upload
7. Material appears in Library or Workspace

## Color Choices

### Primary Brand Colors
- **Primary Accent**: #0a7ea4 (Professional Blue) - Used for buttons, links, highlights
- **Background**: #ffffff (Light) / #151718 (Dark) - Main screen background
- **Surface**: #f5f5f5 (Light) / #1e2022 (Dark) - Cards, elevated surfaces
- **Foreground**: #11181C (Light) / #ECEDEE (Dark) - Primary text
- **Muted**: #687076 (Light) / #9BA1A6 (Dark) - Secondary text
- **Border**: #E5E7EB (Light) / #334155 (Dark) - Dividers and borders
- **Success**: #22C55E (Light) / #4ADE80 (Dark) - Success states, upload complete
- **Warning**: #F59E0B (Light) / #FBBF24 (Dark) - Warnings, pending actions
- **Error**: #EF4444 (Light) / #F87171 (Dark) - Errors, delete actions

### Usage Guidelines
- **Primary (#0a7ea4)**: Main action buttons, active states, links
- **Success (#22C55E)**: Upload success, completed actions
- **Warning (#F59E0B)**: Pending uploads, notifications
- **Error (#EF4444)**: Delete confirmations, error messages
- **Muted**: Secondary information, timestamps, hints

## Design Principles

1. **One-Handed Usage**: All interactive elements positioned within thumb reach
2. **Clear Hierarchy**: Important actions prominent, secondary actions grouped
3. **Consistent Navigation**: Tab bar at bottom for main sections, back button for nested screens
4. **Minimal Cognitive Load**: Clear labels, intuitive icons, familiar patterns
5. **Accessibility**: Sufficient color contrast, readable font sizes, touch target sizes ≥44pt
6. **iOS-First**: Follows Apple Human Interface Guidelines for native feel
