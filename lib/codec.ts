/**
 * Binary helpers matching api/_lib/codec.py: frames travel as base64(zlib(uint8)).
 * Uses the native CompressionStream API ("deflate" = zlib format, RFC 1950).
 */

async function pipeThrough(data: Uint8Array, stream: CompressionStream): Promise<Uint8Array> {
  const source = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(source).arrayBuffer());
}

export function supportsCompressionStreams(): boolean {
  return typeof CompressionStream !== "undefined";
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function deflateToBase64(bytes: Uint8Array): Promise<string> {
  return bytesToBase64(await pipeThrough(bytes, new CompressionStream("deflate")));
}
