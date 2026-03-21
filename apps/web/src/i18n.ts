export type Language = "en" | "zh-TW" | "zh-CN" | "ko" | "ja";

export interface LanguageOption {
  code: Language;
  nativeLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", nativeLabel: "English" },
  { code: "zh-TW", nativeLabel: "繁體中文" },
  { code: "zh-CN", nativeLabel: "简体中文" },
  { code: "ko", nativeLabel: "한국어" },
  { code: "ja", nativeLabel: "日本語" }
];

export const DEFAULT_LANGUAGE: Language = "en";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && SUPPORTED_LANGUAGES.some((l) => l.code === value);
}

export function detectLanguageFromNavigator(): Language {
  const lang = (navigator.language ?? "en").toLowerCase();
  if (lang.startsWith("zh-tw") || lang.startsWith("zh-hk") || lang.startsWith("zh-sg") || lang.startsWith("zh-mo")) return "zh-TW";
  if (lang.startsWith("zh-cn")) return "zh-CN";
  if (lang.startsWith("zh")) return "zh-TW";
  if (lang.startsWith("ko")) return "ko";
  if (lang.startsWith("ja")) return "ja";
  if (lang.startsWith("en")) return "en";
  return "en";
}

export type StringKey =
  | "mode.chat"
  | "mode.brainstorm"
  | "settings.title"
  | "settings.models.section"
  | "settings.models.hint"
  | "settings.language.section"
  | "settings.close"
  | "badge.paid"
  | "badge.coming_soon"
  | "badge.enable"
  | "badge.disable"
  | "composer.placeholder"
  | "composer.placeholder.thinking"
  | "composer.placeholder.quota_exhausted"
  | "composer.attachment"
  | "composer.send"
  | "model.select"
  | "empty.chat"
  | "empty.brainstorm"
  | "quota.near_limit"
  | "quota.exhausted"
  | "loading"
  | "error.connection"
  | "error.retry"
  | "error.unknown"
  | "error.quota_exceeded"
  | "brainstorm.label"
  | "brainstorm.synthesis"
  | "brainstorm.next_actions"
  | "brainstorm.progress.ongoing"
  | "brainstorm.progress.synthesizing"
  | "brainstorm.agent.thinking"
  | "brainstorm.agent.done";

type Translations = Record<StringKey, string>;

const en: Translations = {
  "mode.chat": "Chat",
  "mode.brainstorm": "Brainstorm",
  "settings.title": "Settings",
  "settings.models.section": "AI Models",
  "settings.models.hint": "Only enabled models appear in the conversation selector",
  "settings.language.section": "Language",
  "settings.close": "Close",
  "badge.paid": "Paid",
  "badge.coming_soon": "Coming Soon",
  "badge.enable": "Enable",
  "badge.disable": "Disable",
  "composer.placeholder": "Type a message…",
  "composer.placeholder.thinking": "Thinking…",
  "composer.placeholder.quota_exhausted": "Free quota exhausted",
  "composer.attachment": "Attachment",
  "composer.send": "Send",
  "model.select": "Select model",
  "empty.chat": "Start a conversation.",
  "empty.brainstorm": "Describe a topic to brainstorm. Four AI analysts will explore it from different angles and produce a synthesized analysis with action steps.",
  "quota.near_limit": "{n} message(s) remaining in free quota.",
  "quota.exhausted": "Monthly free quota exhausted (5 messages). Upgrade to continue.",
  "loading": "Connecting…",
  "error.connection": "Connection failed",
  "error.retry": "Retry",
  "error.unknown": "An error occurred. Please try again.",
  "error.quota_exceeded": "Monthly free quota exhausted (5 messages).",
  "brainstorm.label": "Brainstorm Analysis",
  "brainstorm.synthesis": "Synthesis",
  "brainstorm.next_actions": "Action Steps",
  "brainstorm.progress.ongoing": "Brainstorming in progress",
  "brainstorm.progress.synthesizing": "Synthesizing…",
  "brainstorm.agent.thinking": "Thinking…",
  "brainstorm.agent.done": "Done"
};

