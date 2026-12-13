// 線アイコン（stroke=currentColor）
type P = { size?: number; filled?: boolean };

const svg = (size: number, children: preact.ComponentChildren, fill = 'none') => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} aria-hidden="true" class="ico">
    {children}
  </svg>
);

export const IconMessage = ({ size = 16 }: P) => svg(size, <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />);
export const IconMenu = ({ size = 24 }: P) => svg(size, <path d="M4 7h16M4 12h16M4 17h16" />);
export const IconChevronRight = ({ size = 20 }: P) => svg(size, <path d="m9 5 7 7-7 7" />);
export const IconChevronLeft = ({ size = 24 }: P) => svg(size, <path d="m15 5-7 7 7 7" />);
export const IconClose = ({ size = 24 }: P) => svg(size, <path d="M6 6l12 12M18 6 6 18" />);
export const IconHeart = ({ size = 24, filled }: P) =>
  svg(size, <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" fill={filled ? 'currentColor' : 'none'} />);
export const IconCopy = ({ size = 20 }: P) =>
  svg(size, <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></>);
export const IconExternal = ({ size = 20 }: P) => svg(size, <path d="M13.5 4.5h6v6M19.5 4.5 11 13M17 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V9a1.5 1.5 0 0 1 1.5-1.5H11" />);
export const IconPlus = ({ size = 20 }: P) => svg(size, <path d="M12 5v14M5 12h14" />);
export const IconTrash = ({ size = 20 }: P) => svg(size, <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" />);
export const IconImage = ({ size = 20 }: P) =>
  svg(size, <><rect x="4" y="4.5" width="16" height="15" rx="2" /><path d="M8 4.5V3M16 4.5V3M4 9.5h16" /></>);
export const IconCar = ({ size = 20 }: P) =>
  svg(size, <><path d="M5 16.5V12l1.8-4.6A1.5 1.5 0 0 1 8.2 6.5h7.6a1.5 1.5 0 0 1 1.4.9L19 12v4.5" /><path d="M4 16.5h16M5 12h14" /><circle cx="8" cy="16.5" r="1.5" /><circle cx="16" cy="16.5" r="1.5" /></>);
export const IconHome = ({ size = 22 }: P) => svg(size, <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" />);
export const IconMap = ({ size = 22 }: P) => svg(size, <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zm0 0v14m6-12v14" />);
export const IconBed = ({ size = 22 }: P) => svg(size, <path d="M3 18V7m0 7h18v4m0-4v-2.5a2.5 2.5 0 0 0-2.5-2.5H11v5M7 11.5a1.5 1.5 0 1 0 0-.01" />);
export const IconPin = ({ size = 22 }: P) => svg(size, <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />);
export const IconShare = ({ size = 20 }: P) => svg(size, <path d="M12 3.5v11M8 7l4-3.5L16 7M5.5 11v8.5h13V11" />);
export const IconSearch = ({ size = 18 }: P) => svg(size, <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zm4.8-1.7L20 20" />);
export const IconPeople = ({ size = 24 }: P) => svg(size, <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16.5 11a3 3 0 1 0 0-6M17.5 14.2c2 .7 3.5 2.9 3.5 5.8" />);
/** 住所を韓国語に: 文書 + 右向きの矢印（文字は使わない） */
export const IconTranslate = ({ size = 24 }: P) => svg(size, <path d="M6 3.5h7l4 4V12M13 3.5V8h4M6 3.5v17h6M9 10.5h3M9 14h2M14.5 17.5h6m-2.5-2.5 2.5 2.5-2.5 2.5" />);
/** 電話（受話器） */
export const IconPhone = ({ size = 24 }: P) => svg(size, <path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4Z" />);
/** トイレ（便器を横から見た形） */
export const IconToilet = ({ size = 22 }: P) => svg(size, <path d="M7 3h4v7M5 10h14a7 7 0 0 1-7 7h-1l1 4H7l1-4.5A7 7 0 0 1 5 10z" />);
