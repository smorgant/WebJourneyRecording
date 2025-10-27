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
 *  Export manager module for the Web Journey Recorder extension.
 */

import { PDFDocument, rgb, StandardFonts } from '../libs/pdf-lib.esm.min.js';
import { getScreenshot, getExtractedElement } from './screenshotManager.js';
import { ensureDownloadsPermission } from './permissions.js';
import { formatDate } from '../popup/utils/index.js';

/**
 * Converts a blob to a data URL
 * @param {Blob} blob - The blob to convert
 * @returns {Promise<string>} Data URL string
 */
async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Converts base64 string to Uint8Array in a memory-efficient way
 * @param {string} base64 - Base64 string
 * @returns {Uint8Array} Byte array
 */
function base64ToUint8Array(base64) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Counts the number of steps (events) in a session
 * @param {Object} session - Session object
 * @returns {number} Number of steps
 */
function countSteps(session) {
  if (!session.data || !session.data.events) return 0;
  return session.data.events.length;
}

// Simple ZIP implementation using Web Streams API

// Storage keys
const EXPORT_HISTORY_KEY = 'webjourney_export_history';
const EXPORT_DB_NAME = 'webjourney_exports';
const EXPORT_DB_VERSION = 1;
const EXPORT_STORE_NAME = 'export_files';

/**
 * Creates a ZIP file containing multiple script files
 * @param {Array} scriptFiles - Array of script file objects
 * @param {string} exportId - Unique export identifier
 * @returns {Promise<Blob>} The ZIP file as a blob
 */
async function createZipFile(scriptFiles, exportId) {
  try {
    // Create a simple ZIP structure using the ZIP file format specification
    // This is a basic implementation that creates a valid ZIP file
    
    const zipEntries = [];
    let offset = 0;
    
    // Create a README file
    const readmeContent = `# Web Journey Recorder Export
# Export ID: ${exportId}
# Export Date: ${new Date().toISOString()}
# Total Sessions: ${scriptFiles.length}

This ZIP file contains ${scriptFiles.length} recording session(s) exported as JSON files with associated images.

Each .json file contains the recorded actions and references to image files in organized subfolders.
Screenshots and element images are stored as separate PNG files in session-specific folders for better organization.

Files included:
${scriptFiles.map((file, index) => `${index + 1}. ${file.name}`).join('\n')}

Folder Structure:
- JSON files: Session_1_Title.json, Session_2_Title.json, etc.
- Images: images/Session_1_Title/screenshot_[id].png, images/Session_1_Title/element_[id].png, etc.

Note: Images are organized in subfolders by session name and referenced by filename in the JSON files.
`;
    
    // Add README to entries
    const readmeBytes = new TextEncoder().encode(readmeContent);
    const readmeEntry = createZipEntry('README.txt', readmeBytes, offset);
    zipEntries.push(readmeEntry);
    offset += readmeEntry.compressedSize + 30; // 30 bytes for local file header
    
    // Add each file to entries (handles both text and binary content)
    scriptFiles.forEach((file) => {
      let fileBytes;
      
      // Check if content is already bytes (for images) or text (for JSON)
      if (file.content instanceof Uint8Array) {
        fileBytes = file.content;
      } else {
        fileBytes = new TextEncoder().encode(file.content);
      }
      
      const fileEntry = createZipEntry(file.name, fileBytes, offset);
      zipEntries.push(fileEntry);
      offset += fileEntry.compressedSize + 30; // 30 bytes for local file header
    });
    
    // Create the ZIP file
    const zipBytes = createZipFileBytes(zipEntries);
    
    return new Blob([zipBytes], { type: 'application/zip' });
  } catch (error) {
    console.error('Error creating ZIP file:', error);
    throw error;
  }
}

/**
 * Creates a ZIP entry for a single file
 * @param {string} filename - The filename
 * @param {Uint8Array} data - The file data
 * @param {number} offset - The offset in the ZIP file
 * @returns {Object} ZIP entry information
 */
function createZipEntry(filename, data, offset) {
  // Simple compression (no actual compression, just store)
  const compressedSize = data.length;
  const uncompressedSize = data.length;
  
  return {
    filename,
    data,
    offset,
    compressedSize,
    uncompressedSize,
    crc32: calculateCRC32(data)
  };
}

/**
 * Calculates CRC32 checksum for data
 * @param {Uint8Array} data - The data to checksum
 * @returns {number} CRC32 value
 */
