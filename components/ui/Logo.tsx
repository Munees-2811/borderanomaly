interface LogoMarkProps {
  className?: string;
}

/** Shield and radar mark for Border Anomaly. */
export function LogoMark({ className = "size-8" }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <path
        d="M24 3.5c-5.5 4.2-11.3 7-18.1 8.2-.7 12.8 2.3 23.6 18.1 32.8 15.8-9.2 18.8-20 18.1-32.8-6.8-1.2-12.6-4-18.1-8.2Z"
        fill="#07101e"
        fillOpacity=".55"
        stroke="#22c8e5"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M24 7.2c-4.4 3.3-9.2 5.6-14.8 6.8-.3 10.6 2.5 19 14.8 26.6 12.3-7.6 15.1-16 14.8-26.6-5.6-1.2-10.4-3.5-14.8-6.8Z"
        fill="none"
        stroke="#f4f8ff"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#22c8e5" strokeLinecap="round">
        <path d="M12.2 23.2a12.3 12.3 0 0 1 12.3-12.3" strokeOpacity=".55" strokeWidth="1.1" />
        <path d="M17.1 23.2a7.4 7.4 0 0 1 7.4-7.4" strokeWidth="1.2" />
        <path d="M24.5 30.6a7.4 7.4 0 0 1-7.4-7.4" strokeOpacity=".7" strokeWidth="1.1" />
        <path d="M31.9 23.2a7.4 7.4 0 0 1-7.4 7.4" strokeOpacity=".45" strokeWidth="1.1" />
      </g>
      <circle cx="30.8" cy="19.1" r="5.2" fill="#ff2a54" fillOpacity=".12" />
      <circle cx="30.8" cy="19.1" r="3.5" fill="none" stroke="#ff2a54" strokeOpacity=".65" strokeWidth=".9" />
      <circle cx="30.8" cy="19.1" r="1.35" fill="#ff6a73" />
      <path d="m10.4 31.4 22-21.7 4.1.3.3 4.1" fill="none" stroke="#22c8e5" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m11.7 32.7 2.1 2" fill="none" stroke="#f4f8ff" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
