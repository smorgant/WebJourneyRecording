(function () {
  'use strict';

  console.log('🎯 Recording core injected successfully.');

  // Core recording state
  let recordingState = {
    isRecording: false,
    isPaused: false,
    sessionId: null,
    hoverIndicatorEnabled: true,  // Enable by default
    clickRecordingEnabled: true,   // Enable click recording by default
    assertModeEnabled: false,
    moveToModeEnabled: false
  };

  const recorder_DUPLICATE_CLICK_WINDOW_MS = 100;
  const recorder_LABEL_PROXY_WINDOW_MS = 80;

  // Track click events we recently proxied to avoid recording duplicates
  let recorder_lastLabelProxyClick = {
    element: null,
    timestamp: 0
  };

  // Track the last click we recorded to suppress rapid duplicates (framework replays, etc.)
  let recorder_lastRecordedClick = {
    element: null,
    signature: '',
    timestamp: 0
  };

  // Hover indicator elements
  let hoverIndicator = null;
  // let hoverTooltip = null; // TODO: Commented out tooltip logic for future use
  let currentHoveredElement = null;
  let hoverOverlayHost = null;
  let hoverOverlayShadow = null;
  let hoverOverlayContainer = null;
  const HOVER_INDICATOR_EXPANSION = 4; // pixels added to each dimension for border bleed
  let assertModeListenersAttached = false;
  const ASSERT_MODE_POINTER_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'contextmenu'];

  // Core message handling
  function recorder_handleCoreMessage(request, sender, sendResponse) {
    if (!request || !request.action) {
      return false;
    }

    switch (request.action) {
      case 'stopRecording':
        console.log('🛑 Recording stopped - cleaning up core script');
        coreCleanup();
        sendResponse?.({ success: true });
        return true;
        
      case 'pauseRecording':
        recordingState.isPaused = true;
        console.log('⏸️ Recording paused');
        sendResponse?.({ success: true });
        return true;
        
      case 'resumeRecording':
        recordingState.isPaused = false;
        // Re-enable hover indicator and click recording when resuming
        enableHoverIndicator();
        enableClickRecording();
        enableBlurRecording();
        console.log('▶️ Recording resumed');
        sendResponse?.({ success: true });
        return true;

      case 'enableAssertMode':
        setAssertModeEnabled(true, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;

      case 'disableAssertMode':
        setAssertModeEnabled(false, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;

      case 'toggleAssertMode':
        setAssertModeEnabled(!!request.enabled, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;

      case 'enableMoveToMode':
        setMoveToModeEnabled(true, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;

      case 'disableMoveToMode':
        setMoveToModeEnabled(false, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;

      case 'toggleMoveToMode':
        setMoveToModeEnabled(!!request.enabled, { forceBroadcast: true });
        sendResponse?.({ success: true });
        return true;
        
      case 'enableHoverIndicator':
        recordingState.hoverIndicatorEnabled = true;
        enableHoverIndicator();
        sendResponse?.({ success: true });
        return true;
        
      case 'disableHoverIndicator':
        recordingState.hoverIndicatorEnabled = false;
        disableHoverIndicator();
        sendResponse?.({ success: true });
        return true;
        
      case 'enableClickRecording':
        recordingState.clickRecordingEnabled = true;
        enableClickRecording();
        enableBlurRecording();
        console.log('🖱️ Click recording enabled');
        sendResponse?.({ success: true });
        return true;
        
      case 'disableClickRecording':
        recordingState.clickRecordingEnabled = false;
        disableClickRecording();
        disableBlurRecording();
        console.log('🖱️ Click recording disabled');
        sendResponse?.({ success: true });
        return true;
        
      case 'setSessionId':
        // Only process if this is a new session ID or we're not currently recording
        if (recordingState.sessionId !== request.sessionId || !recordingState.isRecording) {
          recordingState.sessionId = request.sessionId;
          recordingState.isRecording = true;
          // Enable hover indicator and click recording when session starts
          enableHoverIndicator();
          enableClickRecording();
          enableBlurRecording();
          console.log('🎬 Session ID set:', request.sessionId);
        } else {
          console.log('🎬 Session ID already set, skipping:', request.sessionId);
        }
        sendResponse?.({ success: true });
        return true;
        
      case 'pingScripts':
        // Respond to ping to indicate scripts are present
        console.log('🏓 Script ping received - scripts are active');
        sendResponse?.({ success: true, scriptType: 'wjr-core' });
        return true;
        
      case 'cleanupBeforeReinjection':
        // Clean up before new scripts are injected
        console.log('🧹 Cleanup before re-injection requested');
        coreCleanup();
        sendResponse?.({ success: true });
        return true;
        
      case 'extractElementFromScreenshot':
        console.log('✂️ Content script: Element extraction not implemented');
        sendResponse({ success: false, error: 'Element extraction not implemented in content script' });
        return true;
        
      default:
        return false;
    }
  }

  // Hover indicator functions
  function ensureHoverOverlay() {
    if (hoverOverlayHost && hoverOverlayShadow && hoverOverlayContainer) {
      return;
    }

    hoverOverlayHost = document.createElement('div');
    hoverOverlayHost.id = 'eggrec-hover-overlay';
    hoverOverlayHost.setAttribute('aria-hidden', 'true');
    hoverOverlayHost.style.position = 'fixed';
    hoverOverlayHost.style.top = '0';
    hoverOverlayHost.style.left = '0';
    hoverOverlayHost.style.width = '100vw';
    hoverOverlayHost.style.height = '100vh';
    hoverOverlayHost.style.pointerEvents = 'none';
    hoverOverlayHost.style.zIndex = '2147483647';
    hoverOverlayHost.style.display = 'block';
    hoverOverlayHost.style.contain = 'layout paint style';

    hoverOverlayShadow = hoverOverlayHost.attachShadow({ mode: 'open' });

    const styleElement = document.createElement('style');
    styleElement.textContent = `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483647;
      }

      .eggrec-overlay-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        font-size: 0;
      }

      .eggrec-hover-indicator {
        position: absolute;
        top: 0;
        left: 0;
        pointer-events: none;
        border: 2px solid #8b5cf6;
        border-radius: 4px;
        box-shadow: 0 0 0 1px rgba(139, 92, 246, 0.3), 0 4px 12px rgba(139, 92, 246, 0.2);
        transition: opacity 0.15s ease-out, transform 0.15s ease-out, width 0.15s ease-out, height 0.15s ease-out;
        will-change: transform, width, height, opacity;
        width: 0;
        height: 0;
        opacity: 0;
      }

      .eggrec-hover-indicator[data-element-type="button"] {
        border-color: #10b981;
        box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.3), 0 4px 12px rgba(16, 185, 129, 0.2);
      }

      .eggrec-hover-indicator[data-element-type="link"] {
        border-color: #3b82f6;
        box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.3), 0 4px 12px rgba(59, 130, 246, 0.2);
      }

      .eggrec-hover-indicator[data-element-type="input"] {
        border-color: #f59e0b;
        box-shadow: 0 0 0 1px rgba(245, 158, 11, 0.3), 0 4px 12px rgba(245, 158, 11, 0.2);
      }

      .eggrec-hover-indicator[data-element-type="image"] {
        border-color: #ef4444;
        box-shadow: 0 0 0 1px rgba(239, 68, 68, 0.3), 0 4px 12px rgba(239, 68, 68, 0.2);
      }
    `;

    hoverOverlayShadow.appendChild(styleElement);

    hoverOverlayContainer = document.createElement('div');
    hoverOverlayContainer.className = 'eggrec-overlay-layer';
    hoverOverlayShadow.appendChild(hoverOverlayContainer);

    // Prefer appending to documentElement, fallback to body if necessary
    const root = document.body || document.documentElement;
    root.appendChild(hoverOverlayHost);
  }

  function createHoverIndicator() {
    if (hoverIndicator) return;

    ensureHoverOverlay();

    hoverIndicator = document.createElement('div');
    hoverIndicator.className = 'eggrec-hover-indicator';
    hoverIndicator.style.display = 'none';

    hoverOverlayContainer.appendChild(hoverIndicator);
  }

  function updateHoverIndicatorBounds(left, top, width, height) {
    if (!hoverIndicator) {
      return;
    }

    const expansion = HOVER_INDICATOR_EXPANSION;
    const halfExpansion = expansion / 2;

    const expandedWidth = Math.max(0, width + expansion);
    const expandedHeight = Math.max(0, height + expansion);
    const offsetLeft = left - halfExpansion;
    const offsetTop = top - halfExpansion;

    hoverIndicator.style.width = `${expandedWidth}px`;
    hoverIndicator.style.height = `${expandedHeight}px`;
    hoverIndicator.style.transform = `translate3d(${Math.round(offsetLeft)}px, ${Math.round(offsetTop)}px, 0)`;
    hoverIndicator.style.opacity = '1';
  }

  function isHoverOverlayNode(node) {
    if (!node) {
      return false;
    }

    if (node === hoverIndicator || node === hoverOverlayHost) {
      return true;
    }

    const root = typeof node.getRootNode === 'function' ? node.getRootNode() : null;
    if (root && root === hoverOverlayShadow) {
      return true;
    }

    if (root && root.host && root.host === hoverOverlayHost) {
      return true;
    }

    return false;
  }

  function isControlBarElement(element) {
    if (!element) {
      return false;
    }

    if (typeof element.closest === 'function') {
      if (element.closest('#eggrec-control-bar') ||
          element.closest('.eggplant-control-bar') ||
          element.closest('.eggplant-control-button') ||
          element.closest('.eggplant-drag-handle') ||
          element.closest('.eggplant-control-divider') ||
          element.closest('.eggplant-control-status')) {
        return true;
      }
    }

    if (element.getRootNode) {
      const root = element.getRootNode();
      if (root && root.host && root.host.id === 'eggrec-control-bar') {
        return true;
      }
    }

    return false;
  }

  function computeBoundingBoxDataForElement(element) {
    if (!element || !element.getBoundingClientRect) {
      return null;
    }

    const rect = element.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    const hoverMargin = 1;
    const adjustedWidth = Math.max(0, rect.width - (hoverMargin * 2));
    const adjustedHeight = Math.max(0, rect.height - (hoverMargin * 2));

    if (adjustedWidth <= 0 || adjustedHeight <= 0) {
      return null;
    }

    const devicePixelRatio = window.devicePixelRatio || 1;
    let zoomFactor = 1;
    if (window.visualViewport && window.visualViewport.scale) {
      zoomFactor = window.visualViewport.scale;
    } else if (window.innerWidth) {
      zoomFactor = window.screen.width / window.innerWidth;
    }

    const selectionScroll = window.visualViewport
      ? { x: window.visualViewport.pageLeft, y: window.visualViewport.pageTop }
      : {
          x: window.pageXOffset || document.documentElement.scrollLeft,
          y: window.pageYOffset || document.documentElement.scrollTop
        };

    return {
      left: rect.left + hoverMargin,
      top: rect.top + hoverMargin,
      width: adjustedWidth,
      height: adjustedHeight,
      elementType: getElementType(element),
      elementInfo: recorder_getElementInfo(element),
      elementSelectors: recorder_getElementSelectors(element),
      devicePixelRatio,
      zoomFactor,
      coordSpace: 'viewport',
      selectionScrollX: selectionScroll.x,
      selectionScrollY: selectionScroll.y
    };
  }

  function handleAssertModePointerEvent(event) {
    if (!recordingState.assertModeEnabled) {
      return;
    }

    const target = event.target;

    if (isHoverOverlayNode(target) || isControlBarElement(target)) {
      return;
    }

    if (event.type === 'pointerdown' || event.type === 'pointerup' ||
        event.type === 'mousedown' || event.type === 'mouseup') {
      if (typeof event.button === 'number' && event.button !== 0) {
        return;
      }
      event.preventDefault();
    }

    if (event.type === 'contextmenu') {
      event.preventDefault();
    }

    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }

  function handleMoveToModePointerEvent(event) {
    if (!recordingState.moveToModeEnabled) {
      return;
    }

    const target = event.target;

    if (isHoverOverlayNode(target) || isControlBarElement(target)) {
      return;
    }

    if (event.type === 'pointerdown' || event.type === 'pointerup' ||
        event.type === 'mousedown' || event.type === 'mouseup') {
      if (typeof event.button === 'number' && event.button !== 0) {
        return;
      }
      event.preventDefault();
    }

    if (event.type === 'contextmenu') {
      event.preventDefault();
    }

    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }

  function attachAssertModeListeners() {
    if (assertModeListenersAttached) {
      return;
    }
    ASSERT_MODE_POINTER_EVENTS.forEach((eventName) => {
      document.addEventListener(eventName, handleAssertModePointerEvent, true);
    });
    assertModeListenersAttached = true;
  }

  function detachAssertModeListeners() {
    if (!assertModeListenersAttached) {
      return;
    }
    ASSERT_MODE_POINTER_EVENTS.forEach((eventName) => {
      document.removeEventListener(eventName, handleAssertModePointerEvent, true);
    });
    assertModeListenersAttached = false;
  }

  let moveToModeListenersAttached = false;
  const MOVE_TO_MODE_POINTER_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'contextmenu'];

  function attachMoveToModeListeners() {
    if (moveToModeListenersAttached) {
      return;
    }
    MOVE_TO_MODE_POINTER_EVENTS.forEach((eventName) => {
      document.addEventListener(eventName, handleMoveToModePointerEvent, true);
    });
    moveToModeListenersAttached = true;
  }

  function detachMoveToModeListeners() {
    if (!moveToModeListenersAttached) {
      return;
    }
    MOVE_TO_MODE_POINTER_EVENTS.forEach((eventName) => {
      document.removeEventListener(eventName, handleMoveToModePointerEvent, true);
    });
    moveToModeListenersAttached = false;
  }

  function broadcastAssertModeState(enabled) {
    if (!window.frames || window.frames.length === 0) {
      return;
    }

    const message = {
      type: 'EGGREC_ASSERT_MODE_TOGGLE',
      enabled: !!enabled
    };

    for (let i = 0; i < window.frames.length; i++) {
      const frameWindow = window.frames[i];
      try {
        frameWindow.postMessage(message, '*');
      } catch (error) {
        console.debug('⚠️ [ASSERT] Unable to notify child frame:', error);
      }
    }
  }

  function setAssertModeEnabled(enabled, options = {}) {
    const newState = Boolean(enabled);
    const stateChanged = recordingState.assertModeEnabled !== newState;
    recordingState.assertModeEnabled = newState;

    const frameType = window === window.top ? 'MAIN' : 'IFRAME';
    console.log(`🛡️ [${frameType}] Assert mode ${newState ? 'enabled' : 'disabled'}`);

    if (newState) {
      attachAssertModeListeners();
    } else {
      detachAssertModeListeners();
      hideHoverIndicator();
    }

    if ((stateChanged && options.broadcast !== false) || options.forceBroadcast) {
      broadcastAssertModeState(newState);
    }
  }

  function broadcastMoveToModeState(enabled) {
    if (!window.frames || window.frames.length === 0) {
      return;
    }

    const message = {
      type: 'EGGREC_MOVETO_MODE_TOGGLE',
      enabled: !!enabled
    };

    for (let i = 0; i < window.frames.length; i++) {
      const frameWindow = window.frames[i];
      try {
        frameWindow.postMessage(message, '*');
      } catch (error) {
        console.debug('⚠️ [MOVETO] Unable to notify child frame:', error);
      }
    }
  }

  function setMoveToModeEnabled(enabled, options = {}) {
    const newState = Boolean(enabled);
    const stateChanged = recordingState.moveToModeEnabled !== newState;
    recordingState.moveToModeEnabled = newState;

    const frameType = window === window.top ? 'MAIN' : 'IFRAME';
    console.log(`🎯 [${frameType}] MoveTo mode ${newState ? 'enabled' : 'disabled'}`);

    if (newState) {
      attachMoveToModeListeners();
    } else {
      detachMoveToModeListeners();
      hideHoverIndicator();
    }

    if ((stateChanged && options.broadcast !== false) || options.forceBroadcast) {
      broadcastMoveToModeState(newState);
    }
  }

  function getElementType(element) {
    const tagName = element.tagName.toLowerCase();
    
    if (tagName === 'button' || element.getAttribute('role') === 'button') {
      return 'button';
    }
    if (tagName === 'a' || element.getAttribute('role') === 'link') {
      return 'link';
    }
    if (['input', 'textarea', 'select'].includes(tagName)) {
      return 'input';
    }
    if (tagName === 'img') {
      return 'image';
    }
    
    return 'element';
  }

  function recorder_getElementInfo(element) {
    const tagName = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : '';
    
    // Handle className properly for both regular elements and SVG elements
    let className = '';
    if (element.className) {
      if (typeof element.className === 'string') {
        // Regular HTML elements
        className = `.${element.className.split(' ').join('.')}`;
      } else if (element.className.baseVal) {
        // SVG elements with className.baseVal
        className = `.${element.className.baseVal.split(' ').join('.')}`;
      } else if (element.className.toString) {
        // Fallback for other cases
        className = `.${element.className.toString().split(' ').join('.')}`;
      }
    }
    
    const text = element.textContent?.trim().substring(0, 30) || '';
    const placeholder = element.placeholder || '';
    const title = element.title || '';
    const alt = element.alt || '';
    
    let info = tagName;
    if (id) info += id;
    if (className) info += className;
    if (text) info += ` "${text}${text.length >= 30 ? '...' : ''}"`;
    if (placeholder) info += ` [${placeholder}]`;
    if (title) info += ` (${title})`;
    if (alt) info += ` [${alt}]`;
    
    return info;
  }

  // Enhanced element selector collection for automation
  function recorder_getElementSelectors(element) {
    const selectors = {
      // Basic selectors
      tagName: element.tagName.toLowerCase(),
      id: element.id || null,
      className: element.className || null,
      
      // Text-based selectors
      textContent: element.textContent?.trim() || null,
      innerText: element.innerText?.trim() || null,
      placeholder: element.placeholder || null,
      title: element.title || null,
      alt: element.alt || null,
      value: element.value || null,
      
      // Attribute-based selectors
      name: element.name || null,
      type: element.type || null,
      role: element.getAttribute('role') || null,
      'aria-label': element.getAttribute('aria-label') || null,
      'aria-labelledby': element.getAttribute('aria-labelledby') || null,
      'data-testid': element.getAttribute('data-testid') || null,
      'data-test': element.getAttribute('data-test') || null,
      'data-cy': element.getAttribute('data-cy') || null,
      'data-qa': element.getAttribute('data-qa') || null,
      'data-automation': element.getAttribute('data-automation') || null,
      
      // Position-based selectors
      nthChild: getNthChildSelector(element),
      nthOfType: getNthOfTypeSelector(element),
      
      // CSS selectors
      cssSelector: generateCSSSelector(element),
      xpath: generateXPath(element),
      
      // Additional attributes
      href: element.href || null,
      src: element.src || null,
      for: element.getAttribute('for') || null,
      tabindex: element.getAttribute('tabindex') || null,
      
      // Form-specific
      form: element.form?.id || null,
      checked: element.checked || null,
      selected: element.selected || null,
      disabled: element.disabled || null,
      readonly: element.readOnly || null,
      
      // Image-specific properties (for img elements)
      ...(element.tagName.toLowerCase() === 'img' ? getImageSpecificData(element) : {}),
      
      // Visual properties
      boundingBox: element.getBoundingClientRect(),
      computedStyle: {
        display: getComputedStyle(element).display,
        visibility: getComputedStyle(element).visibility,
        opacity: getComputedStyle(element).opacity
      }
    };
    
    return selectors;
  }

  // Enhanced image-specific data collection
  function getImageSpecificData(imgElement) {
    const imageData = {
      // Basic image attributes
      src: imgElement.src || null,
      alt: imgElement.alt || null,
      title: imgElement.title || null,
      
      // Image dimensions
      naturalWidth: imgElement.naturalWidth || null,
      naturalHeight: imgElement.naturalHeight || null,
      width: imgElement.width || null,
      height: imgElement.height || null,
      
      // Image loading state
      complete: imgElement.complete || false,
      loading: imgElement.loading || null, // 'lazy', 'eager', etc.
      
      // Cross-origin and security
      crossOrigin: imgElement.crossOrigin || null,
      referrerPolicy: imgElement.referrerPolicy || null,
      
      // Image formats and sources
      srcset: imgElement.srcset || null,
      sizes: imgElement.sizes || null,
      
      // Decorative and accessibility
      isDecorative: !imgElement.alt && !imgElement.title && !imgElement.getAttribute('aria-label'),
      hasAltText: !!imgElement.alt,
      hasTitle: !!imgElement.title,
      hasAriaLabel: !!imgElement.getAttribute('aria-label'),
      
      // Image context
      isInFigure: !!imgElement.closest('figure'),
      hasCaption: !!imgElement.closest('figure')?.querySelector('figcaption'),
      parentTag: imgElement.parentElement?.tagName.toLowerCase() || null,
      
      // Image analysis (if loaded)
      aspectRatio: imgElement.naturalWidth && imgElement.naturalHeight ? 
        (imgElement.naturalWidth / imgElement.naturalHeight).toFixed(2) : null,
      
      // File information (extracted from src)
      fileExtension: imgElement.src ? getFileExtension(imgElement.src) : null,
      isDataUrl: imgElement.src?.startsWith('data:') || false,
      isBase64: imgElement.src?.startsWith('data:image/') || false,
      
      // Performance hints
      decoding: imgElement.decoding || null,
      fetchPriority: imgElement.fetchPriority || null,
      
      // Additional attributes
      usemap: imgElement.useMap || null,
      ismap: imgElement.isMap || false,
      
      // CSS properties affecting display
      objectFit: getComputedStyle(imgElement).objectFit || null,
      objectPosition: getComputedStyle(imgElement).objectPosition || null,
      
      // Error handling
      hasError: imgElement.complete && imgElement.naturalWidth === 0,
      
      // Image optimization
      isWebP: imgElement.src?.includes('.webp') || false,
      isAvif: imgElement.src?.includes('.avif') || false,
      isSvg: imgElement.src?.includes('.svg') || false
    };
    
    return imageData;
  }

  // Helper function to extract file extension
  function getFileExtension(url) {
    try {
      const pathname = new URL(url).pathname;
      const extension = pathname.split('.').pop()?.toLowerCase();
      return extension || null;
    } catch (error) {
      // Handle relative URLs or invalid URLs
      const extension = url.split('.').pop()?.toLowerCase();
      return extension || null;
    }
  }

  // Generate nth-child selector
  function getNthChildSelector(element) {
    const parent = element.parentElement;
    if (!parent) return null;
    
    const siblings = Array.from(parent.children);
    const index = siblings.indexOf(element) + 1;
    return `${element.tagName.toLowerCase()}:nth-child(${index})`;
  }

  // Generate nth-of-type selector
  function getNthOfTypeSelector(element) {
    const parent = element.parentElement;
    if (!parent) return null;
    
    const siblingsOfType = Array.from(parent.children).filter(
      child => child.tagName === element.tagName
    );
    const index = siblingsOfType.indexOf(element) + 1;
    return `${element.tagName.toLowerCase()}:nth-of-type(${index})`;
  }

  // Check if an element is a child of an SVG (path, circle, rect, etc.)
  function isSVGChildElement(element) {
    const svgChildTags = [
      'path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon', 
      'text', 'g', 'defs', 'use', 'image', 'foreignobject', 'switch',
      'symbol', 'marker', 'pattern', 'clipPath', 'mask', 'linearGradient',
      'radialGradient', 'stop', 'animate', 'animateTransform', 'set'
    ];
    
    const tagName = element.tagName.toLowerCase();
    return svgChildTags.includes(tagName) && element.closest('svg') !== null;
  }

  function recorder_getElementSignature(element) {
    if (!element || !element.tagName) {
      return '';
    }
    
    let signature = element.tagName.toLowerCase();
    
    if (element.id) {
      signature += `#${element.id}`;
    }
    
    let classNameString = '';
    if (element.className) {
      if (typeof element.className === 'string') {
        classNameString = element.className;
      } else if (element.className.baseVal) {
        classNameString = element.className.baseVal;
      } else if (element.className.toString) {
        classNameString = element.className.toString();
      }
    }
    
    if (classNameString) {
      const classes = classNameString.split(' ').filter(Boolean);
      if (classes.length) {
        signature += '.' + classes.join('.');
      }
    }
    
    if (element.getAttribute) {
      const nameAttr = element.getAttribute('name');
      if (nameAttr) {
        signature += `[name="${nameAttr}"]`;
      }
      
      const typeAttr = element.getAttribute('type');
      if (typeAttr) {
        signature += `[type="${typeAttr}"]`;
      }
    }
    
    return signature;
  }

  // Generate CSS selector
  function generateCSSSelector(element) {
    if (element.id) {
      return `#${element.id}`;
    }
    
    let selector = element.tagName.toLowerCase();
    
    if (element.className) {
      let classNameString = '';
      
      // Handle different className types
      if (typeof element.className === 'string') {
        // Regular HTML elements
        classNameString = element.className;
      } else if (element.className.baseVal) {
        // SVG elements with className.baseVal
        classNameString = element.className.baseVal;
      } else if (element.className.toString) {
        // Fallback for other cases
        classNameString = element.className.toString();
      }
      
      if (classNameString) {
        const classes = classNameString.split(' ').filter(c => c.trim());
        if (classes.length > 0) {
          selector += '.' + classes.join('.');
        }
      }
    }
    
    // Add attributes
    const attributes = ['name', 'type', 'data-testid', 'data-test', 'data-cy', 'data-qa'];
    for (const attr of attributes) {
      const value = element.getAttribute(attr);
      if (value) {
        selector += `[${attr}="${value}"]`;
        break; // Use first available attribute
      }
    }
    
    return selector;
  }

  // Generate XPath selector
  function generateXPath(element) {
    if (element.id) {
      return `//*[@id="${element.id}"]`;
    }
    
    const path = [];
    let current = element;
    
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let selector = current.tagName.toLowerCase();
      
      // Add position if there are siblings with same tag
      const siblings = Array.from(current.parentElement?.children || [])
        .filter(sibling => sibling.tagName === current.tagName);
      
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        selector += `[${index}]`;
      }
      
      path.unshift(selector);
      current = current.parentElement;
    }
    
    return '/' + path.join('/');
  }

  function showHoverIndicator(element) {
    const isMainFrame = window === window.top;

    if (!hoverIndicator || !recordingState.hoverIndicatorEnabled) {
      return;
    }

    const rect = element.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) {
      return;
    }

    // Set element type for styling
    const elementType = getElementType(element);
    hoverIndicator.setAttribute('data-element-type', elementType);

    if (isMainFrame) {
      updateHoverIndicatorBounds(rect.left, rect.top, rect.width, rect.height);
      hoverIndicator.style.display = 'block';
      currentHoveredElement = element;
      return;
    }

    // For iframes, always send message to main frame to handle the indicator.
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'EGGREC_SHOW_HOVER_INDICATOR',
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        elementType: elementType
      }, '*');
      return; // Don't show indicator in iframe, let main frame handle it
    }

    // Fallback: draw indicator within the iframe if we can't notify the parent
    updateHoverIndicatorBounds(rect.left, rect.top, rect.width, rect.height);
    hoverIndicator.style.display = 'block';
    currentHoveredElement = element;
  }

  function hideHoverIndicator() {
    if (!hoverIndicator) return;

    hoverIndicator.style.opacity = '0';
    hoverIndicator.style.display = 'none';
    hoverIndicator.style.transform = 'translate3d(0, 0, 0)';
    hoverIndicator.style.width = '0px';
    hoverIndicator.style.height = '0px';

    currentHoveredElement = null;
  }

  function enableHoverIndicator() {
    createHoverIndicator();
    
    // Add mouseover listener to document
    document.addEventListener('mouseover', recorder_handleMouseOver, { capture: true });
    document.addEventListener('mouseout', recorder_handleMouseOut, { capture: true });
    document.addEventListener('scroll', hideHoverIndicator, { capture: true });
    window.addEventListener('resize', hideHoverIndicator, { capture: true });
  }

  function enableClickRecording() {
    // Add click listener to document with capture and ability to preventDefault
    document.addEventListener('click', recorder_handleClickEvent, { capture: true, passive: false });
    console.log('🖱️ Click recording enabled');
  }

  function enableBlurRecording() {
    // Add blur listener to document with capture
    document.addEventListener('blur', recorder_handleBlurEvent, { capture: true });
    console.log('📝 Blur recording enabled');
  }

  function disableBlurRecording() {
    // Remove blur listener
    document.removeEventListener('blur', recorder_handleBlurEvent, { capture: true });
    console.log('📝 Blur recording disabled');
  }

  function disableClickRecording() {
    // Remove click listener
    document.removeEventListener('click', recorder_handleClickEvent, { capture: true, passive: false });
    console.log('🖱️ Click recording disabled');
  }

  function disableHoverIndicator() {
    hideHoverIndicator();
    
    // Remove event listeners
    document.removeEventListener('mouseover', recorder_handleMouseOver, { capture: true });
    document.removeEventListener('mouseout', recorder_handleMouseOut, { capture: true });
    document.removeEventListener('scroll', hideHoverIndicator, { capture: true });
    window.removeEventListener('resize', hideHoverIndicator, { capture: true });
  }

  function recorder_handleMouseOver(event) {
    const element = event.target;

    if (!recordingState.hoverIndicatorEnabled) {
      return;
    }
    
    // Skip if hovering over our own indicator elements
    if (isHoverOverlayNode(element)) {
      return;
    }
    if (isControlBarElement(element)) {
      return;
    }
    // TODO: Commented out tooltip check for future use
    // if (element === hoverTooltip || element.closest('.eggrec-hover-tooltip')) {
    //   return;
    // }
    
    if (!element || typeof element.getBoundingClientRect !== 'function' || !element.tagName) {
      return;
    }

    // Skip very small elements or elements that are likely not interactive
    const rect = element.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      return;
    }
    
    // Skip elements that are likely decorative
    const tagName = element.tagName.toLowerCase();
    if (['script', 'style', 'meta', 'link', 'title'].includes(tagName)) {
      return;
    }
    
    showHoverIndicator(element);
  }

  function recorder_handleMouseOut(event) {
    if (!recordingState.hoverIndicatorEnabled) return;
    
    const element = event.target;
    
    // Only hide if we're leaving the currently hovered element
    if (element === currentHoveredElement) {
      hideHoverIndicator();
      
      // If we're in an iframe, also send hide message to main frame
      const isMainFrame = window === window.top;
      if (!isMainFrame && window.parent && window.parent !== window) {
        console.log('🖱️ [IFRAME] Sending hide message to main frame');
        window.parent.postMessage({
          type: 'EGGREC_HIDE_HOVER_INDICATOR'
        }, '*');
      }
    }
  }

  // Click event handling functions
  function recorder_handleClickEvent(event) {
    const isMainFrame = window === window.top;
    const frameType = isMainFrame ? 'MAIN' : 'IFRAME';
    const now = Date.now();
    
    console.log(`🖱️ [${frameType}] Click event detected:`, event.target?.tagName || 'UNKNOWN');
    
    // Skip synthetic events (created by our navigation handler)
    if (event.isSynthetic) {
      console.log(`🖱️ [${frameType}] Synthetic click event, skipping`);
      return;
    }
    
    if (event.isTrusted === false) {
      console.log(`🖱️ [${frameType}] Untrusted (likely replayed) click event, skipping`);
      return;
    }
    
    if (recorder_lastLabelProxyClick.element &&
        event.target === recorder_lastLabelProxyClick.element &&
        (now - recorder_lastLabelProxyClick.timestamp) < recorder_LABEL_PROXY_WINDOW_MS) {
      console.log(`🖱️ [${frameType}] Skipping duplicate label-triggered click for:`, event.target.tagName);
      recorder_lastLabelProxyClick.element = null;
      recorder_lastLabelProxyClick.timestamp = 0;
      return;
    }
    
    // Handle label clicks by preferring the associated input element
    let targetElement = event.target;
    let usedLabelProxy = false;
    
    let labelElement = null;
    if (targetElement?.tagName && targetElement.tagName.toLowerCase() === 'label') {
      labelElement = targetElement;
    } else if (targetElement?.closest) {
      labelElement = targetElement.closest('label');
    }
    
    if (labelElement && labelElement.htmlFor) {
      const associatedInput = document.getElementById(labelElement.htmlFor);
      if (associatedInput) {
        console.log(`🖱️ [${frameType}] Label click detected, using associated input:`, associatedInput.tagName);
        targetElement = associatedInput;
        usedLabelProxy = true;
        recorder_lastLabelProxyClick.element = associatedInput;
        recorder_lastLabelProxyClick.timestamp = now;
      }
    }
    
    if (!usedLabelProxy &&
        recorder_lastLabelProxyClick.element &&
        (now - recorder_lastLabelProxyClick.timestamp) > recorder_LABEL_PROXY_WINDOW_MS) {
      recorder_lastLabelProxyClick.element = null;
      recorder_lastLabelProxyClick.timestamp = 0;
    }
    
    // Handle SVG child element clicks by preferring the parent SVG element
    if (targetElement && isSVGChildElement(targetElement)) {
      const parentSVG = targetElement.closest('svg');
      if (parentSVG) {
        console.log(`🖱️ [${frameType}] SVG child element click detected, using parent SVG:`, parentSVG.tagName);
        targetElement = parentSVG;
      }
    }
    
    const element = targetElement;
    if (!element) {
      console.log(`🖱️ [${frameType}] No valid element for click, skipping`);
      return;
    }

    if (isHoverOverlayNode(element)) {
      console.log(`🖱️ [${frameType}] Skipping click on indicator element`);
      return;
    }

    if (isControlBarElement(element)) {
      console.log(`🖱️ [${frameType}] Skipping click on control bar element`);
      return;
    }

    if (typeof element.getBoundingClientRect !== 'function') {
      console.log(`🖱️ [${frameType}] Element has no bounding client rect, skipping`);
      return;
    }

    const rect = element.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) {
      console.log(`🖱️ [${frameType}] Element too small for click recording`);
      return;
    }

    const tagName = element.tagName?.toLowerCase?.();
    if (!tagName || ['script', 'style', 'meta', 'link', 'title'].includes(tagName)) {
      console.log(`🖱️ [${frameType}] Decorative element, skipping click recording`);
      return;
    }

    if (recordingState.assertModeEnabled) {
      event.preventDefault();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
      event.stopPropagation();

      if (!recordingState.isRecording || recordingState.isPaused) {
        console.log(`🛡️ [${frameType}] Assert mode active but recording disabled or paused; suppressing click.`);
        return;
      }

      const preferredBoundingElement = currentHoveredElement && currentHoveredElement !== element
        ? currentHoveredElement
        : element;

      let boundingBoxData = computeBoundingBoxDataForElement(preferredBoundingElement);
      if (!boundingBoxData && preferredBoundingElement !== element) {
        boundingBoxData = computeBoundingBoxDataForElement(element);
      }

      const elementSelectors = recorder_getElementSelectors(element);
      const elementInfo = recorder_getElementInfo(element);

      const assertEventData = {
        timestamp: now,
        action: 'assert',
        data: [],
        elements: elementInfo,
        elementSelectors: elementSelectors,
        boundingBox: boundingBoxData,
        url: window.location.href,
        tabId: null,
        source: 'wjr-core'
      };

      if (element.id) {
        assertEventData.data.push({
          type: 'elementId',
          value: element.id,
          order: 0
        });
      }

      console.log(`🛡️ [${frameType}] Capturing assert event for element:`, element);

      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'recordingEvent',
          eventData: assertEventData
        }, (response) => {
          console.log(`🛡️ [${frameType}] Assert event sent, response:`, response);
        });
      }

      hideHoverIndicator();
      return;
    }

    if (recordingState.moveToModeEnabled) {
      event.preventDefault();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
      event.stopPropagation();

      if (!recordingState.isRecording || recordingState.isPaused) {
        console.log(`🎯 [${frameType}] MoveTo mode active but recording disabled or paused; suppressing click.`);
        return;
      }

      const preferredBoundingElement = currentHoveredElement && currentHoveredElement !== element
        ? currentHoveredElement
        : element;

      let boundingBoxData = computeBoundingBoxDataForElement(preferredBoundingElement);
      if (!boundingBoxData && preferredBoundingElement !== element) {
        boundingBoxData = computeBoundingBoxDataForElement(element);
      }

      const elementSelectors = recorder_getElementSelectors(element);
      const elementInfo = recorder_getElementInfo(element);

      const moveToEventData = {
        timestamp: now,
        action: 'moveto',
        data: [],
        elements: elementInfo,
        elementSelectors: elementSelectors,
        boundingBox: boundingBoxData,
        url: window.location.href,
        tabId: null,
        source: 'wjr-core'
      };

      if (element.id) {
        moveToEventData.data.push({
          type: 'elementId',
          value: element.id,
          order: 0
        });
      }

      console.log(`🎯 [${frameType}] Capturing moveto event for element:`, element);

      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'recordingEvent',
          eventData: moveToEventData
        }, (response) => {
          console.log(`🎯 [${frameType}] MoveTo event sent, response:`, response);
        });
      }

      hideHoverIndicator();
      return;
    }
    
    if (!recordingState.clickRecordingEnabled || !recordingState.isRecording || recordingState.isPaused) {
      console.log(`🖱️ [${frameType}] Click recording disabled, paused, or not recording`);
      return;
    }
    
    const elementSignature = recorder_getElementSignature(element);
    
    if (recorder_lastRecordedClick.element &&
        recorder_lastRecordedClick.element === element &&
        (now - recorder_lastRecordedClick.timestamp) < recorder_DUPLICATE_CLICK_WINDOW_MS) {
      console.log(`🖱️ [${frameType}] Skipping duplicate click on same element within ${recorder_DUPLICATE_CLICK_WINDOW_MS}ms`);
      return;
    }
    
    if (recorder_lastRecordedClick.signature === elementSignature &&
        (now - recorder_lastRecordedClick.timestamp) < recorder_DUPLICATE_CLICK_WINDOW_MS) {
      console.log(`🖱️ [${frameType}] Skipping duplicate click with matching signature within ${recorder_DUPLICATE_CLICK_WINDOW_MS}ms`);
      return;
    }
    
    let boundingBoxData = null;
    if (currentHoveredElement) {
      boundingBoxData = computeBoundingBoxDataForElement(currentHoveredElement);
    }
    if (!boundingBoxData) {
      boundingBoxData = computeBoundingBoxDataForElement(element);
    }
    
    console.log(`🖱️ [${frameType}] Recording click event for:`, element);
    
    // Check if this click will cause navigation
    const willNavigate = isNavigationAction(element, event);
    
    if (willNavigate) {
      console.log(`🖱️ [${frameType}] Navigation action detected - using strict handshake approach`);
      
      // Prevent the navigation temporarily with strict prevention
      event.preventDefault();
      event.stopImmediatePropagation();
      
      // Keep hover indicator visible during screenshot capture
      if (hoverIndicator && recordingState.hoverIndicatorEnabled) {
        hoverIndicator.style.display = 'block';
        hoverIndicator.style.opacity = '1';
      }
      
      recorder_lastRecordedClick.element = element;
      recorder_lastRecordedClick.signature = elementSignature;
      recorder_lastRecordedClick.timestamp = now;

      // Create click event data
      const clickEventData = {
        timestamp: Date.now(),
        action: 'click',
        data: [], // Empty data array as requested
        elements: recorder_getElementInfo(element), // Element information (legacy string format)
        elementSelectors: recorder_getElementSelectors(element), // Enhanced selector data
        boundingBox: boundingBoxData, // Bounding box data for element extraction
        url: window.location.href,
        tabId: null, // Will be set by background script
        source: 'wjr-core' // Identify this as our script
      };
      
      console.log(`🖱️ [${frameType}] Sending click event data:`, clickEventData);
      
      // Send click event to background script for screenshot capture with strict handshake
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'recordingEvent',
          eventData: clickEventData
        }, (response) => {
          console.log(`🖱️ [${frameType}] Click event sent, response:`, response);
          
          // Proceed ONLY after acknowledgment from background script
          if (response && response.success && response.acknowledged) {
            console.log(`🖱️ [${frameType}] Received acknowledgment, executing navigation`);
            
            // Hide hover indicator
            if (hoverIndicator) {
              hoverIndicator.style.display = 'none';
              hoverIndicator.style.opacity = '0';
            }
            
            // Execute the original navigation action
            executeNavigationAction(element, event);
          } else {
            console.warn(`🖱️ [${frameType}] No acknowledgment received, executing navigation anyway`);
            executeNavigationAction(element, event);
          }
        });
      } else {
        console.warn(`🖱️ [${frameType}] Chrome runtime not available, executing navigation immediately`);
        executeNavigationAction(element, event);
      }
    } else {
      console.log(`🖱️ [${frameType}] Non-navigation action - proceeding normally`);
      
      // For non-navigation actions, proceed normally (async screenshot)
      recorder_lastRecordedClick.element = element;
      recorder_lastRecordedClick.signature = elementSignature;
      recorder_lastRecordedClick.timestamp = now;

      const clickEventData = {
        timestamp: Date.now(),
        action: 'click',
        data: [],
        elements: recorder_getElementInfo(element), // Element information (legacy string format)
        elementSelectors: recorder_getElementSelectors(element), // Enhanced selector data
        boundingBox: boundingBoxData, // Bounding box data for element extraction
        url: window.location.href,
        tabId: null,
        source: 'wjr-core' // Identify this as our script
      };
      
      // Send event for async screenshot capture
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'recordingEvent',
          eventData: clickEventData
        }, (response) => {
          console.log(`🖱️ [${frameType}] Click event sent, response:`, response);
        });
      }
      
      // Let the click proceed naturally for non-navigation actions
    }
  }

  // Blur event handling function
  function recorder_handleBlurEvent(event) {
    const isMainFrame = window === window.top;
    const frameType = isMainFrame ? 'MAIN' : 'IFRAME';
    const element = event.target;
    
    console.log(`📝 [${frameType}] Blur event detected:`, element?.tagName || 'UNKNOWN');
    
    // Check if element is one of the supported field types
    if (!isSupportedBlurField(element)) {
      console.log(`📝 [${frameType}] Element not a supported blur field, skipping`);
      return;
    }
    
    // Skip if recording is paused
    if (recordingState.isPaused) {
      console.log(`📝 [${frameType}] Recording paused, skipping blur event`);
      return;
    }
    
    // Skip if not recording
    if (!recordingState.isRecording) {
      console.log(`📝 [${frameType}] Not recording, skipping blur event`);
      return;
    }
    
    console.log(`📝 [${frameType}] Processing blur event for supported field:`, element.tagName, element.type || 'N/A');
    
    // Collect element information and bounding box data
    const elementSignature = recorder_getElementSignature(element);
    const boundingBoxData = computeBoundingBoxDataForElement(element);
    
    // Get field value based on field type
    let fieldValue = '';
    if (element.type === 'checkbox') {
      fieldValue = element.checked ? 'checked' : 'unchecked';
    } else {
      fieldValue = element.value || '';
    }
    
    // Filter out empty fields for blur events
    // Skip if field value is empty (except for checkboxes which always have a value)
    if (element.type !== 'checkbox' && (!fieldValue || fieldValue.trim() === '')) {
      console.log(`📝 [${frameType}] Field is empty, skipping blur event for:`, element.tagName, element.type || 'N/A');
      return;
    }
    
    // Filter out sensitive financial/personal information fields
    if (isSensitiveField(element)) {
      console.log(`🚫 [${frameType}] Sensitive field detected, skipping capture for security`);
      return;
    }
    
    // Get associated label text
    const labelText = getAssociatedLabelText(element);
    
    // Create input field event data
    const inputFieldEventData = {
      timestamp: Date.now(),
      action: 'inputField',
      data: [
        {
          type: 'fieldType',
          value: getFieldType(element),
          order: 1
        },
        {
          type: 'fieldValue', 
          value: fieldValue,
          order: 2
        },
        {
          type: 'labelText',
          value: labelText,
          order: 3
        }
      ],
      elements: recorder_getElementInfo(element), // Element information (legacy string format)
      elementSelectors: recorder_getElementSelectors(element), // Enhanced selector data
      boundingBox: boundingBoxData, // Bounding box data for element extraction
      url: window.location.href,
      tabId: null, // Will be set by background script
      source: 'wjr-core' // Identify this as our script
    };
    
    console.log(`📝 [${frameType}] Input field event data:`, inputFieldEventData);
    
    // Send event to background script
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({
        action: 'recordingEvent',
        eventData: inputFieldEventData
      }, (response) => {
        console.log(`📝 [${frameType}] Input field event sent, response:`, response);
      });
    }
  }
  
  // Helper function to check if element is a supported blur field
  function isSupportedBlurField(element) {
    if (!element || !element.tagName) {
      return false;
    }
    
    const tagName = element.tagName.toLowerCase();
    const type = element.type ? element.type.toLowerCase() : '';
    
    // Check for textarea
    if (tagName === 'textarea') {
      return true;
    }
    
    // Check for input fields
    if (tagName === 'input') {
      // Text inputs
      if (type === 'text' || type === '') {
        return true;
      }
      
      // Email inputs
      if (type === 'email') {
        return true;
      }
      
      // Username inputs (common patterns)
      if (type === 'text' && (
        element.name?.toLowerCase().includes('user') ||
        element.id?.toLowerCase().includes('user') ||
        element.placeholder?.toLowerCase().includes('user')
      )) {
        return true;
      }
      
      // Password inputs
      if (type === 'password') {
        return true;
      }
      
      // Checkbox inputs
      if (type === 'checkbox') {
        return true;
      }
    }
    
    return false;
  }
  
  // Helper function to detect if a field contains sensitive financial/personal information
  function isSensitiveField(element) {
    if (!element) return false;
    
    const sensitivePatterns = [
      // Credit card patterns
      'credit-card', 'creditcard', 'card-number', 'cardnumber', 'cc-number', 'ccnumber',
      'credit_card', 'card_number', 'cc_number',
      // Financial patterns
      'bank-account', 'bankaccount', 'account-number', 'accountnumber',
      'routing-number', 'routingnumber', 'iban', 'swift', 'bic',
      // Social Security patterns
      'ssn', 'social-security', 'socialsecurity', 'social_security',
      // Personal identification
      'cvv', 'cvc', 'cvv2', 'security-code', 'securitycode',
      'pin', 'pin-code', 'pincode',
      // Other sensitive patterns
      'security-answer', 'securityanswer', 'mothers-maiden', 'mothersmaiden',
      'birth-certificate', 'birthcertificate', 'passport', 'license-number',
      'drivers-license', 'driverslicense'
    ];
    
    // Check id attribute
    const id = element.id ? element.id.toLowerCase() : '';
    for (const pattern of sensitivePatterns) {
      if (id.includes(pattern)) {
        console.log(`🚫 Sensitive field detected by id: ${id}`);
        return true;
      }
    }
    
    // Check name attribute
    const name = element.name ? element.name.toLowerCase() : '';
    for (const pattern of sensitivePatterns) {
      if (name.includes(pattern)) {
        console.log(`🚫 Sensitive field detected by name: ${name}`);
        return true;
      }
    }
    
    // Check autocomplete attribute (HTML5 standard)
    const autocomplete = element.autocomplete ? element.autocomplete.toLowerCase() : '';
    const sensitiveAutocompleteValues = [
      'cc-number', 'cc-csc', 'cc-exp', 'cc-exp-month', 'cc-exp-year',
      'transaction-amount', 'transaction-code'
    ];
    for (const val of sensitiveAutocompleteValues) {
      if (autocomplete.includes(val)) {
        console.log(`🚫 Sensitive field detected by autocomplete: ${autocomplete}`);
        return true;
      }
    }
    
    // Check associated label text
    const labelText = getAssociatedLabelText(element).toLowerCase();
    const sensitiveLabelPatterns = [
      'credit card', 'card number', 'cc number', 'cvv', 'cvc',
      'bank account', 'routing', 'ssn', 'social security',
      'pin', 'security code', 'passport', 'license'
    ];
    for (const pattern of sensitiveLabelPatterns) {
      if (labelText.includes(pattern)) {
        console.log(`🚫 Sensitive field detected by label: ${labelText}`);
        return true;
      }
    }
    
    return false;
  }
  
  // Helper function to get field type for logging
  function getFieldType(element) {
    if (!element) return 'unknown';
    
    const tagName = element.tagName.toLowerCase();
    const type = element.type ? element.type.toLowerCase() : '';
    
    if (tagName === 'textarea') return 'textarea';
    if (tagName === 'input') {
      if (type === 'password') return 'password';
      if (type === 'email') return 'email';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'text' || type === '') return 'text';
    }
    
    return `${tagName}-${type}`;
  }
  
  // Helper function to get associated label text for an input field
  function getAssociatedLabelText(element) {
    if (!element) return '';
    
    // Method 1: Check for explicit label association via 'for' attribute
    if (element.id) {
      const label = document.querySelector(`label[for="${element.id}"]`);
      if (label) {
        return label.textContent?.trim() || '';
      }
    }
    
    // Method 2: Check if element is inside a label
    const parentLabel = element.closest('label');
    if (parentLabel) {
      return parentLabel.textContent?.trim() || '';
    }
    
    // Method 3: Check for aria-label
    if (element.getAttribute('aria-label')) {
      return element.getAttribute('aria-label');
    }
    
    // Method 4: Check for placeholder as fallback
    if (element.placeholder) {
      return element.placeholder;
    }
    
    // Method 5: Check for name attribute as last resort
    if (element.name) {
      return element.name;
    }
    
    return '';
  }
  
  // Helper function to detect if a click will cause navigation
  function isNavigationAction(element, event) {
    const tagName = element.tagName.toLowerCase();
    
    // Check for links
    if (tagName === 'a' && element.href) {
      // Don't block when the link won't unload the page:
      // modifiers, target, download, same-document hash, javascript:
      if (element.target === '_blank' || event.ctrlKey || event.metaKey) return false;
      if (element.download) return false;
      if (element.href.startsWith('javascript:')) return false;
      if (element.origin === location.origin && element.hash && element.pathname === location.pathname) return false;
      
      // If we get here, it's a navigation that will unload the page
      return true;
    }
    
    // Check for form submissions
    if (tagName === 'button' && element.type === 'submit') {
      return true;
    }
    
    if (tagName === 'input' && element.type === 'submit') {
      return true;
    }
    
    // Check for elements with onclick that might navigate
    if (element.onclick || element.getAttribute('onclick')) {
      const onclick = element.onclick || element.getAttribute('onclick');
      
      // Handle both function and string onclick handlers
      if (onclick) {
        let onclickString = '';
        
        if (typeof onclick === 'function') {
          // Convert function to string for analysis
          onclickString = onclick.toString();
        } else if (typeof onclick === 'string') {
          // Already a string
          onclickString = onclick;
        }
        
        // Check if the onclick handler contains navigation code
        if (onclickString && (
          onclickString.includes('window.location') ||
          onclickString.includes('document.location') ||
          onclickString.includes('location.href') ||
          onclickString.includes('location.replace') ||
          onclickString.includes('location.assign') ||
          onclickString.includes('history.pushState') ||
          onclickString.includes('history.replaceState') ||
          onclickString.includes('router.push') ||
          onclickString.includes('router.navigate') ||
          onclickString.includes('navigate(') ||
          onclickString.includes('goto(') ||
          onclickString.includes('redirect(')
        )) {
          return true;
        }
      }
    }
    
    // Check for elements with data attributes that might trigger navigation
    if (element.dataset && (
      element.dataset.href ||
      element.dataset.url ||
      element.dataset.navigate ||
      element.dataset.redirect ||
      element.dataset.route ||
      element.dataset.link ||
      element.dataset.to ||
      element.dataset.path
    )) {
      return true;
    }
    
    // Check for elements with specific classes that commonly indicate navigation
    const className = element.className || '';
    const classList = element.classList || [];
    
    // Common navigation-related class patterns
    const navigationClasses = [
      'nav-link', 'nav-item', 'menu-item', 'menu-link',
      'breadcrumb', 'breadcrumb-item', 'breadcrumb-link',
      'tab-link', 'tab-item', 'tab-button',
      'card-link', 'tile-link', 'item-link',
      'btn-link', 'link-button', 'nav-button',
      'router-link', 'route-link', 'page-link',
      'clickable', 'interactive', 'selectable'
    ];
    
    // Check if element has navigation-related classes
    for (const navClass of navigationClasses) {
      if (className.includes(navClass) || classList.contains(navClass)) {
        return true;
      }
    }
    
    // Check for elements with specific roles that indicate navigation
    const role = element.getAttribute('role');
    if (role && (
      role === 'link' ||
      role === 'button' ||
      role === 'tab' ||
      role === 'menuitem' ||
      role === 'navigation' ||
      role === 'heading'
    )) {
      // For heading role, check if it's clickable (has click handlers or is in a clickable container)
      if (role === 'heading') {
        const hasClickHandlers = element.onclick || 
                                element.getAttribute('onclick') ||
                                element.getAttribute('data-click') ||
                                element.getAttribute('data-action') ||
                                element.getAttribute('data-handler') ||
                                element.closest('[onclick]') ||
                                element.closest('[data-click]') ||
                                element.closest('[data-action]');
        
        if (hasClickHandlers) {
          return true;
        }
      } else {
        return true;
      }
    }
    
    // Check for elements with href attribute (even if not <a> tags)
    if (element.href && element.href !== '') {
      return true;
    }
    
    // Check for elements that are commonly used for navigation in modern frameworks
    // Look for elements with click handlers that might be navigation
    if (element.addEventListener || element.onclick) {
      // Check if element has event listeners that might handle navigation
      // This is a heuristic - if an element has click handling, it might navigate
      const hasClickHandlers = element.onclick || 
                              element.getAttribute('onclick') ||
                              element.getAttribute('data-click') ||
                              element.getAttribute('data-action') ||
                              element.getAttribute('data-handler');
      
      if (hasClickHandlers) {
        // Additional checks for elements that are likely navigation
        const isLikelyNavigation = (
          // Elements with text content that looks like navigation
          (element.textContent && element.textContent.trim().length > 0) ||
          // Elements with specific attributes
          element.getAttribute('data-testid') ||
          element.getAttribute('data-cy') ||
          element.getAttribute('data-qa') ||
          // Elements with specific parent structures
          element.closest('[role="navigation"]') ||
          element.closest('.nav') ||
          element.closest('.menu') ||
          element.closest('.breadcrumb') ||
          element.closest('.tabs') ||
          element.closest('.pagination')
        );
        
        if (isLikelyNavigation) {
          return true;
        }
      }
    }
    
    return false;
  }
  
  // Helper function to execute navigation action
  function executeNavigationAction(element, event) {
    const tagName = element.tagName.toLowerCase();
    
    if (tagName === 'a' && element.href) {
      // For links, handle target and modifier keys properly
      if (element.target === '_blank' || event.ctrlKey || event.metaKey) {
        // Open in new window/tab
        window.open(element.href, '_blank', 'noopener');
      } else {
        // Navigate current window
        window.location.assign(element.href);
      }
    } else if (tagName === 'button' && element.type === 'submit') {
      // For submit buttons, find and submit the form with submitter semantics
      const form = element.closest('form');
      if (form) {
        form.requestSubmit(element);
      }
    } else if (tagName === 'input' && element.type === 'submit') {
      // For submit inputs, find and submit the form with submitter semantics
      const form = element.closest('form');
      if (form) {
        form.requestSubmit(element);
      }
    } else if (typeof element.onclick === 'function') {
      // Call onclick function directly with proper event context
      element.onclick.call(element, new MouseEvent('click', { 
        bubbles: true, 
        cancelable: true 
      }));
    } else if (element.getAttribute('onclick')) {
      // Handle onclick attribute (string-based handlers)
      const onclickString = element.getAttribute('onclick');
      console.log(`🔄 [NAV] Executing onclick attribute:`, onclickString);
      try {
        // Create a synthetic click event and let the browser handle the onclick
        const syntheticEvent = new MouseEvent('click', { 
          bubbles: true, 
          cancelable: true 
        });
        element.dispatchEvent(syntheticEvent);
      } catch (error) {
        console.error('❌ Error executing onclick attribute:', error);
        // Fallback: try direct execution
        try {
          element.click();
        } catch (fallbackError) {
          console.error('❌ Fallback click also failed:', fallbackError);
        }
      }
    } else if (element.href) {
      // Handle links that might not be <a> tags but have href
      if (element.target === '_blank' || event.ctrlKey || event.metaKey) {
        window.open(element.href, '_blank', 'noopener');
      } else {
        window.location.assign(element.href);
      }
    } else {
      // Fallback: let site handlers run as default
      element.click();
    }
  }

  // Element extraction removed - not implemented in content script

  // Core cleanup function
  function coreCleanup() {
    const isMainFrameCleanup = window === window.top;
    const frameType = isMainFrameCleanup ? 'MAIN' : 'IFRAME';
    console.log(`🧹 [${frameType}] coreCleanup called - cleaning up hover indicator and listeners`);
    recordingState.isRecording = false;
    recordingState.isPaused = false;
    recordingState.sessionId = null;
    recordingState.hoverIndicatorEnabled = false;
    recordingState.clickRecordingEnabled = false;
    setAssertModeEnabled(false, { broadcast: false });
    
    // Clean up hover indicator
    disableHoverIndicator();
    if (hoverIndicator && hoverIndicator.parentNode) {
      hoverIndicator.parentNode.removeChild(hoverIndicator);
    }
    if (hoverOverlayHost && hoverOverlayHost.parentNode) {
      hoverOverlayHost.parentNode.removeChild(hoverOverlayHost);
    }
    hoverIndicator = null;
    hoverOverlayContainer = null;
    hoverOverlayShadow = null;
    hoverOverlayHost = null;
    // TODO: Commented out tooltip cleanup for future use
    // if (hoverTooltip && hoverTooltip.parentNode) {
    //   hoverTooltip.parentNode.removeChild(hoverTooltip);
    // }
    
    // Clean up click recording
    disableClickRecording();
    disableBlurRecording();
    
    // Remove iframe message listener (only in main frame)
    const isMainFrameListener = window === window.top;
    if (isMainFrameListener) {
      window.removeEventListener('message', handleIframeHoverMessage);
    }

    window.removeEventListener('message', handleAssertModeToggleMessage);
    window.removeEventListener('message', handleMoveToModeToggleMessage);
  }

  // Handle iframe hover messages
  function handleIframeHoverMessage(event) {
    console.log('🖱️ [MAIN] Received message:', event.data);
    
    if (event.data && event.data.type) {
      switch (event.data.type) {
        case 'EGGREC_SHOW_HOVER_INDICATOR':
          if (recordingState.hoverIndicatorEnabled && hoverIndicator) {
            const { left, top, width, height, elementType } = event.data;
            
            let finalLeft = left;
            let finalTop = top;
            
            // This message is from an iframe, so we need to calculate the absolute position
            // Find the iframe that sent this message
            const iframes = document.querySelectorAll('iframe');
            let targetIframe = null;
            
            // Try to find the iframe by checking which one contains the element
            for (const iframe of iframes) {
              try {
                // Check if this iframe's content window is the sender
                if (iframe.contentWindow === event.source) {
                  targetIframe = iframe;
                  break;
                }
              } catch (e) {
                // Cross-origin iframe, skip
                continue;
              }
            }
            
            if (targetIframe) {
              const iframeRect = targetIframe.getBoundingClientRect();
              
              // Convert iframe coordinates to main frame coordinates
              finalLeft = iframeRect.left + left;
              finalTop = iframeRect.top + top;
            }
            
            // Set element type for styling
            hoverIndicator.setAttribute('data-element-type', elementType);

            updateHoverIndicatorBounds(finalLeft, finalTop, width, height);
            hoverIndicator.style.display = 'block';
            
          } else {
            // Cannot show indicator
          }
          break;
          
        case 'EGGREC_HIDE_HOVER_INDICATOR':
          if (hoverIndicator) {
            hideHoverIndicator();
          }
          break;
      }
    }
  }

  function handleAssertModeToggleMessage(event) {
    if (!event || !event.data || event.data.type !== 'EGGREC_ASSERT_MODE_TOGGLE') {
      return;
    }

    const enabled = !!event.data.enabled;
    setAssertModeEnabled(enabled, { broadcast: false });
    broadcastAssertModeState(enabled);
  }

  function handleMoveToModeToggleMessage(event) {
    if (!event || !event.data || event.data.type !== 'EGGREC_MOVETO_MODE_TOGGLE') {
      return;
    }

    const enabled = !!event.data.enabled;
    setMoveToModeEnabled(enabled, { broadcast: false });
    broadcastMoveToModeState(enabled);
  }

  // Initialize core recording functionality
  function initializeCore() {
    // Only enable hover indicator and click recording if we're actually recording
    // This prevents hover from being active when recording is stopped
    if (recordingState.isRecording && !recordingState.isPaused) {
      enableHoverIndicator();
      enableClickRecording();
      enableBlurRecording();
    }
    
    // Set up message listener
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        // Handle core messages
        if (recorder_handleCoreMessage(request, sender, sendResponse)) {
          return true;
        }
        
        // Handle frame-specific messages
        const isMainFrame = window === window.top;
        
        return false;
      });
    }

    window.addEventListener('message', handleAssertModeToggleMessage);
    window.addEventListener('message', handleMoveToModeToggleMessage);

    // Set up iframe message listener (only in main frame)
    const isMainFrame = window === window.top;
    if (isMainFrame) {
      window.addEventListener('message', handleIframeHoverMessage);
    }

    // Set up cleanup on page unload
    window.addEventListener('beforeunload', () => {
      coreCleanup();
    });

  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeCore, { once: true });
  } else {
    initializeCore();
  }

})();

