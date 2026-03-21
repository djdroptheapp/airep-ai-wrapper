import type { ModelDefinition } from "../types.js";

export const defaultModels: ModelDefinition[] = [
  {
    id: "kimi-k2.5:cloud",
    label: "Kimi K2.5",
    description: "輕快、多語言、日常對話首選",
    group: "日常對話",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "free"
  },
  {
    id: "gpt-4o-mini",
    label: "GPT-4o Mini",
    description: "OpenAI 輕量模型，快速且精準",
    group: "日常對話",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "deepseek-r1:cloud",
    label: "DeepSeek R1",
    description: "深度推理，適合複雜邏輯分析",
    group: "深度思考",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "gpt-4o",
    label: "GPT-4o",
    description: "OpenAI 旗艦模型，綜合性能卓越",
    group: "深度思考",
    supports_stream: true,
    tier: "premium",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "claude-sonnet-4-5",
    label: "Claude Sonnet",
    description: "Anthropic 頂尖程式輔助，邏輯清晰",
    group: "程式 / 技術",
    supports_stream: true,
    tier: "premium",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "nano-basic",
    label: "Nano Basic",
    description: "快速回應，適合簡單問答",
    group: "程式 / 技術",
    supports_stream: true,
    tier: "default",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "nano-plus",
    label: "Nano Plus",
    description: "Nexphere 精選高性能綜合模型",
    group: "程式 / 技術",
    supports_stream: true,
    tier: "premium",
    availability: "active",
    min_plan: "paid"
  },
  {
    id: "gpt-4o-vision",
    label: "GPT-4o Vision",
    description: "即將推出：影像理解與多模態分析",
    group: "影像 / 多模態",
    supports_stream: false,
    tier: "premium",
    availability: "disabled",
    min_plan: "paid"
  }
];
