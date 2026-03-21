import { useState } from "react";
import type { BrainstormInput } from "../api/types.ts";

interface Props {
  onSubmit: (input: BrainstormInput) => void;
  disabled: boolean;
}

const fields: Array<{
  key: keyof BrainstormInput;
  label: string;
  required: boolean;
  placeholder: string;
}> = [
  {
    key: "topic",
    label: "主題",
    required: true,
    placeholder: "你想腦力激盪的核心主題"
  },
  {
    key: "goal",
    label: "目標",
    required: true,
    placeholder: "你希望達到什麼結果"
  },
  {
    key: "context",
    label: "背景",
    required: false,
    placeholder: "相關的背景資訊（選填）"
  },
  {
    key: "constraints",
    label: "限制條件",
    required: false,
    placeholder: "任何已知的限制或條件（選填）"
  }
];

export default function InputForm({ onSubmit, disabled }: Props) {
  const [values, setValues] = useState<BrainstormInput>({
    topic: "",
    goal: "",
    context: "",
    constraints: ""
  });

  function handleChange(key: keyof BrainstormInput, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.topic.trim() || !values.goal.trim()) return;
    onSubmit(values);
  }

  const canSubmit = values.topic.trim().length > 0 && values.goal.trim().length > 0 && !disabled;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {fields.map(({ key, label, required, placeholder }) => (
        <div key={key} className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs tracking-widest uppercase text-zinc-500 font-medium">
            {label}
            {required && <span className="text-zinc-600">*</span>}
          </label>
          <textarea
            value={values[key]}
            onChange={(e) => handleChange(key, e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            rows={key === "topic" || key === "goal" ? 2 : 3}
            className="
              w-full resize-none bg-zinc-900 border border-zinc-800 rounded-lg
              px-4 py-3 text-sm text-zinc-200 placeholder-zinc-600
              focus:outline-none focus:border-zinc-600 focus:ring-0
              disabled:opacity-40 disabled:cursor-not-allowed
              transition-colors leading-relaxed
            "
          />
        </div>
      ))}

      <button
        type="submit"
        disabled={!canSubmit}
        className="
          w-full py-3 px-6 rounded-lg text-sm font-medium tracking-wide
          bg-white text-zinc-900 hover:bg-zinc-100
          disabled:opacity-30 disabled:cursor-not-allowed
          transition-all duration-150
        "
      >
        {disabled ? "生成中…" : "開始腦力激盪"}
      </button>
    </form>
  );
}
