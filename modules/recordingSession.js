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
 *  Recording session module for the Web Journey Recorder extension.
 */

import { createRecordingSession, updateRecordingSession, getRecordingSession } from './sessions.js';
import { handleRecordingEvent } from './eventDispatcher.js';
import { ensureOriginPermission } from './permissions.js';

const RECORDER_CONTROL_PATH = 'scripts/recorder-control.js';
const RECORDER_CORE_PATH = 'scripts/recorder-core.js';
const RECORDER_STYLE_PATH = 'scripts/recorder.css';

// Storage key for active sessions
const ACTIVE_SESSIONS_KEY = 'webjourney_active_sessions';

/**
 * Gets all active recording sessions from storage
 * @returns {Promise<Map>} Map of active recording sessions
 */
async function getActiveSessionsFromStorage() {
  try {
    console.debug('🔍 Getting active sessions from storage...');
    const result = await chrome.storage.local.get(ACTIVE_SESSIONS_KEY);
    console.debug('🔍 Raw storage result:', result);
    
    const sessionsData = result[ACTIVE_SESSIONS_KEY] || {};
    console.debug('🔍 Sessions data:', sessionsData);
    
    const sessionsMap = new Map(Object.entries(sessionsData));
    console.debug('🔍 Sessions map:', sessionsMap);
    console.debug('🔍 Sessions map size:', sessionsMap.size);
    
    return sessionsMap;
  } catch (error) {
    console.error('❌ Error getting active sessions from storage:', error);
    return new Map();
  }
}

/**
 * Saves active recording sessions to storage
 * @param {Map} sessions - Map of active sessions
 * @returns {Promise<void>}
 */
async function saveActiveSessionsToStorage(sessions) {
  try {
    console.debug('💾 Saving active sessions to storage...');
    console.debug('💾 Sessions to save:', sessions);
    
    const sessionsData = Object.fromEntries(sessions);
    console.debug('💾 Sessions data to save:', sessionsData);
    
    await chrome.storage.local.set({ [ACTIVE_SESSIONS_KEY]: sessionsData });
    console.debug('💾 Active sessions saved successfully');
  } catch (error) {
    console.error('❌ Error saving active sessions to storage:', error);
  }
}

/**
 * Adds or updates an active session
 * @param {number} tabId - The tab ID
 * @param {Object} sessionData - Session data
 * @returns {Promise<void>}
 */
async function addActiveSession(tabId, sessionData) {
  console.debug('➕ Adding active session for tab:', tabId);
  console.debug('➕ Session data:', sessionData);
  
  const sessions = await getActiveSessionsFromStorage();
  console.debug('➕ Current sessions before adding:', sessions);
  
  for (const [existingTabId, existingSession] of sessions.entries()) {
    if (existingSession.sessionId === sessionData.sessionId) {
      console.debug(`🔁 Removing existing active entry for session ${existingSession.sessionId} on tab ${existingTabId}`);
      sessions.delete(existingTabId);
    }
  }
  
  sessions.set(tabId.toString(), {
    ...sessionData,
    currentTabId: tabId, // Track the current tab where recording is active
    lastValidTabId: tabId, // Track the last valid tab as fallback
    lastValidTabUrl: null, // Track the last valid tab URL
    paused: false, // Track if the session is paused
    lastPing: Date.now(),
    created: Date.now()
  });
  
  console.debug('➕ Sessions after adding:', sessions);
  await saveActiveSessionsToStorage(sessions);
  console.debug('➕ Active session added successfully');
}

/**
 * Updates the last valid tab information for a session
 * @param {number} tabId - The tab ID
 * @param {string} url - The tab URL
 * @returns {Promise<void>}
 */
export async function updateLastValidTab(tabId, url) {
  try {
    console.debug('🔄 Updating last valid tab for session:', tabId, url);
    
    const sessions = await getActiveSessionsFromStorage();
    const session = sessions.get(tabId.toString());
    
    if (session) {
      session.lastValidTabId = tabId;
      session.lastValidTabUrl = url;
      session.lastPing = Date.now();
      
      sessions.set(tabId.toString(), session);
      await saveActiveSessionsToStorage(sessions);
      
      console.debug('✅ Last valid tab updated:', { tabId, url });
    }
  } catch (error) {
    console.error('❌ Error updating last valid tab:', error);
  }
}

/**
 * Updates the current tab ID for a session (used when migrating between tabs)
 * @param {number} oldTabId - The old tab ID
 * @param {number} newTabId - The new tab ID
 * @returns {Promise<void>}
 */
