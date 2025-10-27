/**
 * URL utility functions for formatting and manipulation
 */

/**
 * Formats URL for display (shows domain + pathname)
 * @param {string} url - Full URL string
 * @returns {string} Formatted URL for display
 */
export function formatUrl(url) {
  if (!url) return 'N/A';
  
  try {
    const urlObj = new URL(url);
    return urlObj.hostname + urlObj.pathname;
  } catch (error) {
    console.warn('Error formatting URL:', error);
    return url; // Return original URL if parsing fails
  }
}

/**
 * Extracts domain from URL
 * @param {string} url - Full URL string
 * @returns {string} Domain name
 */
export function getDomain(url) {
  if (!url) return 'N/A';
  
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (error) {
    console.warn('Error extracting domain:', error);
    return 'Invalid URL';
  }
}

/**
 * Checks if URL is valid
 * @param {string} url - URL string to validate
 * @returns {boolean} True if URL is valid
 */
export function isValidUrl(url) {
  if (!url) return false;
  
  try {
    new URL(url);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Truncates URL for display with ellipsis
 * @param {string} url - Full URL string
 * @param {number} maxLength - Maximum length before truncation
 * @returns {string} Truncated URL
 */
export function truncateUrl(url, maxLength = 50) {
  if (!url) return 'N/A';
  
  if (url.length <= maxLength) {
    return url;
  }
  
  return url.substring(0, maxLength - 3) + '...';
}

/**
 * Gets URL without protocol for cleaner display
 * @param {string} url - Full URL string
 * @returns {string} URL without protocol
 */
export function getUrlWithoutProtocol(url) {
  if (!url) return 'N/A';
  
  try {
    const urlObj = new URL(url);
    return urlObj.hostname + urlObj.pathname + urlObj.search + urlObj.hash;
  } catch (error) {
    console.warn('Error removing protocol from URL:', error);
    return url;
  }
}
