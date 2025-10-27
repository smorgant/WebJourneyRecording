# 🌐 Web Journey Recorder - Web Interaction Recorder Extension

This Chrome/Firefox/Edge extension is designed to **record user interactions** (clicks, inputs, dropdowns, etc.) on web applications by injecting lightweight JavaScript/CSS. It captures context-aware events along with real-time UI updates to help generate automation scripts.

---

## 🚀 Features

- **Cross-browser extension** (Chrome / Firefox / Edge)
- **Real-time event capture** (TextField, PasswordField, Click actions)
- **Session management** with persistent storage and resume functionality
- **Live recording UI** with real-time event display and visual indicators
- **PDF export target** (coming soon, replaces multi-format exports)
- **URL tracking** and session restoration
- **Event persistence** with save/unsaved status tracking
- **Modern React UI** with drag-and-drop action reordering
- **Smart event filtering** (empty values, duplicate prevention)
- **Visual feedback** (hover highlighting, recording indicators)

---

## 🧱 Architecture

```mermaid
graph TD
    A[User] --> B["Web Page"]
    B --> C[scripts/recorder.js]
    C --> D[background.js]
    D --> E[modules/sessions.js]
    D --> F[modules/tabManager.js]
    D --> J[modules/recordingSession.js]
    D --> K[modules/popupManager.js]
    D --> L[modules/eventDispatcher.js]
    E --> G[chrome.storage.local]
    D --> M[popup/component/LiveRecording.jsx]
    D --> N[popup/component/ActionList.jsx]
    M --> O[popup/utils/backgroundApi.js]
    N --> O
    O --> D
```

| Component                    | Role                                                                 |
|-----------------------------|----------------------------------------------------------------------|
| `background.js`             | Main service worker, ES module coordinator, messaging center         |
| `modules/sessions.js`       | Session management (CRUD operations, event saving)                   |
| `modules/tabManager.js`     | Tab and URL management (tracking active tabs, URL validation)        |
| `modules/recordingSession.js` | Recording session control and script injection                     |
| `modules/popupManager.js`   | Popup window management and display calculations                   |
| `modules/eventDispatcher.js` | Event processing and storage with UUID generation                  |
| `scripts/recorder.js`        | Generic content script that manages recorder injection and UI indicator     |
| `popup/component/LiveRecording.jsx` | Real-time recording UI with event display                        |
| `popup/component/ActionList.jsx` | Sortable action list with visual indicators                       |
| `popup/utils/backgroundApi.js` | API layer for popup-background communication                      |

---

## 🏗️ ES Module Architecture

The extension uses modern ES modules as specified in the Chrome Extensions Manifest V3 documentation for better code organization and maintainability:

### **Module Structure**
- **`modules/sessions.js`** - Session management functionality (CRUD operations, event saving)
- **`modules/tabManager.js`** - Tab and URL management functionality (tracking active tabs, URL validation)
- **`modules/recordingSession.js`** - Recording session control and script injection
- **`modules/popupManager.js`** - Popup window management and display calculations
- **`modules/eventDispatcher.js`** - Event processing, UUID generation, and storage
- **`background.js`** - Main coordinator that imports and orchestrates modules

### **Benefits**
- **Better Code Organization**: Clean separation of concerns with focused modules
- **Improved Maintainability**: Modular structure makes updates and debugging easier
- **Enhanced Error Handling**: Comprehensive logging with detailed error reporting and emoji indicators
- **Easier Testing**: Isolated functionality for unit testing
- **Modern JavaScript**: Uses ES6+ features and Chrome Extensions Manifest V3

### **Module Import**
Modules are imported in `background.js` using ES6 import syntax:

```javascript
// Session management
import { 
  getRecordingSessions, 
  getRecordingSession,
  createRecordingSession, 
  deleteRecordingSession, 
  updateRecordingSession,
  markSessionEventsAsSaved
} from './modules/sessions.js';

// Tab management
import {
  getActiveTabUrl,
  handleTabUpdate,
  handleTabActivation,
  getLastValidTabUrl
} from './modules/tabManager.js';

// Recording session control
import {
  startRecordingSession,
  stopRecordingSession,
  pauseRecordingSession,
  resumeRecordingSession,
  resumeSessionOnUrl,
  handleTabUpdate,
  handleTabRemoved
} from './modules/recordingSession.js';

// Popup management
import {
  createPopupForAction,
  focusOrCreatePopup,
  getPopupUrl,
  isPopupUrl
} from './modules/popupManager.js';

// Event dispatcher
import {
  handleRecordingEvent
} from './modules/eventDispatcher.js';
```