async function updateSessionTabId(oldTabId, newTabId) {
  const sessions = await getActiveSessionsFromStorage();
  const session = sessions.get(oldTabId.toString());
  
  if (session) {
    // Remove the old session entry
    sessions.delete(oldTabId.toString());
    
    // Add the session with the new tab ID
    sessions.set(newTabId.toString(), {
      ...session,
      currentTabId: newTabId,
      lastValidTabId: newTabId, // Update last valid tab as well
      paused: session.paused || false, // Preserve the paused state
      lastPing: Date.now()
    });
    
    await saveActiveSessionsToStorage(sessions);
    console.log(`🔄 Updated session tab ID from ${oldTabId} to ${newTabId}`);
  }
}

/**
 * Gets the current active tab ID for a session
 * @param {number} sessionId - The session ID
 * @returns {Promise<number|null>} The current tab ID or null if not found
 */
export async function getCurrentTabIdForSession(sessionId) {
  const sessions = await getActiveSessionsFromStorage();
  
  for (const [tabId, session] of sessions.entries()) {
    if (session.sessionId === sessionId) {
      const currentTabId = typeof session.currentTabId === 'number' ? session.currentTabId : null;
      if (currentTabId !== null && !Number.isNaN(currentTabId)) {
        return currentTabId;
      }
      if (session.stale) {
        return null;
      }
      const storedTabId = parseInt(tabId, 10);
      return Number.isNaN(storedTabId) ? null : storedTabId;
    }
  }
  
  return null;
}

/**
 * Finds a fallback tab for a session when the current tab is lost
 * @param {number} sessionId - The session ID
 * @returns {Promise<number|null>} The fallback tab ID or null if not found
 */
export async function findFallbackTabForSession(sessionId) {
  try {
    console.debug('🔍 Finding fallback tab for session:', sessionId);
    
    const sessions = await getActiveSessionsFromStorage();
    const session = Array.from(sessions.values()).find(s => s.sessionId === sessionId);
    
    if (!session) {
      console.debug('❌ Session not found:', sessionId);
      return null;
    }
    
    // First, try to find a tab with the last valid URL
    if (session.lastValidTabUrl) {
      console.debug('🔍 Looking for tab with last valid URL:', session.lastValidTabUrl);
      const allTabs = await chrome.tabs.query({});
      const tabWithUrl = allTabs.find(tab => tab.url === session.lastValidTabUrl);
      
      if (tabWithUrl) {
        console.debug('✅ Found tab with last valid URL:', tabWithUrl.id);
        return tabWithUrl.id;
      }
    }
    
    // Second, try to find any valid web tab
    console.debug('🔍 Looking for any valid web tab...');
    const allTabs = await chrome.tabs.query({});
    const validWebTab = allTabs.find(tab => 
      tab.url && 
      (tab.url.startsWith('http://') || tab.url.startsWith('https://')) &&
      !tab.url.startsWith('chrome://') &&
      !tab.url.startsWith('chrome-extension://')
    );
    
    if (validWebTab) {
      console.debug('✅ Found valid web tab:', validWebTab.id);
      return validWebTab.id;
    }
    
    console.debug('❌ No fallback tab found for session:', sessionId);
    return null;
    
  } catch (error) {
    console.error('❌ Error finding fallback tab:', error);
    return null;
  }
}

/**
 * Checks if a session is paused
 * @param {number} sessionId - The session ID
 * @returns {Promise<boolean>} True if the session is paused, false otherwise
 */
export async function isSessionPaused(sessionId) {
  const sessions = await getActiveSessionsFromStorage();
  
  for (const [tabId, session] of sessions.entries()) {
    if (session.sessionId === sessionId) {
      return session.paused || false;
    }
  }
  
  return false;
}

/**
 * Marks a session as stale and pauses it for later recovery
 * @param {string} sessionId - The session ID
 * @param {string} reason - Reason code for the stale state
 * @returns {Promise<Object|null>} Resume hint info or null if not found
 */