function calculateCRC32(data) {
  let crc = 0xFFFFFFFF;
  const table = generateCRC32Table();
  
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 0xFF];
  }
  
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Generates CRC32 lookup table
 * @returns {Uint32Array} CRC32 table
 */
function generateCRC32Table() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = ((c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
    }
    table[i] = c;
  }
  return table;
}

/**
 * Creates the complete ZIP file bytes
 * @param {Array} entries - Array of ZIP entries
 * @returns {Uint8Array} Complete ZIP file bytes
 */
function createZipFileBytes(entries) {
  const chunks = [];
  let centralDirectorySize = 0;
  let centralDirectoryOffset = 0;
  
  // Add local file headers and file data
  entries.forEach(entry => {
    const localHeader = createLocalFileHeader(entry);
    chunks.push(localHeader);
    chunks.push(entry.data);
    centralDirectorySize += 46 + entry.filename.length; // Central directory entry size
  });
  
  centralDirectoryOffset = chunks.reduce((total, chunk) => total + chunk.length, 0);
  
  // Add central directory
  entries.forEach(entry => {
    const centralEntry = createCentralDirectoryEntry(entry, centralDirectoryOffset);
    chunks.push(centralEntry);
    centralDirectoryOffset += entry.data.length + 30; // Move to next entry
  });
  
  // Add end of central directory
  const endOfCentralDirectory = createEndOfCentralDirectory(entries.length, centralDirectorySize, centralDirectoryOffset);
  chunks.push(endOfCentralDirectory);
  
  // Combine all chunks
  const totalSize = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const result = new Uint8Array(totalSize);
  let offset = 0;
  
  chunks.forEach(chunk => {
    result.set(chunk, offset);
    offset += chunk.length;
  });
  
  return result;
}

/**
 * Creates a local file header for a ZIP entry
 * @param {Object} entry - ZIP entry
 * @returns {Uint8Array} Local file header bytes
 */
function createLocalFileHeader(entry) {
  const header = new Uint8Array(30);
  const view = new DataView(header.buffer);
  
  // Local file header signature (0x04034b50)
  view.setUint32(0, 0x04034b50, true);
  
  // Version needed to extract
  view.setUint16(4, 0x0A, true);
  
  // General purpose bit flag
  view.setUint16(6, 0, true);
  
  // Compression method (0 = stored)
  view.setUint16(8, 0, true);
  
  // Last mod file time
  view.setUint16(10, 0, true);
  
  // Last mod file date
  view.setUint16(12, 0, true);
  
  // CRC-32
  view.setUint32(14, entry.crc32, true);
  
  // Compressed size
  view.setUint32(18, entry.compressedSize, true);
  
  // Uncompressed size
  view.setUint32(22, entry.uncompressedSize, true);
  
  // Filename length
  view.setUint16(26, entry.filename.length, true);
  
  // Extra field length
  view.setUint16(28, 0, true);
  
  // Add filename
  const filenameBytes = new TextEncoder().encode(entry.filename);
  const result = new Uint8Array(30 + filenameBytes.length);
  result.set(header, 0);
  result.set(filenameBytes, 30);
  
  return result;
}

/**
 * Creates a central directory entry for a ZIP entry
 * @param {Object} entry - ZIP entry
 * @param {number} offset - Offset to the local file header
 * @returns {Uint8Array} Central directory entry bytes
 */
function createCentralDirectoryEntry(entry, offset) {
  const header = new Uint8Array(46);
  const view = new DataView(header.buffer);
  
  // Central directory file header signature (0x02014b50)
  view.setUint32(0, 0x02014b50, true);
  
  // Version made by
  view.setUint16(4, 0x0314, true);
  
  // Version needed to extract
  view.setUint16(6, 0x0A, true);
  
  // General purpose bit flag
  view.setUint16(8, 0, true);
  
  // Compression method (0 = stored)
  view.setUint16(10, 0, true);
  
  // Last mod file time
  view.setUint16(12, 0, true);
  
  // Last mod file date
  view.setUint16(14, 0, true);
  
  // CRC-32
  view.setUint32(16, entry.crc32, true);
  
  // Compressed size
  view.setUint32(20, entry.compressedSize, true);
  
  // Uncompressed size
  view.setUint32(24, entry.uncompressedSize, true);
  
  // Filename length
  view.setUint16(28, entry.filename.length, true);
  
  // Extra field length
  view.setUint16(30, 0, true);
  
  // File comment length
  view.setUint16(32, 0, true);
  
  // Disk number start
  view.setUint16(34, 0, true);
  
  // Internal file attributes
  view.setUint16(36, 0, true);
  
  // External file attributes
  view.setUint32(38, 0, true);
  
  // Relative offset of local header
  view.setUint32(42, offset, true);
  
  // Add filename
  const filenameBytes = new TextEncoder().encode(entry.filename);
  const result = new Uint8Array(46 + filenameBytes.length);
  result.set(header, 0);
  result.set(filenameBytes, 46);
  
  return result;
}

