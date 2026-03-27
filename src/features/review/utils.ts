export function getRandomName() {
  const names = [
    'Alice',
    'Bob',
    'Charlie',
    'Dave',
    'Eve',
    'Frank',
    'Grace',
    'Heidi',
    'Ivan',
    'Judy',
    'Mallory',
    'Olivia',
    'Peggy',
    'Sybil',
    'Trent',
    'Victor',
    'Walter',
  ];

  return names[Math.floor(Math.random() * names.length)];
}

export function getRandomColor() {
  // HSL to hex conversion for consistent vivid colors
  const h = Math.floor(Math.random() * 360); // full hue range
  const s = 70; // saturation percentage
  const l = 55; // lightness percentage
  const toHex = (v: number) => v.toString(16).padStart(2, '0');

  // Convert HSL to RGB
  const c = (1 - Math.abs((2 * l) / 100 - 1)) * (s / 100);
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l / 100 - c / 2;
  let r1, g1, b1;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const r = Math.round((r1 + m) * 255);
  const g = Math.round((g1 + m) * 255);
  const b = Math.round((b1 + m) * 255);

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
