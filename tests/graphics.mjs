// Draws the map with the real graphics card. The software renderer is too slow to test against.
export const graphics = { channel: "chromium", args: process.platform === "win32" ? ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] : ["--enable-gpu", "--ignore-gpu-blocklist"] };
