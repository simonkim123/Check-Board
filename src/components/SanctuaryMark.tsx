import React from 'react';

interface SanctuaryMarkProps {
  className?: string;
}

export const SanctuaryMark: React.FC<SanctuaryMarkProps> = ({
  className = 'h-5 w-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 3V21M6 9H18"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);
