import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FaPlay, 
  FaDownload, 
  FaCog, 
  FaInfoCircle
} from 'react-icons/fa';
import logo from '../images/logo.png';

function HeaderMenu({ activePage, onPageChange }) {
  const menuItems = [
    { id: 'record', icon: FaPlay, label: 'Record' },
    { id: 'export', icon: FaDownload, label: 'Export' },
    { id: 'settings', icon: FaCog, label: 'Settings' },
    { id: 'info', icon: FaInfoCircle, label: 'Info' }
  ];

  return (
    <div className="flex items-center justify-between px-4 border-b border-white/10 bg-primary">
      {/* Logo */}
      <div className="flex items-center h-full">
        <img 
          src={logo} 
          alt="Web Journey Recorder Logo" 
          className="h-full w-auto max-w-[120px] object-contain"
          onError={(e) => {
            e.target.style.display = 'none';
          }}
        />
      </div>

      {/* Centered Menu Icons */}
      <div className="flex items-center space-x-2">
        {menuItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = activePage === item.id;
          
          return (
            <motion.button
              key={item.id}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg transition-all duration-200 cursor-pointer ${
                isActive 
                  ? 'bg-purple-500 text-white shadow-lg' 
                  : 'text-white/70 hover:text-white hover:bg-purple-500/20'
              }`}
              title={item.label}
              onClick={() => onPageChange(item.id)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <IconComponent className="text-lg" />
              <AnimatePresence mode="wait">
                {isActive && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                    className="font-medium whitespace-nowrap overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export default HeaderMenu; 
