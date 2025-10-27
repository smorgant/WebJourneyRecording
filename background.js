/*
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
 *  Background script for the Web Journey Recorder extension.
 */

// Custom ZIP implementation is now included in exportManager.js

// Import session management functions
import { 
  getRecordingSessions, 
  getRecordingSession,
  createRecordingSession, 
  deleteRecordingSession, 
  updateRecordingSession,
  markSessionEventsAsSaved,
  reorderSessionEvents,
  deleteSessionEvent,
} from './modules/sessions.js';

// Import export management functions
import {
  exportSessionsAsPdf,
  exportSessionsAsJson
} from './modules/exportManager.js';

// Import tab management functions
import {
  getActiveTabUrl,
  handleTabUpdate as handleTabUrlUpdate,
  handleTabActivation,
  getLastValidTabUrl
} from './modules/tabManager.js';

// Import recording session functions
import { 
  startRecordingSession, 
  stopRecordingSession, 
  pauseRecordingSession, 
  resumeRecordingSession,
  resumeSessionOnUrl,
  handleTabUpdate,
  handleTabRemoved,
  cleanupStaleSessions,
  updateSessionPing,
  getCurrentTabIdForSession,
  findFallbackTabForSession,
  getActiveRecordingSessions,
  updateLastValidTab,
  isSessionPaused,
  markSessionAsStale
} from './modules/recordingSession.js';

// Import popup management functions
import {
  createPopupForAction,
  focusOrCreatePopup,
  getPopupUrl,
  isPopupUrl
} from './modules/popupManager.js';

// Import event dispatcher functions
import {
  handleRecordingEvent,
  handleUpdateEvent,
  updateEventData
} from './modules/eventDispatcher.js';

// Import popup notification functions
import {
  notifyPopupAboutNewEvent,
  notifyPopupAboutUpdateEvent,
  notifyPopupAboutDeletedEvent,
  notifyPopupAboutStatusChange
} from './modules/popupNotifier.js';


// Import screenshot management functions
import {
  storeScreenshot,
  getScreenshot,
  updateScreenshotEventId,
  extractElementFromScreenshot,
  storeExtractedElement,
  getExtractedElement,
  getExtractedElementsForScreenshot,
  updateExtractedElementEventId
} from './modules/screenshotManager.js';

// Import recording status functions
import {
  startRecordingStatus,
  stopRecordingStatus,
  pauseRecordingStatus,
  resumeRecordingStatus,
  getRecordingStatus,
  updateRecordingStatus
} from './modules/recordingStatus.js';

// ✅ Declare popupId globally to track the current popup window
let popupId = null;

/**
 * Converts base64 data URL to blob directly (faster than fetch)
 * @param {string} dataUrl - Base64 data URL
 * @returns {Blob} Blob object
 */
function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeType = header.match(/data:([^;]+)/)?.[1] || 'image/png';
  
  // Convert base64 to binary
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  
  return new Blob([bytes], { type: mimeType });
}


// ✅ Set up periodic cleanup for stale sessions
let cleanupInterval = null;

// ✅ Screenshot throttling to prevent quota exceeded errors
let lastScreenshotTime = 0;
const SCREENSHOT_THROTTLE_MS = 1; // Minimum 1ms between screenshots (essentially disabled for testing)

// Start periodic cleanup
function startPeriodicCleanup() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
  }
  
  // Run cleanup every 5 seconds to check for stale sessions
  cleanupInterval = setInterval(() => {
    cleanupStaleSessions().catch(error => {
      console.error('❌ Error in periodic cleanup:', error);
    });
  }, 5000);
  
  console.log('🔄 Started periodic cleanup (every 5 seconds)');
}

// Stop periodic cleanup
function stopPeriodicCleanup() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    console.log('🛑 Stopped periodic cleanup');
  }
}


/**
 * Listener for the browser action (when the extension icon is clicked)
 * Handles popup window management to prevent duplicates
 */
