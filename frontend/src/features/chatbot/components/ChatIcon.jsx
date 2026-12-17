import React from "react";

const paths = {
  plus: "M12 5v14M5 12h14",
  panel: "M3 5h18v14H3zM9 5v14",
  close: "m6 6 12 12M18 6 6 18",
  search: "M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  message: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.7-4A8.5 8.5 0 1 1 21 11.5Z",
  edit: "m14.5 5.5 4 4M4 20l4.7-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z",
  trash: "M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5",
  book: "M12 6a6 6 0 0 0-5-2H3v15h4a6 6 0 0 1 5 2 6 6 0 0 1 5-2h4V4h-4a6 6 0 0 0-5 2v15",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c3 3 4 6 4 10s-1 7-4 10c-3-3-4-6-4-10s1-7 4-10Z",
  tree: "m12 3 5 6h-3l5 6H5l5-6H7l5-6Zm0 12v6m-3 0h6",
  logs: "M6 12h9a3 3 0 0 0 0-6H6m0 6a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm12 6H9a3 3 0 0 1 0-6m9 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  leaf: "M20 4c-7-1-13 1-14 7-.6 3.5 1.1 6 4 6 6 0 9-6 10-13ZM4 20l10-10",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  arrowUpRight: "M6 18 18 6M7 6h11v11",
  send: "m5 12 7-7 7 7m-7-7v14",
  down: "m6 9 6 6 6-6",
  info: "M12 11v5m0-8v.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  copy: "M9 9h11v12H9zM15 9V3H4v12h5",
  retry: "M4 11a8 8 0 1 1 2.3 6.7M4 5v6h6",
  check: "m5 12 4 4L19 6",
  play: "m8 5 12 7-12 7V5Z",
  layers: "m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8v-1a7 7 0 0 1 14 0v1",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2V5Zm13 4h3v8a2 2 0 0 1-2 2h-1M8 9h5m-5 4h5m-5 4h3",
  card: "M3 6h18v12H3zM3 10h18M7 15h4",
  clock: "M12 7v5l3 2m7-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  print: "M7 9V3h10v6M7 18H4v-7h16v7h-3M7 14h10v7H7z",
  share: "M8.6 13.5 15.4 17.5M15.4 6.5l-6.8 4M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  paperclip: "m9 13 5.5-5.5a2.1 2.1 0 0 1 3 3l-8 8a4 4 0 0 1-5.7-5.7l8.7-8.7",
  camera: "M3 7h4l2-3h6l2 3h4v13H3zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  arrowLeft: "M20 12H5m6-6-6 6 6 6",
  bookmark: "M6 3h12v18l-6-4-6 4V3Z",
  sliders: "M4 7h5m4 0h7M4 17h10m4 0h2M9 4v6m5 4v6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  previous: "m14 5-7 7 7 7",
  next: "m10 5 7 7-7 7",
  minus: "M5 12h14",
};

export default function ChatIcon({ name, size = 20, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
