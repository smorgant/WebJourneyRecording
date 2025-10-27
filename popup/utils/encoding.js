// Encoding utility functions using Vigenère cipher
import storageUtils from './storage.js';

export const encodingUtils = {
  // Alphabet constants for Vigenère cipher
  AL_START: 35,  // ASCII # (35) - matches Python implementation
  AL_SIZE: 126 - 35 + 1,  // 92 characters (# to ~)

  /**
   * Encode plaintext using Vigenère cipher over the alphabet [# (35) … ~ (126)]
   * @param {string} plain - Plaintext to encode
   * @param {string} key - Encryption key
   * @returns {string} Encoded text
   * Characters outside the alphabet range are passed unchanged
   */
  encodeText(plain, key) {
    const encoded = [];
    const keyLen = key.length;
    
    for (let i = 0; i < plain.length; i++) {
      const ch = plain[i];
      const p = ch.charCodeAt(0);
      
      // Only encode ASCII characters in range, pass others unchanged
      if (this.AL_START <= p && p <= 126) {
        const keyChar = key[i % keyLen];
        const k = keyChar.charCodeAt(0);
        
        if (!(this.AL_START <= k && k <= 126)) {
          throw new Error(`Key character ${keyChar} not in alphabet range.`);
        }
        
        // Convert to 0-indexed, add, wrap, convert back:
        const pi = p - this.AL_START;
        const ki = k - this.AL_START;
        const ci = (pi + ki) % this.AL_SIZE;
        encoded.push(String.fromCharCode(ci + this.AL_START));
      } else {
        // Pass characters outside range unchanged
        encoded.push(ch);
      }
    }
    
    return encoded.join('');
  },

  /**
   * Decode ciphertext using Vigenère cipher over the alphabet [# (35) … ~ (126)]
   * @param {string} cipher - Ciphertext to decode
   * @param {string} key - Encryption key
   * @returns {string} Decoded text
   * Characters outside the alphabet range are passed unchanged
   */
  decodeText(cipher, key) {
    const decoded = [];
    const keyLen = key.length;
    
    for (let i = 0; i < cipher.length; i++) {
      const ch = cipher[i];
      const c = ch.charCodeAt(0);
      
      // Only decode ASCII characters in range, pass others unchanged
      if (this.AL_START <= c && c <= 126) {
        const keyChar = key[i % keyLen];
        const k = keyChar.charCodeAt(0);
        
        if (!(this.AL_START <= k && k <= 126)) {
          throw new Error(`Key character ${keyChar} not in alphabet range.`);
        }
        
        // Convert to 0-indexed, subtract, wrap, convert back:
        const ci = c - this.AL_START;
        const ki = k - this.AL_START;
        const pi = (ci - ki + this.AL_SIZE) % this.AL_SIZE;
        decoded.push(String.fromCharCode(pi + this.AL_START));
      } else {
        // Pass characters outside range unchanged
        decoded.push(ch);
      }
    }
    
    return decoded.join('');
  },

  /**
   * Encode text using the stored encoding key
   * @param {string} plain - Plaintext to encode
   * @returns {Promise<string>} Encoded text
   */
  async encodeWithStoredKey(plain) {
    try {
      const key = await storageUtils.getEncodingKey();
      if (!key) {
        throw new Error('No encoding key available');
      }
      return this.encodeText(plain, key);
    } catch (error) {
      console.error('Error encoding with stored key:', error);
      throw error;
    }
  },

  /**
   * Decode text using the stored encoding key
   * @param {string} cipher - Ciphertext to decode
   * @returns {Promise<string>} Decoded text
   */
  async decodeWithStoredKey(cipher) {
    try {
      const key = await storageUtils.getEncodingKey();
      if (!key) {
        throw new Error('No encoding key available');
      }
      return this.decodeText(cipher, key);
    } catch (error) {
      console.error('Error decoding with stored key:', error);
      throw error;
    }
  },

  /**
   * Encode an object by converting it to JSON first
   * @param {Object} obj - Object to encode
   * @returns {Promise<string>} Encoded JSON string
   */
  async encodeObject(obj) {
    try {
      const jsonString = JSON.stringify(obj);
      return await this.encodeWithStoredKey(jsonString);
    } catch (error) {
      console.error('Error encoding object:', error);
      throw error;
    }
  },

  /**
   * Decode an object by decoding the string and parsing as JSON
   * @param {string} encodedData - Encoded data string
   * @returns {Promise<Object>} Decoded object
   */
  async decodeObject(encodedData) {
    try {
      const decodedString = await this.decodeWithStoredKey(encodedData);
      return JSON.parse(decodedString);
    } catch (error) {
      console.error('Error decoding object:', error);
      throw error;
    }
  },

  /**
   * Check if a string can be encoded (all characters are valid for encoding)
   * @param {string} text - Text to validate
   * @returns {boolean} True if all characters are in the encoding range
   */
  isValidAlphabet(text) {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (!(this.AL_START <= code && code <= 126)) {
        return false;
      }
    }
    return true;
  },

  /**
   * Check if a string contains any characters that will be passed unchanged
   * @param {string} text - Text to check
   * @returns {boolean} True if any characters are outside the encoding range
   */
  hasUnchangedCharacters(text) {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (!(this.AL_START <= code && code <= 126)) {
        return true;
      }
    }
    return false;
  },

  /**
   * Get the alphabet range as a string for reference
   * @returns {string} All valid characters for encoding
   */
  getAlphabet() {
    const chars = [];
    for (let i = this.AL_START; i <= 126; i++) {
      chars.push(String.fromCharCode(i));
    }
    return chars.join('');
  }
};

export default encodingUtils; 