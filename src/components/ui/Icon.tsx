const PATHS = {
  whole: "M9.5 3.5h4v9h-4zM11.5 12.5V15M7 15.5h8M13.5 6.5c4.5.8 6 7.500 2.200 11.500M6 20.500h12",
  apart: "M8 3.500h8v3.500H8zM5 10.250h14v3.500H5zM8 17h8v3.500H8z",
  cut: "M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 3.500v17M9 6v12M6 8.500v7",
  light: "M3 6.500l8.500 9.500L13.500 3M6.500 20l10-8",
  photo: "M3.500 5.500h17v13h-17zM3.500 16l5-5 4.500 4.500 2.500-2.500 5 5M15.500 9.500h.01",
  names: "M4 6h9l6.500 6L13 18H4zM8 12h.01",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  back: "M5 5v5h5M5.500 10a7.500 7.500 0 1 1-.6 5",
  prev: "M14.500 5.500L8 12l6.500 6.500",
  next: "M9.500 5.500L16 12l-6.500 6.500",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z",
  pond: "M3 8.500c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M8 19.500h.01M14 19h.01",
  close: "M6 6l12 12M18 6L6 18",
  help: "M9 9.200a3 3 0 1 1 4.200 2.700c-.8.4-1.200 1-1.200 1.900v.4M12 17.500h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
