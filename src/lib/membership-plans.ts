export type Plan = {
  id: string;
  name: string;
  price: number;
  days: number;
  /** Optional short duration in hours (e.g. 6); overrides days when set. */
  hours?: number;
  note: string;
  /** Simultaneous device allowance for the plan. */
  devices: number;
};
export type PlansSetting = { vip: Plan[]; svip: Plan[] };

export const DEFAULT_PLANS: PlansSetting = {
  vip: [
    { id: "daily", name: "Daily pass", price: 1000, days: 1, note: "HD 720p · 1 device", devices: 1 },
    { id: "weekly", name: "Weekly", price: 5000, days: 7, note: "Full HD · 2 devices", devices: 2 },
    { id: "monthly", name: "Monthly", price: 15000, days: 30, note: "Full HD · 4 devices", devices: 4 },
  ],
  svip: [
    { id: "s-monthly", name: "Monthly Premium", price: 25000, days: 30, note: "4K · 4 devices", devices: 4 },
    { id: "s-quarterly", name: "Quarterly Premium", price: 60000, days: 90, note: "4K · downloads", devices: 4 },
    { id: "s-yearly", name: "Yearly Premium", price: 180000, days: 365, note: "4K · TV app · no ads", devices: 5 },
  ],
};

