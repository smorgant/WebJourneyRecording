import React, { useState, useMemo, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  FaMousePointer,
  FaKeyboard,
  FaEye,
  FaEyeSlash,
  FaCircle,
  FaTrashAlt,
  FaCopy,
  FaSpinner,
  FaGripHorizontal,
  FaUserSecret,
  FaCompass,
  FaSpellCheck,
  FaSalesforce,
  FaArrowsAlt,
  FaImage
} from 'react-icons/fa';
import { FaArrowsToDot } from "react-icons/fa6";
import { HiArrowUturnLeft } from 'react-icons/hi2';
import { getScreenshot, getExtractedElement, getExtractedElementsForScreenshot, reorderSessionEvents, deleteSessionEvent } from '../utils/backgroundApi';

// InfoCard component with internal tag styling (matching the image design)
const InfoCard = ({ label, children, className = '', contentClassName = '', ...rest }) => (
  <div
    className={`bg-white px-[9px] py-[5px] rounded shadow-sm text-sm text-gray-700 hover:bg-purple-50/30 transition-colors duration-200 ${className}`}
    {...rest}
  >
    <span className="block text-[0.6rem] font-semibold uppercase tracking-[0.08em] text-gray-400">
      {label}
    </span>
    <div className={`mt-0.5 ${contentClassName || 'flex items-center gap-2 text-gray-800 min-w-0'}`}>
      {children}
    </div>
  </div>
);

