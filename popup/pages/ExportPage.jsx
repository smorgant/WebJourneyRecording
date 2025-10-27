import React, { useEffect, useMemo, useState } from 'react';
import { FaDownload, FaListUl, FaCheckSquare, FaSpinner, FaInfoCircle } from 'react-icons/fa';
import { useSelection } from '../context/SelectionContext';
import { backgroundApi } from '../utils/backgroundApi';
import RecordingStatusIndicator from '../component/RecordingStatusIndicator';

function ExportPage() {
  const { selectedSessions, hasSelection, clearSelection } = useSelection();
  const [exportMode, setExportMode] = useState('selected');
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadSessions = async () => {
      try {
        const allSessions = await backgroundApi.getRecordingSessions();
        if (isMounted) {
          setSessions(allSessions);
        }
      } catch (error) {
        console.error('Error loading sessions for export:', error);
        if (isMounted) {
          setStatusMessage('Unable to load sessions right now.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadSessions();
    return () => {
      isMounted = false;
    };
  }, []);

  const availableCount = sessions.length;
  const selectedCount = selectedSessions.size;

  const sessionsToExport = useMemo(() => {
    if (exportMode === 'selected') {
      return sessions.filter(session => selectedSessions.has(session.id));
    }
    return sessions;
  }, [exportMode, sessions, selectedSessions]);

  const handleSwitchToSelected = () => {
    setExportMode('selected');
  };

  const handleSwitchToAll = () => {
    setExportMode('all');
    clearSelection();
  };

  const handleExportAsPdf = async () => {
    if (exporting) return;

    if (sessionsToExport.length === 0) {
      alert('No recording sessions available to export.');
      return;
    }

    setExporting(true);
    setStatusMessage('');

    try {
      // Request downloads permission in popup (user gesture context)
      const hasPermission = await chrome.permissions.request({ 
        permissions: ['downloads'] 
      });
      
      if (!hasPermission) {
        setStatusMessage('Downloads permission is required to export PDF.');
        setExporting(false);
        return;
      }

      const result = await backgroundApi.exportSessionsAsPdf(sessionsToExport);
      if (result.success) {
        setStatusMessage(result.message || 'PDF export completed.');
      } else {
        setStatusMessage(result.error || 'PDF export is not ready yet.');
      }
    } catch (error) {
      console.error('Error exporting sessions as PDF:', error);
      setStatusMessage(error.message || 'PDF export is not available yet.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportAsJson = async () => {
    if (exporting) return;

    if (sessionsToExport.length === 0) {
      alert('No recording sessions available to export.');
      return;
    }

    setExporting(true);
    setStatusMessage('');

    try {
      // Request downloads permission in popup (user gesture context)
      const hasPermission = await chrome.permissions.request({ 
        permissions: ['downloads'] 
      });
      
      if (!hasPermission) {
        setStatusMessage('Downloads permission is required to export JSON.');
        setExporting(false);
        return;
      }

      const result = await backgroundApi.exportSessionsAsJson(sessionsToExport);
      if (result.success) {
        setStatusMessage(result.message || 'ZIP export completed.');
      } else {
        setStatusMessage(result.error || 'ZIP export is not ready yet.');
      }
    } catch (error) {
      console.error('Error exporting sessions as JSON:', error);
      setStatusMessage(error.message || 'ZIP export is not available yet.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="text-center">
      <RecordingStatusIndicator />
      <h1 className="text-2xl font-bold text-black mb-2 flex items-center justify-center space-x-2">
        <FaDownload className="text-black" />
        <span>Export</span>
      </h1>


      <div className="bg-white rounded-lg p-4 shadow-sm mb-4">
        <div className="flex items-center justify-center space-x-4 mb-4">
          <button
            onClick={handleSwitchToSelected}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
              exportMode === 'selected'
                ? 'bg-blue-100 text-blue-700 border-2 border-blue-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
            disabled={!hasSelection()}
          >
            <FaCheckSquare className="text-sm" />
            <span>Selected ({selectedCount})</span>
          </button>
          <button
            onClick={handleSwitchToAll}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
              exportMode === 'all'
                ? 'bg-blue-100 text-blue-700 border-2 border-blue-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            <FaListUl className="text-sm" />
            <span>All ({availableCount})</span>
          </button>
        </div>

        <p className="text-gray-600 text-sm">
          {exportMode === 'selected'
            ? `Preparing ${sessionsToExport.length} selected recording(s)`
            : `Preparing all ${availableCount} recording(s)`}
        </p>
      </div>

      <div className="bg-white rounded-lg p-4 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Export Options</h3>
        
        <div className="space-y-4">
          {/* PDF Export */}
          <div className="border rounded-lg p-3">
            <h4 className="font-medium text-gray-700 mb-2">PDF Export</h4>
            <p className="text-gray-600 text-sm mb-3">
              Generate a comprehensive PDF document with test cases, screenshots, and element images.
            </p>
            <button
              onClick={handleExportAsPdf}
              disabled={exporting || loading || sessionsToExport.length === 0}
              className={`w-full text-white py-2 px-4 rounded transition-colors flex items-center justify-center space-x-2 ${
                exporting || loading || sessionsToExport.length === 0
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-purple-500 hover:bg-purple-600'
              }`}
            >
              {exporting ? (
                <>
                  <FaSpinner className="animate-spin" />
                  <span>Preparing PDF...</span>
                </>
              ) : (
                <>
                  <span>Export as PDF</span>
                  <span className="text-xs bg-purple-600 px-2 py-1 rounded-full">
                    {sessionsToExport.length} session(s)
                  </span>
                </>
              )}
            </button>
          </div>

          {/* JSON Export */}
          <div className="border rounded-lg p-3">
            <h4 className="font-medium text-gray-700 mb-2">JSON Export</h4>
            <p className="text-gray-600 text-sm mb-3">
              Export structured JSON files with organized images in a compressed ZIP archive.
            </p>
            <button
              onClick={handleExportAsJson}
              disabled={exporting || loading || sessionsToExport.length === 0}
              className={`w-full text-white py-2 px-4 rounded transition-colors flex items-center justify-center space-x-2 ${
                exporting || loading || sessionsToExport.length === 0
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-blue-500 hover:bg-blue-600'
              }`}
            >
              {exporting ? (
                <>
                  <FaSpinner className="animate-spin" />
                  <span>Preparing ZIP...</span>
                </>
              ) : (
                <>
                  <span>Export as JSON ZIP</span>
                  <span className="text-xs bg-blue-600 px-2 py-1 rounded-full">
                    {sessionsToExport.length} session(s)
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {statusMessage && (
          <p className="text-sm text-gray-600 mt-4 whitespace-pre-line">
            {statusMessage}
          </p>
        )}
      </div>
    </div>
  );
}

export default ExportPage;
