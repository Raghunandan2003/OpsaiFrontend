import React from 'react';

// Minimal line-style icon set for the meeting room — swaps out emoji glyphs
// (🎙️ 📷 💬 👥 etc.) for the kind of flat stroke icons enterprise call
// products (Meet/Zoom/Teams) use, so the control bar reads as a real
// product surface instead of a chat bubble. Every icon is a plain 24x24
// viewBox using currentColor, so they inherit whatever color/size the
// surrounding .icon-btn button sets.
const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', xmlns: 'http://www.w3.org/2000/svg' };

export function MicIcon() {
  return (
    <svg {...base}>
      <rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 11a7 7 0 0 0 14 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 18v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8 22h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function MicOffIcon() {
  return (
    <svg {...base}>
      <rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5 11a7 7 0 0 0 11.8 5.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M19 11a7 7 0 0 0-.35-2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 18v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8 22h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg {...base}>
      <rect x="2" y="6" width="14" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 10.5l5-3v9l-5-3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function CameraOffIcon() {
  return (
    <svg {...base}>
      <path d="M16 10.5l5-3v9l-5-3" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M2 8.5V16a2 2 0 0 0 2 2h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9 6h4.5A2.5 2.5 0 0 1 16 8.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ChatIcon() {
  return (
    <svg {...base}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-5 4.5V16h-.5A2.5 2.5 0 0 1 2 13.5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-5 4.5V16" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function PeopleIcon() {
  return (
    <svg {...base}>
      <circle cx="9" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16 4.3a3.2 3.2 0 0 1 0 6.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M15.5 14.2c2.7.4 4.5 2.5 4.5 5.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ReactionIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9" cy="10" r="1" fill="currentColor" />
      <circle cx="15" cy="10" r="1" fill="currentColor" />
    </svg>
  );
}

export function PhoneDownIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M3.5 13.2c5.6-5 11.4-5 17 0 .7.6.7 1.7 0 2.3l-2.2 2c-.6.5-1.5.5-2-.1l-1.4-1.6c-.4-.5-1.1-.6-1.7-.3-1.9.9-4.1.9-6 0-.6-.3-1.3-.2-1.7.3l-1.4 1.6c-.5.6-1.4.6-2 .1l-2.2-2c-.7-.6-.7-1.7 0-2.3z"
        stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...base} width="14" height="14">
      <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function AttachIcon() {
  return (
    <svg {...base} width="16" height="16">
      <path
        d="M16.5 6.5l-7.8 7.8a2.6 2.6 0 1 0 3.7 3.7l8-8a4.5 4.5 0 1 0-6.4-6.4l-8 8a6.5 6.5 0 1 0 9.2 9.2"
        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

export function DoorIcon() {
  return (
    <svg {...base} width="16" height="16">
      <path d="M6 3.5h9a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M6 3.5L4 4v16l2 .5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="13" cy="12" r="0.9" fill="currentColor" />
    </svg>
  );
}
