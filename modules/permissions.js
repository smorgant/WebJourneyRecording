/*
 * Utility helpers for optional Chrome extension permissions.
 * Provides thin wrappers around chrome.permissions to keep all
 * dynamic permission prompts consistent and centralized.
 */

/**
 * Ensures the provided optional permissions/origins are granted.
 * Returns true when already granted or the user accepts the prompt.
 * Returns false when the user declines or the request fails.
 *
 * @param {Object} request - Permission request descriptor
 * @param {string[]} [request.permissions] - Optional permissions to request
 * @param {string[]} [request.origins] - Optional host permissions to request
 * @returns {Promise<boolean>} True if permission is granted
 */
export async function ensurePermissions(request = {}) {
  const permissions = Array.isArray(request.permissions) ? request.permissions.filter(Boolean) : [];
  const origins = Array.isArray(request.origins) ? request.origins.filter(Boolean) : [];

  if (permissions.length === 0 && origins.length === 0) {
    return true;
  }

  const descriptor = {};
  if (permissions.length > 0) {
    descriptor.permissions = permissions;
  }
  if (origins.length > 0) {
    descriptor.origins = origins;
  }

  try {
    const alreadyGranted = await chrome.permissions.contains(descriptor);
    if (alreadyGranted) {
      return true;
    }
    return await chrome.permissions.request(descriptor);
  } catch (error) {
    console.error('❌ ensurePermissions failed:', error);
    return false;
  }
}

/**
 * Requests per-origin host permission for the provided URL.
 * Only supports http/https URLs; returns false for other schemes.
 *
 * @param {string} url - The URL whose origin requires access
 * @returns {Promise<boolean>} True when permission is available
 */
export async function ensureOriginPermission(url) {
  if (typeof url !== 'string' || url.length === 0) {
    return false;
  }

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }

    const originPattern = `${parsed.origin}/*`;
    return ensurePermissions({ origins: [originPattern] });
  } catch (error) {
    console.warn('⚠️ Unable to parse URL for permission request:', url, error);
    return false;
  }
}

/**
 * Ensures the downloads permission is available.
 * @returns {Promise<boolean>} True when permission is granted
 */
export function ensureDownloadsPermission() {
  return ensurePermissions({ permissions: ['downloads'] });
}

/**
 * Ensures the system.display permission is available.
 * @returns {Promise<boolean>} True when permission is granted
 */
export function ensureSystemDisplayPermission() {
  return ensurePermissions({ permissions: ['system.display'] });
}
