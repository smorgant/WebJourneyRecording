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
 *  Popup notification module for the Web Journey Recorder extension.
 */

/**
 * Notifies popup about new events
 * @param {string} sessionId - The session ID
 * @param {Object} eventData - The event data
 * @returns {Promise<void>}
 */
export async function notifyPopupAboutNewEvent(sessionId, eventData) {
  try {
    // Send message to the popup using runtime messaging
    await chrome.runtime.sendMessage({
      action: 'newEventStored',
      sessionId: sessionId,
      eventData: eventData
    });
    console.log('📡 Notified popup about new event for session:', sessionId);
  } catch (error) {
    console.warn('⚠️ Could not notify popup about new event:', error);
    // This is expected if popup is not open or not ready
  }
}

/**
 * Notifies popup about updated events
 * @param {string} sessionId - The session ID
 * @param {Object} eventData - The updated event data
 * @returns {Promise<void>}
 */
export async function notifyPopupAboutUpdateEvent(sessionId, eventData) {
  try {
    // Send message to the popup using runtime messaging
    await chrome.runtime.sendMessage({
      action: 'updateEventStored',
      sessionId: sessionId,
      eventData: eventData
    });
    console.log('📡 Notified popup about updated event for session:', sessionId);
  } catch (error) {
    console.warn('⚠️ Could not notify popup about updated event:', error);
    // This is expected if popup is not open or not ready
  }
}

/**
 * Notifies popup about recording status changes
 * @param {Object} status - The recording status object
 * @returns {Promise<void>}
 */
export async function notifyPopupAboutStatusChange(status) {
  try {
    // Send message to the popup using runtime messaging
    await chrome.runtime.sendMessage({
      action: 'recordingStatusChanged',
      status: status
    });
    console.log('📡 Notified popup about recording status change:', status);
  } catch (error) {
    console.warn('⚠️ Could not notify popup about status change:', error);
    // This is expected if popup is not open or not ready
  }
}

/**
 * Notifies popup about deleted events
 * @param {string} sessionId - The session ID
 * @param {Array} deletedEventIds - Array of deleted event IDs
 * @returns {Promise<void>}
 */
export async function notifyPopupAboutDeletedEvent(sessionId, deletedEventIds) {
  try {
    // Send message to the popup using runtime messaging
    await chrome.runtime.sendMessage({
      action: 'eventsDeleted',
      sessionId: sessionId,
      deletedEventIds: deletedEventIds
    });
    console.log('📡 Notified popup about deleted events for session:', sessionId, deletedEventIds);
  } catch (error) {
    console.warn('⚠️ Could not notify popup about deleted events:', error);
    // This is expected if popup is not open or not ready
  }
} 