import React from 'react';
import { useServiceWorker } from '@hooks/useServiceWorker';
import { RefreshCw, X } from 'lucide-react';

export const UpdatePrompt: React.FC = () => {
  const { updateAvailable, isUpdating, updateApp } = useServiceWorker();

  if (!updateAvailable) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 lg:left-auto lg:right-4 lg:w-96 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-4 z-50">
      <div className="flex items-start space-x-3">
        <div className="flex-shrink-0">
          <RefreshCw className="w-6 h-6 text-blue-500" />
        </div>
        
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-medium text-gray-900 dark:text-white">
            App Update Available
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            A new version of the app is ready. Update now to get the latest features and improvements.
          </p>
          
          <div className="flex space-x-2 mt-3">
            <button
              onClick={updateApp}
              disabled={isUpdating}
              className="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
            >
              {isUpdating ? (
                <>
                  <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update Now'
              )}
            </button>
            
            <button
              onClick={() => {
                // Hide the prompt temporarily
                // You could implement a "remind me later" functionality here
              }}
              className="inline-flex items-center px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-xs font-medium rounded text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
            >
              Later
            </button>
          </div>
        </div>
        
        <div className="flex-shrink-0">
          <button
            onClick={() => {
              // Hide the prompt
            }}
            className="rounded-md text-gray-400 hover:text-gray-500 dark:hover:text-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors duration-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};