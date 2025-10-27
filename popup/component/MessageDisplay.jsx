import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaTimes, FaCheckCircle, FaExclamationTriangle, FaExclamationCircle, FaInfoCircle } from 'react-icons/fa';
import { useMessage } from '../context/MessageContext';

function MessageDisplay() {
  const { message, dismissMessage } = useMessage();

  // Auto-dismiss messages after timeout
  useEffect(() => {
    if (message) {
      const timeout = setTimeout(() => {
        dismissMessage();
      }, 3000); // 3 seconds default

      return () => clearTimeout(timeout);
    }
  }, [message, dismissMessage]);

  // Define message styles based on type
  const getMessageStyles = (type) => {
    switch (type) {
      case 'success':
        return {
          bgColor: 'bg-success',
          borderColor: 'border-success',
          textColor: 'text-success',
          iconColor: 'icon-success',
          icon: FaCheckCircle
        };
      case 'error':
        return {
          bgColor: 'bg-error',
          borderColor: 'border-error',
          textColor: 'text-error',
          iconColor: 'icon-error',
          icon: FaExclamationCircle
        };
      case 'warning':
        return {
          bgColor: 'bg-warning',
          borderColor: 'border-warning',
          textColor: 'text-warning',
          iconColor: 'icon-warning',
          icon: FaExclamationTriangle
        };
      case 'info':
        return {
          bgColor: 'bg-info',
          borderColor: 'border-info',
          textColor: 'text-info',
          iconColor: 'icon-info',
          icon: FaInfoCircle
        };
      default:
        return {
          bgColor: 'bg-gray-100',
          borderColor: 'border-gray-500',
          textColor: 'text-gray-800',
          iconColor: 'text-gray-500',
          icon: FaInfoCircle
        };
    }
  };

  return (
    <AnimatePresence mode="wait">
      {message && (
        <motion.div
          key={message.timestamp}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ 
            height: { duration: 0.3, ease: "easeInOut" },
            opacity: { duration: 0.2, ease: "easeInOut" }
          }}
          className="overflow-hidden"
        >
          <div className={`px-4 py-2 border-l-4 ${getMessageStyles(message.type).bgColor} ${getMessageStyles(message.type).borderColor} bg-gray-100`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {(() => {
                  const styles = getMessageStyles(message.type);
                  const IconComponent = styles.icon;
                  return (
                    <>
                      <IconComponent className={`${styles.iconColor} text-sm`} />
                      <span className={`text-sm font-medium ${styles.textColor}`}>
                        {message.text}
                      </span>
                    </>
                  );
                })()}
              </div>
              <motion.button
                onClick={dismissMessage}
                className={`${getMessageStyles(message.type).textColor} hover:${getMessageStyles(message.type).iconColor} transition-colors p-1 rounded-full hover:bg-white/20`}
                title="Dismiss"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
              >
                <FaTimes className="text-xs" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default MessageDisplay; 