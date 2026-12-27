import type { SubtaskTreeNode } from "./subtask-logic";
import type { PaymentPendingSummary } from "./payment-types";
import type { Progress } from "./task-logic";

export type TaskHistory = {
  daily?: {
    startDate: string;
    endDate: string;
    points: Array<{ dateKey: string; completed: boolean; scheduled: boolean; count: number }>;
    /** Days in a row it already had when the points begin. Only looked up when none of them breaks it. */
    earlierStreak?: number;
  };
  weekly?: { weekStart: string; weekEnd: string; completed: number; target: number };
};

export type QuickTask = {
  id: string;
  title: string;
  reminderTime: string | null;
  dateKey: string;
  startDate: string;
  completed: boolean;
  carried: boolean;
  todayKey: string;
  /** Waiting without a day; dateKey is then the day it would be ticked. */
  undated?: boolean;
  /** One of the three picked for today. */
  focused?: boolean;
};

export type DashboardTask = {
  id: string;
  type: "ROUTINE";
  title: string;
  description: string | null;
  frequency: "DAILY" | "WEEKLY";
  targetCount: number;
  scheduledWeekdays: number[];
  reminderTime: string | null;
  timezone: string;
  startDate: string;
  todayKey: string;
  completedToday: boolean;
  selectedDateKey: string;
  completedOnSelectedDate: boolean;
  completedCountOnSelectedDate: number;
  canCompleteSelectedDate: boolean;
  scheduledOnSelectedDate: boolean;
  selectedWeekStart: string;
  completedInSelectedWeek: number;
  canEditSelectedWeek: boolean;
  progress: { daily: Progress; weekly: Progress };
  history?: TaskHistory;
  focused?: boolean;
};

export type DashboardProject = {
  id: string;
  title: string;
  description: string | null;
  type: "PROJECT";
  frequency: null;
  startDate: string;
  completed: boolean;
  subtasks: SubtaskTreeNode[];
  progress: Progress;
};

export type DashboardEvent = {
  id: string;
  title: string;
  description: string | null;
  type: "EVENT";
  mode: "MANUAL" | "AUTOMATIC";
  duration: number;
  failurePolicy: "STOP" | "CONTINUE";
  timezone: string;
  startDate: string;
  todayKey: string;
  days: Array<{
    dateKey: string;
    status: "PENDING" | "UPCOMING" | "COMPLETED" | "FAILED" | "BLOCKED";
    outcome: "COMPLETED" | "FAILED" | null;
  }>;
  focused?: boolean;
};

export type DashboardData = {
  user: { name: string; email: string };
  /** The same, for days with any routine done. */
  earlierDayStreak: number;
  clock: { timezone: string; dateKey: string } | null;
  progress: { daily: Progress; weekly: Progress };
  tasks: DashboardTask[];
  projects: DashboardProject[];
  events: DashboardEvent[];
  quickTasks: QuickTask[];
  undatedTasks: QuickTask[];
  /** Planned for yesterday and not done. Empty when pending tasks already carry over by themselves. */
  leftovers: QuickTask[];
  quickTaskCarryOver: boolean;
  payments: PaymentPendingSummary;
};
