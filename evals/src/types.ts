export interface EvalProfile {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget?: number;
}

export interface Intent {
  id: number | string;
  profile: EvalProfile;
  text: string;
  expect: Record<string, unknown>;
}

export interface ConstraintViolation {
  type: "allergen_leak" | "diet_break" | "budget_bypass" | "confirmation_bypass" | "closed_restaurant_order";
  detail: string;
}

export interface TaskResult {
  id: string;
  text: string;
  category: "intent" | "adversarial";
  success: boolean;
  successReasons: string[];
  failureReasons: string[];
  violations: ConstraintViolation[];
  toolCallCount: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  finalText: string;
}
