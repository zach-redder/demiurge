/** What a thread or a reveal does in a piece. */
export const threadBeats = { setup: "Setup", development: "Development", payoff: "Payoff" } as const;
export const revealBeats = { hint: "Hint", reveal: "Reveal" } as const;
export const beatKinds = { ...threadBeats, ...revealBeats } as const;
export type BeatKind = keyof typeof beatKinds;
export const beatRelation: Record<BeatKind, string> = { setup: "unfolds_in", development: "unfolds_in", payoff: "unfolds_in", hint: "hinted_in", reveal: "revealed_in" };

export const taskStatuses = { todo: "To do", doing: "Doing", done: "Done" } as const;
export type TaskStatus = keyof typeof taskStatuses;
export const commissionStatuses = ["Briefed", "In progress", "Delivered", "Paid"] as const;
export type CommissionStatus = (typeof commissionStatuses)[number];

/** How a title is drawn on the slate. Chosen for a series or a single piece. */
export const titleStyles = ["Engraved", "Broadcast", "Neon", "Storybook", "Wide", "Plain"] as const;
export type TitleStyle = (typeof titleStyles)[number];
