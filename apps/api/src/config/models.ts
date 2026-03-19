import type { ModelDefinition } from "../types.js";

export const defaultModels: ModelDefinition[] = [
  {
    id: "nano-basic",
    label: "Nano Basic",
    supports_stream: true,
    tier: "default",
    availability: "active"
  },
  {
    id: "nano-plus",
    label: "Nano Plus",
    supports_stream: true,
    tier: "premium",
    availability: "active"
  }
];
