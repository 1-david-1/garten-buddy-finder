import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bell, Calendar, MessageSquare, Tag, Info, Check, Circle } from "lucide-react";
import { toast } from "sonner";
import { ContractNotice } from "@/components/contract-notice";
import { markNotificationsRead, type AppNotification } from "@/lib/notifications.functions";
import { respondToBooking } from "@/lib/service-listings.functions";
import { SERVICE_TYPES } from "@/lib/service-types";
import { cn } from "@/lib/utils";
import { ADDRESS_AFTER_ACCEPTANCE_NOTE, fetchGigLocations, publicLocationLabel } from "@/lib/gig-location";
import { useI18n } from "@/lib/i18n";

interface BookingRequest {
  id: string;
  service_type: string;
  description: string | null;
  address: string | null;
  district: string | null;
  scheduled_at: string | null;
  budget_cents: number;
  status: string;
  created_at: string;
  customer: {
    display_name: string | null;
  } | null;
}

export const getInboxDataFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ bookingRequests: BookingRequest[]; notifications: AppNotification[] }> => {
    const { supabase, userId } = context;

    // Fetch booking requests
    const { data: gigs } = await supabase
      .from("gigs")
      .select("id, service_type, description, district, scheduled_at, budget_cents, status, created_at, customer_id")
      .eq("assigned_helper_id", userId)
      .eq("status", "pending_helper")
      .order("created_at", { ascending: false });

    const locations = await fetchGigLocations(supabase, (gigs || []).map((g) => g.id));
    const customerIds = [...new Set((gigs || []).map((g) => g.customer_id))];
    const { data: profiles } = customerIds.length
      ? await supabase.from("profiles").select("id, display_name").in("id", customerIds)
      : { data: [] as { id: string; display_name: string | null }[] };
    const profileById = new Map((profiles || []).map((p) => [p.id, p]));

    const bookingRequests: BookingRequest[] = (gigs || []).map((g) => ({
      id: g.id,
      service_type: g.service_type,
      description: g.description,
      // Vor der Annahme nur der Stadtteil - die genaue Adresse folgt nach der Annahme.
      address: locations.get(g.id)?.address ?? null,
      district: g.district,
      scheduled_at: g.scheduled_at,
      budget_cents: g.budget_cents,
      status: g.status,
      created_at: g.created_at,
      customer: profileById.get(g.customer_id) ?? null,
    }));

    const { data: rows, error } = await supabase
      .from("notifications")
      .select("id, category, title, body, link, read_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;

    const notifications = (rows ?? []).map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      body: n.body,
      link: n.link,
      readAt: n.read_at,
      createdAt: n.created_at,
    }));
    return { bookingRequests, notifications };
  });

export const Route = createFileRoute("/_authenticated/inbox")({
  beforeLoad: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw redirect({ to: "/auth" });
    }
  },
  loader: async () => {
    return await getInboxDataFn({});
  },
  component: InboxPage,
});

