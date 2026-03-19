import type {
  RevenueCatCustomerInfo,
  RevenueCatOfferings,
  RevenueCatPackage
} from "./revenuecat";

export interface RevenueCatNativeSdk {
  setLogLevel?: (level: string) => void;
  configure: (options: {
    apiKey: string;
    appUserID?: string;
    useAmazon?: boolean;
  }) => void;
  getCustomerInfo: () => Promise<RevenueCatCustomerInfo>;
  getOfferings: () => Promise<RevenueCatOfferings>;
  purchasePackage: (
    packageToPurchase: RevenueCatPackage
  ) => Promise<{
    customerInfo?: RevenueCatCustomerInfo;
    purchaserInfo?: RevenueCatCustomerInfo;
    productIdentifier?: string;
  }>;
  restorePurchases: () => Promise<RevenueCatCustomerInfo>;
}

const MODULE_NAME = "react-native-purchases";

function normalizeSdk(moduleExports: unknown): RevenueCatNativeSdk {
  const namespace = moduleExports as { default?: RevenueCatNativeSdk };
  const candidate = namespace.default ?? (moduleExports as RevenueCatNativeSdk);

  return {
    setLogLevel: candidate.setLogLevel?.bind(candidate),
    configure: candidate.configure.bind(candidate),
    getCustomerInfo: candidate.getCustomerInfo.bind(candidate),
    getOfferings: candidate.getOfferings.bind(candidate),
    purchasePackage: candidate.purchasePackage.bind(candidate),
    restorePurchases: candidate.restorePurchases.bind(candidate)
  };
}

export async function loadRevenueCatSdk(): Promise<RevenueCatNativeSdk | null> {
  try {
    const moduleExports = await import(MODULE_NAME);
    return normalizeSdk(moduleExports);
  } catch {
    return null;
  }
}
