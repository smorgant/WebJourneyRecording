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
 *  Event dispatcher module for the Web Journey Recorder extension.
 */

import { updateRecordingSession } from './sessions.js';
import { getActiveRecordingSession } from './recordingSession.js';

// Simple UUID generator
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Handles recording events from content scripts and stores them in the appropriate session
 * @param {Object} eventData - The event data to store
 * @param {number|null} tabId - The tab ID where the event occurred (null for programmatic events)
 * @param {string|null} sessionId - The session ID for programmatic events (optional)
 * @returns {Promise<void>}
 */
export async function handleRecordingEvent(eventData, tabId, sessionId = null) {
  try {
    console.log('📝 Handling recording event:', eventData);
    console.log('📝 Tab ID:', tabId);
    console.log('📝 Session ID:', sessionId);
    
    // Get the active recording session for this tab or use provided sessionId
    let session;
    if (sessionId) {
      // For programmatic events, use the provided sessionId
      session = { sessionId: sessionId };
    } else {
      // For content script events, get the session from tabId
      session = await getActiveRecordingSession(tabId);
    }
    console.log('📝 Active session for tab:', session);
    
    if (!session) {
      console.warn('⚠️ No active recording session found for tab:', tabId);
      return;
    }
    
    // Format the event data with new structure
    const formattedEvent = {
      id: generateUUID(), // Add unique identifier
      timestamp: eventData.timestamp,
      action: eventData.action, // Basic action type (click, input, scroll, navigate, hover, keypress)
      data: eventData.data || [], // Array of data entries with type, value, order
      screenshot: eventData.screenshot || null, // Screenshot UUID reference
      url: eventData.url,
      tabId: tabId,
      elements: eventData.elements || null, // Element information for click events (legacy string format)
      elementSelectors: eventData.elementSelectors || null // Enhanced selector data for automation
    };
    
    // Get current session data
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(s => s.id === session.sessionId);
    
    if (sessionIndex === -1) {
      console.error('❌ Recording session not found:', session.sessionId);
      return;
    }
    
    // Initialize events array if it doesn't exist
    if (!sessions[sessionIndex].data.events) {
      sessions[sessionIndex].data.events = [];
    }
    
    // Check for duplicate events
    const events = sessions[sessionIndex].data.events;
    const isDuplicate = checkForDuplicate(formattedEvent, events);
    
    console.log('🔄 isDuplicate:', isDuplicate);

    // Special handling for AppLauncher duplicates (keeping for backward compatibility)
    if (isDuplicate && formattedEvent.action === 'AppLauncher') {
      console.log('🔄 AppLauncher duplicate detected, returning existing event ID');
      // Find the existing AppLauncher event and return its ID
      const existingAppLauncherEvent = events.find(event => event.action === 'AppLauncher');
      console.log('🔄 existingAppLauncherEvent:', existingAppLauncherEvent);
      if (existingAppLauncherEvent) {
        return { 
          sessionId: session.sessionId, 
          eventData: existingAppLauncherEvent, 
          duplicate: true,
          existingEventId: existingAppLauncherEvent.id 
        };
      }
    }
    
    if (isDuplicate) {
      console.log('🔄 Duplicate event detected, skipping:', formattedEvent);
      return { sessionId: session.sessionId, eventData: null, duplicate: true };
    }
    
    // Add the event to the session
    sessions[sessionIndex].data.events.push(formattedEvent);
    
    // Update the session
    await updateRecordingSession(session.sessionId, {
      data: sessions[sessionIndex].data
    });
    
    console.log('✅ Event stored in recording session:', formattedEvent);
    
    // Notify popup about the new event (this will be called from background.js)
    return { sessionId: session.sessionId, eventData: formattedEvent };
    
  } catch (error) {
    console.error('❌ Error handling recording event:', error);
  }
}

/**
 * Handles update events from content scripts and updates existing events in the session
 * @param {Object} updateData - The update data containing originalEventId, newLabel, newValue
 * @param {number} tabId - The tab ID where the event occurred
 * @returns {Promise<void>}
 */
