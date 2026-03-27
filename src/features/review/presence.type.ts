export type CursorPresence = {
  x: number; // x 좌표
  y: number; // y 좌표
  t: number; // timestamp
};

export type Presence = {
  cursor: CursorPresence | null;
  name: string;
  color: string;
};
