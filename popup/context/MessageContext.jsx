import React, { createContext, useContext, useState, useCallback } from 'react';

// Create the context
const MessageContext = createContext();

// Custom hook to use the message context
export const useMessage = () => {
  const context = useContext(MessageContext);
  if (!context) {
    throw new Error('useMessage must be used within a MessageProvider');
  }
  return context;
};

// Provider component
export const MessageProvider = ({ children }) => {
  const [message, setMessage] = useState(null);
  const [timeoutId, setTimeoutId] = useState(null);

  // Clear any existing timeout
  const clearTimeout = useCallback(() => {
    if (timeoutId) {
      window.clearTimeout(timeoutId);
      setTimeoutId(null);
    }
  }, [timeoutId]);

  // Show a message
  const showMessage = useCallback((type, text, duration = null) => {
    // Clear any existing timeout
    clearTimeout();

    // Set the new message
    setMessage({ type, text, timestamp: Date.now() });

    // Set auto-dismiss based on type and duration
    let autoDismissTime = duration;
    
    if (duration === null) {
      // Default behavior: success auto-dismisses after 3 seconds, others don't
      if (type === 'success') {
        autoDismissTime = 3000;
      }
    }

    if (autoDismissTime && autoDismissTime > 0) {
      const newTimeoutId = window.setTimeout(() => {
        setMessage(null);
        setTimeoutId(null);
      }, autoDismissTime);
      
      setTimeoutId(newTimeoutId);
    }
  }, [clearTimeout]);

  // Show success message
  const showSuccess = useCallback((text, duration = null) => {
    showMessage('success', text, duration);
  }, [showMessage]);

  // Show error message
  const showError = useCallback((text, duration = null) => {
    showMessage('error', text, duration);
  }, [showMessage]);

  // Show warning message
  const showWarning = useCallback((text, duration = null) => {
    showMessage('warning', text, duration);
  }, [showMessage]);

  // Show info message
  const showInfo = useCallback((text, duration = null) => {
    showMessage('info', text, duration);
  }, [showMessage]);

  // Dismiss message manually
  const dismissMessage = useCallback(() => {
    clearTimeout();
    setMessage(null);
  }, [clearTimeout]);

  // Clear message (alias for dismissMessage)
  const clearMessage = useCallback(() => {
    dismissMessage();
  }, [dismissMessage]);

  const value = {
    message,
    showMessage,
    showSuccess,
    showError,
    showWarning,
    showInfo,
    dismissMessage,
    clearMessage
  };

  return (
    <MessageContext.Provider value={value}>
      {children}
    </MessageContext.Provider>
  );
};

export default MessageContext; 