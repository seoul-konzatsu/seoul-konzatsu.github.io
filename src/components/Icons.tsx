// 線アイコン（stroke=currentColor）
type P = { size?: number; filled?: boolean };

const svg = (size: number, children: preact.ComponentChildren, fill = 'none') => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} aria-hidden="true" class="ico">
    {children}
  </svg>
);

export const IconSearch = ({ size = 22 }: P) =>
  svg(size, <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></>);

export const IconHome = ({ size = 26, filled }: P) =>
  filled
    ? svg(size, <path d="M3.5 10.6 12 3.5l8.5 7.1V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1v-9.4Z" fill="currentColor" stroke="currentColor" />)
    : svg(size, <path d="M3.5 10.6 12 3.5l8.5 7.1V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1v-9.4Z" />);

export const IconPin = ({ size = 26, filled }: P) =>
  svg(
    size,
    <>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" fill={filled ? 'currentColor' : 'none'} />
      <circle cx="12" cy="9.5" r="2.6" fill={filled ? '#fff' : 'none'} stroke={filled ? '#fff' : 'currentColor'} />
    </>,
  );

export const IconBookmark = ({ size = 26, filled }: P) =>
  svg(size, <path d="M6.5 3.5h11a1 1 0 0 1 1 1V21L12 16.8 5.5 21V4.5a1 1 0 0 1 1-1Z" fill={filled ? 'currentColor' : 'none'} />);

export const IconChevronRight = ({ size = 22 }: P) => svg(size, <path d="m9 5 7 7-7 7" />);
export const IconChevronLeft = ({ size = 28 }: P) => svg(size, <path d="m15 5-7 7 7 7" />);

export const IconClock = ({ size = 22 }: P) => svg(size, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);

export const IconPeople = ({ size = 26 }: P) =>
  svg(
    size,
    <g fill="currentColor" stroke="none">
      <circle cx="12" cy="7.5" r="3.2" />
      <path d="M5.8 18.5c.4-3.3 3-5.5 6.2-5.5s5.8 2.2 6.2 5.5a.8.8 0 0 1-.8.9H6.6a.8.8 0 0 1-.8-.9Z" />
      <circle cx="5.2" cy="9" r="2.3" />
      <path d="M1.4 17.6c.3-2.4 1.9-4 4-4.2-1 1.2-1.6 2.7-1.9 4.3l-.1.7H2.1a.7.7 0 0 1-.7-.8Z" />
      <circle cx="18.8" cy="9" r="2.3" />
      <path d="M22.6 17.6c-.3-2.4-1.9-4-4-4.2 1 1.2 1.6 2.7 1.9 4.3l.1.7h1.3a.7.7 0 0 0 .7-.8Z" />
    </g>,
  );

export const IconShare = ({ size = 22 }: P) => svg(size, <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" />);
export const IconPlay = ({ size = 16 }: P) => svg(size, <path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor" />);
export const IconPause = ({ size = 16 }: P) => svg(size, <path d="M7 5v14M17 5v14" stroke-width="3" />);
export const IconClose = ({ size = 22 }: P) => svg(size, <path d="M6 6l12 12M18 6 6 18" />);
export const IconLink = ({ size = 20 }: P) =>
  svg(size, <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />);
export const IconDownload = ({ size = 20 }: P) => svg(size, <path d="M12 3.5V15M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />);
export const IconLocate = ({ size = 18 }: P) => svg(size, <><circle cx="12" cy="12" r="3.5" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></>);
