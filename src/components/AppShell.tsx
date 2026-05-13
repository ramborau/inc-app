"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, Home, Users, Sparkles, ScanLine, IdCard, Share2, Handshake,
  ArrowLeft, Search, MoreHorizontal, ListChecks, BadgeCheck,
} from "lucide-react";
import { cn, fmtDateTime } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PermissionsGate } from "@/components/PermissionsGate";
import { NativeShim } from "@/components/NativeShim";
import { HandshakeDialog } from "@/components/HandshakeDialog";
import { SearchOverlay } from "@/components/SearchOverlay";
import { MenuDrawer } from "@/components/MenuDrawer";
import { sfx } from "@/lib/sounds";
import { setWAGreetingSender } from "@/lib/wa";
import { getUserProfile } from "@/lib/userProfiles";

export function AppShell({
  user, unread, title, rightSlot, children,
}: {
  user: { id?: string; first_name: string; last_name: string; email: string };
  unread: number;
  title?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const path = usePathname() || "/";
  const router = useRouter();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [meAvatar, setMeAvatar] = useState<string>("");
  const [taskBadge, setTaskBadge] = useState<number>(0);

  useEffect(() => { try { setMeAvatar(localStorage.getItem("me_photo") || ""); } catch {} }, []);
  useEffect(() => { setWAGreetingSender(getUserProfile(user.id)); }, [user.id]);
  useEffect(() => {
    const load = () => fetch("/api/tasks/counts").then(r => r.json()).then(d => setTaskBadge(d.badge || 0)).catch(() => {});
    load();
    const i = setInterval(load, 60_000);
    return () => clearInterval(i);
  }, [path]);

  async function openNotifs() {
    setNotifOpen(true);
    const r = await fetch("/api/notifications").then(r => r.json()).catch(() => ({ items: [] }));
    setNotifications(r.items || []);
    fetch("/api/notifications", { method: "PUT" });
  }

  function isActive(href: string) {
    return href === "/" ? path === "/" : path.startsWith(href);
  }
  function goBack() {
    sfx.tap();
    if (typeof window !== "undefined" && window.history.length > 1 && path !== "/") {
      router.back();
    } else {
      router.push("/");
    }
  }

  const showBack = path !== "/";

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="sticky-top shell-header" style={{ paddingTop: "env(safe-area-inset-top, 0)" }}>
        <div className="max-w-[1200px] mx-auto px-3 h-[58px] flex items-center gap-2">
          {showBack && (
            <button onClick={goBack} className="size-10 rounded-full grid place-items-center hover:bg-[var(--color-brand-light)] press" aria-label="Back" title="Back">
              <ArrowLeft className="size-5" />
            </button>
          )}
          <Link href="/" className="size-10 rounded-2xl overflow-hidden grid place-items-center" aria-label="Home" title="BotPe INC">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/app.png" alt="" className="w-full h-full object-cover" />
          </Link>
          <div className="flex-1" />
          {rightSlot}
          <button onClick={() => setSearchOpen(true)} className="size-10 grid place-items-center rounded-full hover:bg-[var(--color-brand-light)] press" aria-label="Search" title="Search">
            <Search className="size-5" />
          </button>
          <Link
            href="/aimax"
            className="hidden lg:grid size-10 place-items-center rounded-full hover:bg-[var(--color-brand-light)] press text-[var(--color-brand-dark)]"
            aria-label="AImax"
            title="AImax · power suite"
          >
            <Sparkles className="size-5" />
          </Link>
          <Link href="/contacts" className="size-10 grid place-items-center rounded-full hover:bg-[var(--color-brand-light)] press" aria-label="Directory" title="Directory · INC + BNI">
            <BadgeCheck className="size-5" />
          </Link>
          <Link href="/scanned" className="size-10 grid place-items-center rounded-full hover:bg-[var(--color-brand-light)] press" aria-label="Scanned cards" title="Scanned cards">
            <IdCard className="size-5" />
          </Link>
          <Link href="/shared" className="size-10 grid place-items-center rounded-full hover:bg-[var(--color-brand-light)] press" aria-label="Shared contacts" title="Shared">
            <Share2 className="size-5" />
          </Link>
          <button onClick={openNotifs} className="relative size-10 grid place-items-center rounded-full hover:bg-[var(--color-brand-light)] press" aria-label="Notifications">
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--color-brand-primary)] text-white text-[10px] font-semibold grid place-items-center">{unread}</span>
            )}
          </button>
          <Link href="/me" className="size-9 grid place-items-center rounded-full overflow-hidden border bg-white press" aria-label="Profile" title="Profile">
            {meAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={meAvatar} alt="You" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs font-semibold text-[var(--color-brand-dark)]">{(user.first_name || "U")[0].toUpperCase()}</span>
            )}
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 pt-3 pb-[120px]">
        {children}
      </main>

      {/* Floating right-side Menu (Best matches + Filter buttons removed per UX request) */}
      <div className="fixed right-3 z-40 flex flex-col gap-3" style={{ bottom: "calc(110px + env(safe-area-inset-bottom, 0px))" }}>
        <button
          onClick={() => { sfx.tap(); setMenuOpen(true); }}
          className="size-14 rounded-full text-white shadow-xl grid place-items-center press"
          style={{ background: "var(--color-brand-dark)" }}
          title="Menu"
          aria-label="Menu"
        >
          <MoreHorizontal className="size-6" />
        </button>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 shell-bottom z-30"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 8px)" }}
      >
        <div className="max-w-[1200px] mx-auto px-2 pt-1.5 relative">
          <div className="flex items-end justify-between">
            {/* Left: Home + Tasks(badge) */}
            <div className="flex-1 flex">
              <NavLink item={{ href: "/", label: "Home", icon: Home }} active={isActive("/")} />
              <NavLink item={{ href: "/tasks", label: "Tasks", icon: ListChecks }} active={isActive("/tasks")} badge={taskBadge} />
            </div>

            {/* Center raised Scan */}
            <Link
              href="/scan"
              className="absolute left-1/2 -translate-x-1/2 -top-6 size-16 rounded-full grid place-items-center text-white shadow-2xl border-4 border-[var(--background)] press"
              style={{ background: "var(--color-brand-dark)" }}
              aria-label="Scan card"
              title="Scan card"
            >
              <ScanLine className="size-7" />
            </Link>
            <div className="w-16 shrink-0" />

            {/* Right: Meeting + Contacts */}
            <div className="flex-1 flex justify-end">
              <NavLink
                item={{ label: "Meeting", icon: Handshake, onClick: () => { sfx.tap(); setMeetingOpen(true); } }}
                active={meetingOpen}
              />
              <NavLink item={{ href: "/contacts", label: "Contacts", icon: Users }} active={isActive("/contacts")} />
            </div>
          </div>
        </div>
      </nav>

      <Sheet open={notifOpen} onOpenChange={setNotifOpen}>
        <SheetContent widthClass="max-w-md">
          <SheetHeader>
            <SheetTitle>Notifications</SheetTitle>
          </SheetHeader>
          <div className="p-4 space-y-2 overflow-y-auto">
            {notifications.length === 0 && <div className="text-sm text-muted-foreground">All caught up.</div>}
            {notifications.map((n) => {
              const aid = n?.payload?.attendee_id as string | undefined;
              const taskId = n?.payload?.task_id as string | undefined;
              const href = aid
                ? `/contacts/${encodeURIComponent(aid)}`
                : taskId
                  ? "/tasks"
                  : null;
              const inner = (
                <>
                  <div className="font-medium">{n.title}</div>
                  {n.body && <div className="text-sm text-muted-foreground mt-0.5">{n.body}</div>}
                  <div className="text-[11px] text-muted-foreground mt-1">{fmtDateTime(n.created_at)}</div>
                </>
              );
              if (href) {
                return (
                  <Link
                    key={n.id}
                    href={href}
                    onClick={() => setNotifOpen(false)}
                    className="block rounded-xl border bg-white p-3 press hover:border-[var(--color-brand-primary)] transition-colors"
                  >
                    {inner}
                  </Link>
                );
              }
              return (
                <div key={n.id} className="rounded-xl border bg-white p-3">
                  {inner}
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      <HandshakeDialog open={meetingOpen} onOpenChange={setMeetingOpen} />
      <SearchOverlay open={searchOpen} onOpenChange={setSearchOpen} />
      <MenuDrawer open={menuOpen} onOpenChange={setMenuOpen} />
      <PermissionsGate />
      <NativeShim userId={user.id || user.email} />
    </div>
  );
}

function NavLink({ item, active, badge }: { item: { href?: string; label: string; icon: any; onClick?: () => void }; active: boolean; badge?: number }) {
  const Icon = item.icon;
  const cls = cn(
    "flex-1 flex items-center justify-center py-2.5 rounded-xl press relative",
    active ? "text-[var(--color-brand-dark)]" : "text-muted-foreground",
  );
  const inner = (
    <div className={cn("size-11 grid place-items-center rounded-xl relative", active ? "bg-[var(--color-brand-light)]" : "")}>
      <Icon className={cn("size-6", active ? "text-[var(--color-brand-dark)]" : "")} />
      {typeof badge === "number" && badge > 0 && (
        <span className="absolute top-0 right-0 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold grid place-items-center border-2 border-white">{badge > 99 ? "99+" : badge}</span>
      )}
    </div>
  );
  if (item.href) {
    return (
      <Link href={item.href} aria-label={item.label} title={item.label} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={item.onClick} aria-label={item.label} title={item.label} className={cls}>
      {inner}
    </button>
  );
}
