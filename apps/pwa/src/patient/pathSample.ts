/** Sample treatment path for the patient app prototype. No backend yet (CORE-771). */
export const PATH_IS_SAMPLE = true;

export interface PathStep {
  key: string;
  done: boolean;
}

export interface PathStage {
  key: string;
  /** SVG path for the stage icon (24x24 viewBox). */
  icon: string;
  steps: PathStep[];
}

/** Index of the stage the patient is in now. */
export const CURRENT_STAGE = 3;

const step = (key: string, done: boolean): PathStep => ({ key, done });

export const PATH_STAGES: PathStage[] = [
  {
    key: "study",
    icon: "M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z",
    steps: [step("questionnaires", true), step("pickup", true), step("sleepWithDevice", true), step("result", true)],
  },
  {
    key: "scan",
    icon: "M4 9c3-3 13-3 16 0-1 6-3 9-5 9-1 0-1-4-3-4s-2 4-3 4c-2 0-4-3-5-9z",
    steps: [step("consent", true), step("scanBook", true), step("bite", true)],
  },
  {
    key: "delivery",
    icon: "M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2",
    steps: [step("collect", true), step("learn", true), step("firstNight", true)],
  },
  {
    key: "adjust",
    icon: "M4 8h9M17 8h3M4 16h3M11 16h9M15 5v6M9 13v6",
    steps: [step("everyNight", true), step("jawReport", true), step("record3", false), step("checkup", false)],
  },
  {
    key: "discharge",
    icon: "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 14l-2 7 5-3 5 3-2-7",
    steps: [step("newStudy", false), step("review", false), step("discharge", false)],
  },
];

/** Order status block shown from the delivery stage on (demo). */
export const SAMPLE_ORDER = { nameKey: "device", statusKey: "preparing" };