// ExtractedElementThumbnail component
const ExtractedElementThumbnail = ({ extractedElementId }) => {
  const [extractedElement, setExtractedElement] = useState(null);
  const [elementUrl, setElementUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);

  useEffect(() => {
    if (!extractedElementId) return;

    const loadExtractedElement = async () => {
      try {
        setLoading(true);
        setError(false);
        const elementData = await getExtractedElement(extractedElementId);
        setExtractedElement(elementData);
        
        // Convert blob to object URL for efficient display
        if (elementData?.data instanceof Blob) {
          const url = URL.createObjectURL(elementData.data);
          setElementUrl(url);
        } else if (typeof elementData?.data === 'string') {
          // Fallback for base64 data URLs
          setElementUrl(elementData.data);
        }
      } catch (err) {
        console.error('Failed to load extracted element:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    loadExtractedElement();
    
    // Cleanup object URL on unmount
    return () => {
      if (elementUrl && elementUrl.startsWith('blob:')) {
        URL.revokeObjectURL(elementUrl);
      }
    };
  }, [extractedElementId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-16 w-20 border border-gray-200 rounded bg-gray-50">
        <FaSpinner className="text-gray-400 text-xs animate-spin" />
      </div>
    );
  }

  if (error || !extractedElement) {
    return (
      <div className="flex items-center justify-center h-16 w-20 border border-gray-200 rounded bg-gray-50">
        <FaImage className="text-gray-400 text-xs" />
      </div>
    );
  }

  return (
    <>
      <div 
        className="h-16 w-20 border border-gray-200 rounded overflow-hidden bg-white cursor-pointer hover:border-blue-300 transition-colors flex items-center justify-center"
        onClick={() => setShowFullscreen(true)}
        title={`${extractedElement.elementType}: ${extractedElement.elementInfo}`}
      >
        <img
          src={elementUrl}
          alt={`Extracted ${extractedElement.elementType}`}
          className="max-w-full max-h-full object-contain"
          style={{ imageRendering: 'auto' }}
        />
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50"
          onClick={() => setShowFullscreen(false)}
        >
          <div className="relative max-w-[90vw] max-h-[90vh] bg-white rounded-lg shadow-xl p-4">
            <button
              onClick={() => setShowFullscreen(false)}
              className="absolute top-2 right-2 bg-gray-800 text-white rounded-full w-8 h-8 flex items-center justify-center hover:bg-gray-700 transition-colors z-10"
              title="Close"
            >
              ×
            </button>
            <div className="text-center">
              <div className="text-sm text-gray-600 mb-2">
                {extractedElement.elementType}: {extractedElement.elementInfo}
              </div>
              <img
                src={elementUrl}
                alt={`Extracted ${extractedElement.elementType} Full Size`}
                className="max-w-full max-h-full rounded-lg mx-auto"
                style={{ imageRendering: 'auto' }}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ScreenshotThumbnail component
const ScreenshotThumbnail = ({ screenshotId }) => {
  const [screenshot, setScreenshot] = useState(null);
  const [screenshotUrl, setScreenshotUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);

  useEffect(() => {
    if (!screenshotId) return;

    const loadScreenshot = async () => {
      try {
        setLoading(true);
        setError(false);
        console.log('🔍 Loading screenshot:', screenshotId);
        const screenshotData = await getScreenshot(screenshotId);
        console.log('🔍 Screenshot data received:', screenshotData);
        setScreenshot(screenshotData);
        
        // Convert blob to object URL for efficient display
        if (screenshotData?.data instanceof Blob) {
          console.log('🔍 Converting blob to object URL');
          const url = URL.createObjectURL(screenshotData.data);
          setScreenshotUrl(url);
          console.log('🔍 Object URL created:', url);
        } else if (typeof screenshotData?.data === 'string') {
          console.log('🔍 Using base64 data URL');
          setScreenshotUrl(screenshotData.data);
        } else {
          console.warn('🔍 Unknown data type:', typeof screenshotData?.data);
        }
      } catch (err) {
        console.error('❌ Failed to load screenshot:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    loadScreenshot();
    
    // Cleanup object URL on unmount
    return () => {
      if (screenshotUrl && screenshotUrl.startsWith('blob:')) {
        URL.revokeObjectURL(screenshotUrl);
      }
    };
  }, [screenshotId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-16 w-24 border border-gray-200 rounded bg-gray-50">
        <FaSpinner className="text-gray-400 text-sm animate-spin" />
      </div>
    );
  }

  if (error || !screenshot) {
    return (
      <div className="flex items-center justify-center h-16 w-24 border border-gray-200 rounded bg-gray-50">
        <FaImage className="text-gray-400 text-sm" />
      </div>
    );
  }

  return (
    <>
      <div 
        className="h-16 w-24 border border-gray-200 rounded overflow-hidden bg-white cursor-pointer hover:border-blue-300 transition-colors"
        onClick={() => setShowFullscreen(true)}
        title="Click to view full size"
      >
        <img
          src={screenshotUrl}
          alt="Screenshot"
          className="w-full h-full object-cover"
          style={{ imageRendering: 'auto' }}
        />
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50"
          onClick={() => setShowFullscreen(false)}
        >
          <div className="relative max-w-[90vw] max-h-[90vh] bg-white rounded-lg shadow-xl">
            <button
              onClick={() => setShowFullscreen(false)}
              className="absolute top-2 right-2 bg-gray-800 text-white rounded-full w-8 h-8 flex items-center justify-center hover:bg-gray-700 transition-colors z-10"
              title="Close"
            >
              ×
            </button>
            <img
              src={screenshotUrl}
              alt="Screenshot Full Size"
              className="max-w-full max-h-full rounded-lg"
              style={{ imageRendering: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
};

// Sortable Action Item Component
const SortableActionItem = ({ action, isNewlyAdded, showPassword, togglePasswordVisibility, renderDataEntry, renderElement, renderScreenshot, getEventIcon, handleDeleteAction, readOnly = false }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: action.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? 'none' : transition, // Disable transition while dragging
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 1000 : 'auto',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-gray-50 border border-gray-200 rounded-xl p-2 transition-all duration-200 ${
        isNewlyAdded ? 'ring-2 ring-purple-300 bg-purple-50' : 'hover:shadow-md'
      }`}
      data-event-id={action.id}
    >
      <div className="flex items-center gap-2">
        {/* Draggable Icon */}
        <div
          {...(!readOnly ? attributes : {})}
          {...(!readOnly ? listeners : {})}
          className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm transition-colors ${
            readOnly 
              ? 'cursor-default' 
              : 'cursor-grab active:cursor-grabbing hover:bg-gray-50'
          }`}
          title={readOnly ? "View only" : "Drag to reorder"}
        >
          {getEventIcon(action.action)}
        </div>

        {/* InfoCards arranged horizontally: Action | Element | Screenshot */}
        <div className="flex flex-wrap gap-2 flex-1">
          {/* Action card */}
          <div className="bg-white px-[9px] py-[5px] rounded shadow-sm text-sm text-gray-700 hover:bg-purple-50/30 transition-colors duration-200 flex-1 min-w-[110px] max-w-[140px] flex flex-col">
            <span className="block text-[0.6rem] font-semibold uppercase tracking-[0.08em] text-gray-400">
              ACTION
            </span>
            <div className="flex-1 flex items-center justify-center">
              <span className="capitalize font-semibold text-sm text-gray-800">
                {action.action}
              </span>
            </div>
          </div>

          {/* Element card */}
          {renderElement(action.data, action.action)}

          {/* Data entries (excluding element type and inputField specific types) */}
          {Array.isArray(action.data) ? (
            action.data
              .filter(entry => {
                // Filter out element type
                if (entry.type === 'element') return false;
                
                // For inputField actions, filter out the specific field data types
                // since they're displayed in the consolidated Field card
                if (action.action === 'inputField') {
                  return !['fieldType', 'fieldValue', 'labelText'].includes(entry.type);
                }
                
                return true;
              })
              .map(entry => renderDataEntry(entry, action.id))
          ) : (
            // Fallback for old structure
            <InfoCard label="Data" className="flex-1 min-w-[160px]">
              <span className="text-sm text-gray-800">
                {action.value || '—'}
              </span>
            </InfoCard>
          )}

          {/* Screenshot card */}
          {renderScreenshot(action.screenshot, action.action, action.data)}
        </div>

        {/* Delete button - only show when not in read-only mode */}
        {!readOnly && (
          <button
            onClick={() => handleDeleteAction(action.id)}
            className="p-2 text-gray-400 hover:text-red-600 rounded transition-colors"
            title="Delete Action"
          >
            <FaTrashAlt className="text-sm" />
          </button>
        )}
      </div>
    </div>
  );
};

const ActionList = ({ actions, onActionsChange, newlyAddedIds = [], sessionId, readOnly = false }) => {
  const [showPassword, setShowPassword] = useState({});

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require 8px of movement before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const togglePasswordVisibility = (actionId) => {
    setShowPassword(prev => ({
      ...prev,
      [actionId]: !prev[actionId]
    }));
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;

    if (active.id !== over.id) {
      const oldIndex = actions.findIndex(action => action.id === active.id);
      const newIndex = actions.findIndex(action => action.id === over.id);
      
      const reorderedActions = arrayMove(actions, oldIndex, newIndex);
      
      // Update local state immediately for responsive UI
      onActionsChange(reorderedActions);
      
      // Save to Chrome storage if sessionId is provided
      if (sessionId) {
        try {
          const eventIds = reorderedActions.map(action => action.id);
          await reorderSessionEvents(sessionId, eventIds);
          console.log('✅ Actions reordered and saved to storage');
        } catch (error) {
          console.error('❌ Failed to save reordered actions:', error);
          // Optionally revert the local state change
        }
      }
    }
  };

  const handleDeleteAction = async (actionId) => {
    if (!sessionId) {
      console.error('❌ No session ID provided for deletion');
      return;
    }

    try {
      // Remove from local state immediately for responsive UI
      const updatedActions = actions.filter(action => action.id !== actionId);
      onActionsChange(updatedActions);
      
      // Delete from Chrome storage
      await deleteSessionEvent(sessionId, actionId);
      console.log('✅ Action deleted successfully');
    } catch (error) {
      console.error('❌ Failed to delete action:', error);
      // Optionally revert the local state change
    }
  };

  const getEventIcon = (action) => {
    const normalized = action.toLowerCase();
    switch (normalized) {
      case 'click':
        return <FaMousePointer className="text-blue-500" />;
      case 'input':
      case 'change':
        return <FaKeyboard className="text-green-500" />;
      case 'inputfield':
        return <FaKeyboard className="text-green-600" />;
      case 'focus':
      case 'blur':
        return <FaEye className="text-purple-500" />;
      case 'applauncher':
        return <FaGripHorizontal className="text-orange-500" />;
      case 'launchsalesforce':
        return <FaSalesforce className="text-blue-600" />;
      case 'oneappnavbar':
        return <FaCompass className="text-blue-500" />;
      case 'login':
        return <FaUserSecret className="text-indigo-500" />;
      case 'reset':
        return <HiArrowUturnLeft className="text-red-500" />;
      case 'assert':
        return <FaSpellCheck className="text-yellow-500" />;
      case 'moveto':
        return <FaArrowsAlt className="text-orange-500" />;
      case 'drag':
        return <FaArrowsAlt className="text-cyan-500" />;
      case 'drop':
        return <FaArrowsToDot className="text-teal-500" />;
      case 'navigate':
      case 'launchurl':
        return <FaCompass className="text-blue-500" />;
      default:
        return <FaCircle className="text-gray-500" />;
    }
  };

  const formatDataValue = (value) => {
    if (value === null || value === undefined) {
      return '—';
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    return JSON.stringify(value);
  };

  const formatLabel = (input) => {
    return input
      .toString()
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, char => char.toUpperCase());
  };

  const renderDataEntry = (entry, actionId) => {
    const isPassword = entry.type?.toLowerCase() === 'password';
    const isUrl = entry.type?.toLowerCase() === 'url';
    const isHidden = isPassword && !showPassword[actionId];
    let displayValue = isHidden ? '••••••' : formatDataValue(entry.value);
    
    // Special handling for URLs - truncate more aggressively
    if (isUrl && typeof displayValue === 'string' && displayValue.length > 50) {
      displayValue = displayValue.substring(0, 50) + '...';
    }

    return (
      <InfoCard
        key={`${entry.type}-${entry.order}`}
        label={formatLabel(entry.type || 'Data')}
        className={`flex-1 ${isUrl ? 'min-w-[120px]' : 'min-w-[160px]'}`}
      >
        <span className="truncate flex-1 block" title={isUrl ? formatDataValue(entry.value) : undefined}>
          {displayValue}
        </span>
        {isPassword && (
          <button
            type="button"
            className="flex items-center justify-center rounded border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-100 flex-shrink-0"
            onClick={() => togglePasswordVisibility(actionId)}
          >
            {showPassword[actionId] ? <FaEyeSlash /> : <FaEye />}
          </button>
        )}
      </InfoCard>
    );
  };

  const renderElement = (actionData, actionType) => {
    // Special handling for inputField actions
    if (actionType === 'inputField') {
      return renderInputFieldData(actionData);
    }
    
    // Find extracted element data in the action
    const extractedElementData = actionData?.find(item => item.type === 'element');
    const extractedElementId = extractedElementData?.value;

    if (!extractedElementId) return null;

    return (
      <InfoCard label="Element" className="flex-1 min-w-[100px]">
        <ExtractedElementThumbnail extractedElementId={extractedElementId} />
      </InfoCard>
    );
  };

  const renderInputFieldData = (actionData) => {
    // Find field type, value, and label from the action data
    const fieldTypeData = actionData?.find(item => item.type === 'fieldType');
    const fieldValueData = actionData?.find(item => item.type === 'fieldValue');
    const labelTextData = actionData?.find(item => item.type === 'labelText');
    
    const fieldType = fieldTypeData?.value || 'unknown';
    const fieldValue = fieldValueData?.value || '';
    const labelText = labelTextData?.value || '';

    return (
      <InfoCard 
        label="Field" 
        className="flex-1 min-w-[140px]" 
        contentClassName="text-center"
      >
        <div className="space-y-2 flex flex-col items-center justify-center">
          {/* Field Label/Name - Centered */}
          <div className="text-sm font-semibold text-gray-800">
            {labelText || fieldType}
          </div>
          
          {/* Value header - Centered */}
          <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Value
          </div>
          
          {/* Field Value - Centered */}
          <div className="text-sm text-gray-600">
            {fieldType === 'password' ? '••••••••' : fieldValue || '(empty)'}
          </div>
        </div>
      </InfoCard>
    );
  };

  const renderScreenshot = (screenshotId, actionType, actionData) => {
    // For inputField events, show the crop area (extracted element) instead of screenshot
    if (actionType === 'inputField') {
      // Find extracted element data in the action
      const extractedElementData = actionData?.find(item => item.type === 'element');
      const extractedElementId = extractedElementData?.value;

      if (!extractedElementId) {
        return (
          <InfoCard label="Crop Area" className="flex-1 min-w-[100px]">
            <div className="flex items-center justify-center h-16 w-20 border border-gray-200 rounded bg-gray-50">
              <FaImage className="text-gray-400 text-xs" />
            </div>
          </InfoCard>
        );
      }

      return (
        <InfoCard label="Crop Area" className="flex-1 min-w-[100px]">
          <ExtractedElementThumbnail extractedElementId={extractedElementId} />
        </InfoCard>
      );
    }

    // For other event types, show the regular screenshot
    if (!screenshotId) return null;

    return (
      <InfoCard label="Screenshot" className="flex-1 min-w-[100px]">
        <ScreenshotThumbnail screenshotId={screenshotId} />
      </InfoCard>
    );
  };

  if (actions.length === 0) {
    return (
      <div className="text-gray-500 text-sm">
        No actions recorded yet. Start interacting with the page to record actions.
      </div>
    );
  }

  // Render actions with or without drag functionality based on readOnly mode
  const renderActions = () => (
    <div className="space-y-3">
      {actions.map((action, index) => {
        const isNewlyAdded = newlyAddedIds.includes(action.id);
        
        return (
          <SortableActionItem
            key={action.id}
            action={action}
            isNewlyAdded={isNewlyAdded}
            showPassword={showPassword}
            togglePasswordVisibility={togglePasswordVisibility}
            renderDataEntry={renderDataEntry}
            renderElement={renderElement}
            renderScreenshot={renderScreenshot}
            getEventIcon={getEventIcon}
            handleDeleteAction={handleDeleteAction}
            readOnly={readOnly}
          />
        );
      })}
    </div>
  );

  // If in read-only mode, render without DndContext
  if (readOnly) {
    return renderActions();
  }

  // If not read-only, render with drag and drop functionality
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={actions.map(action => action.id)} strategy={verticalListSortingStrategy}>
        {renderActions()}
      </SortableContext>
    </DndContext>
  );
};

export default ActionList;