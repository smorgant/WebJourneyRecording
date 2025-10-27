(function () {
  'use strict';

  console.log('🎯 Recording control injected successfully.');

  // Global variables
  let controlBar = null;
  let controlBarVisible = false;

  // Create CSS styles for Shadow DOM
  function createControlBarStyles() {
    return `
      <style>
        .webjourney-control-bar {
          position: fixed;
          top: 0;
          left: 50%;
          transform: translateX(-50%);
          z-index: 2147483647;
          background: #3f2b56;
          backdrop-filter: blur(14px);
          border-radius: 0 0 14px 14px;
          border: 1px solid rgba(126, 87, 197, 0.4);
          padding: 4px 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          font-size: 13px;
          user-select: none;
          transition: box-shadow 0.2s ease, opacity 0.2s ease;
          min-width: 160px;
          max-width: calc(100vw - 16px);
          box-shadow: 0 6px 18px rgba(63, 43, 86, 0.35);
          visibility: visible;
          opacity: 1;
          pointer-events: auto;
          cursor: grab;
          touch-action: none;
        }

        .webjourney-control-bar:hover {
          box-shadow: 0 8px 24px rgba(63, 43, 86, 0.45);
        }

        .webjourney-control-bar.dragging {
          cursor: grabbing;
          box-shadow: 0 10px 28px rgba(63, 43, 86, 0.5);
        }

        .webjourney-control-bar.hidden {
          opacity: 0;
          pointer-events: none;
          transform: translateX(-50%) translateY(-100%);
        }

        .webjourney-control-button {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border: none;
          background: transparent;
          border-radius: 8px;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease, color 0.15s ease;
          color: rgba(255, 255, 255, 0.8);
          position: relative;
          padding: 0;
        }

        .webjourney-drag-handle {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          color: rgba(255, 255, 255, 0.6);
          cursor: grab;
          padding: 0;
        }

        .webjourney-drag-handle:active {
          cursor: grabbing;
        }

        .webjourney-drag-handle svg {
          width: 20px;
          height: 20px;
          fill: currentColor;
        }

        .webjourney-control-button:hover {
          background: rgba(126, 87, 197, 0.2);
          transform: scale(1.05);
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button:active {
          transform: scale(0.95);
        }

        .webjourney-control-button.selected {
          background: #7e57c5;
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button.recording {
          color: #ff6b6b;
        }

        .webjourney-control-button.recording:hover {
          background: rgba(255, 107, 107, 0.2);
          color: #ff5252;
        }

        .webjourney-control-button.paused {
          color: #eab308; /* yellow-500 to match popup */
        }

        .webjourney-control-button.paused:hover {
          background: rgba(234, 179, 8, 0.2); /* yellow-500 with opacity */
          color: #ca8a04; /* yellow-600 */
        }

        .webjourney-control-button.resume {
          color: #22c55e; /* green-500 to match popup */
        }

        .webjourney-control-button.resume:hover {
          background: rgba(34, 197, 94, 0.2); /* green-500 with opacity */
          color: #16a34a; /* green-600 */
        }

        .webjourney-control-button.capture.active {
          background: #8B5CF6; /* purple-500 */
          color: rgba(255, 255, 255, 1);
          box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.3);
        }

        .webjourney-control-button.capture.active:hover {
          background: #7C3AED; /* purple-600 */
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button.assert.active {
          background: #8B5CF6; /* purple-500 */
          color: rgba(255, 255, 255, 1);
          box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.3);
        }

        .webjourney-control-button.assert.active:hover {
          background: #7C3AED; /* purple-600 */
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button.moveto.active {
          background: #8B5CF6; /* purple-500 */
          color: rgba(255, 255, 255, 1);
          box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.3);
        }

        .webjourney-control-button.moveto.active:hover {
          background: #7C3AED; /* purple-600 */
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button.capture.active {
          background: #8B5CF6; /* purple-500 */
          color: rgba(255, 255, 255, 1);
          box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.3);
        }

        .webjourney-control-button.capture.active:hover {
          background: #7C3AED; /* purple-600 */
          color: rgba(255, 255, 255, 1);
        }

        .webjourney-control-button svg {
          width: 20px;
          height: 20px;
          fill: currentColor;
        }

        .webjourney-control-button .recording-pulse {
          display: none; /* Remove pulsing red dot */
        }

        .webjourney-control-divider {
          width: 1px;
          height: 18px;
          background: rgba(255, 255, 255, 0.18);
          margin: 0 2px;
        }

        .webjourney-control-status {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.78);
          font-weight: 500;
          white-space: nowrap;
        }

        .webjourney-control-status.recording {
          color: #ff6b6b;
        }

        .webjourney-control-status.paused {
          color: #eab308; /* yellow-500 to match popup */
        }

        .webjourney-control-status.assert {
          color: #4ade80;
        }

        .webjourney-control-status.moveto {
          color: #f59e0b;
        }

        .webjourney-control-status.capture {
          color: #60a5fa;
        }
      </style>
    `;
  }

  // SVG icons
  const icons = {
    drag: `<svg viewBox="0 0 24 24"><circle cx="9" cy="5" r="1.4" fill="currentColor"/><circle cx="15" cy="5" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="19" r="1.4" fill="currentColor"/><circle cx="15" cy="19" r="1.4" fill="currentColor"/></svg>`,
    recording: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>`,
    pause: `<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/></svg>`,
    play: `<svg viewBox="0 0 24 24"><polygon points="5,3 19,12 5,21" fill="currentColor"/></svg>`,
    // Assert Mode SVG
    assert: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M564-80 394-250l56-56 114 114 226-226 56 56L564-80ZM120-320l194-520h94l194 520h-92l-46-132H254l-46 132h-88Zm162-208h156l-76-216h-4l-76 216Z"/></svg>`,
    // Capture Mode SVG - Camera icon for area capture
    capture: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-260q75 0 127.5-52.5T660-440q0-75-52.5-127.5T480-620q-75 0-127.5 52.5T300-440q0 75 52.5 127.5T480-260Zm0-80q-42 0-71-29t-29-71q0-42 29-71t71-29q42 0 71 29t29 71q0 42-29 71t-71 29ZM160-120q-33 0-56.5-23.5T80-200v-480q0-33 23.5-56.5T160-760h126l74-80h240l74 80h126q33 0 56.5 23.5T880-680v480q0 33-23.5 56.5T800-120H160Zm0-80h640v-480H638l-73-80H395l-73 80H160v480Zm320-240Z"/></svg>`,
    // MoveTo Mode SVG - Expand/Resize icon
    moveto: `<svg xmlns="http://www.w3.org/2000/svg" height="48px" viewBox="0 -960 960 960" width="48px" fill="currentColor"><path d="M440-440v-140h60v80h80v60H440Zm300 0v-60h80v-80h60v140H740ZM440-740v-140h140v60h-80v80h-60Zm380 0v-80h-80v-60h140v140h-60ZM122-80l-42-42 258-258H120v-60h320v320h-60v-218L122-80Z"/></svg>`
  };

  // Create control bar HTML with inline styles (for Shadow DOM)
  function createControlBarHTML() {
    return `
      <div class="webjourney-control-bar">
        <div class="webjourney-drag-handle" data-drag-handle="true" title="Drag Toolbar">
          ${icons.drag}
        </div>
        
        <button class="webjourney-control-button recording" data-action="recording" title="Pause/Resume Recording">
          ${icons.recording}
        </button>
        
        <div class="webjourney-control-divider"></div>
        
        <button class="webjourney-control-button capture" data-action="capture" title="Capture Area">
          ${icons.capture}
        </button>
        
        <div class="webjourney-control-divider"></div>
        
        <button class="webjourney-control-button assert" data-action="assert" title="Assert Mode">
          ${icons.assert}
        </button>
        
        <div class="webjourney-control-divider"></div>
        
        <button class="webjourney-control-button moveto" data-action="moveto" title="MoveTo Mode">
          ${icons.moveto}
        </button>
        
        <div class="webjourney-control-divider"></div>
        
        <div class="webjourney-control-status recording">Recording</div>
      </div>
    `;
  }

  // Drag functionality
  function setupDragFunctionality() {
    const dragHandle = controlBar.shadowRoot.querySelector('[data-drag-handle="true"]');
    const controlBarElement = controlBar.element;
    
    let isDragging = false;
    let startX = 0;
    let startLeft = 0;
    
    // Mouse events
    dragHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      isDragging = true;
      startX = e.clientX;
      
      // Get current position accounting for transform
      const rect = controlBarElement.getBoundingClientRect();
      startLeft = rect.left;
      
      // Remove transform and set explicit left position to prevent jump
      controlBarElement.style.transform = 'none';
      controlBarElement.style.left = `${rect.left}px`;
      
      controlBarElement.classList.add('dragging');
      controlBarElement.style.cursor = 'grabbing';
      
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    });
    
    // Touch events for mobile
    dragHandle.addEventListener('touchstart', (e) => {
      e.preventDefault();
      isDragging = true;
      startX = e.touches[0].clientX;
      
      // Get current position accounting for transform
      const rect = controlBarElement.getBoundingClientRect();
      startLeft = rect.left;
      
      // Remove transform and set explicit left position to prevent jump
      controlBarElement.style.transform = 'none';
      controlBarElement.style.left = `${rect.left}px`;
      
      controlBarElement.classList.add('dragging');
      controlBarElement.style.cursor = 'grabbing';
      
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);
    });
    
    function handleMouseMove(e) {
      if (!isDragging) return;
      e.preventDefault();
      
      const deltaX = e.clientX - startX;
      const newLeft = startLeft + deltaX;
      
      updatePosition(newLeft);
    }
    
    function handleTouchMove(e) {
      if (!isDragging) return;
      e.preventDefault();
      
      const deltaX = e.touches[0].clientX - startX;
      const newLeft = startLeft + deltaX;
      
      updatePosition(newLeft);
    }
    
    function handleMouseUp() {
      if (!isDragging) return;
      
      isDragging = false;
      controlBarElement.classList.remove('dragging');
      controlBarElement.style.cursor = 'grab';
      
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    }
    
    function handleTouchEnd() {
      if (!isDragging) return;
      
      isDragging = false;
      controlBarElement.classList.remove('dragging');
      controlBarElement.style.cursor = 'grab';
      
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    }
    
    function updatePosition(newLeft) {
      const controlBarRect = controlBarElement.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const controlBarWidth = controlBarRect.width;
      
      // Constrain to viewport bounds
      const minLeft = 0;
      const maxLeft = viewportWidth - controlBarWidth;
      
      const constrainedLeft = Math.max(minLeft, Math.min(maxLeft, newLeft));
      
      // Update position
      controlBarElement.style.left = `${constrainedLeft}px`;
      controlBarElement.style.transform = 'none'; // Remove center transform when dragging
    }
  }

  // Core recording state
  let recordingState = {
    isRecording: false,
    isPaused: false,
    sessionId: null
  };

  // Area selection state
  let areaSelectionState = {
    isActive: false,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    overlay: null,
    selectionBox: null,
    mode: null // 'assert', 'capture', or 'moveto'
  };

  let assertModeActive = false;
  let assertModeMessageListenerAttached = false;
  let moveToModeActive = false;

  // Area selection functions
  function createAreaSelectionOverlay() {
    const overlay = document.createElement('div');
    overlay.id = 'webjourney-area-selection-overlay';
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0);
      z-index: 999999;
      cursor: crosshair;
      user-select: none;
    `;
    
    const selectionBox = document.createElement('div');
    selectionBox.id = 'webjourney-selection-box';
    selectionBox.style.cssText = `
      position: absolute;
      border: 2px solid #8B5CF6;
      background: transparent;
      pointer-events: none;
      display: none;
    `;
    
    overlay.appendChild(selectionBox);
    document.body.appendChild(overlay);
    
    return { overlay, selectionBox };
  }

  function startAreaSelection() {
    if (areaSelectionState.isActive) return;
    
    console.log('🎯 Starting area selection mode');
    areaSelectionState.isActive = true;

    // Area selection cannot run alongside assert mode or moveto mode
    setAssertModeEnabled(false);
    setMoveToModeEnabled(false);
    
    const { overlay, selectionBox } = createAreaSelectionOverlay();
    areaSelectionState.overlay = overlay;
    areaSelectionState.selectionBox = selectionBox;
    
    // Update button state based on mode
    if (areaSelectionState.mode === 'capture') {
      const captureButton = controlBar?.shadowRoot?.querySelector('[data-action="capture"]');
      if (captureButton) {
        captureButton.classList.add('active');
        captureButton.title = 'Click to cancel area selection';
      }
    } else if (areaSelectionState.mode === 'moveto') {
      const moveToButton = controlBar?.shadowRoot?.querySelector('[data-action="moveto"]');
      if (moveToButton) {
        moveToButton.classList.add('active');
        moveToButton.title = 'Click to cancel area selection';
      }
    }
    
    // Mouse events for area selection
    overlay.addEventListener('mousedown', handleAreaSelectionStart);
    overlay.addEventListener('mousemove', handleAreaSelectionMove);
    overlay.addEventListener('mouseup', handleAreaSelectionEnd);
    overlay.addEventListener('click', handleAreaSelectionClick);
    
    // Prevent context menu
    overlay.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function stopAreaSelection() {
    if (!areaSelectionState.isActive) return;
    
    console.log('🎯 Stopping area selection mode');
    areaSelectionState.isActive = false;
    
    // Remove overlay
    if (areaSelectionState.overlay && areaSelectionState.overlay.parentNode) {
      areaSelectionState.overlay.parentNode.removeChild(areaSelectionState.overlay);
    }
    
    // Reset state
    areaSelectionState.overlay = null;
    areaSelectionState.selectionBox = null;
    
    // Update button states based on mode
    if (areaSelectionState.mode === 'capture') {
      const captureButton = controlBar?.shadowRoot?.querySelector('[data-action="capture"]');
      if (captureButton) {
        captureButton.classList.remove('active');
        captureButton.title = 'Capture Area';
      }
    } else if (areaSelectionState.mode === 'moveto') {
      const moveToButton = controlBar?.shadowRoot?.querySelector('[data-action="moveto"]');
      if (moveToButton) {
        moveToButton.classList.remove('active');
        moveToButton.title = 'MoveTo Mode';
      }
    }
    
    // Reset mode
    areaSelectionState.mode = null;
  }

  function handleAreaSelectionStart(e) {
    e.preventDefault();
    areaSelectionState.startX = e.clientX;
    areaSelectionState.startY = e.clientY;
    areaSelectionState.endX = e.clientX;
    areaSelectionState.endY = e.clientY;
    
    areaSelectionState.selectionBox.style.display = 'block';
    updateSelectionBox();
  }

  function handleAreaSelectionMove(e) {
    if (!areaSelectionState.selectionBox || areaSelectionState.selectionBox.style.display === 'none') return;
    
    areaSelectionState.endX = e.clientX;
    areaSelectionState.endY = e.clientY;
    updateSelectionBox();
  }

  function handleAreaSelectionEnd(e) {
    if (!areaSelectionState.selectionBox || areaSelectionState.selectionBox.style.display === 'none') return;
    
    // Calculate final selection area (excluding border)
    const borderWidth = 2; // Border width from CSS
    const left = Math.min(areaSelectionState.startX, areaSelectionState.endX) + borderWidth;
    const top = Math.min(areaSelectionState.startY, areaSelectionState.endY) + borderWidth;
    const width = Math.abs(areaSelectionState.endX - areaSelectionState.startX) - (borderWidth * 2);
    const height = Math.abs(areaSelectionState.endY - areaSelectionState.startY) - (borderWidth * 2);
    
    // Only capture if selection is meaningful (at least 10x10 pixels)
    if (width >= 10 && height >= 10) {
      captureSelectedArea(left, top, width, height);
    }
    
    stopAreaSelection();
  }

  function handleAreaSelectionClick(e) {
    // If user clicks without dragging, cancel selection
    if (areaSelectionState.selectionBox.style.display === 'none') {
      stopAreaSelection();
    }
  }

  function updateSelectionBox() {
    const left = Math.min(areaSelectionState.startX, areaSelectionState.endX);
    const top = Math.min(areaSelectionState.startY, areaSelectionState.endY);
    const width = Math.abs(areaSelectionState.endX - areaSelectionState.startX);
    const height = Math.abs(areaSelectionState.endY - areaSelectionState.startY);
    
    areaSelectionState.selectionBox.style.left = `${left}px`;
    areaSelectionState.selectionBox.style.top = `${top}px`;
    areaSelectionState.selectionBox.style.width = `${width}px`;
    areaSelectionState.selectionBox.style.height = `${height}px`;
  }

  function captureSelectedArea(left, top, width, height) {
    try {
      console.log('📸 Capturing selected area:', { left, top, width, height });
      
      // Calculate device pixel ratio for accurate coordinates
      const devicePixelRatio = window.devicePixelRatio || 1;
      
      // Determine action based on mode
      let action = 'assert'; // Default to assert
      let elementDescription = `Area assertion: ${width}x${height}px at (${left}, ${top})`;
      
      if (areaSelectionState.mode === 'capture') {
        action = 'assert';
        elementDescription = `Area assertion: ${width}x${height}px at (${left}, ${top})`;
      } else if (areaSelectionState.mode === 'moveto') {
        action = 'moveto';
        elementDescription = `MoveTo target: ${width}x${height}px at (${left}, ${top})`;
      }
      
      // Send area event to background script (same structure as click events)
      const areaEvent = {
        timestamp: Date.now(),
        action: action,
        data: [], // Empty data array - no need to show area coordinates in UI
        screenshot: null, // Will be set after storing
        url: window.location.href,
        tabId: null,
        elements: elementDescription,
        elementSelectors: {
          type: 'area',
          coordinates: { left, top, width, height },
          devicePixelRatio: devicePixelRatio,
          areaInfo: `Selected area: ${width}x${height}px`
        },
        boundingBox: {
          left: left,
          top: top,
          width: width,
          height: height,
          elementType: 'area',
          elementInfo: elementDescription,
          elementSelectors: {
            type: 'area',
            coordinates: { left, top, width, height },
            devicePixelRatio: devicePixelRatio
          },
          devicePixelRatio: devicePixelRatio,
          zoomFactor: 1
        }
      };
      
      // Send to background script for screenshot capture and processing
      chrome.runtime.sendMessage({
        action: 'recordingEvent',
        eventData: areaEvent
      }, (response) => {
        console.log(`📸 Area ${action} event sent:`, response);
    });
    
  } catch (error) {
    console.error(`❌ Error sending area ${action} event:`, error);
  }
}

  function broadcastAssertModeState(enabled) {
    const message = {
      source: 'wjr-control',
      type: 'EGGREC_ASSERT_MODE_TOGGLE',
      enabled: !!enabled
    };
    
    try {
      window.postMessage(message, '*');
    } catch (error) {
      console.debug('⚠️ Unable to postMessage assert mode to window:', error);
    }
    
    try {
      const frames = window.frames || [];
      for (let i = 0; i < frames.length; i++) {
        try {
          frames[i].postMessage(message, '*');
        } catch (frameError) {
          console.debug('⚠️ Unable to postMessage assert mode to frame:', frameError);
        }
      }
    } catch (error) {
      console.debug('⚠️ Error iterating frames for assert mode broadcast:', error);
    }
  }

  function broadcastMoveToModeState(enabled) {
    const message = {
      source: 'wjr-control',
      type: 'EGGREC_MOVETO_MODE_TOGGLE',
      enabled: !!enabled
    };
    
    try {
      window.postMessage(message, '*');
    } catch (error) {
      console.debug('⚠️ Unable to postMessage moveto mode to window:', error);
    }
    
    try {
      const frames = window.frames || [];
      for (let i = 0; i < frames.length; i++) {
        try {
          frames[i].postMessage(message, '*');
        } catch (frameError) {
          console.debug('⚠️ Unable to postMessage moveto mode to frame:', frameError);
        }
      }
    } catch (error) {
      console.debug('⚠️ Error iterating frames for moveto mode broadcast:', error);
    }
  }

  function applyAssertModeUI() {
    if (!controlBar) {
      return;
    }

    const assertButton = controlBar.shadowRoot?.querySelector('[data-action="assert"]');
    if (assertButton) {
      assertButton.classList.toggle('active', assertModeActive);
      assertButton.title = assertModeActive ? 'Click to exit assert mode' : 'Assert Mode';
    }

    const statusElement = controlBar.shadowRoot?.querySelector('.webjourney-control-status');
    if (statusElement) {
      if (assertModeActive && recordingState.isRecording && !recordingState.isPaused) {
        statusElement.textContent = 'Assert';
        statusElement.classList.remove('recording', 'paused', 'capture', 'moveto');
        statusElement.classList.add('assert');
      } else {
        statusElement.classList.remove('assert');
      }
    }
  }

  function applyMoveToModeUI() {
    if (!controlBar) {
      return;
    }

    const moveToButton = controlBar.shadowRoot?.querySelector('[data-action="moveto"]');
    if (moveToButton) {
      moveToButton.classList.toggle('active', moveToModeActive);
      moveToButton.title = moveToModeActive ? 'Click to exit moveto mode' : 'MoveTo Mode';
    }

    const statusElement = controlBar.shadowRoot?.querySelector('.webjourney-control-status');
    if (statusElement) {
      if (moveToModeActive && recordingState.isRecording && !recordingState.isPaused) {
        statusElement.textContent = 'MoveTo';
        statusElement.classList.remove('recording', 'paused', 'capture', 'assert');
        statusElement.classList.add('moveto');
      } else {
        statusElement.classList.remove('moveto');
      }
    }
  }

  function setAssertModeEnabled(enabled, options = {}) {
    const newState = Boolean(enabled);
    const stateChanged = assertModeActive !== newState;
    assertModeActive = newState;

    if ((stateChanged && options.broadcast !== false) || options.forceBroadcast) {
      broadcastAssertModeState(assertModeActive);
    }

    if ((stateChanged || options.forceUI) && controlBar) {
      updateControlBarState();
    }

    if (stateChanged) {
      console.log(`🛡️ Assert mode ${assertModeActive ? 'enabled' : 'disabled'}`);
    }
  }

  function setMoveToModeEnabled(enabled, options = {}) {
    const newState = Boolean(enabled);
    const stateChanged = moveToModeActive !== newState;
    moveToModeActive = newState;

    if ((stateChanged && options.broadcast !== false) || options.forceBroadcast) {
      broadcastMoveToModeState(moveToModeActive);
    }

    if ((stateChanged || options.forceUI) && controlBar) {
      updateControlBarState();
    }

    if (stateChanged) {
      console.log(`🎯 MoveTo mode ${moveToModeActive ? 'enabled' : 'disabled'}`);
    }
  }

  function handleAssertModeMessage(event) {
    if (!event || !event.data || event.data.type !== 'EGGREC_ASSERT_MODE_TOGGLE') {
      return;
    }

    const enabled = !!event.data.enabled;
    setAssertModeEnabled(enabled, { broadcast: false, forceUI: true });
  }

  function handleMoveToModeMessage(event) {
    if (!event || !event.data || event.data.type !== 'EGGREC_MOVETO_MODE_TOGGLE') {
      return;
    }

    const enabled = !!event.data.enabled;
    setMoveToModeEnabled(enabled, { broadcast: false, forceUI: true });
  }

  function ensureAssertModeMessageListener() {
    if (assertModeMessageListenerAttached) {
      return;
    }
    window.addEventListener('message', handleAssertModeMessage);
    assertModeMessageListenerAttached = true;
  }

  function removeAssertModeMessageListener() {
    if (!assertModeMessageListenerAttached) {
      return;
    }
    window.removeEventListener('message', handleAssertModeMessage);
    assertModeMessageListenerAttached = false;
  }

  // Button click handlers
  function handleCaptureButtonClick() {
    if (areaSelectionState.isActive) {
      stopAreaSelection();
    } else {
      areaSelectionState.mode = 'capture';
      startAreaSelection();
    }
  }

  function handleMoveToButtonClick() {
    if (areaSelectionState.isActive) {
      stopAreaSelection();
    } else {
      areaSelectionState.mode = 'moveto';
      startAreaSelection();
    }
  }

  function handleAssertButtonClick() {
    if (areaSelectionState.isActive) {
      stopAreaSelection();
    }
    setAssertModeEnabled(!assertModeActive);
  }

  function handleMoveToButtonClick() {
    if (areaSelectionState.isActive) {
      stopAreaSelection();
    }
    setMoveToModeEnabled(!moveToModeActive);
  }

  // Update control bar state and button design
  function updateControlBarState() {
    if (!controlBar) return;
    
    console.log('🔄 updateControlBarState called with:', recordingState);
    
    const recordingButton = controlBar.shadowRoot.querySelector('[data-action="recording"]');
    const statusElement = controlBar.shadowRoot.querySelector('.webjourney-control-status');
    
    if (recordingState.isPaused) {
      // Paused state - show play button in green
      console.log('🔄 Setting paused state');
      recordingButton.classList.remove('recording');
      recordingButton.classList.add('resume');
      recordingButton.title = 'Resume Recording';
      recordingButton.style.opacity = '1';
      recordingButton.style.cursor = 'pointer';
      statusElement.textContent = 'Paused';
      statusElement.classList.remove('recording');
      statusElement.classList.add('paused');
      
      // Update icon to play (green)
      recordingButton.innerHTML = icons.play;
    } else if (recordingState.isRecording) {
      // Recording state - show pause button in yellow
      console.log('🔄 Setting recording state');
      recordingButton.classList.remove('resume');
      recordingButton.classList.add('paused');
      recordingButton.title = 'Pause Recording';
      recordingButton.style.opacity = '1';
      recordingButton.style.cursor = 'pointer';
      statusElement.textContent = 'Recording';
      statusElement.classList.remove('paused');
      statusElement.classList.add('recording');
      
      // Update icon to pause (yellow)
      recordingButton.innerHTML = icons.pause;
    } else {
      // Stopped state - show disabled button
      console.log('🔄 Setting stopped state');
      recordingButton.classList.remove('recording', 'paused', 'resume');
      recordingButton.title = 'Recording stopped - Use popup to start recording';
      recordingButton.style.opacity = '0.5';
      recordingButton.style.cursor = 'not-allowed';
      statusElement.textContent = 'Stopped';
      statusElement.classList.remove('recording', 'paused');
      
      // Update icon to record (red)
      recordingButton.innerHTML = icons.recording;
    }
    
    applyAssertModeUI();
    applyMoveToModeUI();
    console.log('🔄 Final status text:', statusElement.textContent);
  }

  // Handle recording button clicks
  function handleRecordingButtonClick() {
    if (!recordingState.isRecording) {
      // Cannot start recording from control bar - this should be done from popup
      console.log('⚠️ Cannot start recording from control bar - use popup to start recording');
      return;
    } else if (recordingState.isPaused) {
      // Resume recording
      recordingState.isPaused = false;
      console.log('▶️ Resuming recording...');
      
      // Notify background script
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'resumeRecording',
          sessionId: recordingState.sessionId
        }).catch(error => {
          console.warn('⚠️ Failed to notify background of recording resume:', error);
        });
      }
    } else {
      // Pause recording
      recordingState.isPaused = true;
      console.log('⏸️ Pausing recording...');
      
      // Notify background script
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'pauseRecording',
          sessionId: recordingState.sessionId
        }).catch(error => {
          console.warn('⚠️ Failed to notify background of recording pause:', error);
        });
      }
    }
    
    updateControlBarState();
  }

  function initializeControl() {
    console.log('🎯 Initializing recording control...');

    ensureAssertModeMessageListener();
    
    // Create shadow DOM container
    const controlBarContainer = document.createElement('div');
    controlBarContainer.id = 'eggrec-control-bar';
    controlBarContainer.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 0;
      z-index: 2147483647;
      pointer-events: none;
    `;

    // Create shadow root
    const shadowRoot = controlBarContainer.attachShadow({ mode: 'closed' });
    
    // Add styles and HTML
    shadowRoot.innerHTML = createControlBarStyles() + createControlBarHTML();
    
    // Get the control bar element
    const controlBarElement = shadowRoot.querySelector('.webjourney-control-bar');
    
    controlBar = {
      container: controlBarContainer,
      shadowRoot,
      element: controlBarElement,
      show: () => {
        controlBarElement.classList.remove('hidden');
        controlBarVisible = true;
      },
      hide: () => {
        controlBarElement.classList.add('hidden');
        controlBarVisible = false;
      },
      remove: () => {
        if (controlBarContainer.parentNode) {
          controlBarContainer.parentNode.removeChild(controlBarContainer);
        }
      }
    };

    // Add drag functionality
    setupDragFunctionality();
    
    // Add event listeners for control buttons
    const recordingButton = controlBarElement.querySelector('[data-action="recording"]');
    if (recordingButton) {
      recordingButton.addEventListener('click', handleRecordingButtonClick);
    }
    
    const assertButton = controlBarElement.querySelector('[data-action="assert"]');
    if (assertButton) {
      assertButton.addEventListener('click', handleAssertButtonClick);
    }
    
    const captureButton = controlBarElement.querySelector('[data-action="capture"]');
    if (captureButton) {
      captureButton.addEventListener('click', handleCaptureButtonClick);
    }
    
    const moveToButton = controlBarElement.querySelector('[data-action="moveto"]');
    if (moveToButton) {
      moveToButton.addEventListener('click', handleMoveToButtonClick);
    }
    
    // Initialize state
    updateControlBarState();
    
    document.body.appendChild(controlBarContainer);
    
    console.log('✅ Recording control initialized');
  }

  // Message handling for control
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (!request || !request.action) {
        return;
      }

      switch (request.action) {
        case 'stopRecording':
          console.log('🛑 Control: Recording stopped - cleaning up control bar');
          setAssertModeEnabled(false);
          setMoveToModeEnabled(false);
          recordingState.isRecording = false;
          recordingState.isPaused = false;
          recordingState.sessionId = null;
          // Stop any area selection
          stopAreaSelection();
          if (controlBar) {
            controlBar.remove();
            controlBar = null;
          }
          sendResponse?.({ success: true });
          break;
          
        case 'pauseRecording':
          setAssertModeEnabled(false);
          setMoveToModeEnabled(false);
          recordingState.isPaused = true;
          updateControlBarState();
          sendResponse?.({ success: true });
          break;
          
        case 'resumeRecording':
          // Ensure recording flag reflects active state when resuming
          recordingState.isRecording = true;
          recordingState.isPaused = false;
          updateControlBarState();
          sendResponse?.({ success: true });
          break;
          
        case 'startRecording':
          recordingState.isRecording = true;
          recordingState.isPaused = false;
          recordingState.sessionId = request.sessionId;
          updateControlBarState();
          sendResponse?.({ success: true });
          break;
          
        case 'updateRecordingState':
          if (request.state) {
            recordingState.isRecording = request.state.isRecording || false;
            recordingState.isPaused = request.state.isPaused || false;
            recordingState.sessionId = request.state.sessionId || null;
            if (!recordingState.isRecording || recordingState.isPaused) {
              setAssertModeEnabled(false, { broadcast: false });
            }
            updateControlBarState();
          }
          sendResponse?.({ success: true });
          break;
          
        case 'setSessionId':
          // Only process if this is a new session ID or we're not currently recording
          if (recordingState.sessionId !== request.sessionId || !recordingState.isRecording) {
            recordingState.sessionId = request.sessionId;
            recordingState.isRecording = true;
            recordingState.isPaused = false;
            
            // Recreate control bar if it was removed during stop
            if (!controlBar) {
              console.log('🔄 Control bar was removed, recreating...');
              initializeControl();
            } else {
              // Update existing control bar state
              updateControlBarState();
            }
            
            console.log('🔗 Session ID set to:', request.sessionId);
          } else {
            console.log('🔗 Session ID already set, skipping:', request.sessionId);
          }
          sendResponse?.({ success: true });
          break;
          
        case 'pingScripts':
          // Respond to ping to indicate scripts are present
          console.log('🏓 Control script ping received - scripts are active');
          sendResponse?.({ success: true, scriptType: 'wjr-control' });
          break;
          
        case 'cleanupBeforeReinjection':
          // Clean up before new scripts are injected
          console.log('🧹 Control cleanup before re-injection requested');
          setAssertModeEnabled(false, { broadcast: false });
          setMoveToModeEnabled(false, { broadcast: false });
          removeAssertModeMessageListener();
          if (controlBar) {
            controlBar.remove();
            controlBar = null;
          }
          // Stop any area selection
          stopAreaSelection();
          sendResponse?.({ success: true });
          break;
          
        case 'toggleIndicator':
          if (request.show) {
            if (controlBar) {
              controlBar.show();
            } else {
              initializeControl();
            }
            controlBarVisible = true;
          } else {
            if (controlBar) {
              controlBar.hide();
            }
            controlBarVisible = false;
          }
          sendResponse?.({ success: true });
          break;
          
        default:
          break;
      }
    });
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeControl, { once: true });
  } else {
    initializeControl();
  }

  // Check for existing recording status on initialization
  async function checkExistingRecordingStatus() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        const response = await chrome.runtime.sendMessage({
          action: 'getRecordingStatus'
        });
        
        if (response && response.success && response.status) {
          const status = response.status;
          console.log('🔍 Found existing recording status:', status);
          console.log('🔍 Status details - isRecording:', status.isRecording, 'isPaused:', status.isPaused, 'sessionId:', status.sessionId);
          
          // Update local recording state
          recordingState.isRecording = status.isRecording || false;
          recordingState.isPaused = status.isPaused || false;
          recordingState.sessionId = status.sessionId || null;
          
          console.log('🔍 Updated recordingState:', recordingState);
          
          // Update control bar state
          updateControlBarState();
          
          console.log('✅ Control bar synchronized with existing recording status');
        }
      }
    } catch (error) {
      console.warn('⚠️ Could not check existing recording status:', error);
    }
  }

  // Check for existing status after a short delay to ensure background script is ready
  setTimeout(checkExistingRecordingStatus, 100);

  ensureAssertModeMessageListener();

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    if (controlBar) {
      controlBar.remove();
    }
  });

})();
