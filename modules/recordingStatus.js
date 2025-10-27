/*
 * Copyright 2025 Open Source Project
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 * 
 *  Recording status management module for the Web Journey Recorder extension.
 */

// Storage key for recording status in Chrome local storage
const RECORDING_STATUS_KEY = 'webjourney_recording_status';

/**
 * Gets the current recording status
 * @returns {Promise<Object>} Current recording status
 */
export async function getRecordingStatus() {
  try {
    console.log('🔍 Getting recording status...');
    const result = await chrome.storage.local.get(RECORDING_STATUS_KEY);
    const status = result[RECORDING_STATUS_KEY] || {
      isRecording: false,
      isPaused: false,
      sessionId: null,
      tabId: null,
      startTime: null,
      pauseTime: null,
      totalPauseDuration: 0
    };
    
    console.log('✅ Current recording status:', status);
    return status;
  } catch (error) {
    console.error('❌ Error getting recording status:', error);
    throw error;
  }
}

/**
 * Updates the recording status
 * @param {Object} statusUpdate - Status update object
 * @returns {Promise<void>}
 */
export async function updateRecordingStatus(statusUpdate) {
  try {
    console.log('📝 Updating recording status:', statusUpdate);
    const currentStatus = await getRecordingStatus();
    
    const updatedStatus = {
      ...currentStatus,
      ...statusUpdate,
      lastUpdated: Date.now()
    };
    
    await chrome.storage.local.set({ [RECORDING_STATUS_KEY]: updatedStatus });
    console.log('✅ Recording status updated:', updatedStatus);
    
    // Notify all tabs about status change
    await notifyTabsAboutStatusChange(updatedStatus);
    
  } catch (error) {
    console.error('❌ Error updating recording status:', error);
    throw error;
  }
}

/**
 * Starts recording status tracking
 * @param {string} sessionId - The session ID
 * @param {number} tabId - The tab ID
 * @returns {Promise<void>}
 */
export async function startRecordingStatus(sessionId, tabId) {
  try {
    console.log(`🎬 Starting recording status for session ${sessionId} on tab ${tabId}`);
    
    await updateRecordingStatus({
      isRecording: true,
      isPaused: false,
      sessionId: sessionId,
      tabId: tabId,
      startTime: Date.now(),
      pauseTime: null,
      totalPauseDuration: 0
    });
    
    console.log('✅ Recording status started');
  } catch (error) {
    console.error('❌ Error starting recording status:', error);
    throw error;
  }
}

/**
 * Pauses recording status tracking
 * @returns {Promise<void>}
 */
export async function pauseRecordingStatus() {
  try {
    console.log('⏸️ Pausing recording status');
    const currentStatus = await getRecordingStatus();
    
    if (currentStatus.isRecording && !currentStatus.isPaused) {
      await updateRecordingStatus({
        isPaused: true,
        pauseTime: Date.now()
      });
      
      console.log('✅ Recording status paused');
    } else {
      console.log('⚠️ Cannot pause - not currently recording or already paused');
    }
  } catch (error) {
    console.error('❌ Error pausing recording status:', error);
    throw error;
  }
}

/**
 * Resumes recording status tracking
 * @returns {Promise<void>}
 */
export async function resumeRecordingStatus() {
  try {
    console.log('▶️ Resuming recording status');
    const currentStatus = await getRecordingStatus();
    
    // Always update to recording state when resuming, regardless of current state
    await updateRecordingStatus({
      isRecording: true,
      isPaused: false,
      pauseTime: null,
      totalPauseDuration: currentStatus.totalPauseDuration || 0
    });
    
    console.log('✅ Recording status resumed');
  } catch (error) {
    console.error('❌ Error resuming recording status:', error);
    throw error;
  }
}

/**
 * Stops recording status tracking
 * @returns {Promise<Object>} Final recording statistics
 */
export async function stopRecordingStatus() {
  try {
    console.log('🛑 Stopping recording status');
    const currentStatus = await getRecordingStatus();
    
    if (currentStatus.isRecording) {
      const endTime = Date.now();
      const totalDuration = endTime - (currentStatus.startTime || endTime);
      const activeDuration = totalDuration - (currentStatus.totalPauseDuration || 0);
      
      const finalStats = {
        sessionId: currentStatus.sessionId,
        tabId: currentStatus.tabId,
        startTime: currentStatus.startTime,
        endTime: endTime,
        totalDuration: totalDuration,
        activeDuration: activeDuration,
        totalPauseDuration: currentStatus.totalPauseDuration || 0,
        pauseCount: currentStatus.pauseTime ? 1 : 0 // Simple pause count
      };
      
      await updateRecordingStatus({
        isRecording: false,
        isPaused: false,
        sessionId: null,
        tabId: null,
        startTime: null,
        pauseTime: null,
        totalPauseDuration: 0,
        finalStats: finalStats
      });
      
      console.log('✅ Recording status stopped with stats:', finalStats);
      return finalStats;
    } else {
      console.log('⚠️ Cannot stop - not currently recording');
      return null;
    }
  } catch (error) {
    console.error('❌ Error stopping recording status:', error);
    throw error;
  }
}

/**
 * Notifies all tabs about recording status change
 * @param {Object} status - The current recording status
 * @returns {Promise<void>}
 */
async function notifyTabsAboutStatusChange(status) {
  try {
    console.log('📡 Notifying tabs about status change:', status);
    
    // Get all tabs
    const tabs = await chrome.tabs.query({});
    
    // Send status update to all tabs
    for (const tab of tabs) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'updateRecordingState',
          state: {
            isRecording: status.isRecording,
            isPaused: status.isPaused,
            sessionId: status.sessionId,
            tabId: status.tabId
          }
        });
      } catch (error) {
        // Ignore errors for tabs that don't have content scripts
        console.debug(`⚠️ Could not notify tab ${tab.id}:`, error.message);
      }
    }
    
    console.log('✅ Status change notifications sent');
  } catch (error) {
    console.error('❌ Error notifying tabs about status change:', error);
  }
}

/**
 * Gets recording statistics for a session
 * @param {string} sessionId - The session ID
 * @returns {Promise<Object|null>} Recording statistics or null if not found
 */
export async function getRecordingStats(sessionId) {
  try {
    const status = await getRecordingStatus();
    
    if (status.sessionId === sessionId && status.finalStats) {
      return status.finalStats;
    }
    
    return null;
  } catch (error) {
    console.error('❌ Error getting recording stats:', error);
    throw error;
  }
}

/**
 * Checks if recording is currently active
 * @returns {Promise<boolean>} True if recording is active
 */
export async function isRecordingActive() {
  try {
    const status = await getRecordingStatus();
    return status.isRecording && !status.isPaused;
  } catch (error) {
    console.error('❌ Error checking if recording is active:', error);
    return false;
  }
}

/**
 * Checks if recording is currently paused
 * @returns {Promise<boolean>} True if recording is paused
 */
export async function isRecordingPaused() {
  try {
    const status = await getRecordingStatus();
    return status.isRecording && status.isPaused;
  } catch (error) {
    console.error('❌ Error checking if recording is paused:', error);
    return false;
  }
}


