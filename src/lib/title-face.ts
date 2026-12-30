/** Cinzel has no lowercase, so only short names of places, people and things use it. */
const SHORT_NAME = 24;

export const titleFace = (title: string, typeFace: "display" | "reading" = "display") =>
  typeFace === "display" && title.length <= SHORT_NAME ? "display" : "reading";
