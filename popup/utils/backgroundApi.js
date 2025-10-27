// Utility functions for communicating with the background script

export const backgroundApi = {
  // Get all recording sessions
  async getRecordingSessions() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getRecordingSessions'
      });
      
      if (!response) {
        throw new Error('No response received from background script');
      }
      
      if (response.success) {
        return response.sessions;
      } else {
        throw new Error(response.error || 'Failed to get recording sessions');
      }
    } catch (error) {
      console.error('Error getting recording sessions:', error);
      throw error;
    }
  },

  // Create a new recording session
  async createRecordingSession(title, url) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'createRecordingSession',
        title,
        url
      });
      
      if (!response) {
        throw new Error('No response received from background script');
      }
      
      if (response.success) {
        return response.session;
      } else {
        throw new Error(response.error || 'Failed to create recording session');
      }
    } catch (error) {
      console.error('Error creating recording session:', error);
      throw error;
    }
  },

  // Delete a recording session
  async deleteRecordingSession(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'deleteRecordingSession',
        sessionId
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to delete recording session');
      }
    } catch (error) {
      console.error('Error deleting recording session:', error);
      throw error;
    }
  },

  // Update a recording session
  async updateRecordingSession(sessionId, data) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'updateRecordingSession',
        sessionId,
        data
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to update recording session');
      }
    } catch (error) {
      console.error('Error updating recording session:', error);
      throw error;
    }
  },

  // Rename a recording session
  async renameRecordingSession(sessionId, newTitle) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'updateRecordingSession',
        sessionId,
        data: { title: newTitle }
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to rename recording session');
      }
    } catch (error) {
      console.error('Error renaming recording session:', error);
      throw error;
    }
  },

  // Get active tab URL
  async getActiveTabUrl() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getActiveTabUrl'
      });
      
      if (!response) {
        throw new Error('No response received from background script');
      }
      
      if (response.success) {
        return response.url;
      } else {
        throw new Error(response.error || 'Failed to get active tab URL');
      }
    } catch (error) {
      console.error('Error getting active tab URL:', error);
      throw error;
    }
  },

  // Start recording session
  async startRecordingSession() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'startRecordingSession'
      });
      
      if (response.success) {
        return response;
      } else {
        throw new Error(response.error || 'Failed to start recording session');
      }
    } catch (error) {
      console.error('Error starting recording session:', error);
      throw error;
    }
  },

  // Stop recording session
  async stopRecordingSession(tabId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'stopRecordingSession',
        tabId
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to stop recording session');
      }
    } catch (error) {
      console.error('Error stopping recording session:', error);
      throw error;
    }
  },

  // Pause recording session
  async pauseRecordingSession(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'pauseRecordingSession',
        sessionId
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to pause recording session');
      }
    } catch (error) {
      console.error('Error pausing recording session:', error);
      throw error;
    }
  },

  // Resume recording session
  async resumeRecordingSession(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'resumeRecordingSession',
        sessionId
      });
      
      if (response.success) {
        return true;
      } else {
        throw new Error(response.error || 'Failed to resume recording session');
      }
    } catch (error) {
      console.error('Error resuming recording session:', error);
      throw error;
    }
  },

  // Resume an existing session on a specific URL
  async resumeSessionOnUrl(sessionId, url) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'resumeSessionOnUrl',
        sessionId,
        url
      });
      
      if (response.success) {
        return response;
      } else {
        throw new Error(response.error || 'Failed to resume session on URL');
      }
    } catch (error) {
      console.error('Error resuming session on URL:', error);
      throw error;
    }
  },

  // Get events for a specific recording session
  async getSessionEvents(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getSessionEvents',
        sessionId
      });
      
      if (response.success) {
        return response.events;
      } else {
        throw new Error(response.error || 'Failed to get session events');
      }
    } catch (error) {
      console.error('Error getting session events:', error);
      throw error;
    }
  },

  // Get a specific recording session by ID
  async getRecordingSession(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'getRecordingSession',
        sessionId
      });
      
      if (response.success) {
        return response.session;
      } else {
        throw new Error(response.error || 'Failed to get recording session');
      }
    } catch (error) {
      console.error('Error getting recording session:', error);
      throw error;
    }
  },

  // Mark all events in a session as saved
  async markSessionEventsAsSaved(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'markSessionEventsAsSaved',
        sessionId
      });
      
      if (response.success) {
        return response;
      } else {
        throw new Error(response.error || 'Failed to mark events as saved');
      }
    } catch (error) {
      console.error('Error marking events as saved:', error);
      throw error;
    }
  },

  // Send generic message to background script
  async sendMessage(message) {
    try {
      const response = await chrome.runtime.sendMessage(message);

      if (response && response.success) {
        return response;
      } else {
        const error = new Error(response?.error || 'Failed to send message');
        if (response) {
          if (response.code) error.code = response.code;
          if (response.sessionId) error.sessionId = response.sessionId;
          if (response.stale !== undefined) error.stale = response.stale;
          error.data = response;
        }
        throw error;
      }
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  },

  // Check if a session is paused
  async isSessionPaused(sessionId) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'isSessionPaused',
        sessionId
      });
      
      if (response.success) {
        return response.paused;
      } else {
        throw new Error(response.error || 'Failed to check session pause status');
      }
    } catch (error) {
      console.error('Error checking session pause status:', error);
      throw error;
    }
  },

  // Export sessions as a PDF
  async exportSessionsAsPdf(sessions) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'exportSessionsAsPdf',
        sessions
      });
      
      if (response.success) {
        return response;
      } else {
        throw new Error(response.error || 'PDF export failed');
      }
    } catch (error) {
      console.error('Error exporting sessions as PDF:', error);
      throw error;
    }
  },

  // Export sessions as JSON with organized images
  async exportSessionsAsJson(sessions) {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'exportSessionsAsJson',
        sessions
      });
      
      if (response.success) {
        return response;
      } else {
        throw new Error(response.error || 'JSON export failed');
      }
    } catch (error) {
      console.error('Error exporting sessions as JSON:', error);
      throw error;
    }
  },
};