export async function markSessionAsStale(sessionId, reason = 'no_active_tab') {
  const sessions = await getActiveSessionsFromStorage();
  let targetEntryKey = null;
  let sessionData = null;
  
  for (const [tabId, session] of sessions.entries()) {
    if (session.sessionId === sessionId) {
      targetEntryKey = tabId;
      sessionData = session;
      break;
    }
  }
  
  const timestamp = Date.now();
  const numericTabId = parseInt(targetEntryKey ?? '', 10);
  
  let resumeHint = {
    lastKnownTabId: null,
    lastValidTabId: null,
    lastValidTabUrl: null,
    lastKnownTabUrl: null,
    framework: null
  };
  
  if (sessionData) {
    sessionData.paused = true;
    sessionData.stale = true;
    sessionData.staleReason = reason;
    sessionData.staleSince = timestamp;
    sessionData.lastKnownTabId = sessionData.currentTabId ?? (!Number.isNaN(numericTabId) ? numericTabId : null);
    sessionData.currentTabId = null;
    
    sessions.set(targetEntryKey, sessionData);
    await saveActiveSessionsToStorage(sessions);
    
    resumeHint = {
      lastKnownTabId: sessionData.lastKnownTabId || null,
      lastValidTabId: sessionData.lastValidTabId || null,
      lastValidTabUrl: sessionData.lastValidTabUrl || null,
      lastKnownTabUrl: sessionData.lastValidTabUrl || null,
      framework: sessionData.framework || null
    };
  } else {
    console.warn(`⚠️ markSessionAsStale: session ${sessionId} not found in active map`);
  }
  
  try {
    const storedSession = await getRecordingSession(sessionId);
    if (storedSession) {
      const lastUrl = sessionData?.lastValidTabUrl || storedSession.url || null;
      await updateRecordingSession(sessionId, {
        status: 'paused',
        stale: true,
        staleReason: reason,
        staleSince: new Date(timestamp).toISOString(),
        lastKnownTabUrl: lastUrl
      });
      resumeHint = {
        ...resumeHint,
        lastKnownTabUrl: lastUrl
      };
    }
  } catch (error) {
    console.warn(`⚠️ Could not update stored session ${sessionId} with stale info:`, error);
  }
  
  console.log(`⏸️ Session ${sessionId} marked as stale due to ${reason}`);
  return { resumeHint };
}

/**
 * Removes an active session
 * @param {number} tabId - The tab ID
 * @returns {Promise<void>}
 */
async function removeActiveSession(tabId) {
  const sessions = await getActiveSessionsFromStorage();
  sessions.delete(tabId.toString());
  await saveActiveSessionsToStorage(sessions);
}

/**
 * Updates the last ping time for an active session and checks if tab has changed
 * @param {number} tabId - The tab ID
 * @returns {Promise<void>}
 */
export async function updateSessionPing(tabId) {
  const sessions = await getActiveSessionsFromStorage();
  const session = sessions.get(tabId.toString());
  if (session) {
    session.lastPing = Date.now();
    await saveActiveSessionsToStorage(sessions);
    
    // Check if the active tab has changed and restart recording if needed
    await checkAndRestartRecordingIfTabChanged(tabId, session);
  }
}

/**
 * Checks if a session is stale (no ping for more than 7 seconds)
 * @param {Object} session - Session data
 * @returns {boolean} True if session is stale
 */
function isSessionStale(session) {
  const now = Date.now();
  const lastPing = session.lastPing || session.created;
  return (now - lastPing) > 7000; // 7 seconds
}

/**
 * Cleans up stale sessions
 * @returns {Promise<void>}
 */
export async function cleanupStaleSessions() {
  const sessions = await getActiveSessionsFromStorage();
  let hasChanges = false;
  
  for (const [tabId, session] of sessions.entries()) {
    if (isSessionStale(session)) {
      console.log(`🧹 Cleaning up stale session for tab ${tabId}`);
      sessions.delete(tabId);
      hasChanges = true;
      
      // Send message to content script to stop recording
      await stopRecordingOnTab(parseInt(tabId));
      
      // Try to close popup if it exists
      try {
        const popupWindows = await chrome.windows.getAll({ windowTypes: ['popup'] });
        for (const window of popupWindows) {
          if (window.url && window.url.includes('popup/index.html')) {
            await chrome.windows.remove(window.id);
            console.log(`✅ Closed popup window ${window.id} due to stale session`);
            break;
          }
        }
      } catch (error) {
        console.warn(`⚠️ Could not close popup window:`, error);
      }
    }
  }
  
  if (hasChanges) {
    await saveActiveSessionsToStorage(sessions);
  }
}

/**
 * Starts a recording session by injecting recorder assets into the active tab
 * @param {number} popupId - The ID of the popup window
 * @param {Function} getLastValidTabUrl - Function to get the last valid tab URL
 * @returns {Promise<Object>} Result of the injection process
 */
