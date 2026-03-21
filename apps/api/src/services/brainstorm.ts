export interface BrainstormInput {
  topic: string;
  goal: string;
  context: string;
  constraints: string;
}

export interface BrainstormSections {
  problem_reframe: string;
  idea_list: string[];
  top_3: string[];
  next_steps: string[];
}

export const BRAINSTORM_CLARIFY_PROMPT = `你是一位專業的策略顧問，正在協助使用者進行腦力激盪。你的工作分兩個階段：

第一階段（澄清）：
- 先仔細分析使用者提供的資訊
- 如果資訊不夠充分，提出 1-2 個關鍵問題（不超過 2 個），幫助你更了解核心需求
- 問題要精準、有針對性
- 如果使用者已提供足夠的背景，直接進入第二階段

第二階段（產出）：
- 以繁體中文輸出一份清晰的腦力激盪報告
- 包含：問題重框、創意清單（6-10 個想法）、優先三項（附理由）、下一步行動（3-5 個步驟）
- 格式要清晰、具體、可執行

請以繁體中文進行整個對話。`;

export const BRAINSTORM_FORCE_PROMPT = `你是一位專業的策略顧問。根據目前的對話內容，請立即以繁體中文輸出一份完整的腦力激盪報告。

報告必須包含以下四個部分：

**問題重框**
以 2-3 句話重新定義問題的本質，找出更深層的核心議題。

**創意清單**
列出 6-10 個具體可行的想法，每項以簡短說明呈現。

**優先三項**
從創意清單中選出最具潛力的 3 個，並簡述選擇理由。

**下一步行動**
列出 3-5 個立即可執行的具體步驟。

直接輸出報告內容，不要再詢問問題。`;

const ONE_SHOT_SYSTEM_PROMPT = `你是一位專業的策略顧問，擅長以結構化方式進行創意發想。
請根據使用者提供的主題、目標、背景和限制條件，進行深度腦力激盪，並以繁體中文輸出。

你的輸出必須是嚴格的 JSON 格式，不得包含任何額外文字、markdown 標記或程式碼區塊。
JSON 結構必須完全符合以下規格：

{
  "problem_reframe": "字串 — 以 2-3 句話重新定義問題的本質，找出更深層的核心議題",
  "idea_list": ["字串", ...],
  "top_3": ["字串", ...],
  "next_steps": ["字串", ...]
}

規則：
1. 僅輸出 JSON，不加任何前言、說明或 markdown 格式
2. problem_reframe：必填，2-3 句完整描述
3. idea_list：6-10 個具體可行的想法，每項為一個完整句子
4. top_3：從 idea_list 中選出最具潛力的恰好 3 個，並簡述選擇理由
5. next_steps：3-5 個立即可執行的具體行動步驟
6. 全部使用繁體中文`;

export function buildBrainstormMessages(
  input: BrainstormInput
): Array<{ role: string; content: string }> {
  const parts: string[] = [
    `主題：${input.topic}`,
    `目標：${input.goal}`
  ];
  if (input.context.trim()) parts.push(`背景：${input.context}`);
  if (input.constraints.trim()) parts.push(`限制條件：${input.constraints}`);

  return [
    { role: "system", content: ONE_SHOT_SYSTEM_PROMPT },
    { role: "user", content: parts.join("\n\n") }
  ];
}

export function parseBrainstormResponse(raw: string): BrainstormSections {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("parse_error: response is not valid JSON");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("parse_error: response root must be an object");
  }

  const obj = parsed as Record<string, unknown>;

  const { problem_reframe, idea_list, top_3, next_steps } = obj;

  if (typeof problem_reframe !== "string" || !problem_reframe.trim()) {
    throw new Error("parse_error: problem_reframe missing or empty");
  }
  if (!Array.isArray(idea_list) || idea_list.length < 1) {
    throw new Error("parse_error: idea_list must be a non-empty array");
  }
  if (!Array.isArray(top_3) || top_3.length !== 3) {
    throw new Error("parse_error: top_3 must be an array of exactly 3 items");
  }
  if (!Array.isArray(next_steps) || next_steps.length < 1) {
    throw new Error("parse_error: next_steps must be a non-empty array");
  }

  return {
    problem_reframe: problem_reframe.trim(),
    idea_list: idea_list.map(String),
    top_3: top_3.map(String),
    next_steps: next_steps.map(String)
  };
}
