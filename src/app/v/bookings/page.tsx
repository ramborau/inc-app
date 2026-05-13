import BookingPage from "@/components/BookingPage";
import { OWNERS } from "@/lib/owners";
import { prefillFromAttendeeId } from "@/lib/attendeeLookup";
import { recordBookingVisit } from "@/lib/trackVisit";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Book a meeting with Vrushasen Naphade · Corporate Stationery",
  description:
    "Pick a slot to chat with Vrushasen Naphade, Corporate & Institutional Stationery distributor. Bulk supply, annual rate contracts, PAN India delivery and exports.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const prefill = prefillFromAttendeeId(sp?.id);
  await recordBookingVisit({ ownerId: OWNERS.vrushasen.id, source: "/v/bookings", rawId: sp?.id });
  return <BookingPage owner={OWNERS.vrushasen} prefill={prefill} />;
}
