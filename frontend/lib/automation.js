export const DEAL_STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];

export const TRIGGERS = [
  { value: "lead_created", label: "A new lead is created", entity: "lead" },
  { value: "lead_score", label: "A lead's score is above a number", entity: "lead" },
  { value: "deal_stage_changed", label: "A deal moves to a stage", entity: "deal" },
  { value: "deal_inactive", label: "A deal has no activity for some days", entity: "deal" },
  { value: "task_overdue", label: "A task becomes overdue", entity: "task" },
];

export const ACTIONS = [
  { value: "assign_role", label: "Assign to a person with role", entities: ["lead", "deal"] },
  { value: "create_task", label: "Create a follow-up task", entities: ["lead", "deal", "task"] },
  { value: "notify_owner", label: "Notify the owner", entities: ["lead", "deal", "task"] },
  { value: "notify_role", label: "Notify everyone with role", entities: ["lead", "deal", "task"] },
  { value: "set_lead_stage", label: "Move the lead to a stage", entities: ["lead"] },
];

export function entityOf(trigger) {
  return TRIGGERS.find((t) => t.value === trigger)?.entity || "lead";
}

export function defaultConfig(trigger) {
  if (trigger === "lead_score") return { min_score: "80" };
  if (trigger === "deal_inactive") return { days: "7" };
  return {};
}

export function describeTrigger(rule) {
  const c = rule.config || {};
  switch (rule.trigger) {
    case "lead_created":
      return c.source ? `A lead from ${c.source} is created` : "A new lead is created";
    case "lead_score":
      return `A lead's score is above ${c.min_score}`;
    case "deal_stage_changed":
      return `A deal moves${c.stage ? ` to ${c.stage}` : ""}${c.min_value ? ` (value from $${c.min_value})` : ""}`;
    case "deal_inactive":
      return `A deal has no activity for ${c.days} days`;
    case "task_overdue":
      return `A${c.priority ? ` ${c.priority}-priority` : ""} task becomes overdue`;
    default:
      return rule.trigger;
  }
}

export function describeAction(a) {
  switch (a.type) {
    case "assign_role":
      return `Assign to ${a.role}`;
    case "create_task":
      return `Create task, due in ${a.due_days ?? 1} day(s)`;
    case "notify_owner":
      return "Notify the owner";
    case "notify_role":
      return `Notify ${a.role}`;
    case "set_lead_stage":
      return `Move lead to ${a.stage}`;
    default:
      return a.type;
  }
}

// {name} in a title or message is replaced by the lead / deal / task name.
export const PRESETS = [
  {
    label: "Lead score above 80",
    rule: {
      name: "High score lead",
      trigger: "lead_score",
      config: { min_score: "80" },
      actions: [
        { type: "assign_role", role: "Sales Executive" },
        { type: "create_task", title: "Follow up with {name}", due_days: "1", priority: "high" },
        { type: "notify_role", role: "Sales Manager", message: "High-score lead: {name}" },
      ],
      is_active: true,
    },
  },
  {
    label: "Deal inactive for 7 days",
    rule: {
      name: "Inactive deal reminder",
      trigger: "deal_inactive",
      config: { days: "7" },
      actions: [
        { type: "notify_owner", message: "No activity on {name} for 7 days" },
        { type: "create_task", title: "Follow up on {name}", due_days: "1", priority: "medium" },
      ],
      is_active: true,
    },
  },
];