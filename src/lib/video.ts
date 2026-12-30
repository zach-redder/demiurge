const SITES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)([\w-]{6,20})/, (m) => `https://www.youtube-nocookie.com/embed/${m[1]}`],
  [/^https:\/\/youtu\.be\/([\w-]{6,20})/, (m) => `https://www.youtube-nocookie.com/embed/${m[1]}`],
  [/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]{5,20})/, (m) => `https://www.instagram.com/${m[1]}/${m[2]}/embed`],
  [/^https:\/\/(?:www\.)?tiktok\.com\/@[\w.-]+\/video\/(\d{8,25})/, (m) => `https://www.tiktok.com/embed/v2/${m[1]}`],
];
/** The player address for a video link, or null when it isn't a site we embed. */
export function videoEmbed(url: string) {
  for (const [test, build] of SITES) { const m = test.exec(url.trim()); if (m) return build(m); }
  return null;
}
