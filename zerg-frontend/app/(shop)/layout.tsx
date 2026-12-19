"use client";

import { AuthProvider } from "@/hooks/useAuth";
import { CartProvider } from "@/hooks/useCart";
import { SiteSettingsProvider } from "@/hooks/useSiteSettings";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Toaster } from "@/components/ui/toast";
import { SupportWidget } from "@/components/support/support-widget";
import { FavoritesProvider } from "@/hooks/useFavorites";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { UnpaidOrderReturn } from "@/components/checkout/unpaid-order-return";
import { ReferralCapture } from "@/components/loyalty/referral-capture";
import { Suspense } from "react";
import { DemoRewardsProvider } from "@/lib/demo/rewards-store";
import { DemoProfileSwitcher } from "@/components/demo/profile-switcher";
import { ExpiryBanner } from "@/components/renewal/expiry-banner";
import { PromoStrip } from "@/components/offers/promo-strip";

export default function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Toaster>
      <SiteSettingsProvider>
        <GoogleAnalytics />
        <Suspense>
          <ReferralCapture />
        </Suspense>
        <AuthProvider>
          <CartProvider>
          <FavoritesProvider>
          <DemoRewardsProvider>
            <div className="flex min-h-screen flex-col">
              <PromoStrip />
              <Navbar />
              <ExpiryBanner />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
            <SupportWidget />
            <UnpaidOrderReturn />
            <DemoProfileSwitcher />
          </DemoRewardsProvider>
          </FavoritesProvider>
          </CartProvider>
        </AuthProvider>
      </SiteSettingsProvider>
    </Toaster>
  );
}
