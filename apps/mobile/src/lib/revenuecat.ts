export type RevenueCatPlatform = "ios" | "android";
export type RevenueCatMode = "test" | "production";

export interface RevenueCatEntitlement {
  identifier: string;
  isActive: boolean;
}

export interface RevenueCatCustomerInfo {
  entitlements: {
    active: Record<string, RevenueCatEntitlement>;
  };
}

export interface RevenueCatPackage {
  identifier: string;
  packageType?: string;
  product: {
    identifier: string;
    title: string;
    description?: string;
    priceString?: string;
  };
}

export interface RevenueCatOffering {
  identifier: string;
  availablePackages: RevenueCatPackage[];
}

export interface RevenueCatOfferings {
  current: RevenueCatOffering | null;
  all: Record<string, RevenueCatOffering>;
}

export interface RevenueCatRuntimeConfig {
  platform: RevenueCatPlatform;
  mode: RevenueCatMode;
  apiKey: string | null;
  entitlementId: string;
  offeringId: string;
  packageId: string;
  appUserId: string | null;
  useAmazon: boolean;
  canConfigure: boolean;
  warning: string | null;
}

type RevenueCatEnv = Record<string, string | undefined>;

function readEnv(name: string, env: RevenueCatEnv): string {
  return env[name]?.trim() ?? "";
}

function readRuntimeEnv(): RevenueCatEnv {
  const runtimeProcess = globalThis as unknown as {
    process?: { env?: RevenueCatEnv };
  };

  return runtimeProcess.process?.env ?? {};
}

function readDevFlag(): boolean {
  if (typeof __DEV__ === "boolean") {
    return __DEV__;
  }

  return true;
}

export function buildRevenueCatRuntimeConfig(
  platform: RevenueCatPlatform,
  env: RevenueCatEnv = readRuntimeEnv(),
  isDev = readDevFlag()
): RevenueCatRuntimeConfig {
  const mode = (readEnv("EXPO_PUBLIC_REVENUECAT_MODE", env) ||
    (isDev ? "test" : "production")) as RevenueCatMode;
  const entitlementId = readEnv("EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID", env) || "pro";
  const offeringId = readEnv("EXPO_PUBLIC_REVENUECAT_OFFERING_ID", env) || "default";
  const packageId = readEnv("EXPO_PUBLIC_REVENUECAT_PACKAGE_ID", env) || "monthly";
  const appUserId = readEnv("EXPO_PUBLIC_REVENUECAT_APP_USER_ID", env) || null;
  const useAmazon = readEnv("EXPO_PUBLIC_REVENUECAT_USE_AMAZON", env) === "true";

  const testKey =
    platform === "ios"
      ? readEnv("EXPO_PUBLIC_REVENUECAT_IOS_TEST_API_KEY", env)
      : readEnv("EXPO_PUBLIC_REVENUECAT_ANDROID_TEST_API_KEY", env);
  const productionKey =
    platform === "ios"
      ? readEnv("EXPO_PUBLIC_REVENUECAT_IOS_PROD_API_KEY", env)
      : readEnv("EXPO_PUBLIC_REVENUECAT_ANDROID_PROD_API_KEY", env);
  const apiKey = mode === "test" ? testKey : productionKey;

  if (mode === "test" && !isDev) {
    return {
      platform,
      mode,
      apiKey: null,
      entitlementId,
      offeringId,
      packageId,
      appUserId,
      useAmazon,
      canConfigure: false,
      warning: "正式版禁止使用 Test Store key，請改填 production API key。"
    };
  }

  if (!apiKey) {
    return {
      platform,
      mode,
      apiKey: null,
      entitlementId,
      offeringId,
      packageId,
      appUserId,
      useAmazon,
      canConfigure: false,
      warning:
        mode === "test"
          ? "缺少 RevenueCat Test Store key。"
          : "缺少 RevenueCat production API key。"
    };
  }

  return {
    platform,
    mode,
    apiKey,
    entitlementId,
    offeringId,
    packageId,
    appUserId,
    useAmazon,
    canConfigure: true,
    warning: null
  };
}

export function hasActiveEntitlement(
  customerInfo: RevenueCatCustomerInfo | null,
  entitlementId: string
): boolean {
  return Boolean(customerInfo?.entitlements.active[entitlementId]?.isActive);
}

export function selectPackageByIdentifier(
  offerings: RevenueCatOfferings | null,
  packageId: string,
  offeringId: string
): RevenueCatPackage | null {
  const offering =
    offerings?.all[offeringId] ?? offerings?.current ?? null;

  if (!offering) {
    return null;
  }

  return (
    offering.availablePackages.find((item) => item.identifier === packageId) ??
    offering.availablePackages[0] ??
    null
  );
}

export function describeEntitlementState(
  customerInfo: RevenueCatCustomerInfo | null,
  entitlementId: string
): string {
  if (!customerInfo) {
    return "尚未取得 customer info";
  }

  if (hasActiveEntitlement(customerInfo, entitlementId)) {
    return `權益 ${entitlementId} 已啟用`;
  }

  return `權益 ${entitlementId} 未啟用`;
}