export async function startRecordingSession(popupId, getLastValidTabUrl) {
  try {
    console.log('🎬 Starting recording session...');
    let targetTab;
    
    // Get the active tab
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length === 0) {
      throw new Error('No active tab found');
    }
    
    const activeTab = tabs[0];
    const popupUrl = chrome.runtime.getURL("popup/index.html");
    
    // Check if the active tab is our popup
    if (activeTab.windowId === popupId || activeTab.url === popupUrl) {
      // Popup is focused, find the last valid web tab
      const lastValidUrl = getLastValidTabUrl();
      if (!lastValidUrl) {
        throw new Error('No valid web page found. Please navigate to a webpage first.');
      }
      
      // Find the tab with the last valid URL
      const allTabs = await chrome.tabs.query({});
      targetTab = allTabs.find(tab => tab.url === lastValidUrl);
      
      if (!targetTab) {
        throw new Error('Could not find the web page. Please refresh the page and try again.');
      }
    } else {
      // Active tab is a web page
      targetTab = activeTab;
    }
    
    // Check if it's a valid web page
    if (!targetTab.url || !(targetTab.url.startsWith('http://') || targetTab.url.startsWith('https://'))) {
      throw new Error('Cannot inject into non-web pages');
    }
    
    const hasOriginPermission = await ensureOriginPermission(targetTab.url);
    if (!hasOriginPermission) {
      throw new Error('Site access denied. Please grant permission to record this site.');
    }
    
    // Create a more descriptive default title with timestamp
    const now = new Date();
    const timestamp = now.toLocaleString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    const defaultTitle = `Recording ${timestamp}`;
    
    const session = await createRecordingSession(defaultTitle, targetTab.url, null);
    const sessionId = session.id;
    
    await addActiveSession(targetTab.id, { framework: null, sessionId });
    
    const launchEvent = await createLaunchEvent(sessionId, targetTab.url);
    
    await injectRecorderAssets(targetTab.id, sessionId);
    
    // Focus the tab
    await chrome.tabs.update(targetTab.id, { active: true });
    
    return {
      tabId: targetTab.id,
      url: targetTab.url,
      framework: null,
      sessionId: sessionId,
      launchEvent
    };
    
  } catch (error) {
    console.error('❌ Error starting recording session:', error);
    throw error;
  }
}

/**
 * Checks if scripts are already injected in a tab
 * @param {number} tabId - The tab ID to check
 * @returns {Promise<boolean>} True if scripts are already injected
 */
async function areScriptsAlreadyInjected(tabId) {
  try {
    // Try to send a ping message to check if scripts are already there
    const response = await Promise.race([
      chrome.tabs.sendMessage(tabId, {
        action: 'pingScripts'
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Script ping timeout')), 200)
      )
    ]);
    
    return response && response.success;
  } catch (error) {
    // If ping fails, scripts are likely not injected
    return false;
  }
}

/**
 * Safely removes existing scripts before injection
 * @param {number} tabId - The tab ID to clean up
 * @returns {Promise<void>}
 */
async function safeRemoveExistingScripts(tabId) {
  try {
    console.log(`🧹 Safely removing existing scripts from tab ${tabId}...`);
    
    // Send cleanup message to all existing scripts
    await chrome.tabs.sendMessage(tabId, {
      action: 'cleanupBeforeReinjection'
    }).catch(() => {
      // Ignore errors if no scripts are present
    });
    
    // Remove CSS (this can be done safely)
    await chrome.scripting.removeCSS({
      target: { tabId },
      files: [RECORDER_STYLE_PATH]
    }).catch(() => {
      // Ignore errors if CSS wasn't injected
    });
    
    // Add a small delay to ensure cleanup is complete
    await new Promise(resolve => setTimeout(resolve, 100));
    
    console.log(`✅ Safely cleaned up existing scripts from tab ${tabId}`);
  } catch (error) {
    console.warn(`⚠️ Error during safe cleanup of tab ${tabId}:`, error);
  }
}

/**
 * Injects the recorder script and styles into a tab
 * @param {number} tabId - The tab ID to inject into
 * @param {string} sessionId - The session ID to pass to content scripts
 * @param {boolean} forceReinjection - Force re-injection even if scripts exist
 * @returns {Promise<void>}
 */
async function injectRecorderAssets(tabId, sessionId = null, forceReinjection = false) {
  try {
    console.log(`🎯 Injecting recorder assets into tab ${tabId}...`);
    
    const tabInfo = await chrome.tabs.get(tabId);
    const tabUrl = tabInfo?.url || '';
    
    if (!tabUrl || !(tabUrl.startsWith('http://') || tabUrl.startsWith('https://'))) {
      throw new Error(`Cannot inject recorder assets into unsupported URL: ${tabUrl}`);
    }
    
    const hasOriginPermission = await ensureOriginPermission(tabUrl);
    if (!hasOriginPermission) {
      throw new Error(`Site access denied for ${tabUrl}`);
    }
    
    // Check if scripts are already injected (unless forcing re-injection)
    if (!forceReinjection) {
      const alreadyInjected = await areScriptsAlreadyInjected(tabId);
      if (alreadyInjected) {
        console.log(`⚠️ Scripts already injected in tab ${tabId}, skipping injection to prevent duplicates`);
        
        // Just send the session ID if provided
        if (sessionId) {
          try {
            await chrome.tabs.sendMessage(tabId, {
              action: 'setSessionId',
              sessionId: sessionId
            });
            console.log(`✅ Sent session ID ${sessionId} to existing scripts in tab ${tabId}`);
          } catch (error) {
            console.warn(`⚠️ Could not send session ID to existing scripts in tab ${tabId}:`, error);
          }
        }
        return;
      }
    }
    
    // Always clean up before injection to ensure clean state
    await safeRemoveExistingScripts(tabId);
    
    // Inject CSS into all frames
    await chrome.scripting.insertCSS({
      target: { tabId },
      files: [RECORDER_STYLE_PATH]
    });
    
    // Inject control script into main frame only
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] }, // Main frame only
      files: [RECORDER_CONTROL_PATH]
    });
    
    // Inject core script into all frames
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: [RECORDER_CORE_PATH]
    });
    
    // Send session ID to content scripts if provided
    if (sessionId) {
      try {
        await chrome.tabs.sendMessage(tabId, {
          action: 'setSessionId',
          sessionId: sessionId
        });
        console.log(`✅ Sent session ID ${sessionId} to content scripts in tab ${tabId}`);
      } catch (error) {
        console.warn(`⚠️ Could not send session ID to content scripts in tab ${tabId}:`, error);
      }
    }
    
    console.log(`✅ Successfully injected recorder assets into tab ${tabId} (control + core scripts)`);
  } catch (error) {
    console.error(`❌ Error injecting recorder assets into tab ${tabId}:`, error);
    throw error;
  }
}