const zhTW: Translations = {
  "mode.chat": "對話",
  "mode.brainstorm": "腦力激盪",
  "settings.title": "設定",
  "settings.models.section": "AI 模型",
  "settings.models.hint": "只有啟用的模型會出現在對話選擇器中",
  "settings.language.section": "語言",
  "settings.close": "關閉",
  "badge.paid": "付費",
  "badge.coming_soon": "即將推出",
  "badge.enable": "啟用",
  "badge.disable": "停用",
  "composer.placeholder": "輸入訊息…",
  "composer.placeholder.thinking": "思考中…",
  "composer.placeholder.quota_exhausted": "免費額度已用完",
  "composer.attachment": "附件",
  "composer.send": "送出",
  "model.select": "選擇模型",
  "empty.chat": "開始對話。",
  "empty.brainstorm": "描述你想腦力激盪的主題，四位 AI 分析師將從不同角度為你探索，並產出綜合分析與行動方案。",
  "quota.near_limit": "免費額度剩餘 {n} 則訊息。",
  "quota.exhausted": "本月免費額度已用完（5 則訊息）。升級方案以繼續使用。",
  "loading": "連線中…",
  "error.connection": "連線失敗",
  "error.retry": "重試",
  "error.unknown": "發生錯誤，請重試。",
  "error.quota_exceeded": "本月免費額度已用完（5 則訊息）。",
  "brainstorm.label": "腦力激盪分析",
  "brainstorm.synthesis": "最終分析",
  "brainstorm.next_actions": "行動方案",
  "brainstorm.progress.ongoing": "腦力激盪進行中",
  "brainstorm.progress.synthesizing": "整合分析中…",
  "brainstorm.agent.thinking": "思考中…",
  "brainstorm.agent.done": "完成"
};

const zhCN: Translations = {
  "mode.chat": "对话",
  "mode.brainstorm": "头脑风暴",
  "settings.title": "设置",
  "settings.models.section": "AI 模型",
  "settings.models.hint": "只有启用的模型会显示在对话选择器中",
  "settings.language.section": "语言",
  "settings.close": "关闭",
  "badge.paid": "付费",
  "badge.coming_soon": "即将推出",
  "badge.enable": "启用",
  "badge.disable": "停用",
  "composer.placeholder": "输入消息…",
  "composer.placeholder.thinking": "思考中…",
  "composer.placeholder.quota_exhausted": "免费额度已用完",
  "composer.attachment": "附件",
  "composer.send": "发送",
  "model.select": "选择模型",
  "empty.chat": "开始对话。",
  "empty.brainstorm": "描述你想头脑风暴的主题，四位 AI 分析师将从不同角度为你探索，并产出综合分析与行动方案。",
  "quota.near_limit": "免费额度剩余 {n} 条消息。",
  "quota.exhausted": "本月免费额度已用完（5 条消息）。升级套餐以继续使用。",
  "loading": "连接中…",
  "error.connection": "连接失败",
  "error.retry": "重试",
  "error.unknown": "发生错误，请重试。",
  "error.quota_exceeded": "本月免费额度已用完（5 条消息）。",
  "brainstorm.label": "头脑风暴分析",
  "brainstorm.synthesis": "综合分析",
  "brainstorm.next_actions": "行动方案",
  "brainstorm.progress.ongoing": "头脑风暴进行中",
  "brainstorm.progress.synthesizing": "整合分析中…",
  "brainstorm.agent.thinking": "思考中…",
  "brainstorm.agent.done": "完成"
};

