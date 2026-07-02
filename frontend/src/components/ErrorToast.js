"use client";

import React from "react";

export default function ErrorToast({ message, onClose }) {
  if (!message) return null;

  return (
    <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-rose-900/95 border border-rose-500 text-rose-100 px-4 py-3 rounded-lg shadow-xl z-50 flex items-center gap-3 text-sm max-w-lg">
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <p>{message}</p>
      <button onClick={onClose} className="text-rose-300 hover:text-rose-100 font-bold ml-auto pl-2">&times;</button>
    </div>
  );
}