/**
 * Creates a launch event for the session
 * @param {string} sessionId - The session ID
 * @param {string} url - The URL where the recording started
 * @returns {Promise<Object>} The created launch event
 */
async function createLaunchEvent(sessionId, url) {
  try {
    console.log('🚀 Creating session launch event...');
    
    // Create the launch event data with new structure
    const launchEventData = {
      timestamp: Date.now(),
      action: 'LaunchUrl',
      data: [
        {
          type: 'url',
          value: url,
          order: 0
        }
      ],
      screenshot: null,
      url: url
    };
    
    console.log(`🚀 Launch event data:`, launchEventData);
    
    // Use the event dispatcher to handle the event (this will store it in the session)
    const result = await handleRecordingEvent(launchEventData, null, sessionId); // tabId is null since this is created programmatically
    
    if (result && result.eventData) {
      console.log(`✅ Launch event created successfully:`, result.eventData);
      return result.eventData;
    } else {
      console.warn(`⚠️ Launch event creation returned no result:`, result);
      return null;
    }
    
  } catch (error) {
    console.error(`❌ Error creating launch event:`, error);
    return null;
  }
}

/**
 * Handles tab updates and re-injects scripts if needed for active recording sessions
 * @param {number} tabId - The tab ID that was updated
 * @param {Object} changeInfo - Information about the change
 * @param {Object} tab - The updated tab object
 */
export async function handleTabUpdate(tabId, changeInfo, tab) {
  console.debug(`🔄 Tab update detected for tab ${tabId}:`, changeInfo);
  
  // Check if this tab has an active recording session
  const session = await getActiveSessionsFromStorage().then(sessions => sessions.get(tabId.toString()));
  console.debug(`🔄 Session for tab ${tabId}:`, session);
  
  if (!session) {
    console.debug(`🔄 No active recording session for tab ${tabId}, skipping re-injection`);
    return; // No active recording session for this tab
  }
  
  // Only re-inject when the page is complete and it's a valid web page
  if (changeInfo.status === 'complete' && 
      tab.url && 
      (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
    
    if (session.paused) {
      console.debug(`🔄 Session ${session.sessionId} is paused, skipping reinjection for tab ${tabId}`);
      return;
    }
    
    console.log(`🔄 Tab ${tabId} updated, ensuring recorder assets are injected...`);
    
    try {
      await injectRecorderAssets(tabId, session.sessionId);
      console.log(`✅ Recorder assets injected for tab ${tabId}`);
    } catch (error) {
      console.error(`❌ Error ensuring recorder assets on tab ${tabId}:`, error);
      // Don't stop the session on injection errors, just log them
    }
  }
}

/**
 * Stops a recording session by disabling the injected scripts
 * @param {number} tabId - The tab ID to stop recording on
 * @returns {Promise<void>}
 */
export async function stopRecordingSession(tabId) {
  try {
    console.log(`🛑 Stopping recording session on tab ${tabId}...`);
    
    // Remove from active sessions
    await removeActiveSession(tabId);
    
    // Send message to content script to clean up and wait for confirmation with timeout
    let response = null;
    try {
      response = await Promise.race([
        chrome.tabs.sendMessage(tabId, {
          action: 'stopRecording'
        }),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Content script timeout')), 1000)
        )
      ]);
    } catch (error) {
      console.warn(`⚠️ Content script not responding or already stopped: ${error.message}`);
    }
    
    if (response && response.success) {
      console.log(`✅ Content script cleanup completed on tab ${tabId}`);
    } else {
      console.log(`⚠️ Proceeding with cleanup without content script confirmation on tab ${tabId}`);
    }
    
    // Always proceed with cleanup regardless of content script response
    await removeRecorderAssets(tabId);
    
    // Refresh the page to ensure complete cleanup of injected scripts
    try {
      console.log(`🔄 Refreshing page to ensure complete cleanup...`);
      await chrome.tabs.reload(tabId);
      console.log(`✅ Page refreshed successfully`);
    } catch (error) {
      console.warn(`⚠️ Could not refresh page for tab ${tabId}:`, error);
    }
    
    console.log(`✅ Recording session stopped on tab ${tabId}`);
    
  } catch (error) {
    console.error('❌ Error stopping recording session:', error);
    // Don't throw error as the tab might have been closed or navigated away
    console.log('⚠️ Tab might be closed or navigated away');
  }
}

