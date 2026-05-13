import BookingPage from "@/components/BookingPage";
import { OWNERS } from "@/lib/owners";
import { prefillFromAttendeeId } from "@/lib/attendeeLookup";
import { recordBookingVisit } from "@/lib/trackVisit";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Book a meeting with Rahul Mane, BotPe",
  description: "Pick a slot to chat with Rahul Mane, founder at BotPe.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const prefill = prefillFromAttendeeId(sp?.id);
  await recordBookingVisit({ ownerId: OWNERS.rahul.id, source: "/bookings", rawId: sp?.id });
  return <BookingPage owner={OWNERS.rahul} prefill={prefill} />;
}
