import React from 'react';

export const HomePage: React.FC = () => {
  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
          Welcome to ConnectNow
        </h1>
        <p className="text-gray-600 dark:text-gray-300 mb-6">
          A modern Progressive Web App social platform with offline support, real-time messaging, video calls, and AR filters.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
            <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">
              Real-time Messaging
            </h3>
            <p className="text-blue-700 dark:text-blue-300 text-sm">
              Chat with friends in real-time with offline support
            </p>
          </div>
          <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg">
            <h3 className="font-semibold text-green-900 dark:text-green-100 mb-2">
              Video Calls
            </h3>
            <p className="text-green-700 dark:text-green-300 text-sm">
              High-quality video calls with screen sharing
            </p>
          </div>
          <div className="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg">
            <h3 className="font-semibold text-purple-900 dark:text-purple-100 mb-2">
              AR Filters
            </h3>
            <p className="text-purple-700 dark:text-purple-300 text-sm">
              Express yourself with fun AR filters and effects
            </p>
          </div>
          <div className="bg-orange-50 dark:bg-orange-900/20 p-4 rounded-lg">
            <h3 className="font-semibold text-orange-900 dark:text-orange-100 mb-2">
              PWA Support
            </h3>
            <p className="text-orange-700 dark:text-orange-300 text-sm">
              Install as an app and use offline
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};