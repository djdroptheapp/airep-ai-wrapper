import { describe, expect, it } from "vitest";
import {
  buildRevenueCatRuntimeConfig,
  describeEntitlementState,
  hasActiveEntitlement,
  selectPackageByIdentifier
} from "../src/lib/revenuecat";

describe("revenuecat helpers", () => {
  it("prefers test store keys in dev and blocks them in release", () => {
    const devConfig = buildRevenueCatRuntimeConfig("ios", {
      EXPO_PUBLIC_REVENUECAT_MODE: "test",
      EXPO_PUBLIC_REVENUECAT_IOS_TEST_API_KEY: "test-ios-key"
    });

    expect(devConfig.canConfigure).toBe(true);
    expect(devConfig.apiKey).toBe("test-ios-key");

    const releaseConfig = buildRevenueCatRuntimeConfig("ios", {
      EXPO_PUBLIC_REVENUECAT_MODE: "test",
      EXPO_PUBLIC_REVENUECAT_IOS_TEST_API_KEY: "test-ios-key",
      EXPO_PUBLIC_REVENUECAT_IOS_PROD_API_KEY: "prod-ios-key"
    }, false);

    expect(releaseConfig.canConfigure).toBe(false);
    expect(releaseConfig.apiKey).toBeNull();
  });

  it("detects active entitlements from customer info", () => {
    expect(
      hasActiveEntitlement(
        {
          entitlements: {
            active: {
              pro: { identifier: "pro", isActive: true }
            }
          }
        },
        "pro"
      )
    ).toBe(true);
  });

  it("describes entitlement state when no customer info is available", () => {
    expect(describeEntitlementState(null, "pro")).toBe("尚未取得 customer info");
  });

  it("selects the matching package from the requested offering", () => {
    const result = selectPackageByIdentifier(
      {
        current: null,
        all: {
          default: {
            identifier: "default",
            availablePackages: [
              {
                identifier: "monthly",
                product: {
                  identifier: "monthly-product",
                  title: "Monthly"
                }
              }
            ]
          }
        }
      },
      "monthly",
      "default"
    );

    expect(result?.identifier).toBe("monthly");
  });
});
