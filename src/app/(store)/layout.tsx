import type { ReactNode } from "react";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { getStoreSettings } from "@/lib/store-settings";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const settings = await getStoreSettings();

  return (
    <CartProvider>
      <WishlistProvider>
        <Header settings={settings} />
        <main>{children}</main>
        <Footer gstin={process.env.STORE_GSTIN} />
        <CartDrawer freeShippingThreshold={settings.freeShippingCents} />
      </WishlistProvider>
    </CartProvider>
  );
}
