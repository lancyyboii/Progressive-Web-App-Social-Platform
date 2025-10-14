import React from 'react';

export const MessagesPage: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
          Messages
        </h1>
        <p className="text-gray-600 dark:text-gray-300">
          Real-time messaging coming soon...
        </p>
      </div>
    </div>
  );
};