/**
 * Removes recorder assets from the tab
 * @param {number} tabId - The tab ID to remove files from
 * @returns {Promise<void>}
 */
async function removeRecorderAssets(tabId) {
  try {
    // Remove CSS from all frames
    await chrome.scripting.removeCSS({
      target: { tabId },
      files: [RECORDER_STYLE_PATH]
    });
    
    // Clean up control script (main frame only) - send stop message to remove control bar
    await chrome.tabs.sendMessage(tabId, {
      action: 'stopRecording'
    }).catch(() => {
      // Ignore errors if the script is not there
    });
    
    // Note: We can't actually remove injected scripts with chrome.scripting API
    // The scripts will remain but become inactive when we send stopRecording message
    // This is the expected behavior for content scripts
    
    console.log(`✅ Removed recorder assets from tab ${tabId}`);
    
  } catch (error) {
    console.error('❌ Error removing recorder assets:', error);
    // Don't throw error as files might already be removed
  }
}

/**
 * Pauses a recording session by removing injected recorder assets
 * @param {number} sessionId - The session ID to pause recording on
 * @returns {Promise<void>}
 */
export async function pauseRecordingSession(sessionId) {
  try {
    // Get the current tab ID for this session
    let currentTabId = await getCurrentTabIdForSession(sessionId);
    
    // If no current tab found, try to find a fallback tab
    if (!currentTabId) {
      console.warn(`⚠️ No active tab found for session ${sessionId}, looking for fallback...`);
      currentTabId = await findFallbackTabForSession(sessionId);
      
      if (currentTabId) {
        console.log(`🔄 Using fallback tab ${currentTabId} for session ${sessionId}`);
        // Update the session to use the fallback tab
        await updateSessionTabId(0, currentTabId); // Use 0 as old tab ID since we don't have one
      } else {
        throw new Error(`No active tab found for session ${sessionId}`);
      }
    }
    
    const sessions = await getActiveSessionsFromStorage();
    const session = Array.from(sessions.values()).find(s => s.sessionId === sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    
    console.log(`⏸️ Pausing recording session ${sessionId} on tab ${currentTabId}...`);
    
    // Send message to content script to clean up and wait for confirmation with timeout
    let response = null;
    try {
      response = await Promise.race([
        chrome.tabs.sendMessage(currentTabId, {
          action: 'pauseRecording'
        }),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Content script timeout')), 1000)
        )
      ]);
    } catch (error) {
      console.warn(`⚠️ Content script not responding or already stopped: ${error.message}`);
    }
    
    if (response && response.success) {
      console.log(`✅ Content script acknowledged pause on tab ${currentTabId}`);
    } else {
      console.log(`⚠️ Proceeding with pause without content script confirmation on tab ${currentTabId}`);
    }
    
    // Don't remove scripts on pause - just send pause message to deactivate recording
    // Scripts stay injected but recording is paused
    
    session.paused = true;
    await saveActiveSessionsToStorage(sessions);
    console.log(`⏸️ Session ${sessionId} marked as paused`);
    
    console.log(`✅ Recording session ${sessionId} paused on tab ${currentTabId}`);
    
  } catch (error) {
    console.error('❌ Error pausing recording session:', error);
    throw error;
  }
}

/**
 * Resumes a recording session by reinjecting recorder assets on the current tab
 * @param {number} sessionId - The session ID to resume recording on
 * @returns {Promise<void>}
 */
