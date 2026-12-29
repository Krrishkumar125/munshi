const paths = {
  people:
    "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 3a4 4 0 0 1 0 8 M18 14a5 5 0 0 1 4 5v2",
  add: "M12 5v14M5 12h14",
  arrow: "M9 6l6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  refresh: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0m-2 5.5 5 5",
  x: "m6 6 12 12M6 18 18 6",
  credit: "M6 18 18 6M6 6h12v12",
  paid: "M18 6 6 18M6 6v12h12",
  erase: "M21 5v14H9l-7-7 7-7h12Zm-10 4 6 6m0-6-6 6",
  mic: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6",
  slip: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Zm4 6h6m-6 4h6",
  check: "m4 12 5 5L20 6",
  clock: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2",
  shop: "M4 10v10h16V10M2 9l3-6h14l3 6a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0ZM9 20v-6h6v6",
};
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg aria-hidden="true" width="39" height="39" viewBox="0 0 42 42">
      <rect width="42" height="42" rx="12" fill="#203bb3" />
      <path d="M7 11q7-1 13 3v19Q15 29 7 30zm28 0q-7-1-13 3v19q5-4 13-3z" fill="#fffbe9" />
      <path d="M27 8h5v14l-2.5-2.5L27 22z" fill="#ffbe52" />
    </svg>
  );
}
