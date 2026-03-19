import { Picker } from "@react-native-picker/picker";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { createSession, fetchModels, fetchUsage, sendChat } from "./src/api/client";
import {
  appendConversationTurn,
  extractAssistantReply,
  formatUsageBadge,
  selectVisibleModels
} from "./src/lib/chat-state";
import { useRevenueCat } from "./src/lib/use-revenuecat";
import type { ConversationRecord, MobileCapState, MobileModel } from "./src/types";

const API_BASE_URL = "http://10.0.2.2:3000";

export default function App() {
  const revenueCat = useRevenueCat();
  const [accessToken, setAccessToken] = useState<string>("");
  const [usagePercent, setUsagePercent] = useState<number>(0);
  const [capState, setCapState] = useState<MobileCapState>("normal");
  const [models, setModels] = useState<MobileModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>("nano-basic");
  const [prompt, setPrompt] = useState<string>("");
  const [history, setHistory] = useState<ConversationRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);

  useEffect(() => {
    async function bootstrap() {
      const session = await createSession(API_BASE_URL, "android-install-local");
      const [modelResponse, usageResponse] = await Promise.all([
        fetchModels(API_BASE_URL, session.access_token),
        fetchUsage(API_BASE_URL, session.access_token)
      ]);

      setAccessToken(session.access_token);
      setModels(
        modelResponse.models.map((model) => ({
          id: model.id,
          label: model.label,
          tier: model.tier
        }))
      );
      setSelectedModel(modelResponse.default_model);
      setUsagePercent(usageResponse.usage_percent);
      setCapState(usageResponse.cap_state);
      setLoading(false);
    }

    bootstrap().catch(() => {
      setLoading(false);
    });
  }, []);

  async function handleSend() {
    if (!prompt.trim()) {
      return;
    }

    setSending(true);
    const currentPrompt = prompt;
    setPrompt("");

    let assistantReply = `Mock response from ${selectedModel}`;
    if (accessToken) {
      try {
        const ssePayload = await sendChat(
          API_BASE_URL,
          accessToken,
          selectedModel,
          currentPrompt
        );
        assistantReply = extractAssistantReply(ssePayload) || assistantReply;
      } catch {
        assistantReply = `${assistantReply} (fallback)`;
      }
    }

    setHistory((current) =>
      appendConversationTurn(current, {
        id: `conv-${current.length + 1}`,
        modelId: selectedModel,
        prompt: currentPrompt,
        response: assistantReply
      })
    );
    setSending(false);
  }

  const visibleModels = selectVisibleModels(models, capState, "nano-basic");

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>正在初始化 wrapper…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.title}>艾瑞普 AI Wrapper</Text>
        <Text style={styles.badge}>{formatUsageBadge({ usagePercent, capState })}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>訂閱狀態</Text>
        <Text style={styles.meta}>{revenueCat.message}</Text>
        <Text style={styles.meta}>{revenueCat.entitlementState}</Text>
        <Text style={styles.meta}>
          模式：{revenueCat.config.mode} ·
          {revenueCat.config.canConfigure ? " 已設定 API key" : " 尚未可設定"}
        </Text>
        <Text style={styles.meta}>
          方案：{revenueCat.selectedPackage?.product.title ?? "尚未選到方案"}
        </Text>
        <Text style={styles.meta}>
          價格：{revenueCat.selectedPackage?.product.priceString ?? "未提供"}
        </Text>
        <View style={styles.actionRow}>
          <Pressable
            style={[styles.smallButton, !revenueCat.canPurchase && styles.buttonDisabled]}
            onPress={revenueCat.purchaseSelectedPackage}
            disabled={!revenueCat.canPurchase}
          >
            <Text style={styles.smallButtonText}>購買方案</Text>
          </Pressable>
          <Pressable
            style={[styles.smallButton, !revenueCat.canRestore && styles.buttonDisabled]}
            onPress={revenueCat.restorePurchases}
            disabled={!revenueCat.canRestore}
          >
            <Text style={styles.smallButtonText}>恢復購買</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={revenueCat.refreshCustomerInfo}>
            <Text style={styles.smallButtonText}>更新狀態</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>模型</Text>
        <Picker
          selectedValue={selectedModel}
          onValueChange={(value) => setSelectedModel(String(value))}
        >
          {visibleModels.map((model) => (
            <Picker.Item key={model.id} label={model.label} value={model.id} />
          ))}
        </Picker>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>聊天</Text>
        <TextInput
          multiline
          value={prompt}
          onChangeText={setPrompt}
          placeholder="輸入訊息"
          style={styles.input}
        />
        <Pressable style={styles.button} onPress={handleSend} disabled={sending}>
          <Text style={styles.buttonText}>{sending ? "送出中…" : "送出"}</Text>
        </Pressable>
        <Text style={styles.meta}>Token 已建立：{accessToken ? "是" : "否"}</Text>
      </View>

      <ScrollView style={styles.card}>
        <Text style={styles.label}>歷史</Text>
        {history.length === 0 ? (
          <Text style={styles.emptyText}>目前沒有對話</Text>
        ) : (
          history.map((conversation) => (
            <View key={conversation.id} style={styles.historyItem}>
              <Text style={styles.historyTitle}>
                {conversation.id} · {conversation.modelId}
              </Text>
              {conversation.messages.map((message, index) => (
                <Text key={`${conversation.id}-${index}`} style={styles.historyMessage}>
                  {message.role === "user" ? "你" : "AI"}：{message.content}
                </Text>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f4efe6",
    padding: 16,
    gap: 12
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f4efe6"
  },
  loadingText: {
    marginTop: 12,
    color: "#3d3226"
  },
  header: {
    paddingTop: 12
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#2f241d"
  },
  badge: {
    marginTop: 8,
    alignSelf: "flex-start",
    backgroundColor: "#d6b98c",
    color: "#2f241d",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999
  },
  card: {
    backgroundColor: "#fffaf2",
    borderRadius: 16,
    padding: 16
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#2f241d",
    marginBottom: 8
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: "#d7c3a1",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#ffffff"
  },
  button: {
    marginTop: 12,
    backgroundColor: "#7d4f2b",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center"
  },
  smallButton: {
    backgroundColor: "#7d4f2b",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center"
  },
  buttonDisabled: {
    opacity: 0.45
  },
  buttonText: {
    color: "#fff9f2",
    fontWeight: "600"
  },
  smallButtonText: {
    color: "#fff9f2",
    fontWeight: "600"
  },
  meta: {
    marginTop: 8,
    color: "#6a5747"
  },
  emptyText: {
    color: "#6a5747"
  },
  historyItem: {
    marginTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e8dbc7"
  },
  historyTitle: {
    fontWeight: "700",
    color: "#2f241d"
  },
  historyMessage: {
    marginTop: 4,
    color: "#4f4339"
  }
});
