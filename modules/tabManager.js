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
 *  Tab management module for the Web Journey Recorder extension.
 */

// Track the last valid web tab URL (excluding popup windows)
let lastValidTabUrl = null;

/**
 * Gets the URL of the currently active tab
 * @param {number} popupId - The ID of the popup window to exclude from tracking
 * @returns {Promise<string|false>} The URL of the active tab or false if not a valid HTTP/HTTPS URL
 */
export async function getActiveTabUrl(popupId) {
  try {
    console.log('🌐 Getting active tab URL...');
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length === 0) {
      console.log('⚠️ No active tab found, returning last valid URL:', lastValidTabUrl);
      return lastValidTabUrl || false;
    }
    
    const activeTab = tabs[0];
    const url = activeTab.url;
    
    // Check if the active tab is our popup window or has popup URL
    const popupUrl = chrome.runtime.getURL("popup/index.html");
    if (activeTab.windowId === popupId || url === popupUrl) {
      // Return the last valid tab URL if popup is focused
      console.log('📱 Popup is active, returning last valid URL:', lastValidTabUrl);
      return lastValidTabUrl || false;
    }
    
    // Check if URL is a valid HTTP or HTTPS URL
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      // Store this as the last valid tab URL
      lastValidTabUrl = url;
      console.log('✅ Valid web URL found:', url);
      return url;
    } else {
      // Reset lastValidTabUrl when navigating to invalid URLs
      lastValidTabUrl = null;
      console.log('⚠️ Invalid URL (chrome://, new tab, etc.):', url);
      // Return false for invalid URLs (new tabs, chrome:// pages, etc.)
      return false;
    }
  } catch (error) {
    console.error('❌ Error getting active tab URL:', error);
    // Instead of throwing, return the last valid URL or false
    console.log('🔄 Returning last valid URL due to error:', lastValidTabUrl);
    return lastValidTabUrl || false;
  }
}

/**
 * Updates the last valid tab URL when a tab is updated
 * @param {number} tabId - The tab ID that was updated
 * @param {Object} changeInfo - Information about what changed
 * @param {Object} tab - The tab object
 * @param {number} popupId - The ID of the popup window to exclude from tracking
 */
export function handleTabUpdate(tabId, changeInfo, tab, popupId) {
  // Only track when URL changes and tab is not our popup
  const popupUrl = chrome.runtime.getURL("popup/index.html");
  if (changeInfo.url && tab.windowId !== popupId && changeInfo.url !== popupUrl) {
    const url = changeInfo.url;
    
    // Check if URL is a valid HTTP or HTTPS URL
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      lastValidTabUrl = url;
      console.log('✅ Updated lastValidTabUrl on tab update:', url);
    } else {
      // Reset lastValidTabUrl when navigating to invalid URLs
      lastValidTabUrl = null;
      console.log('⚠️ Reset lastValidTabUrl - invalid URL on tab update:', url);
    }
  }
}

/**
 * Updates the last valid tab URL when a tab is activated
 * @param {Object} activeInfo - Information about the activated tab
 * @param {number} popupId - The ID of the popup window to exclude from tracking
 */
export async function handleTabActivation(activeInfo, popupId) {
  try {
    console.log('🔄 Tab activation detected, checking URL...');
    const tab = await chrome.tabs.get(activeInfo.tabId);
    
    // Only track if tab is not in our popup window and not popup URL
    const popupUrl = chrome.runtime.getURL("popup/index.html");
    if (tab.windowId !== popupId && tab.url !== popupUrl) {
      const url = tab.url;
      
      // Check if URL is a valid HTTP or HTTPS URL
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        lastValidTabUrl = url;
        console.log('✅ Updated lastValidTabUrl on tab activation:', url);
      } else {
        // Reset lastValidTabUrl when switching to invalid URLs
        lastValidTabUrl = null;
        console.log('⚠️ Reset lastValidTabUrl on tab activation - invalid URL:', url);
      }
    } else {
      console.log('📱 Tab activation ignored - popup window');
    }
  } catch (error) {
    console.error('❌ Error in tab activation handler:', error);
  }
}

/**
 * Gets the last valid tab URL that was tracked
 * @returns {string|null} The last valid tab URL or null if none exists
 */
export function getLastValidTabUrl() {
  return lastValidTabUrl;
}

/**
 * Sets the last valid tab URL (useful for testing or manual updates)
 * @param {string} url - The URL to set as the last valid tab URL
 */
export function setLastValidTabUrl(url) {
  lastValidTabUrl = url;
  console.log('📝 Manually set lastValidTabUrl:', url);
}

/**
 * Clears the last valid tab URL
 */
export function clearLastValidTabUrl() {
  lastValidTabUrl = null;
  console.log('🗑️ Cleared lastValidTabUrl');
} 