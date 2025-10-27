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
 *  Screenshot management module for the Web Journey Recorder extension.
 *  Uses IndexedDB for large storage capacity.
 */

// IndexedDB configuration
const DB_NAME = 'WebJourneyScreenshots';
const DB_VERSION = 1;
const STORE_NAME = 'screenshots';
const EXTRACTED_ELEMENTS_STORE = 'extractedElements';

/**
 * Opens the IndexedDB database
 * @returns {Promise<IDBDatabase>} The database instance
 */
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
        store.createIndex('url', 'url', { unique: false });
        store.createIndex('tabId', 'tabId', { unique: false });
        store.createIndex('eventId', 'eventId', { unique: false });
      }
      
      if (!db.objectStoreNames.contains(EXTRACTED_ELEMENTS_STORE)) {
        const extractedStore = db.createObjectStore(EXTRACTED_ELEMENTS_STORE, { keyPath: 'id' });
        extractedStore.createIndex('screenshotId', 'screenshotId', { unique: false });
        extractedStore.createIndex('eventId', 'eventId', { unique: false });
        extractedStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
  });
}

/**
 * Generates a unique screenshot ID
 * @returns {string} Unique screenshot identifier
 */
function generateScreenshotId() {
  return 'screenshot_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

/**
 * Generates a unique extracted element ID
 * @returns {string} Unique extracted element identifier
 */
function generateExtractedElementId() {
  return 'element_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

/**
 * Stores a screenshot in IndexedDB as a blob for better performance
 * @param {string} dataUrl - Base64 data URL from chrome.tabs.captureVisibleTab
 * @param {string} url - URL where screenshot was taken
 * @param {number} tabId - Tab ID where screenshot was taken
 * @param {string} eventId - Associated event ID
 * @returns {Promise<string>} The screenshot ID
 */
export async function storeScreenshot(dataUrl, url, tabId, eventId = null) {
  try {
    console.log('📸 Storing screenshot in IndexedDB as blob...');
    const screenshotId = generateScreenshotId();
    
    // Convert data URL to blob for more efficient storage (direct conversion)
    const blob = dataUrlToBlob(dataUrl);
    
    const screenshotData = {
      id: screenshotId,
      timestamp: Date.now(),
      data: blob, // Store as blob instead of base64
      url: url,
      tabId: tabId,
      eventId: eventId
    };
    
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    
    await new Promise((resolve, reject) => {
      const request = store.add(screenshotData);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    
    console.log(`✅ Screenshot stored in IndexedDB as blob with ID: ${screenshotId}`);
    return screenshotId;
    
  } catch (error) {
    console.error('❌ Error storing screenshot in IndexedDB:', error);
    throw error;
  }
}

/**
 * Retrieves a screenshot by ID from IndexedDB
 * @param {string} screenshotId - The screenshot ID
 * @returns {Promise<Object|null>} The screenshot data or null if not found
 */
export async function getScreenshot(screenshotId) {
  try {
    console.log(`🔍 Fetching screenshot from IndexedDB: ${screenshotId}`);
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    const screenshot = await new Promise((resolve, reject) => {
      const request = store.get(screenshotId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    if (screenshot) {
      console.log(`✅ Found screenshot in IndexedDB: ${screenshotId}`);
    } else {
      console.log(`❌ Screenshot not found in IndexedDB: ${screenshotId}`);
    }
    
    return screenshot;
  } catch (error) {
    console.error('❌ Error getting screenshot from IndexedDB:', error);
    throw error;
  }
}

/**
 * Retrieves all screenshots from IndexedDB
 * @returns {Promise<Array>} Array of all screenshots
 */
export async function getAllScreenshots() {
  try {
    console.log('🔍 Fetching all screenshots from IndexedDB...');
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    
    const screenshots = await new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    console.log(`✅ Found ${screenshots.length} screenshots in IndexedDB`);
    return screenshots;
  } catch (error) {
    console.error('❌ Error getting all screenshots from IndexedDB:', error);
    throw error;
  }
}

/**
 * Deletes a screenshot by ID from IndexedDB
 * @param {string} screenshotId - The screenshot ID to delete
 * @returns {Promise<void>}
 */
export async function deleteScreenshot(screenshotId) {
  try {
    console.log(`🗑️ Deleting screenshot from IndexedDB: ${screenshotId}`);
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    
    await new Promise((resolve, reject) => {
      const request = store.delete(screenshotId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    
    console.log(`✅ Deleted screenshot from IndexedDB: ${screenshotId}`);
  } catch (error) {
    console.error('❌ Error deleting screenshot from IndexedDB:', error);
    throw error;
  }
}

/**
 * Cleans up old screenshots (older than specified days) from IndexedDB
 * @param {number} daysOld - Number of days old to consider for cleanup
 * @returns {Promise<number>} Number of screenshots cleaned up
 */
export async function cleanupOldScreenshots(daysOld = 30) {
  try {
    console.log(`🧹 Cleaning up screenshots older than ${daysOld} days from IndexedDB...`);
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('timestamp');
    
    const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    const range = IDBKeyRange.upperBound(cutoffTime);
    
    const oldScreenshots = await new Promise((resolve, reject) => {
      const request = index.getAll(range);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    let cleanedCount = 0;
    for (const screenshot of oldScreenshots) {
      await new Promise((resolve, reject) => {
        const request = store.delete(screenshot.id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
      cleanedCount++;
    }
    
    if (cleanedCount > 0) {
      console.log(`✅ Cleaned up ${cleanedCount} old screenshots from IndexedDB`);
    } else {
      console.log('✅ No old screenshots to clean up in IndexedDB');
    }
    
    return cleanedCount;
  } catch (error) {
    console.error('❌ Error cleaning up screenshots from IndexedDB:', error);
    throw error;
  }
}

/**
 * Updates a screenshot with an event ID after the event has been created
 * @param {string} screenshotId - The screenshot ID to update
 * @param {string} eventId - The event ID to link to the screenshot
 * @returns {Promise<void>}
 */
export async function updateScreenshotEventId(screenshotId, eventId) {
  try {
    console.log(`🔄 Updating screenshot ${screenshotId} with event ID: ${eventId}`);
    const db = await openDatabase();
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const screenshot = await new Promise((resolve, reject) => {
      const request = store.get(screenshotId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    if (screenshot) {
      screenshot.eventId = eventId;

      await new Promise((resolve, reject) => {
        const request = store.put(screenshot);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });

      console.log(`✅ Updated screenshot ${screenshotId} with event ID: ${eventId}`);
    } else {
      console.warn(`⚠️ Screenshot ${screenshotId} not found for event ID update`);
    }
  } catch (error) {
    console.error('❌ Error updating screenshot event ID:', error);
    throw error;
  }
}

/**
 * Gets storage usage information for screenshots
 * @returns {Promise<Object>} Storage usage information
 */
export async function getScreenshotStorageInfo() {
  try {
    const screenshots = await getAllScreenshots();
    
    const totalSize = screenshots.reduce((total, screenshot) => {
      if (screenshot.data instanceof Blob) {
        return total + screenshot.data.size;
      } else if (typeof screenshot.data === 'string') {
        return total + screenshot.data.length;
      }
      return total;
    }, 0);
    
    return {
      count: screenshots.length,
      totalSizeBytes: totalSize,
      averageSizeBytes: screenshots.length > 0 ? totalSize / screenshots.length : 0,
      screenshotIds: screenshots.map(s => s.id)
    };
  } catch (error) {
    console.error('❌ Error getting screenshot storage info:', error);
    throw error;
  }
}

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

/**
 * Extracts an element from a screenshot using OffscreenCanvas + createImageBitmap
 * Optimized implementation with proper scaling (DPR × zoom) and bounds clamping
 * @param {Blob} screenshotBlob - Screenshot blob from chrome.tabs.captureVisibleTab
 * @param {Object} boundingBox - Bounding box coordinates {left, top, width, height}
 * @param {number} devicePixelRatio - Device pixel ratio from the tab
 * @param {number} zoomFactor - Tab zoom factor (1.0 = 100%, 1.25 = 125%, etc.)
 * @returns {Promise<Blob>} Extracted element as blob
 */
export async function extractElementFromScreenshot(screenshotBlob, boundingBox, devicePixelRatio = 1, zoomFactor = 1) {
  try {
    console.log('✂️ Extracting element using optimized OffscreenCanvas + createImageBitmap');
    console.log('✂️ Bounding box:', boundingBox);
    
    // Calculate effective scale: DPR × zoom
    const effectiveScale = devicePixelRatio * zoomFactor;
    console.log('✂️ Effective scale (DPR × zoom):', effectiveScale, `(DPR: ${devicePixelRatio}, zoom: ${zoomFactor})`);
    
    // Scale bounding box coordinates from CSS pixels to device pixels
    const scaledBox = {
      left: Math.floor(boundingBox.left * effectiveScale),
      top: Math.floor(boundingBox.top * effectiveScale),
      width: Math.floor(boundingBox.width * effectiveScale),
      height: Math.floor(boundingBox.height * effectiveScale)
    };
    
    console.log('✂️ Scaled box (effective scale):', scaledBox);
    
    // Try crop-on-decode immediately (avoid double decode)
    try {
      const croppedBitmap = await createImageBitmap(screenshotBlob, 
        scaledBox.left, 
        scaledBox.top, 
        scaledBox.width, 
        scaledBox.height
      );
      
      console.log('✅ Crop-on-decode successful, no bounds checking needed');
      
      // Create OffscreenCanvas
      const canvas = new OffscreenCanvas(scaledBox.width, scaledBox.height);
      const ctx = canvas.getContext('2d');
      
      // Draw the cropped image to canvas
      ctx.drawImage(croppedBitmap, 0, 0);
      
      // Convert to blob
      const extractedBlob = await canvas.convertToBlob({
        type: 'image/png',
        quality: 0.9
      });
      
      // Clean up
      croppedBitmap.close();
      
      console.log('✅ Element extracted successfully with crop-on-decode');
      return extractedBlob;
      
    } catch (cropError) {
      console.log('⚠️ Crop-on-decode failed, falling back to bounds checking:', cropError.message);
      
      // Fallback: decode once to get dimensions, then clamp and crop
      const imageBitmap = await createImageBitmap(screenshotBlob);
      const imageWidth = imageBitmap.width;
      const imageHeight = imageBitmap.height;
      imageBitmap.close(); // Clean up temporary bitmap
      
      console.log('✂️ Image dimensions:', { width: imageWidth, height: imageHeight });
      
      // Clamp coordinates to valid range (0 ≤ sx < imageWidth, 0 ≤ sy < imageHeight)
      const clampedLeft = Math.max(0, Math.min(scaledBox.left, imageWidth - 1));
      const clampedTop = Math.max(0, Math.min(scaledBox.top, imageHeight - 1));
      
      const clampedBox = {
        left: clampedLeft,
        top: clampedTop,
        width: Math.max(1, Math.min(scaledBox.width, imageWidth - clampedLeft)),
        height: Math.max(1, Math.min(scaledBox.height, imageHeight - clampedTop))
      };
      
      console.log('✂️ Clamped box:', clampedBox);
      
      // Create ImageBitmap with clamped cropping parameters
      const croppedBitmap = await createImageBitmap(screenshotBlob, 
        clampedBox.left, 
        clampedBox.top, 
        clampedBox.width, 
        clampedBox.height
      );
      
      // Create OffscreenCanvas
      const canvas = new OffscreenCanvas(clampedBox.width, clampedBox.height);
      const ctx = canvas.getContext('2d');
      
      // Draw the cropped image to canvas
      ctx.drawImage(croppedBitmap, 0, 0);
      
      // Convert to blob
      const extractedBlob = await canvas.convertToBlob({
        type: 'image/png',
        quality: 0.9
      });
      
      // Clean up
      croppedBitmap.close();
      
      console.log('✅ Element extracted successfully with bounds checking fallback');
      return extractedBlob;
    }
    
  } catch (error) {
    console.error('❌ Error extracting element with OffscreenCanvas:', error);
    throw error;
  }
}

/**
 * Stores an extracted element in IndexedDB as a blob for better performance
 * @param {string} screenshotId - ID of the parent screenshot
 * @param {Blob} extractedBlob - Extracted element image as blob
 * @param {Object} boundingBox - Bounding box coordinates
 * @param {string} elementType - Type of element (button, link, input, etc.)
 * @param {string} elementInfo - Element information string
 * @param {string} eventId - Associated event ID
 * @returns {Promise<string>} The extracted element ID
 */
export async function storeExtractedElement(screenshotId, extractedBlob, boundingBox, elementType, elementInfo, eventId = null) {
  try {
    console.log('💾 Storing extracted element in IndexedDB...');
    const extractedElementId = generateExtractedElementId();
    
    const extractedElementData = {
      id: extractedElementId,
      screenshotId: screenshotId,
      timestamp: Date.now(),
      data: extractedBlob, // Store as blob instead of base64
      boundingBox: boundingBox,
      elementType: elementType,
      elementInfo: elementInfo,
      eventId: eventId
    };
    
    const db = await openDatabase();
    const transaction = db.transaction([EXTRACTED_ELEMENTS_STORE], 'readwrite');
    const store = transaction.objectStore(EXTRACTED_ELEMENTS_STORE);
    
    await new Promise((resolve, reject) => {
      const request = store.add(extractedElementData);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    
    console.log(`✅ Extracted element stored in IndexedDB with ID: ${extractedElementId}`);
    return extractedElementId;
    
  } catch (error) {
    console.error('❌ Error storing extracted element in IndexedDB:', error);
    throw error;
  }
}

/**
 * Retrieves an extracted element by ID from IndexedDB
 * @param {string} extractedElementId - The extracted element ID
 * @returns {Promise<Object|null>} The extracted element data or null if not found
 */
export async function getExtractedElement(extractedElementId) {
  try {
    console.log(`🔍 Fetching extracted element from IndexedDB: ${extractedElementId}`);
    const db = await openDatabase();
    const transaction = db.transaction([EXTRACTED_ELEMENTS_STORE], 'readonly');
    const store = transaction.objectStore(EXTRACTED_ELEMENTS_STORE);
    
    const extractedElement = await new Promise((resolve, reject) => {
      const request = store.get(extractedElementId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    if (extractedElement) {
      console.log(`✅ Found extracted element in IndexedDB: ${extractedElementId}`);
    } else {
      console.log(`❌ Extracted element not found in IndexedDB: ${extractedElementId}`);
    }
    
    return extractedElement;
  } catch (error) {
    console.error('❌ Error getting extracted element from IndexedDB:', error);
    throw error;
  }
}

/**
 * Retrieves all extracted elements for a specific screenshot
 * @param {string} screenshotId - The screenshot ID
 * @returns {Promise<Array>} Array of extracted elements
 */
export async function getExtractedElementsForScreenshot(screenshotId) {
  try {
    console.log(`🔍 Fetching extracted elements for screenshot: ${screenshotId}`);
    const db = await openDatabase();
    const transaction = db.transaction([EXTRACTED_ELEMENTS_STORE], 'readonly');
    const store = transaction.objectStore(EXTRACTED_ELEMENTS_STORE);
    const index = store.index('screenshotId');
    
    const extractedElements = await new Promise((resolve, reject) => {
      const request = index.getAll(screenshotId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    console.log(`✅ Found ${extractedElements.length} extracted elements for screenshot: ${screenshotId}`);
    return extractedElements;
  } catch (error) {
    console.error('❌ Error getting extracted elements for screenshot:', error);
    throw error;
  }
}

/**
 * Updates an extracted element with an event ID after the event has been created
 * @param {string} extractedElementId - The extracted element ID to update
 * @param {string} eventId - The event ID to link to the extracted element
 * @returns {Promise<void>}
 */
export async function updateExtractedElementEventId(extractedElementId, eventId) {
  try {
    console.log(`🔄 Updating extracted element ${extractedElementId} with event ID: ${eventId}`);
    const db = await openDatabase();
    const transaction = db.transaction([EXTRACTED_ELEMENTS_STORE], 'readwrite');
    const store = transaction.objectStore(EXTRACTED_ELEMENTS_STORE);

    const extractedElement = await new Promise((resolve, reject) => {
      const request = store.get(extractedElementId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    if (extractedElement) {
      extractedElement.eventId = eventId;

      await new Promise((resolve, reject) => {
        const request = store.put(extractedElement);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });

      console.log(`✅ Updated extracted element ${extractedElementId} with event ID: ${eventId}`);
    } else {
      console.warn(`⚠️ Extracted element ${extractedElementId} not found for event ID update`);
    }
  } catch (error) {
    console.error('❌ Error updating extracted element event ID:', error);
    throw error;
  }
}