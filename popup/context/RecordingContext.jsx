import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { backgroundApi } from '../utils/backgroundApi';
import { ensureOriginPermission } from '../../modules/permissions.js';

// Create the context
const RecordingContext = createContext();

// Custom hook to use the recording context
export const useRecording = () => {
  const context = useContext(RecordingContext);
  if (!context) {
    throw new Error('useRecording must be used within a RecordingProvider');
  }
  return context;
};

// Provider component
export const RecordingProvider = ({ children }) => {
  const [recordingStatus, setRecordingStatus] = useState({
    isRecording: false,
    isPaused: false,
    sessionId: null,
    tabId: null,
    url: '',
    title: '',
    session: null,
    isStale: false,
    staleReason: null,
    resumeHint: null
  });

  // Check for existing recording session on mount
  useEffect(() => {
    const checkExistingRecording = async () => {
      try {
        const sessions = await backgroundApi.getRecordingSessions();
        const activeSession = sessions.find(session => session.isActive);
        
        if (activeSession) {
          // Check if there's an active recording
          const isPaused = await backgroundApi.isSessionPaused(activeSession.id);
          
          setRecordingStatus({
            isRecording: true,
            isPaused: isPaused,
            sessionId: activeSession.id,
            tabId: activeSession.tabId || null,
            url: activeSession.url || '',
            title: activeSession.title || '',
            session: activeSession,
            isStale: false,
            staleReason: null,
            resumeHint: null
          });
        }
      } catch (error) {
        console.warn('Could not check for existing recording:', error);
      }
    };

    checkExistingRecording();
  }, []);

  // Listen for recording status changes from background script
  useEffect(() => {
    const handleRecordingStatusChange = (request, sender, sendResponse) => {
      if (request.action === 'recordingStatusChanged') {
        console.log('📡 RecordingContext received status change:', request.status);
        
        if (request.status) {
          setRecordingStatus(prevStatus => ({
            ...prevStatus,
            isRecording: request.status.isRecording ?? prevStatus.isRecording,
            isPaused: request.status.isPaused ?? prevStatus.isPaused,
            sessionId: request.status.sessionId || prevStatus.sessionId,
            tabId: request.status.tabId || prevStatus.tabId,
            url: request.status.url || prevStatus.url,
            title: request.status.title || prevStatus.title,
            isStale: Object.prototype.hasOwnProperty.call(request.status, 'isStale') ? request.status.isStale : prevStatus.isStale,
            staleReason: request.status.staleReason || prevStatus.staleReason,
            resumeHint: request.status.resumeHint || prevStatus.resumeHint
          }));
        }
        
        sendResponse({ success: true });
      }
      
      if (request.action === 'recordingStarted') {
        console.log('📡 RecordingContext received recording started:', request);
        
        setRecordingStatus({
          isRecording: true,
          isPaused: false,
          sessionId: request.sessionId,
          tabId: request.tabId,
          url: request.url || '',
          title: request.title || '',
          session: request.session || null,
          isStale: false,
          staleReason: null,
          resumeHint: null
        });
        
        sendResponse({ success: true });
      }
      
      if (request.action === 'recordingStopped') {
        console.log('📡 RecordingContext received recording stopped:', request);
        
        setRecordingStatus({
          isRecording: false,
          isPaused: false,
          sessionId: null,
          tabId: null,
          url: '',
          title: '',
          session: null,
          isStale: false,
          staleReason: null,
          resumeHint: null
        });
        
        sendResponse({ success: true });
      }
      
      if (request.action === 'recordingPaused') {
        console.log('📡 RecordingContext received recording paused:', request);
        
        setRecordingStatus(prevStatus => ({
          ...prevStatus,
          isPaused: true,
          isStale: prevStatus.isStale,
          staleReason: prevStatus.staleReason,
          resumeHint: prevStatus.resumeHint
        }));
        
        sendResponse({ success: true });
      }
      
      if (request.action === 'recordingResumed') {
        console.log('📡 RecordingContext received recording resumed:', request);
        
        setRecordingStatus(prevStatus => ({
          ...prevStatus,
          isPaused: false,
          isStale: false,
          staleReason: null,
          resumeHint: prevStatus.resumeHint
        }));
        
        sendResponse({ success: true });
      }

      if (request.action === 'sessionStale') {
        console.log('📡 RecordingContext received session stale notice:', request);
        
        setRecordingStatus(prevStatus => ({
          ...prevStatus,
          isPaused: true,
          isStale: true,
          staleReason: request.reason || 'unknown',
          resumeHint: request.resumeHint || prevStatus.resumeHint,
          sessionId: request.sessionId || prevStatus.sessionId
        }));
        
        sendResponse({ success: true });
      }
    };

    // Add message listener for recording status updates
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleRecordingStatusChange);
    }

    return () => {
      // Clean up message listener
      if (chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleRecordingStatusChange);
      }
    };
  }, []);

  // Start recording
  const startRecording = useCallback(async (session = null) => {
    try {
      let targetUrl = null;
      if (session) {
        if (!session.url) {
          throw new Error('Cannot resume session: No URL found');
        }
        targetUrl = session.url;
      } else {
        try {
          const activeUrl = await backgroundApi.getActiveTabUrl();
          if (activeUrl && typeof activeUrl === 'string' && (activeUrl.startsWith('http://') || activeUrl.startsWith('https://'))) {
            targetUrl = activeUrl;
          }
        } catch (urlError) {
          console.warn('Unable to resolve active tab URL for permission request:', urlError);
        }
      }

      if (targetUrl && (targetUrl.startsWith('http://') || targetUrl.startsWith('https://'))) {
        const granted = await ensureOriginPermission(targetUrl);
        if (!granted) {
          throw new Error('Permission request was denied. Please allow site access to start recording.');
        }
      }

      let result;
      let recordingSession;
      
      if (session) {
        // Resume existing session
        result = await backgroundApi.resumeSessionOnUrl(session.id, session.url);
        recordingSession = session;
      } else {
        // Start new recording
        result = await backgroundApi.startRecordingSession();
        
        // Get the session that was created by startRecordingSession
        const newSession = await backgroundApi.getRecordingSession(result.sessionId);
        recordingSession = newSession;
      }
      
      // Update recording status
      setRecordingStatus({
        isRecording: true,
        isPaused: false,
        sessionId: result.sessionId,
        tabId: result.tabId,
        url: recordingSession?.url || '',
        title: recordingSession?.title || '',
        session: recordingSession,
        isStale: false,
        staleReason: null,
        resumeHint: null
      });
      
      return { result, recordingSession };
    } catch (error) {
      console.error('Error starting recording:', error);
      throw error;
    }
  }, []);

  // Stop recording
  const stopRecording = useCallback(async () => {
    try {
      if (recordingStatus.tabId) {
        await backgroundApi.stopRecordingSession(recordingStatus.tabId);
      }
      
      setRecordingStatus({
        isRecording: false,
        isPaused: false,
        sessionId: null,
        tabId: null,
        url: '',
        title: '',
        session: null,
        isStale: false,
        staleReason: null,
        resumeHint: null
      });
    } catch (error) {
      console.error('Error stopping recording:', error);
      throw error;
    }
  }, [recordingStatus.tabId]);

  // Pause recording
  const pauseRecording = useCallback(async () => {
    try {
      if (recordingStatus.sessionId) {
        await backgroundApi.pauseRecordingSession(recordingStatus.sessionId);
        
        setRecordingStatus(prevStatus => ({
          ...prevStatus,
          isPaused: true,
          isStale: prevStatus.isStale,
          staleReason: prevStatus.staleReason,
          resumeHint: prevStatus.resumeHint
        }));
      }
    } catch (error) {
      console.error('Error pausing recording:', error);
      throw error;
    }
  }, [recordingStatus.sessionId]);

  // Resume recording
  const resumeRecording = useCallback(async () => {
    try {
      if (recordingStatus.sessionId) {
        await backgroundApi.resumeRecordingSession(recordingStatus.sessionId);
        
        setRecordingStatus(prevStatus => ({
          ...prevStatus,
          isPaused: false,
          isStale: false,
          staleReason: null,
          resumeHint: null
        }));
      }
    } catch (error) {
      const fallbackUrl = recordingStatus.resumeHint?.lastKnownTabUrl || recordingStatus.resumeHint?.lastValidTabUrl;
      if (recordingStatus.sessionId && fallbackUrl && (error.code === 'NO_ACTIVE_TAB' || error.message?.includes('No active tab found'))) {
        try {
          const granted = await ensureOriginPermission(fallbackUrl);
          if (!granted) {
            throw new Error('Permission request was denied. Please allow site access to resume recording.');
          }

          const result = await backgroundApi.resumeSessionOnUrl(recordingStatus.sessionId, fallbackUrl);
          
          setRecordingStatus(prevStatus => ({
            ...prevStatus,
            isPaused: false,
            isStale: false,
            staleReason: null,
            resumeHint: null,
            tabId: result.tabId,
            url: result.url || fallbackUrl
          }));
          return;
        } catch (resumeError) {
          console.error('Error resuming recording on fallback URL:', resumeError);
          throw resumeError;
        }
      }
      
      console.error('Error resuming recording:', error);
      throw error;
    }
  }, [recordingStatus.sessionId, recordingStatus.resumeHint]);

  // Save recording
  const saveRecording = useCallback(async () => {
    try {
      if (recordingStatus.sessionId) {
        // Mark all events in this session as saved
        const result = await backgroundApi.markSessionEventsAsSaved(recordingStatus.sessionId);
        
        // Stop the recording
        await stopRecording();
        
        return result;
      }
    } catch (error) {
      console.error('Error saving recording:', error);
      throw error;
    }
  }, [recordingStatus.sessionId, stopRecording]);

  // Delete recording
  const deleteRecording = useCallback(async () => {
    try {
      // Stop the recording session first
      if (recordingStatus.tabId) {
        await backgroundApi.stopRecordingSession(recordingStatus.tabId);
      }
      
      // If we have a current session, delete it from storage
      if (recordingStatus.sessionId) {
        await backgroundApi.deleteRecordingSession(recordingStatus.sessionId);
      }
      
      // Clear recording status
      setRecordingStatus({
        isRecording: false,
        isPaused: false,
        sessionId: null,
        tabId: null,
        url: '',
        title: '',
        session: null,
        isStale: false,
        staleReason: null,
        resumeHint: null
      });
    } catch (error) {
      console.error('Error deleting recording:', error);
      throw error;
    }
  }, [recordingStatus.tabId, recordingStatus.sessionId]);

  const value = {
    recordingStatus,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    saveRecording,
    deleteRecording
  };

  return (
    <RecordingContext.Provider value={value}>
      {children}
    </RecordingContext.Provider>
  );
};

export default RecordingContext;
