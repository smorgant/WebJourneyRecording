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
 *  Session management module for the Web Journey Recorder extension.
 */

// Storage key for recording sessions in Chrome local storage
const RECORDING_SESSIONS_KEY = 'webjourney_recording_sessions';

/**
 * Retrieves all recording sessions from Chrome local storage
 * @returns {Promise<Array>} Array of recording session objects
 */
export async function getRecordingSessions() {
  try {
    console.log('🔍 Fetching recording sessions from storage...');
    const result = await chrome.storage.local.get(RECORDING_SESSIONS_KEY);
    const sessions = result[RECORDING_SESSIONS_KEY] || [];
    console.log(`✅ Found ${sessions.length} recording sessions`);
    return sessions;
  } catch (error) {
    console.error('❌ Error getting recording sessions:', error);
    throw error;
  }
}

/**
 * Creates a new recording session and stores it in Chrome local storage
 * @param {string} title - Optional title for the recording session
 * @param {string} url - Optional URL where the recording was started
 * @returns {Promise<Object>} The newly created session object
 */
export async function createRecordingSession(title, url, framework = null) {
  try {
    console.log('📝 Creating new recording session...');
    const sessions = await getRecordingSessions();
    const newSession = {
      id: generateSessionId(),
      title: title || `Recording Session ${sessions.length + 1}`,
      url: url || null, // Store the URL where recording started
      framework: framework || null, // Reserved for backward compatibility
      createdDate: new Date().toISOString(),
      updatedDate: new Date().toISOString(),
      status: 'active', // active, paused, completed
      data: {} // recording data will be stored here
    };
    
    sessions.unshift(newSession); // Add to beginning of array
    await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: sessions });
    
    console.log('✅ Created new recording session:', newSession);
    return newSession;
  } catch (error) {
    console.error('❌ Error creating recording session:', error);
    throw error;
  }
}

/**
 * Deletes a recording session from Chrome local storage
 * @param {string} sessionId - The ID of the session to delete
 * @returns {Promise<void>}
 */
export async function deleteRecordingSession(sessionId) {
  try {
    console.log(`🗑️ Deleting recording session: ${sessionId}`);
    const sessions = await getRecordingSessions();
    const filteredSessions = sessions.filter(session => session.id !== sessionId);
    await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: filteredSessions });
    
    console.log('✅ Deleted recording session:', sessionId);
  } catch (error) {
    console.error('❌ Error deleting recording session:', error);
    throw error;
  }
}

/**
 * Updates an existing recording session with new data
 * @param {string} sessionId - The ID of the session to update
 * @param {Object} data - The data to update in the session
 * @returns {Promise<void>}
 */
export async function updateRecordingSession(sessionId, data) {
  try {
    console.log(`📝 Updating recording session: ${sessionId}`);
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(session => session.id === sessionId);
    
    if (sessionIndex === -1) {
      throw new Error('Session not found');
    }
    
    sessions[sessionIndex] = {
      ...sessions[sessionIndex],
      ...data,
      updatedDate: new Date().toISOString()
    };
    
    await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: sessions });
    
    console.log('✅ Updated recording session:', sessionId);
  } catch (error) {
    console.error('❌ Error updating recording session:', error);
    throw error;
  }
}

/**
 * Marks all events in a session as saved (kept for backward compatibility)
 * @param {string} sessionId - The ID of the session to update
 * @returns {Promise<Object>} Result with updated event count
 */
export async function markSessionEventsAsSaved(sessionId) {
  try {
    console.log(`💾 Marking events as saved for session: ${sessionId}`);
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(session => session.id === sessionId);
    
    if (sessionIndex === -1) {
      throw new Error('Session not found');
    }
    
    const session = sessions[sessionIndex];
    let updatedCount = 0;
    
    // Check if session has events and mark them as saved (backward compatibility only)
    if (session.data && session.data.events && Array.isArray(session.data.events)) {
      session.data.events = session.data.events.map(event => {
        // Only update old structure events that have saved field
        if (event.hasOwnProperty('saved') && !event.saved) {
          updatedCount++;
          return { ...event, saved: true };
        }
        return event;
      });
      
      // Update the session with modified events
      sessions[sessionIndex] = {
        ...session,
        updatedDate: new Date().toISOString()
      };
      
      await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: sessions });
      
      console.log(`✅ Marked ${updatedCount} events as saved for session: ${sessionId}`);
    }
    
    return { updatedCount, totalEvents: session.data?.events?.length || 0 };
  } catch (error) {
    console.error('❌ Error marking events as saved:', error);
    throw error;
  }
}

