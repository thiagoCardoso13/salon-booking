export interface BusinessConfig {
  name: string;
  timeZone: string;
  /** Rest or cleaning time after every booking, in minutes. */
  bufferMin: number;
  /** Distance between offered start times, in minutes. */
  stepMin: number;
  /** Slots starting sooner than this from now are hidden. */
  minNoticeMin: number;
  /** How many days ahead (including today) can be booked. */
  horizonDays: number;
}

export const business: BusinessConfig = {
  name: "Studio Elche",
  timeZone: "Europe/Madrid",
  bufferMin: 10,
  stepMin: 30,
  minNoticeMin: 60,
  horizonDays: 21,
};