// Default export for backgroundApi
export default backgroundApi;

// Get screenshot by ID - reads directly from IndexedDB to handle blobs properly
export const getScreenshot = async (screenshotId) => {
  try {
    console.log('📸 Getting screenshot directly from IndexedDB:', screenshotId);
    
    // Import screenshotManager functions directly
    const { getScreenshot: getScreenshotFromDB } = await import('../../modules/screenshotManager.js');
    
    const screenshot = await getScreenshotFromDB(screenshotId);
    
    if (screenshot) {
      console.log('✅ Screenshot retrieved successfully from IndexedDB');
      return screenshot;
    } else {
      console.log('❌ Screenshot not found in IndexedDB:', screenshotId);
      throw new Error('Screenshot not found');
    }
  } catch (error) {
    console.error('❌ Error getting screenshot from IndexedDB:', error);
    throw error;
  }
};

// Get extracted element by ID - reads directly from IndexedDB to handle blobs properly
export const getExtractedElement = async (extractedElementId) => {
  try {
    console.log('✂️ Getting extracted element directly from IndexedDB:', extractedElementId);
    
    // Import screenshotManager functions directly
    const { getExtractedElement: getExtractedElementFromDB } = await import('../../modules/screenshotManager.js');
    
    const extractedElement = await getExtractedElementFromDB(extractedElementId);
    
    if (extractedElement) {
      console.log('✅ Extracted element retrieved successfully from IndexedDB');
      return extractedElement;
    } else {
      console.log('❌ Extracted element not found in IndexedDB:', extractedElementId);
      throw new Error('Extracted element not found');
    }
  } catch (error) {
    console.error('❌ Error getting extracted element from IndexedDB:', error);
    throw error;
  }
};

// Get extracted elements for a screenshot
export const getExtractedElementsForScreenshot = async (screenshotId) => {
  try {
    console.log('✂️ Getting extracted elements for screenshot:', screenshotId);
    const response = await chrome.runtime.sendMessage({
      action: 'getExtractedElementsForScreenshot',
      screenshotId: screenshotId
    });
    
    if (response.success) {
      console.log('✅ Extracted elements retrieved successfully');
      return response.extractedElements;
    } else {
      console.error('❌ Failed to get extracted elements:', response.error);
      throw new Error(response.error || 'Failed to get extracted elements');
    }
  } catch (error) {
    console.error('❌ Error getting extracted elements:', error);
    throw error;
  }
};

// Reorder events in a session
export const reorderSessionEvents = async (sessionId, eventIds) => {
  try {
    console.log('🔄 Reordering events for session:', sessionId, 'with order:', eventIds);
    const response = await chrome.runtime.sendMessage({
      action: 'reorderSessionEvents',
      sessionId: sessionId,
      eventIds: eventIds
    });
    
    if (response.success) {
      console.log('✅ Events reordered successfully');
      return response.success;
    } else {
      console.error('❌ Failed to reorder events:', response.error);
      throw new Error(response.error || 'Failed to reorder events');
    }
  } catch (error) {
    console.error('❌ Error reordering events:', error);
    throw error;
  }
};

// Delete an event from a session
export const deleteSessionEvent = async (sessionId, eventId) => {
  try {
    console.log('🗑️ Deleting event from session:', sessionId, 'event:', eventId);
    const response = await chrome.runtime.sendMessage({
      action: 'deleteSessionEvent',
      sessionId: sessionId,
      eventId: eventId
    });
    
    if (response.success) {
      console.log('✅ Event deleted successfully');
      return response.success;
    } else {
      console.error('❌ Failed to delete event:', response.error);
      throw new Error(response.error || 'Failed to delete event');
    }
  } catch (error) {
    console.error('❌ Error deleting event:', error);
    throw error;
  }
}; 
