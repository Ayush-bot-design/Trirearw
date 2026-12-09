export const APPLE_SPRING_UI = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

export const APPLE_SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.75,
};

export const APPLE_SPRING_PANEL = {
  type: "spring" as const,
  stiffness: 340,
  damping: 30,
  mass: 0.9,
};

export const APPLE_SPRING_DRAWER = {
  type: "spring" as const,
  stiffness: 360,
  damping: 34,
  mass: 0.9,
};

export const APPLE_TAP_PRESS = {
  scale: 0.97,
};

export const EASE_OUT_BEZIER: [number, number, number, number] = [0.22, 1, 0.36, 1];