### **Manifest Configuration**
The manifest.json has been updated to support ES modules:

```json
"background": {
  "service_worker": "background.js",
  "type": "module"
}
```

### **Error Handling**
Each module includes comprehensive error handling with detailed logging:

- ✅ Success operations
- ❌ Error conditions  
- 🔍 Debug information
- 🧪 Test functions

### **Module Communication**
Modules communicate through well-defined interfaces and the background script coordinates all operations. Each module includes detailed logging for debugging and monitoring.

---

## 📦 Data Storage Strategy

| Data Type         | Storage Location        | Notes                                                                 |
|------------------|--------------------------|-----------------------------------------------------------------------|
| Recording Sessions | `chrome.storage.local`   | Session metadata, events, URLs, timestamps                           |
| Event Data        | `chrome.storage.local`   | Formatted events with UUIDs, labels, values, saved status           |
| Session State     | `chrome.storage.local`   | Active sessions and tab tracking                                     |
| Event Status      | `chrome.storage.local`   | Saved/unsaved status for each event                                 |

---

## 💡 Functional Highlights

### **Event Capture System**
- **TextField Events**: Captures text and email inputs with label detection
- **PasswordField Events**: Captures password inputs with label detection
- **Click Events**: Captures submit button clicks with button text
- **Smart Filtering**: Skips empty values and prevents duplicate events
- **Label Detection**: Multiple methods to find input labels (for, aria-label, placeholder)

### **Session Management**
- **Persistent Storage**: Sessions stored in Chrome local storage
- **Session Resumption**: Resume any previous session with URL navigation
- **Event Continuity**: New events continue numbering from existing events
- **Save Functionality**: Mark all events as saved with visual feedback

### **Real-time UI**
- **Live Recording Display**: Real-time event updates with auto-scroll
- **Visual Indicators**: Unsaved events show dashed borders and "New" badges
- **Drag-and-Drop**: Reorder actions with visual feedback
- **Loading States**: Spinners and progress indicators for all operations

### **Advanced Features**
- **URL Tracking**: Store and display URLs for each session
- **Tab Management**: Intelligent tracking of active tabs
- **Error Recovery**: Graceful handling of tab closures and navigation
- **Performance**: Optimized event handling with passive listeners

---

## 🧩 Modular Breakdown (Current Structure)

```
/extension-root
├── manifest.json
├── background.js (ES module coordinator)
├── /modules
│   ├── sessions.js (Session management & event saving)
│   ├── tabManager.js (Tab & URL management)
│   ├── recordingSession.js (Recording control & injection)
│   ├── popupManager.js (Popup management)
│   └── eventDispatcher.js (Event processing & UUID generation)
├── /scripts
│   ├── recorder-control.js (Recording control UI)
│   ├── recorder-core.js (Core recording functionality)
│   └── recorder.css (Recording indicator styles)
├── /popup
│   ├── /component
│   │   ├── LiveRecording.jsx (Real-time recording UI)
│   │   ├── ActionList.jsx (Sortable action list)
│   │   ├── ConfirmationModal.jsx (Modal dialogs)
│   │   └── SideMenu.jsx (Navigation menu)
│   ├── /pages
│   │   ├── RecordPage.jsx (Main recording interface)
│   │   ├── ExportPage.jsx (Export functionality)
│   │   ├── SettingsPage.jsx (Settings interface)
│   │   └── InfoPage.jsx (About page)
│   ├── /context
│   │   ├── MessageContext.jsx (Message handling)
│   │   └── SelectionContext.jsx (Selection state)
│   ├── /utils
│   │   └── backgroundApi.js (API layer)
│   └── /config
│       └── app.config.js (App configuration)
├── /icons
└── package.json
```

---

