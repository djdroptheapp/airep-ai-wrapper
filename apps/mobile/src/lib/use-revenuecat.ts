import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Platform } from "react-native";
import {
  buildRevenueCatRuntimeConfig,
  describeEntitlementState,
  selectPackageByIdentifier,
  type RevenueCatCustomerInfo,
  type RevenueCatOfferings,
  type RevenueCatPackage,
  type RevenueCatRuntimeConfig
} from "./revenuecat";
import type { RevenueCatNativeSdk } from "./revenuecat-sdk";
import { loadRevenueCatSdk } from "./revenuecat-sdk";

type RevenueCatStatus = "loading" | "ready" | "mock" | "blocked" | "error";

export interface RevenueCatFlowState {
  config: RevenueCatRuntimeConfig;
  status: RevenueCatStatus;
  message: string;
  customerInfo: RevenueCatCustomerInfo | null;
  offerings: RevenueCatOfferings | null;
  selectedPackage: RevenueCatPackage | null;
  canPurchase: boolean;
  canRestore: boolean;
  entitlementState: string;
}

interface RevenueCatController {
  refreshCustomerInfo: () => Promise<void>;
  purchaseSelectedPackage: () => Promise<void>;
  restorePurchases: () => Promise<void>;
}

const initialConfig = buildRevenueCatRuntimeConfig(
  Platform.OS === "ios" ? "ios" : "android"
);

const initialState: RevenueCatFlowState = {
  config: initialConfig,
  status: initialConfig.canConfigure ? "loading" : "blocked",
  message: initialConfig.warning ?? "正在初始化 RevenueCat…",
  customerInfo: null,
  offerings: null,
  selectedPackage: null,
  canPurchase: false,
  canRestore: false,
  entitlementState: describeEntitlementState(null, initialConfig.entitlementId)
};

async function bootstrapRevenueCat(
  config: RevenueCatRuntimeConfig,
  sdk: RevenueCatNativeSdk | null,
  setState: Dispatch<SetStateAction<RevenueCatFlowState>>
) {
  if (!config.canConfigure || !config.apiKey) {
    setState((current) => ({
      ...current,
      status: "blocked",
      message: config.warning ?? "RevenueCat 尚未設定完成。"
    }));
    return;
  }

  if (!sdk) {
    setState((current) => ({
      ...current,
      status: "mock",
      message: "找不到 react-native-purchases，先維持 mock flow。"
    }));
    return;
  }

  sdk.setLogLevel?.(config.mode === "test" ? "VERBOSE" : "ERROR");
  sdk.configure({
    apiKey: config.apiKey,
    appUserID: config.appUserId ?? undefined,
    useAmazon: config.useAmazon
  });

  const [customerInfo, offerings] = await Promise.all([
    sdk.getCustomerInfo(),
    sdk.getOfferings()
  ]);
  const selectedPackage = selectPackageByIdentifier(
    offerings,
    config.packageId,
    config.offeringId
  );

  setState((current) => ({
    ...current,
    status: "ready",
    message: `RevenueCat 已就緒，${selectedPackage ? "已選到可購買方案" : "目前沒有可購買方案"}`,
    customerInfo,
    offerings,
    selectedPackage,
    canPurchase: Boolean(selectedPackage),
    canRestore: true,
    entitlementState: describeEntitlementState(customerInfo, config.entitlementId)
  }));
}

export function useRevenueCat(): RevenueCatFlowState & RevenueCatController {
  const [state, setState] = useState<RevenueCatFlowState>(initialState);
  const [sdk, setSdk] = useState<RevenueCatNativeSdk | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadRevenueCatSdk()
      .then((loadedSdk) => {
        if (cancelled) {
          return;
        }

        setSdk(loadedSdk);
        return bootstrapRevenueCat(initialConfig, loadedSdk, setState);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }

        const message =
          error instanceof Error ? error.message : "RevenueCat 初始化失敗。";

        setState((current) => ({
          ...current,
          status: "error",
          message
        }));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshCustomerInfo() {
    if (!sdk) {
      setState((current) => ({
        ...current,
        message: "目前是 mock flow，無法重新整理 customer info。"
      }));
      return;
    }

    const customerInfo = await sdk.getCustomerInfo();
    setState((current) => ({
      ...current,
      customerInfo,
      entitlementState: describeEntitlementState(
        customerInfo,
        current.config.entitlementId
      )
    }));
  }

  async function purchaseSelectedPackage() {
    if (!sdk || !state.selectedPackage) {
      setState((current) => ({
        ...current,
        message: "目前沒有可購買方案。"
      }));
      return;
    }

    const result = await sdk.purchasePackage(state.selectedPackage);
    const customerInfo = result.customerInfo ?? result.purchaserInfo ?? null;

    setState((current) => ({
      ...current,
      customerInfo,
      entitlementState: describeEntitlementState(
        customerInfo,
        current.config.entitlementId
      ),
      message: result.productIdentifier
        ? `已送出購買流程：${result.productIdentifier}`
        : "已送出購買流程"
    }));
  }

  async function restorePurchases() {
    if (!sdk) {
      setState((current) => ({
        ...current,
        message: "目前是 mock flow，無法還原購買。"
      }));
      return;
    }

    const customerInfo = await sdk.restorePurchases();
    setState((current) => ({
      ...current,
      customerInfo,
      entitlementState: describeEntitlementState(
        customerInfo,
        current.config.entitlementId
      ),
      message: "已執行 restore purchases。"
    }));
  }

  return {
    ...state,
    refreshCustomerInfo,
    purchaseSelectedPackage,
    restorePurchases
  };
}
