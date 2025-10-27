import React from 'react';
import { useRecording } from '../context/RecordingContext';

const RecordingStatusIndicator = () => {
  const { recordingStatus } = useRecording();

  if (!recordingStatus.isRecording) {
    return null;
  }

  return (
    <div className="eggrec-recording-indicator bg-green-50 border border-green-200 rounded-lg p-3 mb-4">
      <div className="flex items-center space-x-2">
        <div className={`w-3 h-3 rounded-full animate-pulse ${
          recordingStatus.isPaused ? 'bg-yellow-500' : 'bg-green-500'
        }`}></div>
        <span className="text-sm font-medium text-green-800">
          {recordingStatus.isPaused ? 'Recording paused' : 'Recording in progress'}
        </span>
        {recordingStatus.url && (
          <span className="text-xs text-green-600 truncate max-w-[200px]" title={recordingStatus.url}>
            ({recordingStatus.url})
          </span>
        )}
      </div>
    </div>
  );
};

export default RecordingStatusIndicator;
