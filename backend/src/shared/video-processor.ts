import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

let ffmpegChecked: boolean | null = null;

async function hasFfmpeg(): Promise<boolean> {
  if (ffmpegChecked !== null) return ffmpegChecked;
  try {
    await execFileAsync("ffmpeg", ["-version"]);
    ffmpegChecked = true;
  } catch {
    ffmpegChecked = false;
  }
  return ffmpegChecked;
}

export async function saveUploadedVideo(
  buffer: Buffer,
  subdir: "posts" | "reels" | "stories" | "messages",
  ext = "mp4",
): Promise<{ url: string; thumbnailUrl: string; status: "READY" }> {
  const dir = path.resolve(process.cwd(), "uploads", subdir);
  await fs.mkdir(dir, { recursive: true });
  const id = crypto.randomUUID();
  const rawName = `${id}.${ext}`;
  const rawPath = path.join(dir, rawName);
  await fs.writeFile(rawPath, buffer);

  const thumbName = `${id}-thumb.jpg`;
  const thumbPath = path.join(dir, thumbName);
  const svgThumbName = `${id}-thumb.svg`;
  const svgThumbPath = path.join(dir, svgThumbName);

  if (await hasFfmpeg()) {
    try {
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        rawPath,
        "-ss",
        "00:00:00.500",
        "-vframes",
        "1",
        "-vf",
        "scale=480:-1",
        thumbPath,
      ]);
      return {
        url: `/uploads/${subdir}/${rawName}`,
        thumbnailUrl: `/uploads/${subdir}/${thumbName}`,
        status: "READY",
      };
    } catch {
      // fall through to SVG poster fallback
    }
  }

  const svgPoster = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="#103224"/><circle cx="240" cy="135" r="36" fill="#0B7A4B"/><polygon points="230,118 262,135 230,152" fill="#FFFFFF"/></svg>`;
  await fs.writeFile(svgThumbPath, svgPoster, "utf8");

  return {
    url: `/uploads/${subdir}/${rawName}`,
    thumbnailUrl: `/uploads/${subdir}/${svgThumbName}`,
    status: "READY",
  };
}