const ko: Translations = {
  "mode.chat": "대화",
  "mode.brainstorm": "브레인스토밍",
  "settings.title": "설정",
  "settings.models.section": "AI 모델",
  "settings.models.hint": "활성화된 모델만 대화 선택기에 표시됩니다",
  "settings.language.section": "언어",
  "settings.close": "닫기",
  "badge.paid": "유료",
  "badge.coming_soon": "곧 출시",
  "badge.enable": "활성화",
  "badge.disable": "비활성화",
  "composer.placeholder": "메시지를 입력하세요…",
  "composer.placeholder.thinking": "생각 중…",
  "composer.placeholder.quota_exhausted": "무료 한도 소진",
  "composer.attachment": "첨부파일",
  "composer.send": "보내기",
  "model.select": "모델 선택",
  "empty.chat": "대화를 시작하세요.",
  "empty.brainstorm": "브레인스토밍할 주제를 입력하세요. 4명의 AI 분석가가 다양한 관점에서 탐색하고 종합 분석과 행동 방안을 제시합니다.",
  "quota.near_limit": "무료 한도 {n}개 남았습니다.",
  "quota.exhausted": "이번 달 무료 한도가 소진되었습니다(5개). 계속 사용하려면 업그레이드하세요.",
  "loading": "연결 중…",
  "error.connection": "연결 실패",
  "error.retry": "다시 시도",
  "error.unknown": "오류가 발생했습니다. 다시 시도해주세요.",
  "error.quota_exceeded": "이번 달 무료 한도가 소진되었습니다(5개).",
  "brainstorm.label": "브레인스토밍 분석",
  "brainstorm.synthesis": "종합 분석",
  "brainstorm.next_actions": "행동 방안",
  "brainstorm.progress.ongoing": "브레인스토밍 진행 중",
  "brainstorm.progress.synthesizing": "종합 분석 중…",
  "brainstorm.agent.thinking": "생각 중…",
  "brainstorm.agent.done": "완료"
};

const ja: Translations = {
  "mode.chat": "チャット",
  "mode.brainstorm": "ブレインストーミング",
  "settings.title": "設定",
  "settings.models.section": "AI モデル",
  "settings.models.hint": "有効化したモデルのみ会話セレクターに表示されます",
  "settings.language.section": "言語",
  "settings.close": "閉じる",
  "badge.paid": "有料",
  "badge.coming_soon": "近日公開",
  "badge.enable": "有効化",
  "badge.disable": "無効化",
  "composer.placeholder": "メッセージを入力…",
  "composer.placeholder.thinking": "考え中…",
  "composer.placeholder.quota_exhausted": "無料枠を使い切りました",
  "composer.attachment": "添付ファイル",
  "composer.send": "送信",
  "model.select": "モデルを選択",
  "empty.chat": "会話を始めましょう。",
  "empty.brainstorm": "ブレインストーミングしたいテーマを入力してください。4人のAIアナリストが様々な角度から探索し、総合分析とアクションプランを提示します。",
  "quota.near_limit": "無料枠残り{n}件です。",
  "quota.exhausted": "今月の無料枠を使い切りました（5件）。続けるにはアップグレードしてください。",
  "loading": "接続中…",
  "error.connection": "接続に失敗しました",
  "error.retry": "再試行",
  "error.unknown": "エラーが発生しました。もう一度お試しください。",
  "error.quota_exceeded": "今月の無料枠を使い切りました（5件）。",
  "brainstorm.label": "ブレインストーミング分析",
  "brainstorm.synthesis": "総合分析",
  "brainstorm.next_actions": "アクションプラン",
  "brainstorm.progress.ongoing": "ブレインストーミング進行中",
  "brainstorm.progress.synthesizing": "総合分析中…",
  "brainstorm.agent.thinking": "考え中…",
  "brainstorm.agent.done": "完了"
};

const ALL: Record<Language, Translations> = { en, "zh-TW": zhTW, "zh-CN": zhCN, ko, ja };

export function t(
  lang: Language,
  key: StringKey,
  vars?: Record<string, string | number>
): string {
  let str = ALL[lang]?.[key] ?? ALL["en"][key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(`{${k}}`, String(v));
    }
  }
  return str;
}
