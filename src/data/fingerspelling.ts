export interface FingerspellSpec {
  char: string;
  mode: "two-handed" | "one-handed";
  cue: string;
  // Finger extension ratios [thumb, index, middle, ring, pinky] 0=curled, 1=extended
  rightFingers: [number, number, number, number, number];
  leftFingers?: [number, number, number, number, number];
  contactNote: string;
}

const CHAR_SPECS: Record<string, Omit<FingerspellSpec, "char">> = {
  A: {
    mode: "two-handed",
    cue: "Touch right index to extended left thumb tip",
    rightFingers: [0.3, 1, 0, 0, 0],
    leftFingers: [1, 0.2, 0.2, 0.2, 0.2],
    contactNote: "Left thumb tip meets right index tip",
  },
  B: {
    mode: "two-handed",
    cue: "Form two rounded loops with thumbs & index fingers meeting",
    rightFingers: [0.7, 0.7, 0.2, 0.2, 0.2],
    leftFingers: [0.7, 0.7, 0.2, 0.2, 0.2],
    contactNote: "Thumb-index circles touch side by side",
  },
  C: {
    mode: "one-handed",
    cue: "Curve thumb and index/fingers into a C crescent",
    rightFingers: [0.8, 0.75, 0.75, 0.75, 0.75],
    contactNote: "Open crescent facing side",
  },
  D: {
    mode: "two-handed",
    cue: "Right thumb & index arc against upright left index finger",
    rightFingers: [0.8, 0.8, 0.1, 0.1, 0.1],
    leftFingers: [0.2, 1, 0.2, 0.2, 0.2],
    contactNote: "Right C-curve touches top & base of left index",
  },
  E: {
    mode: "two-handed",
    cue: "Right index touches tip of extended left index finger",
    rightFingers: [0.2, 1, 0, 0, 0],
    leftFingers: [0.2, 1, 0.2, 0.2, 0.2],
    contactNote: "Index-to-index tip contact",
  },
  F: {
    mode: "two-handed",
    cue: "Cross right index & middle across left index & middle",
    rightFingers: [0.2, 1, 1, 0, 0],
    leftFingers: [0.2, 1, 1, 0.2, 0.2],
    contactNote: "Two fingers crossed perpendicularly",
  },
  G: {
    mode: "two-handed",
    cue: "Stack closed fists vertically, thumb side up",
    rightFingers: [0.4, 0.1, 0.1, 0.1, 0.1],
    leftFingers: [0.4, 0.1, 0.1, 0.1, 0.1],
    contactNote: "Right fist rests atop left fist",
  },
  H: {
    mode: "two-handed",
    cue: "Slide right flat palm forward across left flat palm",
    rightFingers: [0.9, 1, 1, 1, 1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Brushing palm-on-palm sweep",
  },
  I: {
    mode: "two-handed",
    cue: "Point right index to tip of left middle finger",
    rightFingers: [0.2, 1, 0, 0, 0],
    leftFingers: [0.2, 0.3, 1, 0.2, 0.2],
    contactNote: "Right index taps left middle fingertip",
  },
  J: {
    mode: "two-handed",
    cue: "Trace right index from left middle tip down to palm base",
    rightFingers: [0.2, 1, 0, 0, 0],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Curved J sweep onto open left palm",
  },
  K: {
    mode: "two-handed",
    cue: "Hook bent right index knuckle against upright left index",
    rightFingers: [0.2, 0.65, 0.1, 0.1, 0.1],
    leftFingers: [0.2, 1, 0.2, 0.2, 0.2],
    contactNote: "Hooked knuckle meets vertical index",
  },
  L: {
    mode: "two-handed",
    cue: "Lay right index finger diagonally on open left palm",
    rightFingers: [0.3, 1, 0.1, 0.1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Index rests across open palm",
  },
  M: {
    mode: "two-handed",
    cue: "Place three right fingers (index, middle, ring) on left palm",
    rightFingers: [0.2, 1, 1, 1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Three fingertips rest on open palm",
  },
  N: {
    mode: "two-handed",
    cue: "Place two right fingers (index, middle) on left palm",
    rightFingers: [0.2, 1, 1, 0.1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Two fingertips rest on open palm",
  },
  O: {
    mode: "two-handed",
    cue: "Point right index to left ring fingertip (or O-circle)",
    rightFingers: [0.2, 1, 0, 0, 0],
    leftFingers: [0.2, 0.3, 0.3, 1, 0.2],
    contactNote: "Right index touches left ring tip",
  },
  P: {
    mode: "two-handed",
    cue: "Form loop with right thumb & index against upright left index",
    rightFingers: [0.75, 0.75, 0.1, 0.1, 0.1],
    leftFingers: [0.2, 1, 0.2, 0.2, 0.2],
    contactNote: "Closed P-loop at top of left index",
  },
  Q: {
    mode: "two-handed",
    cue: "Hook right index inside O-loop of left thumb & index",
    rightFingers: [0.2, 0.7, 0.1, 0.1, 0.1],
    leftFingers: [0.7, 0.7, 0.2, 0.2, 0.2],
    contactNote: "Right index hooks lower left ring",
  },
  R: {
    mode: "two-handed",
    cue: "Curl right index like a hook on left open palm",
    rightFingers: [0.2, 0.6, 0.1, 0.1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Curved index rests on center palm",
  },
  S: {
    mode: "two-handed",
    cue: "Interlock hooked right and left pinky fingers",
    rightFingers: [0.2, 0.2, 0.2, 0.2, 0.85],
    leftFingers: [0.2, 0.2, 0.2, 0.2, 0.85],
    contactNote: "Pinky-to-pinky clasp",
  },
  T: {
    mode: "two-handed",
    cue: "Tap right index finger perpendicular to lower edge of left palm",
    rightFingers: [0.2, 1, 0.1, 0.1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Right index touches lower edge of left palm",
  },
  U: {
    mode: "two-handed",
    cue: "Point right index to tip of left pinky finger",
    rightFingers: [0.2, 1, 0.1, 0.1, 0.1],
    leftFingers: [0.2, 0.2, 0.2, 0.2, 1],
    contactNote: "Right index meets left pinky tip",
  },
  V: {
    mode: "two-handed",
    cue: "Spread right index & middle in a V across left palm",
    rightFingers: [0.2, 1, 1, 0.1, 0.1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Two spread fingers rest on palm",
  },
  W: {
    mode: "two-handed",
    cue: "Interlock all fingers of both hands pointing up",
    rightFingers: [0.5, 0.9, 0.9, 0.9, 0.9],
    leftFingers: [0.5, 0.9, 0.9, 0.9, 0.9],
    contactNote: "Fingers interleaved symmetrically",
  },
  X: {
    mode: "two-handed",
    cue: "Cross right index over left index at center",
    rightFingers: [0.2, 1, 0.1, 0.1, 0.1],
    leftFingers: [0.2, 1, 0.1, 0.1, 0.1],
    contactNote: "Crossed X with index fingers",
  },
  Y: {
    mode: "two-handed",
    cue: "Place right index into web between left thumb and index",
    rightFingers: [0.2, 1, 0.1, 0.1, 0.1],
    leftFingers: [1, 1, 0.2, 0.2, 0.2],
    contactNote: "Right index meets left thumb-index crotch",
  },
  Z: {
    mode: "two-handed",
    cue: "Touch right flat fingertips at right angle to left open palm",
    rightFingers: [0.6, 1, 1, 1, 1],
    leftFingers: [0.9, 1, 1, 1, 1],
    contactNote: "Perpendicular blade-to-palm angle",
  },
  "0": {
    mode: "one-handed",
    cue: "Curve thumb and all fingers together into a closed 0 oval",
    rightFingers: [0.75, 0.7, 0.7, 0.7, 0.7],
    contactNote: "Fingertips touch thumb tip",
  },
  "1": {
    mode: "one-handed",
    cue: "Extend index finger straight up, other fingers curled",
    rightFingers: [0.2, 1, 0, 0, 0],
    contactNote: "Single upright index finger",
  },
  "2": {
    mode: "one-handed",
    cue: "Extend index and middle fingers in a V",
    rightFingers: [0.2, 1, 1, 0, 0],
    contactNote: "Two fingers raised",
  },
  "3": {
    mode: "one-handed",
    cue: "Extend index, middle, and ring fingers upward",
    rightFingers: [0.2, 1, 1, 1, 0],
    contactNote: "Three fingers raised",
  },
  "4": {
    mode: "one-handed",
    cue: "Extend all four fingers upright, thumb tucked across palm",
    rightFingers: [0.1, 1, 1, 1, 1],
    contactNote: "Four upright fingers",
  },
  "5": {
    mode: "one-handed",
    cue: "Spread thumb and all four fingers wide open",
    rightFingers: [1, 1, 1, 1, 1],
    contactNote: "Open five-finger hand",
  },
  "6": {
    mode: "one-handed",
    cue: "Touch thumb to pinky tip; index, middle, ring extended",
    rightFingers: [0.55, 1, 1, 1, 0.55],
    contactNote: "Thumb-pinky contact",
  },
  "7": {
    mode: "one-handed",
    cue: "Touch thumb to ring fingertip; other three fingers extended",
    rightFingers: [0.55, 1, 1, 0.55, 1],
    contactNote: "Thumb-ring contact",
  },
  "8": {
    mode: "one-handed",
    cue: "Touch thumb to middle fingertip; other fingers extended",
    rightFingers: [0.55, 1, 0.55, 1, 1],
    contactNote: "Thumb-middle contact",
  },
  "9": {
    mode: "one-handed",
    cue: "Touch thumb to index fingertip; middle, ring, pinky extended",
    rightFingers: [0.55, 0.55, 1, 1, 1],
    contactNote: "Thumb-index circle",
  },
};

export const FINGERSPELL_CHARS = Object.keys(CHAR_SPECS);
export const FINGERSPELL_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export const FINGERSPELL_DIGITS = "0123456789".split("");

export function getFingerspellSpec(rawChar: string): FingerspellSpec {
  const ch = rawChar.toUpperCase();
  const found = CHAR_SPECS[ch];
  if (found) {
    return { char: ch, ...found };
  }
  return {
    char: ch || "?",
    mode: "one-handed",
    cue: `Spell character "${ch}" clearly at chest height`,
    rightFingers: [0.8, 0.8, 0.8, 0.8, 0.8],
    contactNote: "Pause briefly between characters",
  };
}