chrome.action.onClicked.addListener(() => {
    console.log("Web Journey Recorder: Extension icon clicked");
    focusOrCreatePopup(popupId, () => createPopupForAction((id) => { popupId = id; }));
});

/**
 * Listener for when windows are removed (closed)
 * Resets popupId when the popup window is closed to allow new popups
 */
chrome.windows.onRemoved.addListener((windowId) => {
  console.log("Window removed:", windowId);
  // If the removed window was our popup, reset the popupId
  if (windowId === popupId) {
    console.log("Popup window closed, resetting popupId");
    popupId = null;
  }
});

/**
 * Listener for tab updates to track valid web URLs and handle persistent injection
 * Updates lastValidTabUrl when a tab navigates to a valid web page
 * Re-injects scripts for active recording sessions when pages reload/navigate
 */
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  console.debug(`🔄 Background: Tab update detected for tab ${tabId}:`, changeInfo);
  
  // Handle persistent injection for active recording sessions
  handleTabUpdate(tabId, changeInfo, tab);
  
  // Handle tab URL tracking for popup management
  handleTabUrlUpdate(tabId, changeInfo, tab, popupId);
});

/**
 * Listener for tab activation to track the most recent valid tab
 * Updates lastValidTabUrl when switching to a valid web page
 */
chrome.tabs.onActivated.addListener((activeInfo) => {
  handleTabActivation(activeInfo, popupId).catch(error => {
    console.error('❌ Error in tab activation handler:', error);
  });
});

/**
 * Listener for tab removal to clean up active recording sessions
 */
chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  handleTabRemoved(tabId);
});

