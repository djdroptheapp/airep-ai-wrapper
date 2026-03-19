export type MobileCapState = "normal" | "soft_warning" | "downgraded" | "hard_stop";

export interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ConversationRecord {
  id: string;
  modelId: string;
  messages: ConversationMessage[];
  updatedAt: string;
}

export interface MobileModel {
  id: string;
  label: string;
  tier: "default" | "premium";
}
