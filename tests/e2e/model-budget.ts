// The size budget of the lazily loaded 3D viewer chunk (PRD-0002, ticket #97), in bytes. The chunk is the JavaScript file
// in out/_next/static/chunks/ that holds three.js. Measured when the viewer was added (ticket #96): 676,166 bytes, 166,815
// gzipped. The limits are those sizes plus about 20 percent. Raise them only on purpose (a three.js upgrade is its own ticket),
// and write the new size in docs/context/blog.md.
export const VIEWER_CHUNK_MAX_BYTES = 810_000;
export const VIEWER_CHUNK_MAX_GZIP_BYTES = 200_000;
