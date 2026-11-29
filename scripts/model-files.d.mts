export function isFileLikeName(name: unknown): boolean;
export function parseGlb(buffer: Buffer): {
  json: Record<string, unknown>;
  chunks: { type: number; start: number; end: number }[];
};
export function findGlbMetadata(json: Record<string, unknown>): { field: string; what: string }[];
export function cleanGlb(buffer: Buffer): { buffer: Buffer; removed: string[]; kept: string[] };
export function findWebpMetadata(buffer: Buffer): string[];