export async function resumeRecordingSession(sessionId) {
  try {
    // Get the current tab ID for this session
    let currentTabId = await getCurrentTabIdForSession(sessionId);
    
    // If no current tab found, try to find a fallback tab
    if (!currentTabId) {
      console.warn(`⚠️ No active tab found for session ${sessionId}, looking for fallback...`);
      currentTabId = await findFallbackTabForSession(sessionId);
      
      if (currentTabId) {
        console.log(`🔄 Using fallback tab ${currentTabId} for session ${sessionId}`);
        // Update the session to use the fallback tab
        await updateSessionTabId(0, currentTabId); // Use 0 as old tab ID since we don't have one
      } else {
        throw new Error(`No active tab found for session ${sessionId}`);
      }
    }
    
    const sessions = await getActiveSessionsFromStorage();
    const session = Array.from(sessions.values()).find(s => s.sessionId === sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    
    console.log(`▶️ Resuming recording session ${sessionId} on tab ${currentTabId}...`);
    
    // Check if the current tab is still a valid web page
    const tab = await chrome.tabs.get(currentTabId);
    if (!tab.url || !isValidWebUrl(tab.url)) {
      throw new Error(`Cannot resume recording on tab ${currentTabId} - not a valid web page`);
    }
    
    // Don't reinject scripts on resume - they should already be there from when recording started
    // Only send the resume message to the existing content script
    try {
      await chrome.tabs.sendMessage(currentTabId, { action: 'resumeRecording' });
      console.log(`✅ Content script acknowledged resume on tab ${currentTabId}`);
    } catch (error) {
      console.warn(`⚠️ Content script resume notification failed on tab ${currentTabId}: ${error.message}`);
      // If the message fails, the scripts might not be there (e.g., page was refreshed)
      // In this case, we need to reinject them with force to ensure clean injection
      console.log(`🔄 Scripts not found (page may have refreshed), force reinjecting on tab ${currentTabId}...`);
      await injectRecorderAssets(currentTabId, sessionId, true);
    }
    
    session.paused = false;
    session.stale = false;
    session.staleReason = null;
    session.staleSince = null;
    session.currentTabId = currentTabId;
    await saveActiveSessionsToStorage(sessions);
    console.log(`▶️ Session ${sessionId} marked as active`);
    
    console.log(`✅ Recording session ${sessionId} resumed on tab ${currentTabId}`);
    
  } catch (error) {
    console.error('❌ Error resuming recording session:', error);
    throw error;
  }
}

/**
 * Handles tab removal and cleans up active recording sessions
 * @param {number} tabId - The tab ID that was removed
 */
export async function handleTabRemoved(tabId) {
  const session = await getActiveSessionsFromStorage().then(sessions => sessions.get(tabId.toString()));
  if (session) {
    console.log(`🗑️ Tab ${tabId} removed, cleaning up recording session ${session.sessionId}`);
    await removeActiveSession(tabId);
  }
}

/**
 * Gets all active recording sessions
 * @returns {Map} Map of active recording sessions
 */
export async function getActiveRecordingSessions() {
  return await getActiveSessionsFromStorage();
}


/**
 * Resumes a recording session on a specific URL
 * @param {string} sessionId - The session ID to resume
 * @param {string} url - The URL to navigate to and start recording
 * @returns {Promise<Object>} Result of the resume operation
 */
export async function resumeSessionOnUrl(sessionId, url) {
  try {
    console.log(`🔄 Resuming recording session ${sessionId} on URL: ${url}`);
    
    // Validate URL
    if (!url || !(url.startsWith('http://') || url.startsWith('https://'))) {
      throw new Error('Invalid URL provided for session resume');
    }

    const hasOriginPermission = await ensureOriginPermission(url);
    if (!hasOriginPermission) {
      throw new Error('Site access denied. Please allow permission to resume on this site.');
    }
    
    // Create a new tab with the URL
    const newTab = await chrome.tabs.create({ url: url, active: true });
    
    // Wait for the page to load completely
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Page load timeout'));
      }, 30000); // Increased to 30 second timeout
      
      const checkTabStatus = async () => {
        try {
          const tab = await chrome.tabs.get(newTab.id);
          if (tab.status === 'complete') {
            clearTimeout(timeout);
            resolve();
          } else {
            // Check again in 500ms
            setTimeout(checkTabStatus, 500);
          }
        } catch (error) {
          clearTimeout(timeout);
          reject(error);
        }
      };
      
      // Start checking immediately
      checkTabStatus();
    });
    
    // Add additional delay to ensure DOM is fully ready
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const session = await getRecordingSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }
    
    console.log(`🎯 Resuming recording session ${sessionId} on tab ${newTab.id}`);
    
    await addActiveSession(newTab.id, { framework: null, sessionId });
    // Force re-injection for new tab to ensure clean state
    await injectRecorderAssets(newTab.id, sessionId, true);
    
    try {
      await chrome.tabs.sendMessage(newTab.id, { action: 'resumeRecording' });
    } catch (error) {
      console.warn(`⚠️ Content script resume notification failed on new tab ${newTab.id}: ${error.message}`);
    }
    
    // Focus the tab to ensure it's active
    await chrome.tabs.update(newTab.id, { active: true });
    
    console.log(`✅ Successfully resumed recording session on tab ${newTab.id}`);
    
    return {
      tabId: newTab.id,
      url: newTab.url,
      framework: null,
      sessionId: sessionId
    };
    
  } catch (error) {
    console.error('❌ Error resuming recording session:', error);
    throw error;
  }
}

