const paths = {
  settings: 'M4 7h7m4 0h5M4 17h3m4 0h9M11 4v6m4-3h-4M7 14v6m4-3H7',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  collapse: 'M5 12h14',
  expand: 'M5 12h14M12 5v14',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d={paths[name]} />
  </svg>;
}
