export default function KnightIcon({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Staunton-inspired silhouette with integrated collar/pedestal and eye cutout */}
      <path d="M12.3 2.4c.7 0 1.2.6 1.2 1.4 0 .2 0 .4-.1.6 3.5 1.3 5.5 5.1 5.1 10.1l-.2 2.4c.5.3.9.8.9 1.5 0 .4-.1.8-.4 1.1h.3c.6 0 1 .4 1 1v.5c0 .4-.3.7-.7.7H4.6c-.4 0-.7-.3-.7-.7v-.5c0-.6.4-1 1-1h.3c-.3-.3-.4-.7-.4-1.1 0-.7.4-1.2 1-1.5.4-1.1 1.4-2.1 2.9-3.1 1.4-1 2.4-1.8 2.6-2.9-.7.1-1.6.5-2.6 1.2l-1.3.9c-.5.3-1.1.3-1.6-.1l-.9-.7c-.6-.5-.7-1.4-.2-2l1.6-2.1c.9-1.7 2.4-2.9 4.2-3.4l.9-1.4c.2-.3.5-.5.9-.5ZM8.9 7.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z" />
    </svg>
  )
}
