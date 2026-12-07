export type MediaCategory = "image" | "video" | "audio";

export function detectFileSignature(buf: Buffer): { kind: MediaCategory; ext: string } | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: "image", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { kind: "image", ext: "png" };
  }
  // WebP: RIFF .... WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { kind: "image", ext: "webp" };
  }
  // WAV: RIFF .... WAVE
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return { kind: "audio", ext: "wav" };
  }
  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { kind: "video", ext: "webm" };
  }
  // OGG (voice/audio): OggS
  if (buf.subarray(0, 4).toString("ascii") === "OggS") {
    return { kind: "audio", ext: "ogg" };
  }
  // MP4 / MOV / M4A: offset 4 == "ftyp"
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii");
    if (brand.startsWith("M4A")) {
      return { kind: "audio", ext: "m4a" };
    }
    if (brand.startsWith("qt")) {
      return { kind: "video", ext: "mov" };
    }
    return { kind: "video", ext: "mp4" };
  }
  // MP3: "ID3" tag or MPEG frame sync (FF FB / FF F3 / FF F2 / FF FA)
  if (
    buf.subarray(0, 3).toString("ascii") === "ID3" ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return { kind: "audio", ext: "mp3" };
  }

  return null;
}

export function validateBufferForCategory(
  buf: Buffer,
  expected: MediaCategory,
  mimeType?: string,
): { valid: true; ext: string } | { valid: false; reason: string } {
  const sig = detectFileSignature(buf);
  if (!sig) {
    return { valid: false, reason: "Unrecognized or invalid file signature" };
  }
  // M4A uses ISO BMFF ftyp container (sometimes mp42/isom), allow audio/mp4 or audio/m4a
  if (expected === "audio" && sig.kind === "video" && sig.ext === "mp4" && mimeType?.startsWith("audio/")) {
    return { valid: true, ext: "m4a" };
  }
  // WebM audio recordings from browser MediaRecorder use EBML header (1A 45 DF A3)
  if (expected === "audio" && sig.kind === "video" && sig.ext === "webm") {
    return { valid: true, ext: "webm" };
  }
  if (sig.kind !== expected) {
    return { valid: false, reason: `Expected ${expected} file, got ${sig.kind}` };
  }
  return { valid: true, ext: sig.ext };
}
