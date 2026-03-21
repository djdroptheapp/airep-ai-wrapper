import type { BrainstormSections } from "../api/types.ts";

interface Props {
  sections: BrainstormSections;
  costUsd: number;
  modelId: string;
}

interface SectionBlockProps {
  label: string;
  children: React.ReactNode;
}

function SectionBlock({ label, children }: SectionBlockProps) {
  return (
    <div className="border-t border-zinc-800 pt-6 space-y-3">
      <p className="text-xs tracking-widest uppercase text-zinc-500 font-medium">{label}</p>
      {children}
    </div>
  );
}

export default function ResultView({ sections, costUsd, modelId }: Props) {
  return (
    <div className="space-y-6 mt-10">
      <SectionBlock label="問題重框">
        <p className="text-zinc-300 text-sm leading-relaxed">{sections.problem_reframe}</p>
      </SectionBlock>

      <SectionBlock label="想法清單">
        <ol className="space-y-2">
          {sections.idea_list.map((idea, i) => (
            <li key={i} className="flex gap-3 text-sm text-zinc-300 leading-relaxed">
              <span className="text-zinc-600 tabular-nums shrink-0 mt-0.5">{i + 1}.</span>
              <span>{idea}</span>
            </li>
          ))}
        </ol>
      </SectionBlock>

      <SectionBlock label="優先三項">
        <div className="space-y-3">
          {sections.top_3.map((item, i) => (
            <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3">
              <div className="flex gap-3">
                <span className="text-zinc-600 text-sm tabular-nums shrink-0 mt-0.5">{i + 1}</span>
                <p className="text-sm text-zinc-200 leading-relaxed">{item}</p>
              </div>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock label="下一步行動">
        <ol className="space-y-2">
          {sections.next_steps.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm text-zinc-300 leading-relaxed">
              <span className="text-zinc-600 tabular-nums shrink-0 mt-0.5">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </SectionBlock>

      <div className="border-t border-zinc-800 pt-4 flex items-center justify-between">
        <p className="text-xs text-zinc-600">
          模型：{modelId}
        </p>
        <p className="text-xs text-zinc-600 tabular-nums">
          ${costUsd.toFixed(6)} USD
        </p>
      </div>
    </div>
  );
}
