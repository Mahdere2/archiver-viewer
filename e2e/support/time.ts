export const NOW = new Date("2024-03-10T15:00:00.000Z");
export const WINDOW_START = new Date("2024-03-10T14:00:00.000Z");
export const WINDOW_END = new Date("2024-03-10T14:10:00.000Z");

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const utc = (clock: string): string => `2024-03-10T${clock}.000Z`;

export const plus = (date: Date, milliseconds: number): Date => new Date(date.getTime() + milliseconds);

export const displayed = (date: Date): string => date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