export async function handleUpdateEvent(updateData, tabId) {
  try {
    console.log('🔄 Handling update event:', updateData);
    console.log('🔄 Tab ID:', tabId);
    
    // Get the active recording session for this tab
    const session = await getActiveRecordingSession(tabId);
    console.log('🔄 Active session for tab:', session);
    
    if (!session) {
      console.warn('⚠️ No active recording session found for tab:', tabId);
      return;
    }
    
    // Get current session data
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(s => s.id === session.sessionId);
    
    if (sessionIndex === -1) {
      console.error('❌ Recording session not found:', session.sessionId);
      return;
    }
    
    // Find the event to update by ID
    const events = sessions[sessionIndex].data.events;
    const eventIndex = events.findIndex(event => event.id === updateData.originalEventId);
    
    if (eventIndex === -1) {
      console.error('❌ Event not found for update:', updateData.originalEventId);
      return;
    }
    
    // Update the event with new structure
    const originalEvent = events[eventIndex];
    const updatedEvent = {
      ...originalEvent,
      data: updateData.newData || originalEvent.data,
      // Keep backward compatibility for old structure
      label: updateData.newLabel || originalEvent.label,
      value: updateData.newValue || originalEvent.value,
      updated: true,
      updateTimestamp: Date.now()
    };
    
    // Replace the event in the array
    events[eventIndex] = updatedEvent;
    
    // Update the session
    await updateRecordingSession(session.sessionId, {
      data: sessions[sessionIndex].data
    });
    
    console.log('✅ Event updated in recording session:', updatedEvent);
    
    // Return the updated event (but don't notify popup yet)
    return { sessionId: session.sessionId, eventData: updatedEvent, updated: true };
    
  } catch (error) {
    console.error('❌ Error handling update event:', error);
  }
}

/**
 * Updates an event's data array in the database
 * @param {string} sessionId - The session ID containing the event
 * @param {string} eventId - The event ID to update
 * @param {Array} newData - The new data array
 * @returns {Promise<void>}
 */
export async function updateEventData(sessionId, eventId, newData) {
  try {
    console.log(`🔄 Updating event ${eventId} data in session ${sessionId}`);
    
    // Get current session data
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(s => s.id === sessionId);
    
    if (sessionIndex === -1) {
      console.error('❌ Recording session not found:', sessionId);
      return;
    }
    
    // Find the event to update by ID
    const events = sessions[sessionIndex].data.events;
    const eventIndex = events.findIndex(event => event.id === eventId);
    
    if (eventIndex === -1) {
      console.error('❌ Event not found for data update:', eventId);
      return;
    }
    
    // Update the event data
    events[eventIndex].data = newData;
    
    // Update the session
    await updateRecordingSession(sessionId, {
      data: sessions[sessionIndex].data
    });
    
    console.log(`✅ Updated event ${eventId} data in session ${sessionId}`);
    
  } catch (error) {
    console.error('❌ Error updating event data:', error);
    throw error;
  }
}

/**
 * Gets all recording sessions from storage
 * @returns {Promise<Array>} Array of recording session objects
 */
async function getRecordingSessions() {
  try {
    const result = await chrome.storage.local.get('webjourney_recording_sessions');
    return result.webjourney_recording_sessions || [];
  } catch (error) {
    console.error('❌ Error getting recording sessions:', error);
    return [];
  }
}

/**
 * Checks if two click events are from a label-input pair
 * @param {Object} event1 - First click event
 * @param {Object} event2 - Second click event
 * @returns {boolean} True if events are from label-input pair
 */
function checkLabelInputPair(event1, event2) {
  try {
    // Extract element info from both events
    const element1Info = event1.elements || '';
    const element2Info = event2.elements || '';
    
    // Check if one is a label and the other is a form control
    const isLabel1 = element1Info.includes('label');
    const isFormControl1 = element1Info.includes('input') || element1Info.includes('select') || element1Info.includes('textarea') || 
                          element1Info.includes('radio') || element1Info.includes('checkbox');
    const isLabel2 = element2Info.includes('label');
    const isFormControl2 = element2Info.includes('input') || element2Info.includes('select') || element2Info.includes('textarea') || 
                          element2Info.includes('radio') || element2Info.includes('checkbox');
    
    // Check if they're related by looking for common identifiers (more generic approach)
    const hasCommonId = extractCommonId(element1Info, element2Info);
    const hasCommonText = extractCommonText(element1Info, element2Info);
    
    const isLabelFormControlPair = (isLabel1 && isFormControl2) || (isLabel2 && isFormControl1);
    const hasCommonContent = hasCommonId || hasCommonText;
    
    if (isLabelFormControlPair && hasCommonContent) {
      console.debug('🔄 Label-form control pair detected:', {
        event1: element1Info,
        event2: element2Info,
        isLabelFormControlPair,
        hasCommonContent
      });
    }
    
    return isLabelFormControlPair && hasCommonContent;
  } catch (error) {
    console.debug('Error checking label-input pair:', error);
    return false;
  }
}

/**
 * Extracts common ID patterns between two element info strings
 */