/**
 * Retrieves a specific recording session by ID
 * @param {string} sessionId - The ID of the session to retrieve
 * @returns {Promise<Object|null>} The session object or null if not found
 */
export async function getRecordingSession(sessionId) {
  try {
    console.log(`🔍 Fetching recording session: ${sessionId}`);
    const sessions = await getRecordingSessions();
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      console.log(`✅ Found recording session: ${sessionId}`);
      return session;
    } else {
      console.log(`❌ Recording session not found: ${sessionId}`);
      return null;
    }
  } catch (error) {
    console.error('❌ Error getting recording session:', error);
    throw error;
  }
}

/**
 * Reorders events in a recording session
 * @param {string} sessionId - The ID of the session
 * @param {Array<string>} eventIds - Array of event IDs in the new order
 * @returns {Promise<void>}
 */
export async function reorderSessionEvents(sessionId, eventIds) {
  try {
    console.log(`🔄 Reordering events for session: ${sessionId}`);
    console.log(`🔄 New order:`, eventIds);
    
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(s => s.id === sessionId);
    
    if (sessionIndex === -1) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    
    const session = sessions[sessionIndex];
    if (!session.data?.events) {
      throw new Error(`No events found in session: ${sessionId}`);
    }
    
    // Create a map of event ID to event for quick lookup
    const eventMap = new Map();
    session.data.events.forEach(event => {
      eventMap.set(event.id, event);
    });
    
    // Reorder events based on the provided order
    const reorderedEvents = [];
    eventIds.forEach((eventId, index) => {
      const event = eventMap.get(eventId);
      if (event) {
        // Update the order property if it exists, or add timestamp-based ordering
        const reorderedEvent = {
          ...event,
          order: index + 1,
          timestamp: event.timestamp || Date.now() + index // Ensure unique timestamps
        };
        reorderedEvents.push(reorderedEvent);
      } else {
        console.warn(`⚠️ Event not found: ${eventId}`);
      }
    });
    
    // Add any events that weren't in the reorder list (shouldn't happen in normal usage)
    session.data.events.forEach(event => {
      if (!eventIds.includes(event.id)) {
        console.warn(`⚠️ Event not in reorder list: ${event.id}`);
        reorderedEvents.push(event);
      }
    });
    
    // Update the session with reordered events
    sessions[sessionIndex] = {
      ...session,
      data: {
        ...session.data,
        events: reorderedEvents
      },
      updatedDate: new Date().toISOString()
    };
    
    await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: sessions });
    
    console.log(`✅ Reordered ${reorderedEvents.length} events for session: ${sessionId}`);
  } catch (error) {
    console.error('❌ Error reordering session events:', error);
    throw error;
  }
}

/**
 * Deletes an event from a recording session
 * @param {string} sessionId - The ID of the session
 * @param {string} eventId - The ID of the event to delete
 * @returns {Promise<void>}
 */
export async function deleteSessionEvent(sessionId, eventId) {
  try {
    console.log(`🗑️ Deleting event from session: ${sessionId}, event: ${eventId}`);
    
    const sessions = await getRecordingSessions();
    const sessionIndex = sessions.findIndex(s => s.id === sessionId);
    
    if (sessionIndex === -1) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    
    const session = sessions[sessionIndex];
    if (!session.data?.events) {
      throw new Error(`No events found in session: ${sessionId}`);
    }
    
    // Filter out the event to delete
    const updatedEvents = session.data.events.filter(event => event.id !== eventId);
    
    if (updatedEvents.length === session.data.events.length) {
      throw new Error(`Event not found: ${eventId}`);
    }
    
    // Update the session with filtered events
    sessions[sessionIndex] = {
      ...session,
      data: {
        ...session.data,
        events: updatedEvents
      },
      updatedDate: new Date().toISOString()
    };
    
    await chrome.storage.local.set({ [RECORDING_SESSIONS_KEY]: sessions });
    
    console.log(`✅ Deleted event ${eventId} from session: ${sessionId}`);
    console.log(`📊 Remaining events: ${updatedEvents.length}`);
  } catch (error) {
    console.error('❌ Error deleting session event:', error);
    throw error;
  }
}

/**
 * Generates a unique session ID using timestamp and random string
 * @returns {string} Unique session identifier
 */
function generateSessionId() {
  return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}