## 🔄 Communication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant P as Popup UI
    participant B as Background
    participant C as Content Script
    participant S as Storage

    U->>P: Start Recording
    P->>B: startRecordingSession()
    B->>C: Inject scripts
    C->>B: injectionConfirmed
    
    U->>C: Interact with page
    C->>B: recordingEvent
    B->>S: Store event
    B->>P: newEventStored (real-time)
    P->>U: Update UI
    
    U->>P: Save Recording
    P->>B: markSessionEventsAsSaved()
    B->>S: Update events
    P->>U: Visual feedback
    
    U->>P: Resume Session
    P->>B: resumeSessionOnUrl()
    B->>C: Navigate & inject
    C->>B: injectionConfirmed
```

### **Event Flow**
1. **Content Script** listens to DOM events (blur, click)
2. **Events** are formatted and sent to background script
3. **Background** processes events and stores in Chrome storage
4. **Real-time Updates** sent to popup UI via messaging
5. **UI Updates** display events with visual indicators
6. **Save Operations** mark events as saved with persistence

---

## 📌 Event Types & Format

### **TextField Events**
```javascript
{
  action: 'TextField',
  label: { type: 'text', value: 'Username' },
  value: 'user@example.com',
  saved: false,
  timestamp: 1640995200000,
  url: 'https://example.com/login'
}
```

### **PasswordField Events**
```javascript
{
  action: 'PasswordField',
  label: { type: 'text', value: 'Password' },
  value: '********',
  saved: false,
  timestamp: 1640995200000,
  url: 'https://example.com/login'
}
```

### **Click Events**
```javascript
{
  action: 'Click',
  label: { type: 'text', value: 'Login' },
  value: null,
  saved: false,
  timestamp: 1640995200000,
  url: 'https://example.com/login'
}
```

---

## 🔧 Development Setup

1. **Clone this repo**
2. **Install dependencies**: `npm install`
3. **Build the extension**: `npm run build`
4. **Load into Chrome**:
   - Navigate to `chrome://extensions`
   - Enable "Developer Mode"
   - Click "Load Unpacked"
   - Select `/dist` directory
5. **Test recording**:
   - Navigate to any web page
   - Click the extension icon
   - Start recording and interact with the page
   - View real-time events in the popup

### 🧪 Testing Features

When the extension loads successfully, you should see these console messages:
- `🚀 Background script loaded successfully with ES modules`
- `📦 Session management module imported successfully`
- `✅ Module import test result: Session module import test successful!`

### 🎯 Testing Event Capture

1. **Navigate to any web application**
2. **Start recording session**
image.png3. **Fill in text inputs and form fields**
4. **Click buttons and interact with elements**
5. **Check popup for captured events**
6. **Save recording and verify persistence**

---

## 🧠 Recent Improvements

### **Event Handling**
- ✅ **Real-time event capture** with immediate UI updates
- ✅ **Smart event filtering** (empty values, duplicates)
- ✅ **Label detection** (multiple methods for finding input labels)
- ✅ **Submit button capture** with click event handling

### **Session Management**
- ✅ **Persistent session storage** with Chrome local storage
- ✅ **Session resumption** with URL navigation
- ✅ **Event continuity** (proper step numbering)
- ✅ **Save functionality** with visual feedback

### **UI Enhancements**
- ✅ **Live recording interface** with real-time updates
- ✅ **Visual indicators** for unsaved events
- ✅ **Loading states** with spinners and progress
- ✅ **Drag-and-drop** action reordering
- ✅ **URL display** in session list

### **Architecture Improvements**
- ✅ **ES module architecture** with clean separation
- ✅ **Event dispatcher module** for centralized event processing
- ✅ **Background API layer** for popup communication
- ✅ **Comprehensive error handling** with detailed logging

---

## 🚀 Future Improvements

- [ ] **Additional event types** (dropdowns, checkboxes, radio buttons)
- [ ] **Screenshot capture** for visual context
- [ ] **Export functionality** (JSON, CSV, automation scripts)
- [ ] **Advanced selectors** (XPath, CSS selectors)
- [ ] **Plugin system** for custom event types
- [ ] **Performance monitoring** and optimization
- [ ] **Multi-language support** for international users
- [ ] **Cloud sync** for session backup and sharing

---

## 📄 License

Apache License 2.0 (see `LICENSE`)

## ⚠️ Support Disclaimer

**This is an open source project provided "AS IS" without any warranty or support. No support, maintenance, or assistance is provided by the authors or contributors. Use at your own risk.**
