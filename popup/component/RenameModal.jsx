import React, { useState, useEffect } from 'react';
import { FaEdit, FaSpinner } from 'react-icons/fa';
import Modal from './Modal';

function RenameModal({ isOpen, onClose, session, onRename }) {
  const [newTitle, setNewTitle] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Reset form when modal opens/closes or session changes
  useEffect(() => {
    if (isOpen && session) {
      setNewTitle(session.title || '');
    } else {
      setNewTitle('');
    }
  }, [isOpen, session]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!newTitle.trim()) {
      return;
    }

    if (newTitle.trim() === session?.title) {
      onClose();
      return;
    }

    try {
      setIsLoading(true);
      await onRename(session.id, newTitle.trim());
      onClose();
    } catch (error) {
      console.error('Error renaming recording:', error);
      // Error handling is done in the parent component
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Rename Recording"
      size="md"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-4">
          <div>
            <label htmlFor="recording-title" className="block text-sm font-medium text-gray-700 mb-2">
              Recording Name
            </label>
            <input
              id="recording-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter recording name..."
              className="eggrec-rename-input w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              autoFocus
              disabled={isLoading}
              maxLength={100}
            />
            <p className="text-xs text-gray-500 mt-1">
              {newTitle.length}/100 characters
            </p>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="eggrec-rename-cancel-btn px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newTitle.trim() || isLoading || newTitle.trim() === session?.title}
              className="eggrec-rename-save-btn px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
            >
              {isLoading ? (
                <>
                  <FaSpinner className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <FaEdit />
                  <span>Save</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default RenameModal;
