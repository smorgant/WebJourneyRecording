// App configuration file
export const appConfig = {
  // Version information
  version: {
    major: 0,
    minor: 1,
    patch: 0,
    build: '2025.01.01',
    get fullVersion() {
      return `${this.major}.${this.minor}.${this.patch}`;
    },
    get displayVersion() {
      return `v${this.fullVersion} (${this.build})`;
    }
  },

  // App information
  app: {
    name: 'Web Journey Recorder',
    description: 'Browser extension for recording web interactions',
    author: 'Open Source Project',
    homepage: null,
    support: null
  },

  // Features list
  features: [
    'Record web interactions',
    'Capture screenshots',
    'Export as PDF (in progress)'
  ],

  // Default settings
  defaultSettings: {
    // Recording preferences
    autoSave: true,
    captureScreenshots: true,
    recordFormInputs: true,
    recordPageNavigation: true,
    
    // Performance settings
    highQualityScreenshots: false,
    compressRecordings: true,
    
    // Privacy & security
    maskSensitiveData: true,
    includePageUrls: true,
    
    // Storage
    maxStorageGB: 5,
    exportFormats: ['pdf'],
    
    // Encoding settings
    encodingKeyLength: 16,
    encodingKeyChars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:,.<>?'
  }
};

export default appConfig; 
