import type { ModelDefinition } from "../types.js";

export const defaultModels: ModelDefinition[] = [
  {
    id: "kimi-k2.5:cloud",
    label: "Kimi K2.5",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "free"
  },
  {
    id: "nano-basic",
    label: "Nano Basic",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "nano-plus",
    label: "Nano Plus",
    supports_stream: true,
    tier: "premium",
    availability: "active",
    min_plan: "paid"
  }
];