function extractCommonId(element1Info, element2Info) {
  // Look for common ID patterns like "field0", "radio_", etc.
  const idPatterns = [
    'field0', 'field1', 'field2', 'field3', 'field4', 'field5',
    'radio_', 'checkbox_', 'select_', 'input_'
  ];
  
  for (const pattern of idPatterns) {
    if (element1Info.includes(pattern) && element2Info.includes(pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts common text patterns between two element info strings
 */
function extractCommonText(element1Info, element2Info) {
  // Look for common text patterns
  const textPatterns = [
    'Discuss purchase options',
    'Inquiry Type',
    'Contact',
    'Sales',
    'Support'
  ];
  
  for (const pattern of textPatterns) {
    if (element1Info.includes(pattern) && element2Info.includes(pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Checks if an event is a duplicate of the most recent event
 * @param {Object} newEvent - The new event to check
 * @param {Array} existingEvents - Array of existing events
 * @returns {boolean} True if the event is a duplicate
 */
function checkForDuplicate(newEvent, existingEvents) {
  if (!existingEvents || existingEvents.length === 0) {
    return false;
  }
  
  // Get the most recent event
  const latestEvent = existingEvents[existingEvents.length - 1];
  
  // Compare key fields for new structure
  const sameAction = newEvent.action === latestEvent.action;
  
  // For click events, also compare the element to determine if it's truly a duplicate
  if (newEvent.action === 'click' && latestEvent.action === 'click') {
    const sameElement = newEvent.elements === latestEvent.elements;
    const sameData = JSON.stringify(newEvent.data) === JSON.stringify(latestEvent.data);
    
    // Add time-based threshold: only consider duplicates if events are within 100ms
    const timeDifference = newEvent.timestamp - latestEvent.timestamp;
    const isWithinTimeThreshold = timeDifference < 100; // 100ms threshold
    
    // Check for label-input pairs (common cause of duplicate clicks)
    const isLabelInputPair = checkLabelInputPair(newEvent, latestEvent);
    
    // Also check if both events are for the same element (common with label->input conversion)
    const isSameElementClick = sameElement && sameData && isWithinTimeThreshold;
    
    const isDuplicate = sameAction && (isSameElementClick || isLabelInputPair);
    
    if (isDuplicate) {
      console.debug('🔄 Duplicate click detected:', {
        newEvent: { action: newEvent.action, elements: newEvent.elements, data: newEvent.data, timestamp: newEvent.timestamp },
        latestEvent: { action: latestEvent.action, elements: latestEvent.elements, data: latestEvent.data, timestamp: latestEvent.timestamp },
        timeDifference: timeDifference
      });
    } else if (sameAction && sameElement && sameData && !isWithinTimeThreshold) {
      console.debug('🔄 Same element clicked but not duplicate (time threshold):', {
        timeDifference: timeDifference,
        threshold: 100
      });
    }
    
    return isDuplicate;
  }
  
  // For new structure, compare data arrays with time threshold
  if (Array.isArray(newEvent.data) && Array.isArray(latestEvent.data)) {
    const sameData = JSON.stringify(newEvent.data) === JSON.stringify(latestEvent.data);
    const timeDifference = newEvent.timestamp - latestEvent.timestamp;
    const isWithinTimeThreshold = timeDifference < 200; // 200ms threshold for non-click events
    
    const isDuplicate = sameAction && sameData && isWithinTimeThreshold;
    
    if (isDuplicate) {
      console.debug('🔄 Duplicate detected (new structure):', {
        newEvent: { action: newEvent.action, data: newEvent.data, timestamp: newEvent.timestamp },
        latestEvent: { action: latestEvent.action, data: latestEvent.data, timestamp: latestEvent.timestamp },
        timeDifference: timeDifference
      });
    }
    
    return isDuplicate;
  }
  
  // For old structure compatibility
  const sameDataType = newEvent.data?.type === latestEvent.data?.type;
  const sameDataValue = newEvent.data?.value === latestEvent.data?.value;
  const sameOldLabel = JSON.stringify(newEvent.label) === JSON.stringify(latestEvent.label);
  const sameOldValue = newEvent.value === latestEvent.value;
  
  const isDuplicate = sameAction && (
    (sameDataType && sameDataValue) || // New structure
    (sameOldLabel && sameOldValue)     // Old structure compatibility
  );
  
  if (isDuplicate) {
    console.debug('🔄 Duplicate detected (old structure):', {
      newEvent: { 
        action: newEvent.action, 
        data: newEvent.data,
        label: newEvent.label, 
        value: newEvent.value 
      },
      latestEvent: { 
        action: latestEvent.action, 
        data: latestEvent.data,
        label: latestEvent.label, 
        value: latestEvent.value 
      }
    });
  }
  
  return isDuplicate;
}

 