/**
 * Gets a specific active recording session by tab ID
 * @param {number} tabId - The tab ID to get the session for
 * @returns {Object|null} The active recording session or null if not found
 */
export async function getActiveRecordingSession(tabId) {
  console.debug('🔍 Getting active recording session for tab:', tabId);
  const sessions = await getActiveSessionsFromStorage();
  const session = sessions.get(tabId.toString()) || null;
  console.debug('🔍 Found session:', session);
  return session;
} 

/**
 * Checks if the active tab has changed and restarts recording if needed
 * @param {number} currentTabId - The current tab ID from the session
 * @param {Object} session - The session data
 * @returns {Promise<void>}
 */
async function checkAndRestartRecordingIfTabChanged(currentTabId, session) {
  try {
    // Get the current active tab (excluding popup windows)
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length === 0) {
      return; // No active tab found
    }
    
    const activeTab = tabs[0];
    const popupUrl = chrome.runtime.getURL("popup/index.html");
    
    // Skip if the active tab is our popup
    // Recording continues on the original tab when popup is focused
    if (activeTab.url === popupUrl) {
      console.log(`📱 Popup is active, recording continues on original tab ${currentTabId}`);
      return;
    }
    
    // Skip if the active tab is not a valid web page
    // Recording continues on the original tab when Chrome settings/extensions are focused
    if (!activeTab.url || !isValidWebUrl(activeTab.url)) {
      console.log(`⚠️ Active tab ${activeTab.id} is not a valid web page (${activeTab.url}), recording continues on original tab ${currentTabId}`);
      return;
    }
    
    // Check if the active tab is different from the session tab
    if (activeTab.id !== currentTabId) {
      console.log(`🔄 Tab change detected: session tab ${currentTabId} vs active tab ${activeTab.id}`);
      console.log(`🔄 New tab URL: ${activeTab.url}`);
      
      // Always update the session to track the new active tab, even when paused
      // This ensures resume happens on the current active tab
      await updateSessionTabId(currentTabId, activeTab.id);
      console.log(`🔄 Session ${session.sessionId} now tracks active tab ${activeTab.id}`);
      
      // Only migrate recording if the session is not paused
      if (!session.paused) {
        console.log(`🎯 Session is active, migrating recorder assets to tab ${activeTab.id}...`);
        
        // Stop recording on the old tab and reinject on the new one
        await stopRecordingOnTab(currentTabId);
        // Force re-injection on the new tab to ensure clean migration
        await injectRecorderAssets(activeTab.id, session.sessionId, true);
        
        console.log(`✅ Successfully migrated recording from tab ${currentTabId} to tab ${activeTab.id}`);
      } else {
        console.log(`⏸️ Session ${session.sessionId} is paused, recording stays on tab ${currentTabId} but active tab updated to ${activeTab.id}`);
      }
    }
  } catch (error) {
    console.error('❌ Error checking and restarting recording:', error);
    // Don't throw error to keep the keepAlive functionality working
  }
}

/**
 * Stops recording on a specific tab without closing the session
 * @param {number} tabId - The tab ID to stop recording on
 * @returns {Promise<void>}
 */
async function stopRecordingOnTab(tabId) {
  try {
    // Send stop message to content script
    await chrome.tabs.sendMessage(tabId, {
      action: 'stopRecording'
    });
    console.log(`✅ Sent stop message to content script for tab ${tabId}`);
    
    // Refresh the page to ensure complete cleanup of injected scripts
    try {
      console.log(`🔄 Refreshing stale session page to ensure complete cleanup...`);
      await chrome.tabs.reload(tabId);
      console.log(`✅ Stale session page refreshed successfully`);
    } catch (error) {
      console.warn(`⚠️ Could not refresh stale session page for tab ${tabId}:`, error);
    }
    
  } catch (error) {
    console.warn(`⚠️ Could not send stop message to content script for tab ${tabId}:`, error);
  }
  
  // Try to remove recorder assets from the tab
  try {
    await removeRecorderAssets(tabId);
  } catch (error) {
    console.warn(`⚠️ Could not remove recorder assets from tab ${tabId}:`, error);
  }
}

/**
 * Checks if a URL is a valid web URL that we can record on
 * @param {string} url - The URL to check
 * @returns {boolean} True if the URL is a valid web URL
 */
function isValidWebUrl(url) {
  if (!url) return false;
  
  // Valid web protocols
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return true;
  }
  
  // Invalid protocols we want to ignore
  const invalidProtocols = [
    'chrome://',
    'chrome-extension://',
    'moz-extension://',
    'edge://',
    'about:',
    'data:',
    'file://',
    'view-source:',
    'chrome-search://',
    'chrome-devtools://'
  ];
  
  for (const protocol of invalidProtocols) {
    if (url.startsWith(protocol)) {
      return false;
    }
  }
  
  return false;
}
