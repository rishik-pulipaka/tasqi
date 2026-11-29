import type { Task } from "./Task";

// ----------------------------------------------------------------------------
// 2. OBSERVER PATTERN INTERFACE
// ----------------------------------------------------------------------------
export interface TaskObserver {
  /** The task was completed for the first time and earns its reward. */
  onTaskCompleted(task: Task): void;
  /** The task's deadline passed without it being completed. Fired once. */
  onTaskExpired(task: Task): void;
  /** The task's deadline was extended, at a cost of `healthCost` pet health. */
  onTaskExtended?(task: Task, healthCost: number): void;
}
