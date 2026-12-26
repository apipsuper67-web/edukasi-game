import React from 'react';

export function EduverseEmblem({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 460 132"
      className={className}
      role="img"
      aria-label="EDUVERSE: The School Adventure"
    >
      <defs>
        <filter id="edu-shadow" x="-10%" y="-10%" width="125%" height="135%">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#152238" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Storybook Compass Crest on Left */}
      <g transform="translate(46, 62)" filter="url(#edu-shadow)">
        <circle cx="0" cy="0" r="36" fill="#1e3a5f" stroke="#f59e0b" strokeWidth="4" />
        <circle cx="0" cy="0" r="27" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
        {/* Four-world quadrant petals */}
        <path d="M0 -22 L6 -6 L22 0 L6 6 L0 22 L-6 6 L-22 0 L-6 -6 Z" fill="#2563eb" stroke="#1e293b" strokeWidth="1.5" />
        <path d="M0 -13 L4 -4 L13 0 L4 4 L0 13 L-4 4 L-13 0 L-4 -4 Z" fill="#f59e0b" />
        <circle cx="0" cy="0" r="4" fill="#1e293b" />
      </g>

      {/* Main Wordmark */}
      <g filter="url(#edu-shadow)">
        <text
          x="96"
          y="74"
          fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
          fontWeight="800"
          fontSize="58"
          letterSpacing="-1.5"
          fill="#fffbeb"
          stroke="#18273e"
          strokeWidth="8"
          paintOrder="stroke fill"
        >
          EDUVERSE
        </text>
      </g>

      {/* Clean Ribbon Subtitle */}
      <g transform="translate(98, 92)">
        <rect x="0" y="0" width="246" height="28" rx="6" fill="#18273e" stroke="#f59e0b" strokeWidth="2" />
        <text
          x="123"
          y="19"
          textAnchor="middle"
          fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
          fontWeight="700"
          fontSize="13.5"
          letterSpacing="1.6"
          fill="#fef3c7"
        >
          THE SCHOOL ADVENTURE
        </text>
      </g>
    </svg>
  );
}

export function VitalityHeartIcon({
  state,
  className = 'w-6 h-6',
}: {
  state: 'full' | 'cracked' | 'empty';
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 20.5C12 20.5 3.5 14.8 3.5 8.8C3.5 5.8 5.8 3.5 8.6 3.5C10.3 3.5 11.4 4.3 12 5.4C12.6 4.3 13.7 3.5 15.4 3.5C18.2 3.5 20.5 5.8 20.5 8.8C20.5 14.8 12 20.5 12 20.5Z"
        fill={state === 'full' ? '#ef4444' : state === 'cracked' ? '#f97316' : 'rgba(15, 23, 42, 0.45)'}
        stroke="#18222f"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {state === 'full' && (
        <path
          d="M7.2 7.5C7.6 6.4 8.6 5.9 9.7 6"
          stroke="#fecaca"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
      )}
      {state === 'cracked' && (
        <path
          d="M12.2 6L10.3 10.2L13.6 12.6L11.2 17"
          stroke="#fef3c7"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}
    </svg>
  );
}

export function GoldenKeyIcon({
  collected,
  className = 'w-6 h-6',
}: {
  collected: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M14.5 5.5A4.5 4.5 0 1 0 10 10v9.5l2.5 1.5 2-1.5v-2h2v-2.2h-2V10a4.5 4.5 0 0 0 0-4.5Z"
        fill={collected ? '#fbbf24' : 'rgba(15, 23, 42, 0.45)'}
        stroke="#18222f"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="6.8"
        r="1.7"
        fill={collected ? '#fef9c3' : 'rgba(148, 163, 184, 0.35)'}
      />
    </svg>
  );
}
