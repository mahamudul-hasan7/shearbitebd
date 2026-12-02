export const MILESTONES = [
  { target: 1, label: "First rescue" },
  { target: 5, label: "Community helper" },
  { target: 10, label: "Rescue champion" },
  { target: 25, label: "Community champion" },
] as const;

export interface LeaderboardEntry {
  rank: number;
  rescues: number;
  isYou: boolean;
}

export interface Achievements {
  completedRescues: number;
  demo: boolean;
  leaderboard?: {
    monthStart: string;
    entries: LeaderboardEntry[];
    yourEntry?: LeaderboardEntry;
  };
}
