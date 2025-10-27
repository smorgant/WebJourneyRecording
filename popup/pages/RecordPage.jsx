import React, { useState, useEffect, useRef } from 'react';
import { FaPlay, FaTrash, FaPlayCircle, FaHome, FaUser, FaCog, FaInfo, FaDownload, FaSpinner, FaEdit, FaCheckSquare, FaSquare, FaListUl, FaTimes } from 'react-icons/fa';
import { HiMiniPlayPause } from 'react-icons/hi2';
import { motion, AnimatePresence } from 'framer-motion';
import { backgroundApi } from '../utils/backgroundApi';
import { formatDate, getRelativeTime, formatUrl } from '../utils';
import { useMessage } from '../context/MessageContext';
import { useSelection } from '../context/SelectionContext';
import { useRecording } from '../context/RecordingContext';
import ConfirmationModal from '../component/ConfirmationModal';
import LiveRecording from '../component/LiveRecording';
import Modal from '../component/Modal';
import ActionList from '../component/ActionList';
import RenameModal from '../component/RenameModal';

function RecordPage() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRecordingDisabled, setIsRecordingDisabled] = useState(true);
  const [activeTabUrl, setActiveTabUrl] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState(null);
  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [resumingSession, setResumingSession] = useState(null); // Track which session is being resumed
  const [actionsModalOpen, setActionsModalOpen] = useState(false);
  const [selectedSessionForActions, setSelectedSessionForActions] = useState(null);
  const [loadingSessionData, setLoadingSessionData] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [sessionToRename, setSessionToRename] = useState(null);
  const { showMessage } = useMessage();
  const { recordingStatus, startRecording, stopRecording, pauseRecording, resumeRecording, saveRecording, deleteRecording } = useRecording();
  const { 
    selectedSessions, 
    setSelectedSessions, 
    isSelectionMode, 
    toggleSelectionMode, 
    toggleSelectAll, 
    toggleSessionSelection, 
    hasSelection
  } = useSelection();
  
  // Ref to store the interval ID
  const intervalRef = useRef(null);
  const keepAliveRef = useRef(null);
  const staleWarningShownRef = useRef(false);
  const prevRecordingStateRef = useRef(null);

  // Start checking active tab on component mount
  useEffect(() => {
    loadRecordingSessions();
    startActiveTabCheck();
    
    // Cleanup on component unmount
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      if (keepAliveRef.current) {
        clearInterval(keepAliveRef.current);
      }
    };
  }, []);

  // Manage active tab checking and keep-alive based on recording state
  useEffect(() => {
    if (recordingStatus.isRecording && !recordingStatus.isStale) {
      stopActiveTabCheck();
      startKeepAlive();
    } else {
      startActiveTabCheck();
      stopKeepAlive();
    }
  }, [recordingStatus.isRecording, recordingStatus.isStale]);

  useEffect(() => {
    if (recordingStatus.isStale && !staleWarningShownRef.current) {
      staleWarningShownRef.current = true;
      showMessage('warning', 'Recording paused because the original tab is no longer available. Resume from the last known URL when you are ready.');
    }
    if (!recordingStatus.isStale) {
      staleWarningShownRef.current = false;
    }
  }, [recordingStatus.isStale, showMessage]);

  // Refresh sessions when recording stops to show updated data
  useEffect(() => {
    const prevState = prevRecordingStateRef.current;
    const currentState = recordingStatus.isRecording;
    
    // Check if recording just stopped (was recording, now not recording)
    if (prevState === true && currentState === false) {
      console.log('🔄 Recording stopped, refreshing sessions list...');
      loadRecordingSessions();
    }
    
    // Update the previous state
    prevRecordingStateRef.current = currentState;
  }, [recordingStatus.isRecording]);

  const startActiveTabCheck = () => {
    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    
    // Check immediately
    checkActiveTab();
    
    // Set up interval to check active tab every 1.5 seconds
    intervalRef.current = setInterval(checkActiveTab, 1500);
  };

  const stopActiveTabCheck = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const startKeepAlive = () => {
    // Clear any existing keep-alive interval
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
    }
    
    // Send keep-alive immediately
    sendKeepAlive();
    
    // Set up interval to send keep-alive every 1.5 seconds
    keepAliveRef.current = setInterval(sendKeepAlive, 1500);
  };

  const stopKeepAlive = () => {
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  };

  const sendKeepAlive = async () => {
    try {
      if (recordingStatus.sessionId) {
        await backgroundApi.sendMessage({
          action: 'keepAlive',
          sessionId: recordingStatus.sessionId
        });
      }
    } catch (error) {
      console.warn('⚠️ Keep-alive failed, recording session may be stale:', error);
      if (error?.code === 'NO_ACTIVE_TAB' || error?.stale || error?.data?.stale) {
        stopKeepAlive();
        startActiveTabCheck();
        if (!staleWarningShownRef.current) {
          staleWarningShownRef.current = true;
          showMessage('warning', 'We lost the recording tab. Recording is paused until you resume it.');
        }
      }
    }
  };

  const checkActiveTab = async () => {
    try {
      const url = await backgroundApi.getActiveTabUrl();
      if (url) {
        setActiveTabUrl(url);
        setIsRecordingDisabled(false);
      } else {
        setActiveTabUrl('');
        setIsRecordingDisabled(true);
      }
    } catch (error) {
      // Only log error if it's not the "No active tab found" error
      if (!error.message.includes('No active tab found')) {
        console.error('Error checking active tab:', error);
      }
      setActiveTabUrl('');
      setIsRecordingDisabled(true);
    }
  };

  const loadRecordingSessions = async () => {
    try {
      setLoading(true);
      const recordingSessions = await backgroundApi.getRecordingSessions();
      setSessions(recordingSessions);
    } catch (error) {
      console.error('Error loading recording sessions:', error);
      showMessage('error', 'Failed to load recording sessions');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await backgroundApi.deleteRecordingSession(sessionId);
      setSessions(sessions.filter(session => session.id !== sessionId));
      showMessage('success', 'Recording session deleted');
    } catch (error) {
      console.error('Error deleting session:', error);
      showMessage('error', 'Failed to delete recording session');
    }
  };

  const openDeleteModal = (session) => {
    setSessionToDelete(session);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (sessionToDelete) {
      await handleDeleteSession(sessionToDelete.id);
    }
  };

  const handleBulkDelete = async () => {
    try {
      const selectedSessionIds = Array.from(selectedSessions);
      let deletedCount = 0;
      
      for (const sessionId of selectedSessionIds) {
        try {
          await backgroundApi.deleteRecordingSession(sessionId);
          deletedCount++;
        } catch (error) {
          console.error(`Error deleting session ${sessionId}:`, error);
        }
      }
      
      // Remove deleted sessions from local state
      setSessions(sessions.filter(session => !selectedSessions.has(session.id)));
      
      // Clear selection and exit selection mode
      setSelectedSessions(new Set());
      toggleSelectionMode();
      
      if (deletedCount > 0) {
        showMessage('success', `Successfully deleted ${deletedCount} recording session(s)`);
      }
      
      setBulkDeleteModalOpen(false);
    } catch (error) {
      console.error('Error during bulk delete:', error);
      showMessage('error', 'Failed to delete some recording sessions');
    }
  };

  const handleIndividualExport = (session) => {
    // Set the context to export only this specific recording
    setSelectedSessions(new Set([session.id]));
    // Navigate to export page
    window.location.hash = '#export';
    // Trigger page change by dispatching a custom event
    window.dispatchEvent(new CustomEvent('navigate-to-export'));
  };

  const startRecordingSession = async (session = null) => {
    try {
      const { result, recordingSession } = await startRecording(session);
      
      if (session) {
        // Resume existing session
        showMessage('success', `Resumed recording session: ${session.title}`);
      } else {
        // Start new recording
        if (recordingSession) {
          setSessions([recordingSession, ...sessions]);
        }
        showMessage('success', 'Recording session started');
      }
      
    } catch (error) {
      console.error('Error starting recording session:', error);
      showMessage('error', error.message || 'Failed to start recording session');
    } finally {
      // Clear loading state
      setResumingSession(null);
    }
  };

  const handleResumeSession = async (session) => {
    setResumingSession(session.id);
    await startRecordingSession(session);
  };

  const handleStartNewRecording = async () => {
    if (isRecordingDisabled) {
      showMessage('error', 'No active tab found. Please navigate to a webpage first.');
      return;
    }
    await startRecordingSession();
  };

  const handleStopRecording = async () => {
    try {
      await stopRecording();
      showMessage('success', 'Recording stopped');
    } catch (error) {
      console.error('Error stopping recording:', error);
      showMessage('error', 'Failed to stop recording');
    }
  };

  const handlePauseRecording = async () => {
    try {
      await pauseRecording();
      showMessage('info', 'Recording paused');
    } catch (error) {
      console.error('Error pausing recording:', error);
      showMessage('error', 'Failed to pause recording');
    }
  };

  const handleResumeRecording = async () => {
    try {
      await resumeRecording();
      showMessage('info', 'Recording resumed');
    } catch (error) {
      console.error('Error resuming recording:', error);
      showMessage('error', 'Failed to resume recording');
    }
  };

  const handleSaveRecording = async () => {
    try {
      await saveRecording();
      showMessage('success', 'Recording saved successfully');
    } catch (error) {
      console.error('Error saving recording:', error);
      showMessage('error', 'Failed to save recording');
    }
  };

  const handleDeleteRecording = () => {
    setDiscardModalOpen(true);
  };

  const confirmDiscard = async () => {
    try {
      await deleteRecording();
      showMessage('success', 'Recording deleted');
      
      // Remove from local sessions list if it exists
      if (recordingStatus.sessionId) {
        setSessions(sessions.filter(session => session.id !== recordingStatus.sessionId));
      }
      
      setDiscardModalOpen(false);
    } catch (error) {
      console.error('Error deleting recording:', error);
      showMessage('error', 'Failed to delete recording');
    }
  };

  const fetchFreshSessionData = async (sessionId) => {
    try {
      setLoadingSessionData(true);
      const recordingSessions = await backgroundApi.getRecordingSessions();
      const freshSession = recordingSessions.find(s => s.id === sessionId);
      
      if (freshSession) {
        setSelectedSessionForActions(freshSession);
        // Also update the local sessions state to keep it in sync
        setSessions(recordingSessions);
      } else {
        showMessage('error', 'Session not found');
        setActionsModalOpen(false);
      }
    } catch (error) {
      console.error('Error fetching fresh session data:', error);
      showMessage('error', 'Failed to load session data');
      setActionsModalOpen(false);
    } finally {
      setLoadingSessionData(false);
    }
  };

  const handleViewActions = async (session) => {
    setActionsModalOpen(true);
    await fetchFreshSessionData(session.id);
  };

  const openRenameModal = (session) => {
    setSessionToRename(session);
    setRenameModalOpen(true);
  };

  const handleRename = async (sessionId, newTitle) => {
    try {
      await backgroundApi.renameRecordingSession(sessionId, newTitle);
      
      // Update the local sessions state
      setSessions(sessions.map(session => 
        session.id === sessionId 
          ? { ...session, title: newTitle }
          : session
      ));
      
      showMessage('success', 'Recording renamed successfully');
    } catch (error) {
      console.error('Error renaming recording:', error);
      showMessage('error', 'Failed to rename recording');
      throw error; // Re-throw to let the modal handle loading state
    }
  };

  return (
    <div className="text-center relative min-w-[500px]">

      {recordingStatus.isRecording ? (
        <LiveRecording
          session={recordingStatus.session}
          onStop={handleStopRecording}
          onPause={handlePauseRecording}
          onResume={handleResumeRecording}
          onSave={handleSaveRecording}
          onDelete={handleDeleteRecording}
        />
      ) : (
        <>          
          <div className="space-y-4">
            {/* Recording Status */}
            <div className="bg-white rounded-lg p-4 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-800 mb-2">Recording Status</h3>
              {isRecordingDisabled ? (
                <div className="mb-3">
                  <p className="text-red-600 text-sm mb-2">No active tab found</p>
                  <p className="text-gray-500 text-xs">Please navigate to a webpage to start recording</p>
                </div>
              ) : (
                <div className="mb-3">
                  <p className="text-green-600 text-sm mb-2">Ready to record</p>
                  <p className="text-gray-500 text-xs truncate" title={activeTabUrl}>
                    Active tab: {activeTabUrl}
                  </p>
                </div>
              )}
              <button
                onClick={handleStartNewRecording}
                disabled={isRecordingDisabled || resumingSession !== null}
                className={`px-4 py-2 rounded-lg transition-colors flex items-center space-x-2 mx-auto ${
                  isRecordingDisabled || resumingSession !== null
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                    : 'bg-primary text-white hover:bg-purple-500 hover:cursor-pointer'
                }`}
              >
                <FaPlay className="text-sm" />
                <span>Start New Recording</span>
              </button>
            </div>
            
            {/* Recent Recordings */}
            <div className="bg-white rounded-lg p-4 shadow-sm">
              <div className="flex items-center justify-between mb-4 relative">
                {isSelectionMode && (
                  <div className="absolute left-0 flex items-center space-x-2">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <div className="relative">
                        <input
                          type="checkbox"
                          checked={selectedSessions.size === sessions.length && sessions.length > 0}
                          onChange={() => toggleSelectAll(sessions)}
                          className="sr-only"
                        />
                        <div className={`w-5 h-5 rounded-md border-2 transition-all duration-200 flex items-center justify-center ${
                          selectedSessions.size === sessions.length && sessions.length > 0
                            ? 'bg-blue-500 border-blue-500 text-white'
                            : 'bg-white border-gray-300 hover:border-blue-400'
                        }`}>
                          {selectedSessions.size === sessions.length && sessions.length > 0 && (
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          )}
                        </div>
                      </div>
                      <span className="text-sm text-gray-700 font-medium">
                        Select All ({selectedSessions.size}/{sessions.length})
                      </span>
                    </label>
                  </div>
                )}
                <div className="flex-1"></div>
                <h3 className="text-lg font-semibold text-gray-800 absolute left-1/2 transform -translate-x-1/2">Recordings</h3>
                <div className="flex-1 flex justify-end">
                  {isSelectionMode ? (
                    <div className="flex items-center space-x-1">
                      {console.log('Selection debug:', { 
                        hasSelection: hasSelection(), 
                        selectedCount: selectedSessions.size,
                        isSelectionMode 
                      })}
                      <button
                        onClick={() => {
                          if (hasSelection()) {
                            // Navigate to export page with selected recordings
                            window.dispatchEvent(new CustomEvent('navigate-to-export'));
                          }
                        }}
                        className={`p-2 rounded-lg transition-all ${
                          hasSelection() 
                            ? 'text-blue-600 hover:bg-blue-50 hover:scale-105' 
                            : 'text-gray-300 bg-gray-100 cursor-not-allowed'
                        }`}
                        title={hasSelection() ? "Export selected recordings" : "Select recordings to export"}
                        disabled={!hasSelection()}
                      >
                        <FaDownload className="text-lg" />
                      </button>
                      <button
                        onClick={() => setBulkDeleteModalOpen(true)}
                        className={`p-2 rounded-lg transition-all ${
                          hasSelection() 
                            ? 'text-red-600 hover:bg-red-50 hover:scale-105' 
                            : 'text-gray-300 bg-gray-100 cursor-not-allowed'
                        }`}
                        title={hasSelection() ? "Delete selected recordings" : "Select recordings to delete"}
                        disabled={!hasSelection()}
                      >
                        <FaTrash className="text-lg" />
                      </button>
                      <button
                        onClick={toggleSelectionMode}
                        className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Exit selection mode"
                      >
                        <FaTimes className="text-lg" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={toggleSelectionMode}
                      className="p-2 text-gray-600 hover:bg-gray-100 rounded-colors"
                      title="Select multiple recordings"
                    >
                      <FaListUl className="text-lg" />
                    </button>
                  )}
                </div>
              </div>
              
              {loading ? (
                <div className="text-gray-500 text-sm">Loading recordings...</div>
              ) : sessions.length === 0 ? (
                <div className="text-gray-500 text-sm">No recent recordings</div>
              ) : (
                <div className="space-y-3">
                  {sessions.map((session) => (
                    <div 
                      key={session.id}
                      className={`border rounded-lg p-3 transition-colors ${
                        resumingSession === session.id 
                          ? 'border-green-300 bg-green-50' 
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center space-x-3 flex-1 min-w-0">
                          {isSelectionMode ? (
                            <label className="cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedSessions.has(session.id)}
                                onChange={() => toggleSessionSelection(session.id)}
                                className="sr-only"
                              />
                              <div className={`w-5 h-5 rounded-md border-2 transition-all duration-200 flex items-center justify-center ${
                                selectedSessions.has(session.id)
                                  ? 'bg-blue-500 border-blue-500 text-white'
                                  : 'bg-white border-gray-300 hover:border-blue-400'
                              }`}>
                                {selectedSessions.has(session.id) && (
                                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                )}
                              </div>
                            </label>
                          ) : (
                            <div className="w-4 flex-shrink-0"></div>
                          )}
                          <div className="flex-1 min-w-0 text-left">
                            <h4 className="font-medium text-gray-800 mb-1 flex items-center">
                              <span className="truncate text-left">{session.title}</span>
                              {resumingSession === session.id && (
                                <span className="ml-2 text-xs text-green-600 font-normal">
                                  Opening page...
                                </span>
                              )}
                              {!isSelectionMode && (
                                <button
                                  onClick={() => openRenameModal(session)}
                                  className="eggrec-rename-btn p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded transition-colors flex-shrink-0"
                                  title="Rename recording"
                                  disabled={resumingSession !== null}
                                >
                                  <FaEdit className="text-sm" />
                                </button>
                              )}
                            </h4>
                            {session.url && (
                              <div className="mb-1 text-left">
                                <a 
                                  href={session.url} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-blue-600 hover:text-blue-800 text-xs truncate block text-left"
                                  title={session.url}
                                >
                                  {formatUrl(session.url)}
                                </a>
                              </div>
                            )}
                            <div className="text-xs text-gray-500 flex flex-col space-y-1 text-left">
                              <span>Created: {formatDate(session.createdDate)}</span>
                              <span>Updated: {getRelativeTime(session.updatedDate)}</span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex flex-col items-end space-y-2">
                          <div className="flex items-center space-x-2 flex-shrink-0">
                            {resumingSession === session.id ? (
                              <div className="p-2 text-green-600">
                                <FaSpinner className="text-lg animate-spin" />
                              </div>
                            ) : (
                              <button
                                onClick={() => handleResumeSession(session)}
                                className="p-2.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                                title="Resume Recording"
                                disabled={resumingSession !== null}
                              >
                                <HiMiniPlayPause className="text-xl" />
                              </button>
                            )}
                            <button
                              onClick={() => handleIndividualExport(session)}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                              title="Export Recording"
                              disabled={resumingSession !== null}
                            >
                              <FaDownload className="text-lg" />
                            </button>
                            <button
                              onClick={() => openDeleteModal(session)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete Recording"
                              disabled={resumingSession !== null}
                            >
                              <FaTrash className="text-lg" />
                            </button>
                          </div>
                          
                          {/* Action Count Tag */}
                          <div 
                            className="eggrec-action-count-tag inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-700 cursor-pointer transition-colors"
                            onClick={() => handleViewActions(session)}
                            title="View actions"
                          >
                            <span className="mr-1">📝</span>
                            {session.data?.events?.length || 0} actions
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          
        </>
      )}
      
      {/* Modals - rendered outside conditional to work in both states */}
      <ConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Recording Session"
        message={`Are you sure you want to delete "${sessionToDelete?.title}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
      />
      <ConfirmationModal
        isOpen={discardModalOpen}
        onClose={() => setDiscardModalOpen(false)}
        onConfirm={confirmDiscard}
        title="Delete Recording"
        message="Are you sure you want to delete this recording? This will permanently remove it from storage and cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
      />
      <ConfirmationModal
        isOpen={bulkDeleteModalOpen}
        onClose={() => setBulkDeleteModalOpen(false)}
        onConfirm={handleBulkDelete}
        title="Delete Multiple Recordings"
        message={`Are you sure you want to delete ${selectedSessions.size} selected recording session(s)? This action cannot be undone.`}
        confirmText="Delete All"
        cancelText="Cancel"
        type="danger"
      />
      
      {/* Actions Modal */}
      <Modal
        isOpen={actionsModalOpen}
        onClose={() => setActionsModalOpen(false)}
        title={selectedSessionForActions ? `Actions for "${selectedSessionForActions.title}"` : 'Actions'}
        size="xl"
      >
        {loadingSessionData ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center space-x-2 text-gray-600">
              <FaSpinner className="animate-spin" />
              <span>Loading fresh session data...</span>
            </div>
          </div>
        ) : selectedSessionForActions ? (
          <div className="max-h-[70vh] overflow-y-auto">
            <ActionList
              actions={selectedSessionForActions.data?.events || []}
              onActionsChange={() => {}} // Read-only mode - no changes allowed
              sessionId={null} // No session ID for read-only mode
              readOnly={true} // Enable read-only mode
            />
          </div>
        ) : (
          <div className="text-gray-500 text-center py-8">
            No session data available
          </div>
        )}
      </Modal>
      
      {/* Rename Modal */}
      <RenameModal
        isOpen={renameModalOpen}
        onClose={() => setRenameModalOpen(false)}
        session={sessionToRename}
        onRename={handleRename}
      />
    </div>
  );
}

export default RecordPage; 
