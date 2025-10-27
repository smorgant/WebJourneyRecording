import React, { useState, useEffect } from 'react';
import { FaTrash, FaCog, FaKey, FaCopy, FaSync } from 'react-icons/fa';
import appConfig from '../config/app.config.js';
import storageUtils from '../utils/storage.js';
import RecordingStatusIndicator from '../component/RecordingStatusIndicator';

function SettingsPage() {
  const [storageInfo, setStorageInfo] = useState({
    chrome: {
      displayText: 'Loading...',
      percentage: 0
    },
    indexedDB: {
      displayText: 'Loading...'
    }
  });
  const [encodingKey, setEncodingKey] = useState('Loading...');
  const [showKey, setShowKey] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  useEffect(() => {
    const loadStorageInfo = async () => {
      try {
        const info = await storageUtils.getAllStorageInfo();
        console.log('🔍 SettingsPage: Storage info loaded:', info);
        setStorageInfo(info);
      } catch (error) {
        console.error('Error loading storage info:', error);
        setStorageInfo({
          chrome: {
            displayText: '0.0GB used of 5.0GB',
            percentage: 0
          },
          indexedDB: {
            displayText: '0.0MB used'
          }
        });
      }
    };

    const loadEncodingKey = async () => {
      try {
        const key = await storageUtils.getEncodingKey();
        setEncodingKey(key || 'Error loading key');
      } catch (error) {
        console.error('Error loading encoding key:', error);
        setEncodingKey('Error loading key');
      }
    };

    loadStorageInfo();
    loadEncodingKey();
  }, []);

  const handleCopyKey = async () => {
    try {
      await navigator.clipboard.writeText(encodingKey);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (error) {
      console.error('Error copying key:', error);
    }
  };

  const handleRegenerateKey = async () => {
    if (confirm('Are you sure you want to regenerate the encoding key? This will invalidate any existing encoded data.')) {
      try {
        const newKey = await storageUtils.regenerateEncodingKey();
        if (newKey) {
          setEncodingKey(newKey);
        }
      } catch (error) {
        console.error('Error regenerating key:', error);
      }
    }
  };
  return (
    <div className="text-center">
      <RecordingStatusIndicator />
      <h1 className="text-2xl font-bold text-black mb-2 flex items-center justify-center space-x-2">
        <FaCog className="text-black" />
        <span>Settings</span>
      </h1>
      <p className="text-gray-600 text-sm mb-6">
        Configure your recording preferences
      </p>
      
      <div className="space-y-4">
        {/* Encoding Key Section */}
        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-2 flex items-center space-x-2">
            <FaKey className="text-blue-600" />
            <span>Encoding Key</span>
          </h3>
          <p className="text-gray-600 text-sm mb-3">
            This key is used for encoding/decoding recorded data. Keep it secure.
          </p>
          
          <div className="bg-gray-50 rounded p-3 mb-3">
            <div className="flex items-center justify-between">
              <code className="text-sm font-mono text-gray-700 flex-1 text-left">
                {showKey ? encodingKey : '••••••••••••••••'}
              </code>
              <div className="flex space-x-2 ml-3">
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="text-xs bg-gray-200 hover:bg-gray-300 px-2 py-1 rounded transition-colors"
                >
                  {showKey ? 'Hide' : 'Show'}
                </button>
                <button
                  onClick={handleCopyKey}
                  className="text-xs bg-blue-500 hover:bg-blue-600 text-white px-2 py-1 rounded transition-colors flex items-center space-x-1"
                >
                  <FaCopy className="text-xs" />
                  <span>{copySuccess ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
          
          <button
            onClick={handleRegenerateKey}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white py-2 px-4 rounded transition-colors flex items-center justify-center space-x-2"
          >
            <FaSync className="text-white" />
            <span>Regenerate Key</span>
          </button>
        </div>

        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Chrome Storage</h3>
          <p className="text-gray-600 text-sm">
            {storageInfo.chrome.usedFormatted || storageInfo.chrome.displayText || '0KB'} of {storageInfo.chrome.max || '5.0GB'}
          </p>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-2 mb-4">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
              style={{width: `${storageInfo.chrome.percentage}%`}}
            ></div>
          </div>
          {storageInfo.chrome.recordingSessionsUsage !== undefined && (
            <div className="text-xs text-gray-500 mt-2 space-y-1">
              <div>Total Usage: {storageInfo.chrome.usedKB} KB ({storageInfo.chrome.usedMB} MB)</div>
              <div>Recording Sessions: {storageInfo.chrome.recordingSessionsUsage} bytes</div>
              <div>Sessions: {storageInfo.chrome.recordingSessionsCount || 0}</div>
              <div>Total Events: {storageInfo.chrome.totalEvents || 0}</div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">IndexedDB Storage</h3>
          <p className="text-gray-600 text-sm">{storageInfo.indexedDB.displayText}</p>
        </div>

        <div className="bg-white rounded-lg p-4 shadow-sm">
          <button 
            className="w-full bg-primary text-white py-2 px-4 rounded hover:bg-purple-500 transition-colors cursor-pointer flex items-center justify-center space-x-2"
            onClick={async () => {
              if (confirm('Are you sure you want to clear all storage? This action cannot be undone.')) {
                const success = await storageUtils.clearAllStorage();
                if (success) {
                  // Reload storage info after clearing
                  const info = await storageUtils.getAllStorageInfo();
                  setStorageInfo(info);
                }
              }
            }}
          >
            <FaTrash className="text-white" />
            <span>Clear All Storage</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default SettingsPage; 
