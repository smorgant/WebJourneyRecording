import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { motion, AnimatePresence } from 'framer-motion';
import './index.css';
import { MessageProvider } from './context/MessageContext';
import { SelectionProvider } from './context/SelectionContext';
import { RecordingProvider } from './context/RecordingContext';
import HeaderMenu from './component/HeaderMenu';
import MessageDisplay from './component/MessageDisplay';
import RecordPage from './pages/RecordPage';
import ExportPage from './pages/ExportPage';
import SettingsPage from './pages/SettingsPage';
import InfoPage from './pages/InfoPage';

function AppContent() {
  const allowedPages = ['record', 'export', 'settings', 'info'];
  const [activePage, setActivePage] = useState(() => {
    // Load the last active page from localStorage, default to 'record'
    const storedPage = localStorage.getItem('webjourney-active-page');
    return allowedPages.includes(storedPage) ? storedPage : 'record';
  });

  const handlePageChange = (page) => {
    const nextPage = allowedPages.includes(page) ? page : 'record';
    setActivePage(nextPage);
    // Save the active page to localStorage
    localStorage.setItem('webjourney-active-page', nextPage);
  };

  // Listen for navigation events from other components
  React.useEffect(() => {
    const handleNavigateToExport = () => {
      handlePageChange('export');
    };

    window.addEventListener('navigate-to-export', handleNavigateToExport);
    
    return () => {
      window.removeEventListener('navigate-to-export', handleNavigateToExport);
    };
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case 'record':
        return <RecordPage />;
      case 'export':
        return <ExportPage />;
      case 'settings':
        return <SettingsPage />;
      case 'info':
        return <InfoPage />;
      default:
        return <RecordPage />;
    }
  };

  // Page transition variants
  const pageVariants = {
    initial: {
      opacity: 0,
      x: 20,
      scale: 0.98
    },
    in: {
      opacity: 1,
      x: 0,
      scale: 1
    },
    out: {
      opacity: 0,
      x: -20,
      scale: 0.98
    }
  };

  const pageTransition = {
    type: "tween",
    ease: "anticipate",
    duration: 0.2
  };

  return (
    <div className="h-full flex flex-col">
      <HeaderMenu activePage={activePage} onPageChange={handlePageChange} />
      <MessageDisplay />

      {/* Main Content Area with Page Transitions */}
      <div className="flex-1 p-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={activePage}
            initial="initial"
            animate="in"
            exit="out"
            variants={pageVariants}
            transition={pageTransition}
            className="h-full"
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function App() {
  return (
    <MessageProvider>
      <SelectionProvider>
        <RecordingProvider>
          <AppContent />
        </RecordingProvider>
      </SelectionProvider>
    </MessageProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
