export type GoalType = "personal" | "competition";

export type MeasurementType =
  | "milestones"
  | "learning"
  | "reading"
  | "fitness"
  | "project"
  | "studying";

export type MilestoneStatus = "not_started" | "in_progress" | "completed";

export type Goal = {
  user_id?: string;
  id: string;
  title: string;
  detail: string;
  is_completed: boolean;
  completed_at?: string|null;
  category: string | null;
  target_date: string | null;
  goal_type: GoalType;
  why_it_matters?: string | null;
  measurement_type?: MeasurementType | null;
  weekly_commitment?: number | null;
  next_action?: string | null;
};

export type GoalMilestone = {
  id: string;
  goal_id: string;
  user_id: string;
  title: string;
  status: MilestoneStatus;
  position: number;
  completed_at: string | null;
  created_at: string;
};

export type GoalNote = {
  id: string;
  goal_id: string;
  user_id: string;
  content: string;
  milestone_id: string | null;
  created_at: string;
};

export type Checkin = {
  id: string;
  goal_id: string;
  checkin_date: string;
};

export type Proof = {
  id: string;
  goal_id: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

export const MEASUREMENT_OPTIONS: {
  value: MeasurementType;
  label: string;
  unit: string;
  placeholder: string;
}[] = [
  {
    value: "milestones",
    label: "Milestones",
    unit: "milestones completed",
    placeholder: "e.g., Milestone 1",
  },
  {
    value: "learning",
    label: "Learning",
    unit: "topics mastered",
    placeholder: "e.g., Song 1: Wonderwall",
  },
  {
    value: "reading",
    label: "Reading",
    unit: "books/chapters completed",
    placeholder: "e.g., Chapter 1–3",
  },
  {
    value: "fitness",
    label: "Fitness",
    unit: "sessions completed",
    placeholder: "e.g., Run 1 mile without stopping",
  },
  {
    value: "project",
    label: "Project",
    unit: "project milestones completed",
    placeholder: "e.g., Design landing page",
  },
  {
    value: "studying",
    label: "Studying",
    unit: "topics revised",
    placeholder: "e.g., Cell structure review",
  },
];

export function getMeasurementUnit(type?: MeasurementType | null) {
  return (
    MEASUREMENT_OPTIONS.find((opt) => opt.value === type)?.unit ||
    "milestones completed"
  );
}