/**
 * Creates the end of central directory record
 * @param {number} entryCount - Number of entries
 * @param {number} centralDirSize - Size of central directory
 * @param {number} centralDirOffset - Offset to central directory
 * @returns {Uint8Array} End of central directory bytes
 */
function createEndOfCentralDirectory(entryCount, centralDirSize, centralDirOffset) {
  const header = new Uint8Array(22);
  const view = new DataView(header.buffer);
  
  // End of central directory signature (0x06054b50)
  view.setUint32(0, 0x06054b50, true);
  
  // Number of this disk
  view.setUint16(4, 0, true);
  
  // Number of the disk with the start of the central directory
  view.setUint16(6, 0, true);
  
  // Total number of entries in the central directory on this disk
  view.setUint16(8, entryCount, true);
  
  // Total number of entries in the central directory
  view.setUint16(10, entryCount, true);
  
  // Size of the central directory
  view.setUint32(12, centralDirSize, true);
  
  // Offset of start of central directory with respect to the starting disk number
  view.setUint32(16, centralDirOffset, true);
  
  // ZIP file comment length
  view.setUint16(20, 0, true);
  
  return header;
}

/**
 * Downloads a file using Chrome downloads API
 * @param {Blob} blob - The file blob to download
 * @param {string} filename - The filename for the download
 * @returns {Promise<void>}
 */
