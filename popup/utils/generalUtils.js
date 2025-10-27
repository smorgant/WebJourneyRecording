/**
 * General utility functions
 */

/**
 * Converts base64 string to Uint8Array
 * @param {string} base64 - Base64 encoded string
 * @returns {Uint8Array} Decoded bytes
 */
export function base64ToUint8Array(base64) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Converts stored events to ActionList format
 * @param {Array} events - Array of event objects
 * @returns {Array} Formatted actions array
 */
export function convertEventsToActions(events) {
  if (!events || !Array.isArray(events)) {
    return [];
  }

  return events.map((event, index) => {
    // Handle new event structure (data as array)
    if (Array.isArray(event.data)) {
      return {
        id: event.id || `action-${event.timestamp || index}`,
        step: index + 1,
        action: event.action,
        data: event.data, // Keep the array structure
        screenshot: event.screenshot || null,
        url: event.url,
        tabId: event.tabId
      };
    }
    
    // Handle old event structure for backward compatibility
    return {
      id: event.id || `action-${event.timestamp || index}`,
      step: index + 1,
      action: event.action,
      type: event.type,
      label: {
        type: event.label?.type || 'text',
        value: event.label?.value || null
      },
      value: event.value || '',
      saved: event.saved || false,
      specialInfo: event.specialInfo || null,
      screenshot: null // Old structure doesn't have screenshots
    };
  });
}

/**
 * Debounces a function call
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @returns {Function} Debounced function
 */
export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Throttles a function call
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in milliseconds
 * @returns {Function} Throttled function
 */
export function throttle(func, limit) {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

/**
 * Generates a unique ID
 * @param {string} prefix - Optional prefix for the ID
 * @returns {string} Unique ID
 */
export function generateId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Safely parses JSON string
 * @param {string} jsonString - JSON string to parse
 * @param {*} defaultValue - Default value if parsing fails
 * @returns {*} Parsed object or default value
 */
export function safeJsonParse(jsonString, defaultValue = null) {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.warn('Error parsing JSON:', error);
    return defaultValue;
  }
}

/**
 * Safely stringifies object to JSON
 * @param {*} obj - Object to stringify
 * @param {string} defaultValue - Default value if stringifying fails
 * @returns {string} JSON string or default value
 */
export function safeJsonStringify(obj, defaultValue = '{}') {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    console.warn('Error stringifying JSON:', error);
    return defaultValue;
  }
}
