export const MODULES = [
  { key: "customers", label: "Customers" },
  { key: "leads", label: "Leads" },
  { key: "deals", label: "Deals" },
  { key: "tasks", label: "Tasks & calendar" },
  { key: "communications", label: "Communications" },
  { key: "ai", label: "AI assistant" },
  { key: "reports", label: "Reports & analytics" },
  { key: "settings", label: "Settings" },
  { key: "users", label: "Team & users" },
];

export const ACTIONS = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Delete" },
  { key: "export", label: "Export" },
  { key: "assign", label: "Assign" },
  { key: "approve", label: "Approve" },
  { key: "manage", label: "Manage" },
];

// Used only to hide screens. The server always checks permissions again.
export function can(user, module, action) {
  const list = user?.role?.permissions?.[module] || [];
  return list.map((a) => String(a).toLowerCase()).includes(action);
}