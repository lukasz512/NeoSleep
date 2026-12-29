/** Part of the day the patient app paints its sky for (prototype v8: morning / day / night). */
export type DayPart = "morning" | "day" | "night";

/** 05:00-10:59 morning, 11:00-18:59 day, everything else night. */
export function dayPartAt(date: Date): DayPart {
  const h = date.getHours();
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 19) return "day";
  return "night";
}
