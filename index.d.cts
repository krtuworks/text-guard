export const REPLACEMENT: string;
export const DEFAULT_MAX_DEPTH: number;
export class JsonTooDeepError extends Error {
  code: 'json_too_deep';
}
export function needsCleaning(text: string): boolean;
export function cleanText(text: string): string;
export function cleanJson<T>(value: T, maxDepth?: number): T;
export function urlHasNul(url: string): boolean;
export function queryNeedsCleaning(query: unknown): boolean;
