import React from 'react';
import { FaInfoCircle } from 'react-icons/fa';
import appConfig from '../config/app.config.js';
import RecordingStatusIndicator from '../component/RecordingStatusIndicator';

function InfoPage() {
  return (
    <div className="text-center">
      <RecordingStatusIndicator />
      <h1 className="text-2xl font-bold text-black mb-2 flex items-center justify-center space-x-2">
        <FaInfoCircle className="text-black" />
        <span>About</span>
      </h1>
      <p className="text-gray-600 text-sm mb-6">
        {appConfig.app.name}
      </p>
      
      <div className="space-y-4">
        <div className="bg-white rounded-lg p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Version</h3>
          <p className="text-gray-600 text-sm">{appConfig.version.displayVersion}</p>
        </div>
      </div>
    </div>
  );
}

export default InfoPage; 