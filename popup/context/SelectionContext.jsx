import React, { createContext, useContext, useState } from 'react';

const SelectionContext = createContext();

export const useSelection = () => {
  const context = useContext(SelectionContext);
  if (!context) {
    throw new Error('useSelection must be used within a SelectionProvider');
  }
  return context;
};

export const SelectionProvider = ({ children }) => {
  const [selectedSessions, setSelectedSessions] = useState(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);

  const toggleSelectionMode = () => {
    setIsSelectionMode(!isSelectionMode);
    if (!isSelectionMode) {
      setSelectedSessions(new Set());
    }
  };

  const toggleSelectAll = (sessions) => {
    if (selectedSessions.size === sessions.length) {
      setSelectedSessions(new Set());
    } else {
      setSelectedSessions(new Set(sessions.map(session => session.id)));
    }
  };

  const toggleSessionSelection = (sessionId) => {
    const newSelected = new Set(selectedSessions);
    if (newSelected.has(sessionId)) {
      newSelected.delete(sessionId);
    } else {
      newSelected.add(sessionId);
    }
    setSelectedSessions(newSelected);
  };

  const clearSelection = () => {
    setSelectedSessions(new Set());
  };

  const getSelectedCount = () => selectedSessions.size;

  const hasSelection = () => selectedSessions.size > 0;

  const value = {
    selectedSessions,
    setSelectedSessions,
    isSelectionMode,
    toggleSelectionMode,
    toggleSelectAll,
    toggleSessionSelection,
    clearSelection,
    getSelectedCount,
    hasSelection
  };

  return (
    <SelectionContext.Provider value={value}>
      {children}
    </SelectionContext.Provider>
  );
};
