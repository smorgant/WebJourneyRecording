import React, { useState, useEffect, useRef } from 'react';
import { FaPause, FaPlay, FaSave, FaTrash, FaSpinner } from 'react-icons/fa';
import { useMessage } from '../context/MessageContext';
import { useRecording } from '../context/RecordingContext';
import { backgroundApi } from '../utils/backgroundApi';
import { convertEventsToActions } from '../utils';
import ActionList from './ActionList';

function LiveRecording({ session, onStop, onPause, onResume, onSave, onDelete }) {
  const [recordingTime, setRecordingTime] = useState(0);
  const contentRef = useRef(null);
  const [recordedActions, setRecordedActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newlyAddedIds, setNewlyAddedIds] = useState([]);
  
  const { showMessage } = useMessage();
  const { recordingStatus, pauseRecording, resumeRecording, saveRecording, deleteRecording } = useRecording();

  // Load events from storage when component mounts or session changes
  useEffect(() => {
    const loadEvents = async () => {
      if (recordingStatus.sessionId) {
        try {
          setLoading(true);
          const events = await backgroundApi.getSessionEvents(recordingStatus.sessionId);
          const actions = convertEventsToActions(events);
          setRecordedActions(actions);

          console.log('✅ Loaded events for session:', recordingStatus.sessionId, events.length, 'events');
        } catch (error) {
          console.error('❌ Error loading events:', error);
          showMessage('error', 'Failed to load recording events');
          setRecordedActions([]);
        } finally {
          setLoading(false);
        }
      } else {
        setRecordedActions([]);
        setLoading(false);
      }
    };

    loadEvents();
  }, [recordingStatus.sessionId, showMessage]);

  // Sync pause state with session state
  useEffect(() => {
    const syncPauseState = async () => {
      if (recordingStatus.sessionId) {
        try {
          const paused = await backgroundApi.isSessionPaused(recordingStatus.sessionId);
          console.log('🔄 Synced pause state with session:', paused);
        } catch (error) {
          console.warn('⚠️ Could not sync pause state:', error);
        }
      }
    };

    syncPauseState();
  }, [recordingStatus.sessionId, showMessage]);

  // Listen for real-time event updates from background script
  useEffect(() => {
    const handleNewEvent = (request, sender, sendResponse) => {
      console.log('📡 LiveRecording received message:', request);
      console.log('📡 Current session ID:', recordingStatus?.sessionId);
      console.log('📡 Message session ID:', request.sessionId);
      
      if (request.action === 'newEventStored' && request.sessionId === recordingStatus?.sessionId) {
        console.log('📡 Received real-time new event:', request.eventData);
        
        // Add new event to the current actions
        setRecordedActions(prevActions => {
          const newAction = convertEventsToActions([request.eventData])[0];
          console.log('📡 Converted to action:', newAction);
          
          // Update the step number to continue from the existing actions
          newAction.step = prevActions.length + 1;
          
          const updatedActions = [...prevActions, newAction];
          console.log('📡 Updated actions count:', updatedActions.length);
          
          // Mark this action as newly added for visual feedback
          setNewlyAddedIds(prev => [...prev, newAction.id]);
          
          // Auto-scroll to bottom to show the new event
          setTimeout(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
          }, 100);
          
          // Remove purple highlighting after 1 second
          setTimeout(() => {
            setNewlyAddedIds(prev => prev.filter(id => id !== newAction.id));
          }, 1000);
          
          return updatedActions;
        });
        console.log('✅ Added new event:', recordedActions);
        sendResponse({ success: true });
      }
      
      if (request.action === 'updateEventStored' && request.sessionId === recordingStatus?.sessionId) {
        console.log('📡 Received real-time event update:', request.eventData);
        
        // Update existing event
        setRecordedActions(prevActions => {
          const existingEventIndex = prevActions.findIndex(action => action.id === request.eventData.id);
          
          if (existingEventIndex !== -1) {
            console.log('🔄 Updating existing event:', request.eventData.id);
            const updatedAction = convertEventsToActions([request.eventData])[0];
            updatedAction.step = existingEventIndex + 1; // Keep the same step number
            
            const updatedActions = [...prevActions];
            updatedActions[existingEventIndex] = updatedAction;
            
            return updatedActions;
          } else {
            console.warn('⚠️ Could not find event to update:', request.eventData.id);
            return prevActions;
          }
        });
        console.log('✅ Updated existing event:', recordedActions);
        sendResponse({ success: true });
      }
      
      if (request.action === 'eventsDeleted' && request.sessionId === recordingStatus?.sessionId) {
        console.log('📡 Received real-time event deletion:', request.deletedEventIds);
        
        // Remove deleted events from the current actions
        setRecordedActions(prevActions => {
          const updatedActions = prevActions.filter(action => 
            !request.deletedEventIds.includes(action.id)
          );
          
          // Recalculate step numbers
          const renumberedActions = updatedActions.map((action, index) => ({
            ...action,
            step: index + 1
          }));
          
          console.log('🗑️ Removed events:', request.deletedEventIds);
          console.log('📊 Actions after deletion:', renumberedActions.length);
          
          return renumberedActions;
        });
        sendResponse({ success: true });
      }
      
      if (request.action === 'recordingStatusChanged') {
        console.log('📡 Received recording status change:', request.status);
        
        // Update the pause state based on the new status
        if (request.status) {
          console.log('🔄 Updated pause state from status change:', request.status.isPaused);
        }
        
        sendResponse({ success: true });
      }

      if (request.action === 'sessionStale' && request.sessionId === recordingStatus?.sessionId) {
        console.log('📡 Session marked stale:', request);
        showMessage('warning', 'Recording paused because the original tab is gone. Use Resume to reopen the last known page.');
        sendResponse({ success: true });
      }
    };

    // Add message listener for real-time updates
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleNewEvent);
    }

    return () => {
      // Clean up message listener
      if (chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleNewEvent);
      }
    };
  }, [recordingStatus.sessionId, showMessage]);



  // Handle actions change from ActionList
  const handleActionsChange = (newActions) => {
    setRecordedActions(newActions);
  };

  useEffect(() => {
    let interval;
    if (!recordingStatus.isPaused) {
      interval = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [recordingStatus.isPaused]);



  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const scrollToTop = () => {
    // Scroll the entire popup window to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToBottom = () => {
    // Scroll the entire popup window to bottom
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const handlePause = async () => {
    try {
      await pauseRecording();
      onPause?.();
      showMessage('info', 'Recording paused');
    } catch (error) {
      console.error('Error pausing recording:', error);
      showMessage('error', 'Failed to pause recording');
    }
  };

  const handleResume = async () => {
    try {
      await resumeRecording();
      onResume?.();
      showMessage('info', 'Recording resumed');
    } catch (error) {
      console.error('Error resuming recording:', error);
      showMessage('error', 'Failed to resume recording');
    }
  };

  const handleStop = () => {
    onStop?.();
    showMessage('success', 'Recording stopped');
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      
      const result = await saveRecording();
      console.log(`✅ Marked ${result.updatedCount} events as saved`);
      
      // Update the local state to reflect the saved status
      setRecordedActions(prevActions => 
        prevActions.map(action => ({ ...action, saved: true }))
      );
      
      showMessage('success', `Recording saved! ${result.updatedCount} events marked as saved.`);
      
      // Call the parent's onSave handler
      onSave?.();
    } catch (error) {
      console.error('Error saving recording:', error);
      showMessage('error', 'Failed to save recording');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteRecording();
      onDelete?.();
      showMessage('success', 'Recording deleted');
    } catch (error) {
      console.error('Error deleting recording:', error);
      showMessage('error', 'Failed to delete recording');
    }
  };

    return (
    <div className="h-full flex flex-col relative">

      {/* Header with Action Buttons */}
      <div className="bg-gray-100 p-0">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-black flex items-center space-x-3">
            <div className={`w-4 h-4 rounded-full ${
              recordingStatus.isStale ? 'bg-gray-400' : recordingStatus.isPaused ? 'bg-yellow-500' : 'bg-red-500'
            } animate-pulse shadow-lg`}></div>
            <span>Recording</span>
          </h1>
          
          {/* Action Buttons */}
          <div className="flex items-center space-x-2">
            {recordingStatus.isPaused ? (
              <button
                onClick={handleResume}
                className="p-2 icon-success hover:bg-success rounded-lg transition-colors cursor-pointer"
                title="Resume Recording"
              >
                <FaPlay className="text-lg" />
              </button>
            ) : (
              <button
                onClick={handlePause}
                className="p-2 icon-warning hover:bg-warning rounded-lg transition-colors cursor-pointer"
                title="Pause Recording"
              >
                <FaPause className="text-lg" />
              </button>
            )}
            
            <button
              onClick={handleSave}
              disabled={saving}
              className={`p-2 transition-colors ${
                saving 
                  ? 'text-gray-400 cursor-not-allowed' 
                  : 'text-primary hover:bg-primary cursor-pointer'
              }`}
              title={saving ? "Saving..." : "Save Recording"}
            >
              {saving ? (
                <FaSpinner className="text-lg animate-spin" />
              ) : (
                <FaSave className="text-lg" />
              )}
            </button>
            
            <button
              onClick={handleDelete}
              className="p-2 icon-error hover:bg-error rounded-lg transition-colors cursor-pointer"
              title="Discard Recording"
            >
              <FaTrash className="text-lg" />
            </button>
          </div>
        </div>
      </div>

      {recordingStatus.isStale && (
        <div className="mt-3 px-3 py-2 bg-yellow-100 text-yellow-800 text-sm rounded-md border border-yellow-300">
          We lost the original recording tab. Resume will reopen{' '}
          {recordingStatus.resumeHint?.lastKnownTabUrl
            ? <span className="font-semibold break-all">{recordingStatus.resumeHint.lastKnownTabUrl}</span>
            : 'the last known page'}
          .
        </div>
      )}
      
      {/* Content */}
      <div ref={contentRef} className="flex-1 p-0 mt-2 overflow-y-auto">
        {/* Recorded Actions */}
        <div className="bg-white rounded-lg py-2 px-2 shadow-sm min-w-[540px]">
          <h3 className="text-lg font-semibold text-gray-800 mb-2 text-center">Recorded Actions</h3>
          
          {loading ? (
            <div className="text-gray-500 text-sm py-4 text-center">
              Loading events...
            </div>
          ) : (
            <div className="flex justify-center">
              <ActionList 
                actions={recordedActions} 
                onActionsChange={handleActionsChange}
                newlyAddedIds={newlyAddedIds}
                sessionId={recordingStatus.sessionId}
              />
            </div>
          )}
        </div>
      </div>

    </div>
  );
}

export default LiveRecording; 