function InboxPage() {
  const { t, tm, intl } = useI18n();
  const respondFn = useServerFn(respondToBooking);
  const markReadFn = useServerFn(markNotificationsRead);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const respond = async (gigId: string, accept: boolean, expectedScheduledAt?: string | null) => {
    setBusy(true);
    try {
      await respondFn({ data: { gigId, accept, expectedScheduledAt } });
      window.location.reload();
    } catch (e) {
      setBusy(false);
      toast.error(tm((e as Error).message));
    }
  };
  // Typ von Hand festgelegt: Die Seitenleiste ist in fast jeder Seite eingebunden und hängt so am gesamten Routenbaum.
  // Je nach Größe des Baums verliert Route.useLoaderData() dadurch ihren Typ (Zirkelbezug in der Typ-Auflösung).
  const loaderData = Route.useLoaderData() as { bookingRequests: BookingRequest[]; notifications: AppNotification[] };
  const { navItems } = useAppNavItems();

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(intl, { day: "2-digit", month: "2-digit", year: "numeric" });
  };
  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit" });
  };
  const formatPrice = (cents: number) => {
    return (cents / 100).toLocaleString(intl, { style: "currency", currency: "EUR" });
  };

  const getIconForType = (type: string) => {
    switch (type) {
      case "messages": return <MessageSquare className="w-5 h-5 text-info" />;
      case "gig_updates": return <Calendar className="w-5 h-5 text-warning" />;
      case "bid_updates": return <Tag className="w-5 h-5 text-success" />;
      case "new_bid": return <Bell className="w-5 h-5 text-primary" />;
      default: return <Info className="w-5 h-5 text-muted-foreground" />;
    }
  };

  const unreadCount = loaderData.notifications.filter(n => !n.readAt).length;

  return (
    <DashboardShell title={t("app.common.notifications")} navItems={navItems} activeKey="inbox">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="font-brand text-3xl">{t("app.common.notifications")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("app.inbox.requestsToYouAndEverything")}
          </p>
        </div>
      </div>

      <Tabs defaultValue="notifications" className="w-full">
        <TabsList className="mb-6 h-12 w-full justify-start overflow-x-auto bg-transparent p-0 border-b border-border/50">
          <TabsTrigger 
            value="notifications" 
            className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {t("app.common.all")}
            {unreadCount > 0 && (
              <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                {unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger 
            value="requests" 
            className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          >
            {t("app.inbox.requests")}
            {loaderData.bookingRequests.length > 0 && (
              <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-sun text-xs font-semibold text-[#16241b]">
                {loaderData.bookingRequests.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="notifications" className="space-y-4">
          {unreadCount > 0 && (
          <div className="flex justify-end mb-4">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await markReadFn({ data: { all: true } });
                  window.location.reload();
                } catch (e) {
                  setBusy(false);
                  toast.error(tm((e as Error).message));
                }
              }}
            >
              <Check className="w-4 h-4" />{" "}{t("app.inbox.markAllAsRead")}
            </Button>
          </div>
          )}

          {loaderData.notifications.length === 0 ? (
            <div className="text-center py-12 bg-muted/30 rounded-lg border border-dashed border-border/50">
              <Bell className="w-8 h-8 text-muted-foreground/50 mx-auto mb-3" />
              <p className="text-muted-foreground">
                {t("app.inbox.noNotifications")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {loaderData.notifications.map((notification) => {
                const isUnread = !notification.readAt;
                return (
                  <Link 
                    to={notification.link || "#"}
                    key={notification.id}
                    onClick={(e: React.MouseEvent) => {
                      if (!notification.link) e.preventDefault();
                      if (isUnread) {
                        // nicht warten: Die Seite öffnet sich auch, wenn das Markieren scheitert
                        markReadFn({ data: { notificationId: notification.id } })
                          .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
                          .catch(() => {});
                      }
                    }}
                    className={cn(
                      "block p-4 rounded-xl border transition-colors hover:border-primary/50",
                      isUnread ? "bg-card border-primary/40" : "bg-card border-border"
                    )}
                  >
                    <div className="flex gap-4">
                      <div className="mt-1 shrink-0">
                        {getIconForType(notification.category)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className={cn("text-base font-semibold", isUnread ? "text-foreground" : "text-foreground")}>
                            {tm(notification.title)}
                          </h3>
                          <span className="text-xs text-muted-foreground whitespace-nowrap pt-1">
                            {formatDate(notification.createdAt)}
                          </span>
                        </div>
                        {notification.body && (
                          <p className={cn("text-sm mt-1 line-clamp-2", isUnread ? "text-muted-foreground" : "text-muted-foreground")}>
                            {tm(notification.body)}
                          </p>
                        )}
                      </div>
                      {isUnread && (
                        <div className="flex items-center">
                          <Circle aria-hidden className="w-3 h-3 fill-primary text-primary" />
                          <span className="sr-only">{t("app.notificationBell.unread")}</span>
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="requests" className="space-y-4 mt-0">
          {loaderData.bookingRequests.length === 0 ? (
            <div className="text-center py-12 bg-muted/30 rounded-lg border border-dashed border-border/50">
              <Calendar className="w-8 h-8 text-muted-foreground/50 mx-auto mb-3" />
              <p className="text-muted-foreground">
                {t("app.inbox.noOpenBookingRequests")}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {loaderData.bookingRequests.map((booking) => (
                <div key={booking.id} className="bg-card border border-border/50 rounded-lg p-4 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                      <span className="text-primary font-semibold">
                        {(booking.customer?.display_name || "K")[0].toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium">
                        {booking.customer?.display_name || t("app.inbox.anonymous")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(booking.created_at)} &bull; {formatTime(booking.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-muted/30 rounded-lg p-4 space-y-2 text-sm">
                    <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                      <span className="text-muted-foreground">{t("app.common.service")}</span>
                      <span className="font-medium">
                        {tm(SERVICE_TYPES.find((s) => s.value === booking.service_type)?.label) ?? booking.service_type}
                      </span>
                    </div>
                    {booking.description && (
                      <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                        <span className="text-muted-foreground">{t("app.inbox.description")}</span>
                        <span className="font-medium">{tm(booking.description)}</span>
                      </div>
                    )}
                    {booking.scheduled_at && (
                      <>
                        <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                          <span className="text-muted-foreground">{t("app.inbox.date")}</span>
                          <span className="font-medium">{formatDate(booking.scheduled_at)}</span>
                        </div>
                        <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                          <span className="text-muted-foreground">{t("app.inbox.time")}</span>
                          <span className="font-medium">{formatTime(booking.scheduled_at)}</span>
                        </div>
                      </>
                    )}
                    {booking.address ? (
                      <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                        <span className="text-muted-foreground">{t("app.common.address")}</span>
                        <span className="font-medium">{booking.address}</span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex justify-between gap-4 [&>:last-child]:min-w-0 [&>:last-child]:break-words [&>:last-child]:text-right">
                          <span className="text-muted-foreground">{t("app.inbox.location")}</span>
                          <span className="font-medium">{publicLocationLabel(booking.district)}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{tm(ADDRESS_AFTER_ACCEPTANCE_NOTE)}</p>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 mt-2 border-t border-border/50">
                      <span className="text-muted-foreground">{t("app.inbox.budget")}</span>
                      <span className="font-bold text-success text-base">
                        {formatPrice(booking.budget_cents)}
                      </span>
                    </div>
                  </div>

                  <ContractNotice partner="customer" />
                  <div className="flex gap-3 pt-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      disabled={busy}
                      onClick={async () => {
                        await respond(booking.id, false);
                      }}
                    >
                      {t("app.common.decline")}
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={busy}
                      onClick={async () => {
                        await respond(booking.id, true, booking.scheduled_at);
                      }}
                    >
                      {t("app.common.accept")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}
