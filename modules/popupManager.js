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
 *  Popup management module for the Web Journey Recorder extension.
 */

import { ensureSystemDisplayPermission } from './permissions.js';

/**
 * Creates the popup window for the extension
 * Calculates optimal window size based on display and browser window dimensions
 * @param {Function} setPopupId - Function to set the popup ID
 * @returns {Promise<void>}
 */
export async function createPopupForAction(setPopupId) {
  try {
    console.log('🪟 Creating popup window...');
    let fullHeight = 800; // Fallback height
    let fullWidth = 600;  // Fallback width

    const hasDisplayPermission = await ensureSystemDisplayPermission();
    if (hasDisplayPermission) {
      try {
        const displays = await chrome.system.display.getInfo();
        const primaryDisplay = displays.find((d) => d.isPrimary) || displays[0];
        fullHeight = primaryDisplay.workArea.height;
        fullWidth = primaryDisplay.workArea.width;
        console.log(`📱 Display info - Height: ${fullHeight}, Width: ${fullWidth}`);
      } catch (displayError) {
        console.warn('⚠️ Unable to retrieve display info, using fallback dimensions:', displayError);
      }
    } else {
      console.log('ℹ️ system.display permission not granted, using fallback dimensions.');
    }

    // Get current tab info
    const tabs = await chrome.tabs.query({ currentWindow: true, active: true });
    const windowDetails = tabs[0];

    console.log("Current tab details:", windowDetails);

    // Retrieve the browser window info for the active tab
    const winInfo = await chrome.windows.get(windowDetails.windowId, { populate: false });
    if (!hasDisplayPermission) {
      fullHeight = winInfo?.height || fullHeight;
      fullWidth = winInfo?.width || fullWidth;
    }
    
    let popupWidth = 550; // Default width

    console.log(`📐 Calculated popup width: ${popupWidth}`);

    // Create the popup window
    const newWindow = await chrome.windows.create({
      url: chrome.runtime.getURL("popup/index.html"),
      type: "popup",
      height: fullHeight,
      width: popupWidth
    });
    
    setPopupId(newWindow.id);
    console.log("✅ Popup window created:", newWindow);
    
  } catch (error) {
    console.error('❌ Error creating popup window:', error);
    throw error;
  }
}

/**
 * Checks if a popup window exists and focuses it if it does
 * @param {number} popupId - The ID of the popup window
 * @param {Function} createPopup - Function to create a new popup if needed
 * @returns {Promise<void>}
 */
export async function focusOrCreatePopup(popupId, createPopup) {
  try {
    console.log('🔍 Checking if popup window exists...');
    
    if (popupId !== null) {
      // Try to focus the existing popup
      await chrome.windows.update(popupId, { focused: true });
      console.log('✅ Existing popup window focused');
    } else {
      // Create a new popup
      console.log('📝 No existing popup found, creating new one...');
      await createPopup();
    }
  } catch (error) {
    console.log('⚠️ Error focusing popup, creating new one...');
    // If the window no longer exists, create a new one
    await createPopup();
  }
}

/**
 * Gets the popup URL for the extension
 * @returns {string} The popup URL
 */
export function getPopupUrl() {
  return chrome.runtime.getURL("popup/index.html");
}

/**
 * Checks if a URL is the popup URL
 * @param {string} url - The URL to check
 * @returns {boolean} True if the URL is the popup URL
 */
export function isPopupUrl(url) {
  return url === getPopupUrl();
} 
