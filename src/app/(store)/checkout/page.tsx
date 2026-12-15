import { getStoreSettings } from "@/lib/store-settings";
import { razorpayMode } from "@/lib/razorpay";
import CheckoutClient from "./CheckoutClient";

export default async function CheckoutPage() {
  const { freeShippingCents } = await getStoreSettings();
  return <CheckoutClient freeShippingCents={freeShippingCents} onlineMode={razorpayMode()} />;
}