/**
 * Unified message listener for all communication
 * Handles injection confirmation, recording events, and popup communication
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.debug("📨 Background received message:", request);
  
  try {
    // Handle injection confirmation
    if (request.action === 'injectionConfirmed') {
      const isIframe = request.isIframe || false;
      console.log(`✅ Injection confirmed on ${request.url}${isIframe ? ' (iframe)' : ' (main frame)'}`);
      sendResponse({ success: true });
      return true;
    }
    
    // Handle recording events from content scripts
    if (request.action === 'recordingEvent') {
      console.log('📝 Received recording event from content script:', request.eventData);
      console.log('📝 Sender tab ID:', sender.tab.id);
      
      // Filter out events from other scripts/extensions
      if (request.eventData.source && request.eventData.source !== 'wjr-core') {
        console.log('🚫 Ignoring event from external script:', request.eventData.source);
        sendResponse({ success: false, error: 'Event from external script ignored' });
        return true;
      }
      
      // Process recording event asynchronously
      (async () => {
        // Handle click, assert, moveto, and inputField events with screenshot capture
        if (request.eventData.action === 'click' || request.eventData.action === 'assert' || request.eventData.action === 'moveto' || request.eventData.action === 'inputField') {
          console.log(`📸 Processing ${request.eventData.action} event with screenshot capture...`);
          
          // Check if enough time has passed since last screenshot
          const now = Date.now();
          const timeSinceLastScreenshot = now - lastScreenshotTime;
            
            if (timeSinceLastScreenshot >= SCREENSHOT_THROTTLE_MS) {
              console.log('📸 Taking screenshot (throttle check passed)');
              lastScreenshotTime = now;
              
              try {
                // Validate tab URL before capturing screenshot
                const activeTab = await chrome.tabs.get(sender.tab.id);
                if (!activeTab.url || activeTab.url === '' || activeTab.url.startsWith('chrome://') || activeTab.url.startsWith('chrome-extension://')) {
                  console.warn('⚠️ Skipping screenshot capture - invalid or restricted URL:', activeTab.url);
                  request.eventData.screenshot = null;
                  throw new Error(`Cannot capture screenshot from restricted URL: ${activeTab.url}`);
                }
                
                // Capture screenshot synchronously
                const dataUrl = await chrome.tabs.captureVisibleTab(null, {
                  format: 'png',
                  quality: 80
                });
                
                console.log('📸 Screenshot captured successfully');
                
                // Store the screenshot and get the screenshot ID
                console.log('📸 Storing screenshot, dataUrl length:', dataUrl.length);
                const screenshotId = await storeScreenshot(
                  dataUrl, 
                  request.eventData.url, 
                  sender.tab.id, 
                  null // eventId will be set after event is created
                );
                console.log('📸 Screenshot stored with ID:', screenshotId);
                
                // Add screenshot ID to event data
                request.eventData.screenshot = screenshotId;
                console.log('📸 Screenshot stored with ID:', screenshotId);
              
              // Extract element if bounding box data is available
              let extractedElementId = null;
              if (request.eventData.boundingBox) {
                try {
                  console.log('✂️ Extracting element from screenshot with bounding box:', request.eventData.boundingBox);
                  
                  // Get device pixel ratio and zoom from bounding box data (captured from content script)
                  const devicePixelRatio = request.eventData.boundingBox.devicePixelRatio || 1;
                  const zoomFactor = request.eventData.boundingBox.zoomFactor || 1;
                  console.log('✂️ Using DPR/zoom from content script:', devicePixelRatio, zoomFactor);
                  
                  // Convert data URL to blob for efficient processing (direct conversion)
                  const screenshotBlob = dataUrlToBlob(dataUrl);
                  
                  // Extract the element from the screenshot using OffscreenCanvas
                  const extractedData = await extractElementFromScreenshot(
                    screenshotBlob, 
                    request.eventData.boundingBox,
                    devicePixelRatio,
                    zoomFactor
                  );
                  
                  // Store the extracted element
                  extractedElementId = await storeExtractedElement(
                    screenshotId,
                    extractedData,
                    request.eventData.boundingBox,
                    request.eventData.boundingBox.elementType,
                    request.eventData.boundingBox.elementInfo,
                    null // eventId will be set after event is created
                  );
                  
                  console.log('✂️ Element extracted and stored with ID:', extractedElementId);
                } catch (error) {
                  console.error('❌ Error extracting element from screenshot:', error);
                  // Continue without element extraction if it fails
                }
              }
              
              // Add extracted element ID to event data
              request.eventData.extractedElement = extractedElementId;
              
            } catch (error) {
              console.error('❌ Error capturing screenshot for click event:', error);
              // Continue without screenshot if capture fails
              request.eventData.screenshot = null;
              
              // Log specific error details for debugging
              if (error.message.includes('Cannot access contents')) {
                console.warn('⚠️ Screenshot blocked due to URL restrictions - this is expected for certain pages');
              } else if (error.message.includes('restricted URL')) {
                console.warn('⚠️ Screenshot skipped for restricted URL - this is expected');
              } else {
                console.error('❌ Unexpected screenshot error:', error.message);
              }
            }
          } else {
            console.log('📸 Screenshot throttled (too soon since last capture)');
            request.eventData.screenshot = null;
          }
        }
        
        // Process the recording event normally
        try {
          const result = await handleRecordingEvent(request.eventData, sender.tab.id);
          console.log('📝 handleRecordingEvent result:', result);
          
          // Check for AppLauncher duplicates first (before checking for new events)
          if (result && result.duplicate && result.existingEventId) {
            console.log('🔄 AppLauncher duplicate detected, returning existing event ID:', result.existingEventId);
            sendResponse({ success: true, eventId: result.existingEventId, acknowledged: true });
          } else if (result && result.duplicate) {
            console.log('🔄 Duplicate event skipped, not notifying popup');
            sendResponse({ success: true, acknowledged: true });
          } else if (result && result.sessionId && result.eventData) {
            // Update screenshot with event ID if it exists
            if (request.eventData.screenshot && result.eventData.id) {
              try {
                await updateScreenshotEventId(request.eventData.screenshot, result.eventData.id);
                console.log('📸 Linked screenshot with event:', result.eventData.id);
              } catch (error) {
                console.warn('⚠️ Failed to link screenshot with event:', error);
              }
            }
            
            // Update extracted element with event ID if it exists
            console.log('🔍 Background - Checking extracted element linking:', {
              hasExtractedElement: !!request.eventData.extractedElement,
              extractedElementId: request.eventData.extractedElement,
              hasEventId: !!result.eventData.id,
              eventId: result.eventData.id,
              resultEventData: result.eventData
            });
            
            if (request.eventData.extractedElement && result.eventData.id) {
              try {
                await updateExtractedElementEventId(request.eventData.extractedElement, result.eventData.id);
                console.log('✂️ Linked extracted element with event:', result.eventData.id);
                
                // Add extracted element data to event data array
                if (request.eventData.extractedElement) {
                  console.log('🔍 Background - Adding element data to event data array:', {
                    type: 'element',
                    value: request.eventData.extractedElement,
                    order: result.eventData.data.length
                  });
                  result.eventData.data.push({
                    type: 'element',
                    value: request.eventData.extractedElement,
                    order: result.eventData.data.length
                  });
                  console.log('🔍 Background - Event data array after adding element:', result.eventData.data);
                  
                  // IMPORTANT: Save the updated event data back to the database
                  try {
                    await updateEventData(result.sessionId, result.eventData.id, result.eventData.data);
                    console.log('✅ Updated event data saved to database with extracted element');
                  } catch (error) {
                    console.error('❌ Failed to save updated event data:', error);
                  }
                }
              } catch (error) {
                console.warn('⚠️ Failed to link extracted element with event:', error);
              }
            } else {
              console.warn('⚠️ Cannot link extracted element - missing data:', {
                hasExtractedElement: !!request.eventData.extractedElement,
                hasEventId: !!result.eventData.id
              });
            }
            
            // Notify popup about the new event
            notifyPopupAboutNewEvent(result.sessionId, result.eventData);
            sendResponse({ success: true, eventId: result.eventData.id, acknowledged: true });
          } else {
            console.log('⚠️ No result or missing data for popup notification');
            console.log('⚠️ Result:', result);
            sendResponse({ success: true, acknowledged: true });
          }
        } catch (error) {
          console.error('❌ Error handling recording event:', error);
          sendResponse({ success: false, error: error.message });
        }
      })();
      return true; // Keep message channel open for async response
    }
    
    // Handle update events from content scripts (for AppLauncher concatenation)
    if (request.action === 'updateEvent') {
      console.log('🔄 Received update event from content script:', request.updateData);
      console.log('🔄 Sender tab ID:', sender.tab.id);
      
      handleUpdateEvent(request.updateData, sender.tab.id).then((result) => {
        console.log('🔄 handleUpdateEvent result:', result);
        sendResponse({ success: true });
        
        // Notify popup about the updated event
        if (result && result.sessionId && result.eventData) {
          console.log('🔄 Event updated successfully:', result.eventData);
          console.log('📡 About to notify popup about updated event:', result.sessionId);
          notifyPopupAboutUpdateEvent(result.sessionId, result.eventData);
        } else {
          console.log('⚠️ No result or missing data for update');
          console.log('⚠️ Result:', result);
        }
      }).catch(error => {
        console.error('❌ Error handling update event:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // Keep message channel open for async response
    }
    
    // Handle popup communication
    switch (request.action) {
      case 'getRecordingSessions':
        console.log('🔍 Handling getRecordingSessions request');
        getRecordingSessions().then(sessions => {
          console.log('✅ getRecordingSessions successful, returning', sessions.length, 'sessions');
          sendResponse({ success: true, sessions });
        }).catch(error => {
          console.error('❌ getRecordingSessions failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true; // Keep message channel open for async response
        
      case 'createRecordingSession':
        console.log('📝 Handling createRecordingSession request with title:', request.title);
        createRecordingSession(request.title, request.url).then(session => {
          console.log('✅ createRecordingSession successful:', session);
          sendResponse({ success: true, session });
        }).catch(error => {
          console.error('❌ createRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'deleteRecordingSession':
        console.log('🗑️ Handling deleteRecordingSession request for session:', request.sessionId);
        deleteRecordingSession(request.sessionId).then(() => {
          console.log('✅ deleteRecordingSession successful');
          sendResponse({ success: true });
        }).catch(error => {
          console.error('❌ deleteRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'updateRecordingSession':
        console.log('📝 Handling updateRecordingSession request for session:', request.sessionId);
        updateRecordingSession(request.sessionId, request.data).then(() => {
          console.log('✅ updateRecordingSession successful');
          sendResponse({ success: true });
        }).catch(error => {
          console.error('❌ updateRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'getActiveTabUrl':
        console.log('🌐 Handling getActiveTabUrl request');
        getActiveTabUrl(popupId).then(url => {
          console.log('✅ getActiveTabUrl successful, URL:', url);
          sendResponse({ success: true, url });
        }).catch(error => {
          console.error('❌ getActiveTabUrl failed:', error);
          // Even if there's an error, send a response to prevent "No response received"
          sendResponse({ success: false, error: error.message, url: null });
        });
        return true;
        
      case 'startRecordingSession':
        console.log('🎬 Handling startRecordingSession request');
        startRecordingSession(popupId, getLastValidTabUrl).then(result => {
          console.log('✅ startRecordingSession successful:', result);
          
          // Start recording status tracking
          startRecordingStatus(result.sessionId, result.tabId).then(() => {
            console.log('✅ Recording status started for session:', result.sessionId);
          }).catch(error => {
            console.error('❌ Failed to start recording status:', error);
          });
          
          // Notify popup about the launch event if it was created
          if (result.launchEvent) {
            console.log('📡 Notifying popup about launch event:', result.launchEvent);
            notifyPopupAboutNewEvent(result.sessionId, result.launchEvent);
          }
          
          sendResponse({ success: true, ...result });
        }).catch(error => {
          console.error('❌ startRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'stopRecordingSession':
      case 'stopRecording':
        console.log('🛑 Handling stop recording request');
        const tabId = request.tabId || sender.tab.id;
        
        // Stop the actual recording session
        stopRecordingSession(tabId).then(() => {
          console.log('✅ stopRecordingSession successful');
          
          // Also update recording status tracking
          stopRecordingStatus().then((stats) => {
            console.log('✅ Recording status stopped with stats:', stats);
            
            // Notify popup about status change
            getRecordingStatus().then(status => {
              notifyPopupAboutStatusChange(status);
            }).catch(error => {
              console.warn('⚠️ Could not get recording status for popup notification:', error);
            });
            
            // Note: stopRecordingSession already sends stopRecording message to the specific tab
            // No need to send to all tabs here
            
            sendResponse({ success: true, stats });
          }).catch(error => {
            console.error('❌ Failed to stop recording status:', error);
            sendResponse({ success: false, error: error.message });
          });
        }).catch(error => {
          console.error('❌ stopRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
          
      case 'pauseRecordingSession':
      case 'pauseRecording':
        console.log('⏸️ Handling pause recording request');
        const { sessionId: pauseSessionId } = request;
        
        // Pause the actual recording session
        pauseRecordingSession(pauseSessionId).then(() => {
          console.log('✅ pauseRecordingSession successful');
          
          // Also update recording status tracking
          pauseRecordingStatus().then(async () => {
            console.log('✅ Recording status paused');
            
            // Notify popup about status change
            getRecordingStatus().then(status => {
              notifyPopupAboutStatusChange(status);
            }).catch(error => {
              console.warn('⚠️ Could not get recording status for popup notification:', error);
            });
            
            // Send pause message only to the recording tab
            const activeSessions = await getActiveRecordingSessions();
            const currentSession = activeSessions.get(pauseSessionId);
            if (currentSession && currentSession.tabId) {
              chrome.tabs.sendMessage(currentSession.tabId, {
                action: 'pauseRecording'
              }).catch(error => {
                console.debug(`Could not send pause message to tab ${currentSession.tabId}: ${error.message}`);
              });
            }
            
            sendResponse({ success: true });
          }).catch(error => {
            console.error('❌ Failed to pause recording status:', error);
            sendResponse({ success: false, error: error.message });
          });
        }).catch(error => {
          console.error('❌ pauseRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
          
      case 'resumeRecordingSession':
      case 'resumeRecording':
        console.log('▶️ Handling resume recording request');
        const { sessionId: resumeSessionId } = request;
        
        // Resume the actual recording session
        resumeRecordingSession(resumeSessionId).then(() => {
          console.log('✅ resumeRecordingSession successful');
          
          // Also update recording status tracking
          resumeRecordingStatus().then(async () => {
            console.log('✅ Recording status resumed');
            
            // Notify popup about status change
            getRecordingStatus().then(status => {
              notifyPopupAboutStatusChange(status);
            }).catch(error => {
              console.warn('⚠️ Could not get recording status for popup notification:', error);
            });
            
            // Send resume message only to the recording tab
            const activeSessions = await getActiveRecordingSessions();
            const currentSession = activeSessions.get(resumeSessionId);
            if (currentSession && currentSession.tabId) {
              chrome.tabs.sendMessage(currentSession.tabId, {
                action: 'resumeRecording'
              }).catch(error => {
                console.debug(`Could not send resume message to tab ${currentSession.tabId}: ${error.message}`);
              });
              
              // Also send the updated recording state to the control bar
              chrome.tabs.sendMessage(currentSession.tabId, {
                action: 'updateRecordingState',
                state: {
                  isRecording: true,
                  isPaused: false,
                  sessionId: resumeSessionId
                }
              }).catch(error => {
                console.debug(`Could not send state update message to tab ${currentSession.tabId}: ${error.message}`);
              });
            }
            
            sendResponse({ success: true });
          }).catch(error => {
            console.error('❌ Failed to resume recording status:', error);
            sendResponse({ success: false, error: error.message });
          });
        }).catch(error => {
          console.error('❌ resumeRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'startRecording':
        console.log('🎬 Handling startRecording request from control bar');
        const { sessionId: startSessionId } = request;
        
        // Start recording status tracking
        startRecordingStatus(startSessionId, sender.tab.id).then(() => {
          console.log('✅ Recording status started');
          
          // Notify popup about status change
          getRecordingStatus().then(status => {
            notifyPopupAboutStatusChange(status);
          }).catch(error => {
            console.warn('⚠️ Could not get recording status for popup notification:', error);
          });
          
          sendResponse({ success: true });
        }).catch(error => {
          console.error('❌ Failed to start recording status:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'getRecordingStatus':
        console.log('📊 Handling getRecordingStatus request');
        getRecordingStatus().then(status => {
          console.log('✅ Recording status retrieved:', status);
          sendResponse({ success: true, status });
        }).catch(error => {
          console.error('❌ Failed to get recording status:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'getSessionEvents':
        console.log('📊 Handling getSessionEvents request for session:', request.sessionId);
        getRecordingSession(request.sessionId).then(session => {
          if (session && session.data && session.data.events) {
            console.log('✅ getSessionEvents successful, returning', session.data.events.length, 'events');
            sendResponse({ success: true, events: session.data.events });
          } else {
            console.log('✅ getSessionEvents successful, no events found');
            sendResponse({ success: true, events: [] });
          }
        }).catch(error => {
          console.error('❌ getSessionEvents failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'getRecordingSession':
        console.log('📋 Handling getRecordingSession request for session:', request.sessionId);
        getRecordingSession(request.sessionId).then(session => {
          if (session) {
            console.log('✅ getRecordingSession successful');
            sendResponse({ success: true, session: session });
          } else {
            console.log('❌ Recording session not found:', request.sessionId);
            sendResponse({ success: false, error: 'Session not found' });
          }
        }).catch(error => {
          console.error('❌ getRecordingSession failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'getScreenshot':
        console.log('📸 Handling getScreenshot request for ID:', request.screenshotId);
        getScreenshot(request.screenshotId).then(screenshot => {
          if (screenshot) {
            console.log('✅ getScreenshot successful');
            sendResponse({ success: true, screenshot });
          } else {
            console.log('❌ Screenshot not found:', request.screenshotId);
            sendResponse({ success: false, error: 'Screenshot not found' });
          }
        }).catch(error => {
          console.error('❌ getScreenshot failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'getExtractedElement':
        console.log('✂️ Handling getExtractedElement request for ID:', request.extractedElementId);
        getExtractedElement(request.extractedElementId).then(extractedElement => {
          if (extractedElement) {
            console.log('✅ getExtractedElement successful');
            sendResponse({ success: true, extractedElement });
          } else {
            console.log('❌ Extracted element not found:', request.extractedElementId);
            sendResponse({ success: false, error: 'Extracted element not found' });
          }
        }).catch(error => {
          console.error('❌ getExtractedElement failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'getExtractedElementsForScreenshot':
        console.log('✂️ Handling getExtractedElementsForScreenshot request for screenshot:', request.screenshotId);
        getExtractedElementsForScreenshot(request.screenshotId).then(extractedElements => {
          console.log('✅ getExtractedElementsForScreenshot successful, returning', extractedElements.length, 'elements');
          sendResponse({ success: true, extractedElements });
        }).catch(error => {
          console.error('❌ getExtractedElementsForScreenshot failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'reorderSessionEvents':
        console.log('🔄 Handling reorderSessionEvents request for session:', request.sessionId);
        reorderSessionEvents(request.sessionId, request.eventIds).then(() => {
          console.log('✅ reorderSessionEvents successful');
          sendResponse({ success: true });
        }).catch(error => {
          console.error('❌ reorderSessionEvents failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'deleteSessionEvent':
        console.log('🗑️ Handling deleteSessionEvent request for session:', request.sessionId, 'event:', request.eventId);
        deleteSessionEvent(request.sessionId, request.eventId).then(() => {
          console.log('✅ deleteSessionEvent successful');
          sendResponse({ success: true });
        }).catch(error => {
          console.error('❌ deleteSessionEvent failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'resumeSessionOnUrl':
        console.log('🔄 Handling resumeSessionOnUrl request for session:', request.sessionId);
        resumeSessionOnUrl(request.sessionId, request.url).then(async result => {
          console.log('✅ resumeSessionOnUrl successful:', result);
          
          try {
            const currentStatus = await getRecordingStatus();
            await updateRecordingStatus({
              isRecording: true,
              isPaused: false,
              sessionId: result.sessionId,
              tabId: result.tabId,
              pauseTime: null,
              totalPauseDuration: currentStatus.totalPauseDuration || 0
            });
            
            const status = await getRecordingStatus();
            await notifyPopupAboutStatusChange(status);
            
            const tabs = await chrome.tabs.query({});
            for (const tab of tabs) {
              if (tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
                try {
                  await chrome.tabs.sendMessage(tab.id, {
                    action: 'resumeRecording'
                  });
                } catch (messageError) {
                  console.debug(`Could not send resume message to tab ${tab.id}:`, messageError.message);
                }
                
                try {
                  await chrome.tabs.sendMessage(tab.id, {
                    action: 'updateRecordingState',
                    state: {
                      isRecording: true,
                      isPaused: false,
                      sessionId: result.sessionId
                    }
                  });
                } catch (stateError) {
                  console.debug(`Could not send state update message to tab ${tab.id}:`, stateError.message);
                }
              }
            }
          } catch (statusError) {
            console.error('❌ Failed to update recording status after resumeSessionOnUrl:', statusError);
          }
          
          sendResponse({ success: true, ...result });
        }).catch(error => {
          console.error('❌ resumeSessionOnUrl failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'markSessionEventsAsSaved':
        console.log('💾 Handling markSessionEventsAsSaved request for session:', request.sessionId);
        markSessionEventsAsSaved(request.sessionId).then(result => {
          console.log('✅ markSessionEventsAsSaved successful:', result);
          sendResponse({ success: true, ...result });
        }).catch(error => {
          console.error('❌ markSessionEventsAsSaved failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;
        
      case 'keepAlive':
        console.debug('💓 Handling keepAlive request for session:', request.sessionId);
        // Get the current tab ID for this session and update the ping
        const { sessionId } = request;
        getCurrentTabIdForSession(sessionId).then(currentTabId => {
          if (currentTabId) {
            return updateSessionPing(currentTabId);
          } else {
            // Try to find a fallback tab
            console.warn('⚠️ No active tab found for keepAlive, looking for fallback...');
            return findFallbackTabForSession(sessionId).then(fallbackTabId => {
              if (fallbackTabId) {
                console.log('🔄 Using fallback tab for keepAlive:', fallbackTabId);
                return updateSessionPing(fallbackTabId);
              } else {
                throw new Error('No active tab found for session');
              }
            });
          }
        }).then(() => {
          console.debug('✅ keepAlive successful - session renewed');
          sendResponse({ success: true });
        }).catch(async error => {
          console.error('❌ keepAlive failed:', error);
          
          if (error && error.message === 'No active tab found for session') {
            const staleInfo = await markSessionAsStale(sessionId, 'no_active_tab');
            const resumeHint = staleInfo?.resumeHint || null;
            
            const statusUpdate = {
              isRecording: true,
              isPaused: true,
              sessionId,
              isStale: true,
              staleReason: 'no_active_tab',
              resumeHint
            };
            
            await notifyPopupAboutStatusChange(statusUpdate);
            
            try {
              await chrome.runtime.sendMessage({
                action: 'sessionStale',
                sessionId,
                reason: 'no_active_tab',
                resumeHint
              });
            } catch (messageError) {
              console.debug('ℹ️ No listeners for sessionStale message:', messageError?.message);
            }
            
            sendResponse({
              success: false,
              error: error.message,
              code: 'NO_ACTIVE_TAB',
              stale: true,
              sessionId,
              resumeHint
            });
          } else {
            sendResponse({ success: false, error: error?.message || 'keepAlive failed' });
          }
        });
        return true;
        
      case 'isSessionPaused':
        console.debug('⏸️ Handling isSessionPaused request for session:', request.sessionId);
        isSessionPaused(request.sessionId).then(paused => {
          console.debug('✅ isSessionPaused successful, paused:', paused);
          sendResponse({ success: true, paused });
        }).catch(error => {
          console.error('❌ isSessionPaused failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'exportSessionsAsPdf':
        console.log('📄 Handling exportSessionsAsPdf request for', request.sessions.length, 'sessions');
        exportSessionsAsPdf(request.sessions).then(result => {
          console.log('📄 exportSessionsAsPdf result:', result);
          sendResponse(result);
        }).catch(error => {
          console.error('❌ exportSessionsAsPdf failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'exportSessionsAsJson':
        console.log('📦 Handling exportSessionsAsJson request for', request.sessions.length, 'sessions');
        exportSessionsAsJson(request.sessions).then(result => {
          console.log('📦 exportSessionsAsJson result:', result);
          sendResponse(result);
        }).catch(error => {
          console.error('❌ exportSessionsAsJson failed:', error);
          sendResponse({ success: false, error: error.message });
        });
        return true;

      case 'toggleRecordingIndicator':
        console.log('🔄 Handling toggleRecordingIndicator request:', request.show);
        // Send message to all content scripts to toggle indicator
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            if (tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
              chrome.tabs.sendMessage(tab.id, {
                action: 'toggleIndicator',
                show: request.show
              }).catch(error => {
                // Ignore errors for tabs that don't have our content script
                console.debug('Could not send toggle message to tab:', tab.id, error.message);
              });
            }
          });
        });
        sendResponse({ success: true });
        return true;
        
      default:
        console.warn('⚠️ Unknown action received:', request.action);
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('❌ Unexpected error in message listener:', error);
    sendResponse({ success: false, error: 'Unexpected error: ' + error.message });
  }
});

// Session management functions are imported from './modules/sessions.js'
// Start periodic cleanup when background script loads
startPeriodicCleanup();
