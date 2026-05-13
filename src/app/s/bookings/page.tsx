import BookingPage from "@/components/BookingPage";
import { OWNERS } from "@/lib/owners";
import { prefillFromAttendeeId } from "@/lib/attendeeLookup";
import { recordBookingVisit } from "@/lib/trackVisit";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Book a meeting with Sachin Nalawade · Furniture Making Machines",
  description:
    "Pick a slot to chat with Sachin Nalawade, Furniture Making Machines specialist. Plan your factory setup, CNC routers, panel saws and edge banders.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const prefill = prefillFromAttendeeId(sp?.id);
  await recordBookingVisit({ ownerId: OWNERS.sachin.id, source: "/s/bookings", rawId: sp?.id });
  return <BookingPage owner={OWNERS.sachin} prefill={prefill} />;
}