export async function downloadFile(blob, filename) {
  // Permission is already granted in the popup before this function is called
  return new Promise((resolve, reject) => {
    // Convert blob to data URL since URL.createObjectURL is not available in service workers
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      
      chrome.downloads.download({
        url: dataUrl,
        filename: filename,
        saveAs: true
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(downloadId);
        }
      });
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file data'));
    };
    
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates PDF document using pdf-lib with detailed test case information
 * @param {Array} sessions - Sessions to include in the PDF
 * @returns {Promise<Uint8Array>} PDF document as bytes
 */
async function generatePdfDocument(sessions) {
  // Create a new PDF document
  const pdfDoc = await PDFDocument.create();
  
  // Get fonts
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  
  // Define colors
  const blue = rgb(0.16, 0.5, 0.73); // #2980b9
  const darkGray = rgb(0.2, 0.2, 0.2); // #333
  const lightGray = rgb(0.6, 0.6, 0.6); // #999
  const lightBlue = rgb(0.95, 0.95, 0.95); // #f8f9fa
  const sectionBlue = rgb(0.9, 0.95, 1); // Light blue for section headers
  
  // Page dimensions
  const pageWidth = 595.28; // A4 width in points
  const pageHeight = 841.89; // A4 height in points
  const margin = 50;
  const contentWidth = pageWidth - (margin * 2);
  
  let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let yPosition = pageHeight - margin;
  
  // Helper function to check if we need a new page
  const needsNewPage = (requiredHeight) => {
    return yPosition - requiredHeight < margin + 50; // Leave space for footer
  };
  
  // Helper function to add a new page
  const addNewPage = () => {
    currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
    yPosition = pageHeight - margin;
  };
  
  // Helper function to draw text with word wrapping
  const drawTextWithWrap = (text, x, y, maxWidth, fontSize, fontType, color) => {
    // Safety check for very long text
    if (!text || text.length > 10000) {
      text = text ? text.substring(0, 10000) + '...' : 'N/A';
    }
    
    const words = text.split(' ');
    let line = '';
    let currentY = y;
    let lineCount = 0;
    const maxLines = 50; // Prevent infinite loops
    
    for (const word of words) {
      if (lineCount >= maxLines) {
        currentPage.drawText(line + '...', {
          x: x,
          y: currentY,
          size: fontSize,
          font: fontType,
          color: color,
        });
        break;
      }
      
      const testLine = line + (line ? ' ' : '') + word;
      const textWidth = fontType.widthOfTextAtSize(testLine, fontSize);
      
      if (textWidth > maxWidth && line) {
        currentPage.drawText(line, {
          x: x,
          y: currentY,
          size: fontSize,
          font: fontType,
          color: color,
        });
        line = word;
        currentY -= fontSize + 2;
        lineCount++;
      } else {
        line = testLine;
      }
    }
    
    if (line && lineCount < maxLines) {
      currentPage.drawText(line, {
        x: x,
        y: currentY,
        size: fontSize,
        font: fontType,
        color: color,
      });
    }
    
    return currentY;
  };
  
  // Add title page
  currentPage.drawText('Test Cases Export', {
    x: margin,
    y: yPosition,
    size: 28,
    font: boldFont,
    color: darkGray,
  });
  yPosition -= 50;
  
  // Add export info
  const exportDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  
  currentPage.drawText(`Generated on: ${exportDate}`, {
    x: margin,
    y: yPosition,
    size: 14,
    font: font,
    color: lightGray,
  });
  yPosition -= 30;
  
  currentPage.drawText(`Total Test Cases: ${sessions.length}`, {
    x: margin,
    y: yPosition,
    size: 14,
    font: font,
    color: lightGray,
  });
  yPosition -= 30;
  
  // Process each session
  const maxSessions = 50; // Safety limit
  const sessionsToProcess = sessions.slice(0, maxSessions);
  
  // Add warning if we're limiting the export
  if (sessions.length > maxSessions) {
    currentPage.drawText(`Note: Export limited to first ${maxSessions} test cases for performance`, {
      x: margin,
      y: yPosition,
      size: 12,
      font: font,
      color: rgb(0.8, 0.4, 0), // Orange color for warning
    });
    yPosition -= 30;
  }
  
  yPosition -= 30;
  
  for (let sessionIndex = 0; sessionIndex < sessionsToProcess.length; sessionIndex++) {
    const session = sessionsToProcess[sessionIndex];
    
    // Add section separator if not first session
    if (sessionIndex > 0) {
      if (needsNewPage(80)) {
        addNewPage();
      }
      
      // Draw separator line
      currentPage.drawLine({
        start: { x: margin, y: yPosition },
        end: { x: margin + contentWidth, y: yPosition },
        thickness: 2,
        color: blue,
      });
      yPosition -= 20;
    }
    
    // Test Case Basic Information Section
    if (needsNewPage(120)) {
      addNewPage();
    }
    
    // Section header background
    currentPage.drawRectangle({
      x: margin,
      y: yPosition - 30,
      width: contentWidth,
      height: 30,
      color: sectionBlue,
    });
    
    // Section title
    currentPage.drawText(`Test Case ${sessionIndex + 1}: ${session.title || 'Untitled Session'}`, {
      x: margin + 10,
      y: yPosition - 20,
      size: 16,
      font: boldFont,
      color: darkGray,
    });
    yPosition -= 50;
    
    // Basic information table
    const basicInfo = [
      ['Test Case Name:', session.title || 'Untitled Session'],
      ['Number of Actions:', countSteps(session).toString()],
      ['Created:', formatDate(session.createdDate, 'long')],
      ['Updated:', formatDate(session.updatedDate, 'long')],
      ['Start URL:', session.url || 'N/A']
    ];
    
    basicInfo.forEach(([label, value]) => {
      if (needsNewPage(25)) {
        addNewPage();
      }
      
      // Draw label
      currentPage.drawText(label, {
        x: margin + 20,
        y: yPosition,
        size: 12,
        font: boldFont,
        color: darkGray,
      });
      
      // Draw value on the same line, truncate if too long
      const valueX = margin + 150;
      const maxValueWidth = contentWidth - 170;
      let displayValue = value;
      
      // Truncate value if it would exceed the available width
      const labelWidth = boldFont.widthOfTextAtSize(label, 12);
      const availableWidth = maxValueWidth - labelWidth;
      
      if (font.widthOfTextAtSize(value, 12) > availableWidth) {
        // Find the maximum characters that fit
        let truncatedValue = value;
        while (font.widthOfTextAtSize(truncatedValue + '...', 12) > availableWidth && truncatedValue.length > 0) {
          truncatedValue = truncatedValue.substring(0, truncatedValue.length - 1);
        }
        displayValue = truncatedValue + '...';
      }
      
      currentPage.drawText(displayValue, {
        x: valueX,
        y: yPosition,
        size: 12,
        font: font,
        color: darkGray,
      });
      
      yPosition -= 18; // Move to next line
    });
    
    yPosition -= 20;
    
    // Steps Section
    if (session.data && session.data.events && session.data.events.length > 0) {
      if (needsNewPage(60)) {
        addNewPage();
      }
      
      // Steps section header
      currentPage.drawText('Test Steps:', {
        x: margin,
        y: yPosition,
        size: 14,
        font: boldFont,
        color: blue,
      });
      yPosition -= 30;
      
      // Process each step
      const maxEvents = 200; // Safety limit per session
      const eventsToProcess = session.data.events.slice(0, maxEvents);
      
      for (let stepIndex = 0; stepIndex < eventsToProcess.length; stepIndex++) {
        const event = eventsToProcess[stepIndex];
        
        // Check if we need a new page for this step
        const stepHeight = 80; // Approximate height per step
        if (needsNewPage(stepHeight)) {
          addNewPage();
        }
        
        // Step header
        currentPage.drawText(`Step ${stepIndex + 1}:`, {
          x: margin + 20,
          y: yPosition,
          size: 12,
          font: boldFont,
          color: darkGray,
        });
        yPosition -= 20;
        
        // Action type
        currentPage.drawText(`Action: ${event.action || 'Unknown'}`, {
          x: margin + 40,
          y: yPosition,
          size: 11,
          font: font,
          color: darkGray,
        });
        yPosition -= 15;
        
        // Element information - show cropped element image if available
        let hasElementImage = false;
        console.log(`🔍 PDF Export - Processing event ${stepIndex + 1}:`, {
          action: event.action,
          hasData: !!event.data,
          dataLength: event.data ? event.data.length : 0,
          data: event.data,
          hasElements: !!event.elements,
          hasElementSelectors: !!event.elementSelectors,
          extractedElement: event.extractedElement
        });
        
        if (event.data && Array.isArray(event.data)) {
          // Look for element data in the event data array
          const elementData = event.data.find(item => item.type === 'element');
          console.log(`🔍 PDF Export - Found element data:`, elementData);
          
          if (elementData && elementData.value) {
            try {
              // Get the extracted element image
              console.log(`🔍 PDF Export - Attempting to get extracted element with ID:`, elementData.value);
              const extractedElement = await getExtractedElement(elementData.value);
              console.log(`🔍 PDF Export - Retrieved extracted element:`, {
                id: elementData.value,
                hasData: !!extractedElement?.data,
                boundingBox: extractedElement?.boundingBox,
                elementType: extractedElement?.elementType,
                fullObject: extractedElement
              });
              
              if (extractedElement && extractedElement.data) {
                // Convert blob to data URL
                const elementDataUrl = await blobToDataUrl(extractedElement.data);
                
                // Extract base64 data from data URL
                const base64Data = elementDataUrl.split(',')[1];
                
                // Check if base64 data is too large (safety check)
                if (base64Data.length > 5 * 1024 * 1024) { // 5MB limit for element images
                  console.warn('Element image too large, skipping:', elementData.value);
                  currentPage.drawText(`Cropped Element: Image too large to embed`, {
                    x: margin + 40,
                    y: yPosition,
                    size: 10,
                    font: font,
                    color: lightGray,
                  });
                  yPosition -= 15;
                } else {
                  // Convert base64 to bytes efficiently
                  const imageBytes = base64ToUint8Array(base64Data);
                  
                  // Embed image in PDF
                  const elementImage = await pdfDoc.embedPng(imageBytes);
                  
                  // Calculate image dimensions (smaller than screenshots)
                  const maxWidth = 120;
                  const maxHeight = 80;
                  const imageWidth = elementImage.width;
                  const imageHeight = elementImage.height;
                  
                  let displayWidth = imageWidth;
                  let displayHeight = imageHeight;
                  
                  // Scale down if too large
                  if (displayWidth > maxWidth) {
                    displayHeight = (displayHeight * maxWidth) / displayWidth;
                    displayWidth = maxWidth;
                  }
                  if (displayHeight > maxHeight) {
                    displayWidth = (displayWidth * maxHeight) / displayHeight;
                    displayHeight = maxHeight;
                  }
                  
                  // Check if we need a new page for the element image
                  if (needsNewPage(displayHeight + 30)) {
                    addNewPage();
                  }
                  
                  // Add label for cropped element image
                  currentPage.drawText(`Cropped Element:`, {
                    x: margin + 40,
                    y: yPosition,
                    size: 10,
                    font: boldFont,
                    color: blue,
                  });
                  yPosition -= 15;
                  
                  // Draw element image
                  currentPage.drawImage(elementImage, {
                    x: margin + 40,
                    y: yPosition - displayHeight,
                    width: displayWidth,
                    height: displayHeight,
                  });
                  
                  yPosition -= displayHeight + 10;
                  hasElementImage = true;
                }
              } else {
                currentPage.drawText(`Cropped Element: Image not available`, {
                  x: margin + 40,
                  y: yPosition,
                  size: 10,
                  font: font,
                  color: lightGray,
                });
                yPosition -= 15;
              }
            } catch (error) {
              console.warn('Error embedding element image:', error);
              currentPage.drawText(`Cropped Element: Error loading image`, {
                x: margin + 40,
                y: yPosition,
                size: 10,
                font: font,
                color: lightGray,
              });
              yPosition -= 15;
            }
          }
        }
        
        // Fallback to text element info if no image available
        if (!hasElementImage && (event.elements || event.elementSelectors)) {
          const elementInfo = event.elements || event.elementSelectors;
          const elementText = typeof elementInfo === 'string' ? elementInfo : JSON.stringify(elementInfo);
          currentPage.drawText(`Element Info: ${elementText}`, {
            x: margin + 40,
            y: yPosition,
            size: 10,
            font: font,
            color: lightGray,
          });
          yPosition -= 15;
        }
        
        // Debug info - show when no cropped element is found
        if (!hasElementImage && event.data && Array.isArray(event.data)) {
          const hasElementData = event.data.some(item => item.type === 'element');
          if (!hasElementData) {
            console.log(`🔍 PDF Export - No element data found in event ${stepIndex + 1}, data:`, event.data);
            currentPage.drawText(`Debug: No cropped element data found (${event.data.length} data items)`, {
              x: margin + 40,
              y: yPosition,
              size: 9,
              font: font,
              color: rgb(0.8, 0.4, 0), // Orange color for debug info
            });
            yPosition -= 12;
          }
        }
        
        // URL
        if (event.url) {
          currentPage.drawText(`URL: ${event.url}`, {
            x: margin + 40,
            y: yPosition,
            size: 10,
            font: font,
            color: lightGray,
          });
          yPosition -= 15;
        }
        
        // Screenshot handling
        if (event.screenshot) {
          try {
            // Get screenshot from IndexedDB
            const screenshotData = await getScreenshot(event.screenshot);
            if (screenshotData && screenshotData.data) {
              // Convert blob to data URL
              const dataUrl = await blobToDataUrl(screenshotData.data);
              
              // Extract base64 data from data URL
              const base64Data = dataUrl.split(',')[1];
              
              // Check if base64 data is too large (safety check)
              if (base64Data.length > 10 * 1024 * 1024) { // 10MB limit
                console.warn('Screenshot too large, skipping:', event.screenshot);
                currentPage.drawText(`Full Screenshot: Too large to embed (${event.screenshot})`, {
                  x: margin + 40,
                  y: yPosition,
                  size: 10,
                  font: font,
                  color: lightGray,
                });
                yPosition -= 15;
              } else {
                // Convert base64 to bytes efficiently
                const imageBytes = base64ToUint8Array(base64Data);
                
                // Embed image in PDF
                const image = await pdfDoc.embedPng(imageBytes);
                
                // Calculate image dimensions (max width 200px, maintain aspect ratio)
                const maxWidth = 200;
                const maxHeight = 150;
                const imageWidth = image.width;
                const imageHeight = image.height;
                
                let displayWidth = imageWidth;
                let displayHeight = imageHeight;
                
                // Scale down if too large
                if (displayWidth > maxWidth) {
                  displayHeight = (displayHeight * maxWidth) / displayWidth;
                  displayWidth = maxWidth;
                }
                if (displayHeight > maxHeight) {
                  displayWidth = (displayWidth * maxHeight) / displayHeight;
                  displayHeight = maxHeight;
                }
                
                // Check if we need a new page for the screenshot
                if (needsNewPage(displayHeight + 30)) {
                  addNewPage();
                }
                
                // Add label for screenshot
                currentPage.drawText(`Full Screenshot:`, {
                  x: margin + 40,
                  y: yPosition,
                  size: 10,
                  font: boldFont,
                  color: blue,
                });
                yPosition -= 15;
                
                // Draw screenshot
                currentPage.drawImage(image, {
                  x: margin + 40,
                  y: yPosition - displayHeight,
                  width: displayWidth,
                  height: displayHeight,
                });
                
                yPosition -= displayHeight + 10;
              }
            } else {
              // Screenshot not found
              currentPage.drawText(`Full Screenshot: Not available (${event.screenshot})`, {
                x: margin + 40,
                y: yPosition,
                size: 10,
                font: font,
                color: lightGray,
              });
              yPosition -= 15;
            }
          } catch (error) {
            console.warn('Error embedding screenshot:', error);
            currentPage.drawText(`Full Screenshot: Error loading (${event.screenshot})`, {
              x: margin + 40,
              y: yPosition,
              size: 10,
              font: font,
              color: lightGray,
            });
            yPosition -= 15;
          }
        }
        
        yPosition -= 10;
      }
    } else {
      // No steps available
      if (needsNewPage(30)) {
        addNewPage();
      }
      
      currentPage.drawText('No test steps recorded for this session.', {
        x: margin + 20,
        y: yPosition,
        size: 12,
        font: font,
        color: lightGray,
      });
      yPosition -= 30;
    }
    
    yPosition -= 20;
  }
  
  // Return PDF as bytes
  return await pdfDoc.save();
}

/**
 * Generates PDF export for selected recording sessions
 * @param {Array} sessions - Sessions selected for export
 * @returns {Promise<{success: boolean, message?: string, error?: string}>}
 */
export async function exportSessionsAsPdf(sessions = []) {
  try {
    console.log(`📄 Starting PDF export for ${sessions.length} session(s).`);
    
    // Test if getExtractedElement function is working in service worker context
    console.log(`🔍 PDF Export - Testing getExtractedElement function availability:`, typeof getExtractedElement);
    
    if (!sessions || sessions.length === 0) {
      return {
        success: false,
        error: 'No sessions selected for export.'
      };
    }

    // Generate PDF document using pdf-lib
    const pdfBytes = await generatePdfDocument(sessions);
    
    // Generate filename with timestamp
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const filename = `Test_Cases_Export_${timestamp}.pdf`;
    
    // Convert PDF bytes to blob and then to data URL
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const dataUrl = await blobToDataUrl(blob);

    // Permission is already granted in the popup before this function is called
    await chrome.downloads.download({
      url: dataUrl,
      filename: filename,
      saveAs: true
    });
    
    console.log(`✅ PDF export completed successfully: ${filename}`);
    
    return {
      success: true,
      message: `PDF exported successfully as ${filename}`,
      filename: filename
    };
    
  } catch (error) {
    console.error('❌ Error during PDF export:', error);
    return {
      success: false,
      error: `PDF export failed: ${error.message}`
    };
  }
}

/**
 * Generates JSON export for selected recording sessions as a ZIP file
 * @param {Array} sessions - Sessions selected for export
 * @returns {Promise<{success: boolean, message?: string, error?: string}>}
 */
export async function exportSessionsAsJson(sessions = []) {
  try {
    console.log(`📦 Starting JSON ZIP export for ${sessions.length} session(s).`);
    
    if (!sessions || sessions.length === 0) {
      return {
        success: false,
        error: 'No sessions selected for export.'
      };
    }

    // Generate timestamp for export
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const exportId = `json_export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Create files array for ZIP (JSON files + image files)
    const zipFiles = [];
    const imageMap = new Map(); // Track unique images to avoid duplicates
    
    // Process each session
    for (let sessionIndex = 0; sessionIndex < sessions.length; sessionIndex++) {
      const session = sessions[sessionIndex];
      
      // Create session-specific folder name
      const sessionFolderName = `Session_${sessionIndex + 1}_${session.title ? session.title.replace(/[^a-zA-Z0-9]/g, '_') : 'Untitled'}`;
      
      // Generate JSON structure for this session and collect images
      const { sessionData, images } = await generateSessionJsonWithImages(session, sessionFolderName, imageMap);
      
      // Create JSON filename
      const jsonFilename = `${sessionFolderName}.json`;
      
      // Add JSON file to ZIP
      zipFiles.push({
        name: jsonFilename,
        content: JSON.stringify(sessionData, null, 2)
      });
      
      // Add image files to ZIP
      images.forEach(image => {
        zipFiles.push(image);
      });
    }
    
    // Create ZIP file with all JSON and image files
    const zipFile = await createZipFile(zipFiles, exportId);
    
    // Generate filename
    const filename = `Test_Cases_Export_${timestamp}.zip`;
    
    // Download the ZIP file
    await downloadFile(zipFile, filename);
    
    console.log(`✅ JSON ZIP export completed successfully: ${filename}`);
    
    return {
      success: true,
      message: `JSON ZIP export completed successfully: ${filename}`,
      filename: filename,
      sessionCount: sessions.length
    };
    
  } catch (error) {
    console.error('❌ Error during JSON ZIP export:', error);
    return {
      success: false,
      error: `JSON ZIP export failed: ${error.message}`
    };
  }
}

/**
 * Generates JSON structure for a single session for ZIP export with separate image files
 * @param {Object} session - Session to export
 * @param {string} sessionFolderName - Folder name for this session
 * @param {Map} imageMap - Map to track unique images and avoid duplicates
 * @returns {Promise<{sessionData: Object, images: Array}>} JSON structure and image files
 */
async function generateSessionJsonWithImages(session, sessionFolderName, imageMap) {
  const sessionData = {
    metadata: {
      sessionId: session.id,
      title: session.title || 'Untitled Session',
      createdDate: session.createdDate,
      updatedDate: session.updatedDate,
      startUrl: session.url || null,
      totalSteps: countSteps(session),
      exportDate: new Date().toISOString()
    },
    steps: []
  };
  
  const images = [];
  
  // Process each step/event
  if (session.data && session.data.events && session.data.events.length > 0) {
    const maxEvents = 200; // Safety limit per session
    const eventsToProcess = session.data.events.slice(0, maxEvents);
    
    for (let stepIndex = 0; stepIndex < eventsToProcess.length; stepIndex++) {
      const event = eventsToProcess[stepIndex];
      
      const stepData = {
        stepNumber: stepIndex + 1,
        action: event.action || 'Unknown',
        timestamp: event.timestamp,
        url: event.url || null,
        screenshot: null,
        element: null
      };
      
      // Handle screenshot - create separate image file
      if (event.screenshot) {
        try {
          const screenshotData = await getScreenshot(event.screenshot);
          if (screenshotData && screenshotData.data) {
            // Create unique filename for screenshot with session subfolder
            const screenshotFilename = `images/${sessionFolderName}/screenshot_${event.screenshot}.png`;
            
            // Check if we already have this image
            if (!imageMap.has(event.screenshot)) {
              // Convert blob to bytes for ZIP
              const imageBytes = await blobToBytes(screenshotData.data);
              
              // Add to image map to avoid duplicates
              imageMap.set(event.screenshot, screenshotFilename);
              
              // Add image file to ZIP
              images.push({
                name: screenshotFilename,
                content: imageBytes
              });
            }
            
            // Reference the image file in JSON
            stepData.screenshot = {
              filename: imageMap.get(event.screenshot),
              originalId: event.screenshot
            };
          }
        } catch (error) {
          console.warn('Error processing screenshot:', error);
          stepData.screenshot = { error: 'Failed to load screenshot' };
        }
      }
      
      // Handle element image - create separate image file
      if (event.data && Array.isArray(event.data)) {
        const elementData = event.data.find(item => item.type === 'element');
        if (elementData && elementData.value) {
          try {
            const extractedElement = await getExtractedElement(elementData.value);
            if (extractedElement && extractedElement.data) {
              // Create unique filename for element image with session subfolder
              const elementFilename = `images/${sessionFolderName}/element_${elementData.value}.png`;
              
              // Check if we already have this image
              if (!imageMap.has(elementData.value)) {
                // Convert blob to bytes for ZIP
                const imageBytes = await blobToBytes(extractedElement.data);
                
                // Add to image map to avoid duplicates
                imageMap.set(elementData.value, elementFilename);
                
                // Add image file to ZIP
                images.push({
                  name: elementFilename,
                  content: imageBytes
                });
              }
              
              // Reference the image file in JSON
              stepData.element = {
                filename: imageMap.get(elementData.value),
                originalId: elementData.value,
                boundingBox: extractedElement.boundingBox || null,
                elementType: extractedElement.elementType || null
              };
            }
          } catch (error) {
            console.warn('Error processing element image:', error);
            stepData.element = { error: 'Failed to load element image' };
          }
        }
      }
      
      // Fallback to text element info if no image available
      if (!stepData.element && (event.elements || event.elementSelectors)) {
        const elementInfo = event.elements || event.elementSelectors;
        stepData.element = {
          textInfo: typeof elementInfo === 'string' ? elementInfo : JSON.stringify(elementInfo)
        };
      }
      
      sessionData.steps.push(stepData);
    }
  }
  
  return { sessionData, images };
}

/**
 * Converts a blob to bytes (Uint8Array)
 * @param {Blob} blob - The blob to convert
 * @returns {Promise<Uint8Array>} Byte array
 */
async function blobToBytes(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(new Uint8Array(reader.result));
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

export default {
  exportSessionsAsPdf,
  exportSessionsAsJson
};
