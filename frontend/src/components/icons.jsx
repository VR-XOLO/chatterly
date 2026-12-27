/** Decorative line icons. The text label is next to them, or on the button around them. */
function Icon({ children, className = 'size-5' }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export const ChatsIcon = (props) => (
  <Icon {...props}>
    <path d="M4 3.5h12a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H8l-4 3v-3A1.5 1.5 0 0 1 2.5 13V5A1.5 1.5 0 0 1 4 3.5z" />
  </Icon>
);

export const RequestsIcon = (props) => (
  <Icon {...props}>
    <circle cx="8" cy="6.5" r="3" />
    <path d="M2.5 16.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5M15.5 6.5v5M13 9h5" />
  </Icon>
);

export const SettingsIcon = (props) => (
  <Icon {...props}>
    <path d="M2.5 6h8M14.5 6h3M2.5 14h3M9.5 14h8" />
    <circle cx="12.5" cy="6" r="2" />
    <circle cx="7.5" cy="14" r="2" />
  </Icon>
);

export const BackIcon = (props) => (
  <Icon {...props}>
    <path d="M12.5 4.5 7 10l5.5 5.5" />
  </Icon>
);

export const CheckIcon = (props) => (
  <Icon {...props}>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </Icon>
);

export const DoubleCheckIcon = (props) => (
  <Icon {...props}>
    <path d="m1.5 10.5 3.5 3.5 7.5-8M9.5 12.8l1.2 1.2 7.5-8" />
  </Icon>
);

export const AttachIcon = (props) => (
  <Icon {...props}>
    <path d="m16.5 9.5-6.3 6.3a4 4 0 0 1-5.7-5.7l6.7-6.6a2.7 2.7 0 0 1 3.8 3.8l-6.6 6.6a1.3 1.3 0 0 1-1.9-1.9l6-6" />
  </Icon>
);

export const EmojiIcon = (props) => (
  <Icon {...props}>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M6.8 12c.7 1.200 1.800 1.800 3.200 1.800s2.500-.6 3.200-1.800M7.500 7.800h.01M12.500 7.800h.01" />
  </Icon>
);

export const FileIcon = (props) => (
  <Icon {...props}>
    <path d="M5 2.5h6.5L16 7v9.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM11.5 2.5V7H16" />
  </Icon>
);

export const MoreIcon = (props) => (
  <Icon {...props}>
    <path strokeWidth="2.75" d="M4.5 10h.01M10 10h.01M15.5 10h.01" />
  </Icon>
);

export const SearchIcon = (props) => (
  <Icon {...props}>
    <circle cx="9" cy="9" r="5.5" />
    <path d="m13.5 13.5 4 4" />
  </Icon>
);

export const PlusIcon = (props) => (
  <Icon {...props}>
    <path d="M10 4v12M4 10h12" />
  </Icon>
);

export const SendIcon = (props) => (
  <Icon {...props}>
    <path d="M3.5 10 17 3.500l-4 13-3.200-5.300zM9.800 11.200 17 3.500" />
  </Icon>
);

export const InfoIcon = (props) => (
  <Icon {...props}>
    <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
    <path d="M12.500 3.500v13" />
  </Icon>
);

export const CloseIcon = (props) => (
  <Icon {...props}>
    <path d="m5 5 10 10M15 5 5 15" />
  </Icon>
);

export const ThemeIcon = (props) => (
  <Icon {...props}>
    <circle cx="10" cy="10" r="3.25" />
    <path d="M10 2.500v1.500M10 16v1.500M2.500 10H4M16 10h1.500M4.700 4.700l1 1M14.300 14.300l1 1M4.700 15.300l1-1M14.300 5.700l1-1" />
  </Icon>
);

export const MicrophoneIcon = (props) => (
  <Icon {...props}>
    <rect x="7" y="2.5" width="6" height="9.5" rx="3" />
    <path d="M4 9.5a6 6 0 0 0 12 0M10 15.5v2" />
  </Icon>
);

export const StopIcon = (props) => (
  <Icon {...props}>
    <rect x="5" y="5" width="10" height="10" rx="1.5" fill="currentColor" />
  </Icon>
);

export const PlayIcon = (props) => (
  <Icon {...props}>
    <path d="M6.5 4.2v11.6l9-5.8z" fill="currentColor" />
  </Icon>
);

export const PauseIcon = (props) => (
  <Icon {...props}>
    <path d="M7 5v10M13 5v10" strokeWidth="3" />
  </Icon>
);
