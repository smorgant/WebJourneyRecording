
// Storage utility functions
import appConfig from '../config/app.config.js';

export const storageUtils = {
  // Generate a random encoding key
  generateEncodingKey() {
    const chars = appConfig.defaultSettings.encodingKeyChars;
    const length = appConfig.defaultSettings.encodingKeyLength;
    let key = '';
    for (let i = 0; i < length; i++) {
      key += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return key;
  },

  // Get or generate encoding key
  async getEncodingKey() {
    try {
      const result = await chrome.storage.local.get('webjourney_encoding_key');
      if (result.webjourney_encoding_key) {
        return result.webjourney_encoding_key;
      } else {
        // Generate new key if none exists
        const newKey = this.generateEncodingKey();
        await chrome.storage.local.set({ 'webjourney_encoding_key': newKey });
        console.log('🔐 Generated new encoding key');
        return newKey;
      }
    } catch (error) {
      console.error('Error getting encoding key:', error);
      return null;
    }
  },

  // Set encoding key
  async setEncodingKey(key) {
    try {
      await chrome.storage.local.set({ 'webjourney_encoding_key': key });
      return true;
    } catch (error) {
      console.error('Error setting encoding key:', error);
      return false;
    }
  },

  // Regenerate encoding key
  async regenerateEncodingKey() {
    try {
      const newKey = this.generateEncodingKey();
      const success = await this.setEncodingKey(newKey);
      return success ? newKey : null;
    } catch (error) {
      console.error('Error regenerating encoding key:', error);
      return null;
    }
  },

  // Calculate storage usage from Chrome storage API
  async getChromeStorageUsage() {
    try {
      // Get storage quota and usage from Chrome API using callback
      const quota = await new Promise((resolve) => {
        chrome.storage.local.getBytesInUse(null, (bytesUsed) => {
          resolve(bytesUsed);
        });
      });
      
      const maxQuota = 5 * 1024 * 1024 * 1024; // 5GB in bytes
      
      // Smart unit formatting function
      const formatStorageSize = (bytes) => {
        if (bytes < 1024 * 1024) {
          // Less than 1MB, show in KB
          return `${(bytes / 1024).toFixed(0)}KB`;
        } else if (bytes < 500 * 1024 * 1024) {
          // Less than 500MB, show in MB
          return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
        } else {
          // 500MB or more, show in GB
          return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}GB`;
        }
      };
      
      const usedFormatted = formatStorageSize(quota);
      const maxFormatted = '5.0GB';
      const percentage = Math.round((quota / maxQuota) * 100);
      
      // Keep the detailed values for debugging
      const usedGB = (quota / (1024 * 1024 * 1024)).toFixed(4);
      const usedKB = (quota / 1024).toFixed(2);
      const usedMB = (quota / (1024 * 1024)).toFixed(4);
      
      // Check our specific storage keys using callbacks
      const recordingSessionsUsage = await new Promise((resolve) => {
        chrome.storage.local.getBytesInUse('webjourney_recording_sessions', (bytesUsed) => {
          resolve(bytesUsed);
        });
      });
      
      const activeSessionsUsage = await new Promise((resolve) => {
        chrome.storage.local.getBytesInUse('webjourney_active_sessions', (bytesUsed) => {
          resolve(bytesUsed);
        });
      });
      
      // Get actual data to see what's stored
      const recordingSessions = await chrome.storage.local.get('webjourney_recording_sessions');
      const activeSessions = await chrome.storage.local.get('webjourney_active_sessions');
      
      // Calculate actual data size
      const recordingSessionsData = recordingSessions.webjourney_recording_sessions || [];
      const activeSessionsData = activeSessions.webjourney_active_sessions || {};
      
      // Count events in all sessions
      let totalEvents = 0;
      let totalSessions = recordingSessionsData.length;
      recordingSessionsData.forEach(session => {
        if (session.data && session.data.events) {
          totalEvents += session.data.events.length;
        }
      });
      
      console.log('🔍 Storage Debug:', { 
        totalQuota: quota, 
        usedGB, 
        usedKB,
        usedMB,
        usedFormatted,
        maxFormatted,
        percentage,
        recordingSessionsUsage,
        activeSessionsUsage,
        recordingSessionsCount: totalSessions,
        totalEvents,
        activeSessionsCount: Object.keys(activeSessionsData).length,
        recordingSessionsData: recordingSessionsData,
        activeSessionsData: activeSessionsData,
        sessionDetails: recordingSessionsData.map(session => ({
          id: session.id,
          title: session.title,
          eventCount: session.data?.events?.length || 0,
          status: session.status
        }))
      });
      
      return {
        used: usedGB,
        usedKB,
        usedMB,
        usedFormatted,
        max: maxFormatted,
        percentage: percentage,
        usedBytes: quota,
        maxBytes: maxQuota,
        recordingSessionsUsage,
        activeSessionsUsage,
        recordingSessionsCount: totalSessions,
        totalEvents
      };
    } catch (error) {
      console.error('Error getting Chrome storage usage:', error);
      // Fallback values
      return {
        used: '0.0',
        max: '5.0',
        percentage: 0,
        usedBytes: 0,
        maxBytes: 5 * 1024 * 1024 * 1024
      };
    }
  },

  // Calculate IndexedDB storage usage
  async getIndexedDBStorageUsage() {
    try {
      // Estimate IndexedDB usage (this is approximate)
      const databases = await window.indexedDB.databases();
      let totalSize = 0;
      let foundDatabases = [];
      
      for (const db of databases) {
        if (db.name && db.name.includes('webjourney')) {
          // This is a rough estimate - actual size calculation is complex
          totalSize += 1024 * 1024; // Assume 1MB per database for now
          foundDatabases.push(db.name);
        }
      }
      
      const usedMB = (totalSize / (1024 * 1024)).toFixed(1);
      
      console.log('🔍 IndexedDB Debug:', { 
        totalDatabases: databases.length, 
        foundDatabases, 
        totalSize, 
        usedMB 
      });
      
      return {
        used: usedMB,
        usedBytes: totalSize,
        displayText: `${usedMB}MB used (${foundDatabases.length} databases)`
      };
    } catch (error) {
      console.error('Error getting IndexedDB storage usage:', error);
      return {
        used: '0.0',
        usedBytes: 0,
        displayText: '0.0MB used'
      };
    }
  },

  // Get all storage info for display
  async getAllStorageInfo() {
    const chromeStorage = await this.getChromeStorageUsage();
    const indexedDBStorage = await this.getIndexedDBStorageUsage();
    
    return {
      chrome: {
        displayText: `${chromeStorage.usedFormatted} of ${chromeStorage.max}`,
        percentage: chromeStorage.percentage,
        used: chromeStorage.used,
        usedFormatted: chromeStorage.usedFormatted,
        max: chromeStorage.max,
        usedKB: chromeStorage.usedKB,
        usedMB: chromeStorage.usedMB,
        recordingSessionsUsage: chromeStorage.recordingSessionsUsage,
        activeSessionsUsage: chromeStorage.activeSessionsUsage,
        recordingSessionsCount: chromeStorage.recordingSessionsCount,
        totalEvents: chromeStorage.totalEvents
      },
      indexedDB: {
        displayText: indexedDBStorage.displayText,
        used: indexedDBStorage.used
      }
    };
  },

  // Clear all storage (for testing/development)
  async clearAllStorage() {
    try {
      // Clear Chrome storage
      await chrome.storage.local.clear();
      
      // Clear IndexedDB
      const databases = await window.indexedDB.databases();
      for (const db of databases) {
        if (db.name && db.name.includes('webjourney')) {
          await window.indexedDB.deleteDatabase(db.name);
        }
      }
      
      return true;
    } catch (error) {
      console.error('Error clearing storage:', error);
      return false;
    }
  },

  // Legacy methods for backward compatibility
  async getStorageUsage() {
    return this.getChromeStorageUsage();
  },

  async getStorageInfo() {
    const chromeStorage = await this.getChromeStorageUsage();
    return {
      displayText: `${chromeStorage.used}GB used of ${chromeStorage.max}GB`,
      percentage: chromeStorage.percentage,
      used: chromeStorage.used,
      max: chromeStorage.max
    };
  },

  async clearStorage() {
    return this.clearAllStorage();
  }
};

export default storageUtils; 
