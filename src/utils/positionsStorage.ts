import type { CirclePosition, CustomPositions, PowerFlowCardPlusConfig } from "@/power-flow-card-plus-config";

// Positions dragged with `enable_drag` are kept per browser, under a key
// derived from the card so that two cards do not share them.
export const positionsStorageKey = (config?: PowerFlowCardPlusConfig): string => {
  if (!config) return "power-flow-card-plus-positions:default";
  const gridEntity = config.entities?.grid?.entity;
  const solarEntity = config.entities?.solar?.entity;
  const gridSig = typeof gridEntity === "string" ? gridEntity : gridEntity?.consumption || gridEntity?.production || "";
  const solarSig = typeof solarEntity === "string" ? solarEntity : "";
  const sig = config.title || [gridSig, solarSig].filter(Boolean).join("|") || "default";
  return `power-flow-card-plus-positions:${sig}`;
};

export const loadStoredPositions = (config?: PowerFlowCardPlusConfig): CustomPositions | undefined => {
  try {
    const saved = localStorage.getItem(positionsStorageKey(config));
    return saved ? (JSON.parse(saved) as CustomPositions) : undefined;
  } catch (e) {
    console.error("Error loading positions from localStorage:", e);
    return undefined;
  }
};

/** Store one dragged circle, keeping the others stored in this browser. */
export const storePosition = (config: PowerFlowCardPlusConfig, circle: keyof CustomPositions, position: CirclePosition): void => {
  try {
    const stored = loadStoredPositions(config) ?? {};
    localStorage.setItem(positionsStorageKey(config), JSON.stringify({ ...stored, [circle]: position }));
  } catch (e) {
    console.error("Error saving positions to localStorage:", e);
  }
};

export const clearStoredPositions = (config?: PowerFlowCardPlusConfig): void => {
  try {
    localStorage.removeItem(positionsStorageKey(config));
  } catch (e) {
    console.error("Error clearing positions from localStorage:", e);
  }
};
