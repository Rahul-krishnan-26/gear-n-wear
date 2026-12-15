import TrackClient from "./TrackClient";

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ orderNumber?: string }> }) {
  const { orderNumber } = await searchParams;
  return <TrackClient initialOrderNumber={typeof orderNumber === "string" ? orderNumber.slice(0, 40) : ""} />;
}
