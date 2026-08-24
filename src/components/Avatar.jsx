import React, { useState } from 'react';

const PALETTE = ['#4f46e5', '#0ea5e9', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#be185d'];

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function colorForName(name) {
  return PALETTE[hashString(name || '?') % PALETTE.length];
}

export function initialsForName(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] || '';
  const second = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + second).toUpperCase();
}

// `src`, when provided (a full URL — see FILES_BASE in lib/api.js), renders
// the person's actual uploaded photo instead of the initials-on-a-color
// swatch fallback. Every existing call site keeps working untouched since
// `src` just defaults to nothing.
export default function Avatar({ name, size = 36, isGroup = false, src = null }) {
  // If the image 404s or otherwise fails (deleted file, bad path), drop
  // back to the initials swatch below instead of a broken-image icon.
  const [broken, setBroken] = useState(false);

  if (src && !broken) {
    return (
      <img
        src={src}
        alt={name || 'Avatar'}
        onError={() => setBroken(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          flex: '0 0 auto',
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: isGroup ? '#475569' : colorForName(name),
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: Math.max(11, size * 0.38),
        flex: '0 0 auto',
      }}
    >
      {isGroup ? '👥' : initialsForName(name)}
    </div>
  );
}
