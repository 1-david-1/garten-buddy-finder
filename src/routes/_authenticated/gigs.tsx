import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RescheduleBox } from "@/components/booking/reschedule-box";
import { ContractNotice } from "@/components/contract-notice";
import { ServiceTile } from "@/components/service-icon";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { JobRemindersFold, useWalkMessages } from "@/components/dashboard/job-reminders";
import { HelperRequests } from "@/components/dashboard/helper-requests";
import { useAppNavItems } from "@/lib/use-app-nav";
import {
  getHelperDashboard,
  getHelperGigs,
} from "@/lib/helper-dashboard.functions";
import { respondToBooking } from "@/lib/service-listings.functions";
import { startConversation } from "@/lib/messaging.functions";
import { useI18n } from "@/lib/i18n";
import { isPaymentReleasable } from "@/lib/partners";
import { toast } from "sonner";
import { describeGigStatus, describePayment, TONE_CLASSES, type PaymentState } from "@/lib/gig-status";

export const Route = createFileRoute("/_authenticated/gigs")({
  component: GigsPage,
});

function formatEuros(cents: number, locale: string) {
  return (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: "EUR",
  });
}

interface PendingBooking {
  id: string;
  title: string;
  budgetCents: number;
  scheduledAt: string | null;
  customerId: string;
  customerName: string;
}

function GigsPage() {
  const { t, tm, locale } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const getDashboardFn = useServerFn(getHelperDashboard);
  const qDashboard = useQuery({
    queryKey: ["helper-dashboard"],
    queryFn: () => getDashboardFn(),
  });

  const getGigsFn = useServerFn(getHelperGigs);
  const qGigs = useQuery({
    queryKey: ["helper-gigs"],
    queryFn: () => getGigsFn(),
  });

  // Zugesagter Auftrag, der gerade abgesagt werden soll
  const [cancelling, setCancelling] = useState<{ id: string; title: string; customerId: string; customerName: string } | null>(null);
  const cancelFocus = useReturnFocus();
  const { navItems } = useAppNavItems();
  const intlLocale = locale === "de" ? "de-DE" : "en-GB";

  // Chat starten (für zugewiesene Aufträge)
  const startConversationFn = useServerFn(startConversation);
  const messageMutation = useMutation({
    mutationFn: (input: { otherUserId: string; gigId: string }) =>
      startConversationFn({
        data: { otherUserId: input.otherUserId, gigId: input.gigId },
      }),
    onSuccess: (result) => {
      navigate({
        to: "/messages/$conversationId",
        params: { conversationId: result.conversationId },
      });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  // Buchungsanfragen annehmen / ablehnen (pending_helper)
  const respondFn = useServerFn(respondToBooking);
  const respondMutation = useMutation({
    mutationFn: async (input: {
      gigId: string;
      accept: boolean;
      customerId: string;
      expectedScheduledAt?: string | null;
      /** Der Auftrag war schon zugesagt */
      promised?: boolean;
    }) => {
      await respondFn({
        data: { gigId: input.gigId, accept: input.accept, expectedScheduledAt: input.expectedScheduledAt },
      });
      if (input.accept) {
        // Die Annahme gilt schon. Lässt sich der Chat gerade nicht öffnen, darf das nicht wie eine gescheiterte Annahme aussehen.
        const result = await startConversationFn({
          data: { otherUserId: input.customerId, gigId: input.gigId },
        }).catch(() => null);
        return { accepted: true, conversationId: result?.conversationId ?? null };
      }
      return { accepted: false, conversationId: null };
    },
    onSuccess: async (result, variables) => {
      // Optimistisch aus den Listen entfernen/aktualisieren
      queryClient.setQueryData(["helper-dashboard"], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          pendingBookings: old.pendingBookings?.filter((b: any) => b.id !== variables.gigId),
        };
      });

      queryClient.setQueryData(["helper-gigs"], (old: any[]) => {
        if (!old) return old;
        return old.map((gig: any) =>
          gig.id === variables.gigId
            ? { ...gig, status: variables.accept ? "assigned" : "open" }
            : gig
        );
      });

      await queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["helper-gigs"] });

      if (variables.accept && result.conversationId) {
        toast.success(t("app.common.bookingRequestAcceptedOpeningChat"));
        navigate({
          to: "/messages/$conversationId",
          params: { conversationId: result.conversationId },
        });
      } else if (variables.accept) {
        toast.success(t("app.common.bookingRequestAccepted"));
      } else {
        toast.success(t(variables.promised ? "app.gigs.cancelled" : "app.common.bookingRequestDeclined"));
      }
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const pendingBookings: PendingBooking[] = qDashboard.data?.pendingBookings ?? [];
  // Was oben schon als Anfrage steht, erscheint unten nicht noch einmal
  const recentGigs = (qGigs.data ?? []).filter((g) => !pendingBookings.some((b) => b.id === g.id));

  const walks = useWalkMessages();
  const isPlanned = (status: string) => status === "assigned" || status === "in_progress";
  // Die Liste ist nach Termin sortiert: Beim nächsten Auftrag steht alles gleich offen da.
  const nextId = recentGigs.find((g) => isPlanned(g.status))?.id;

  return (
    <DashboardShell
      title={t("dashboard.nav.orders")}
      navItems={navItems}
      activeKey="orders"
    >
      <h1 className="font-brand text-3xl">{t("app.gigs.myJobs")}</h1>

      {/* Offene Buchungsanfragen */}
      {pendingBookings.length > 0 && (
        <Card className="mt-6 border-border bg-card">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="font-brand text-xl">{t("app.common.customersAreWaitingForYour")}</CardTitle>
            <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-sun px-2 text-sm font-semibold tabular-nums">
              {pendingBookings.length}
            </span>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {pendingBookings.map((booking) => (
                <li key={booking.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">{tm(booking.title)}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {t("app.common.wouldLikeToBookYou", { customerName: booking.customerName })}
                        {booking.scheduledAt &&
                          `: ${new Date(booking.scheduledAt).toLocaleString(intlLocale, {
                            weekday: "short",
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Europe/Berlin",
                          })}`}
                      </p>
                    </div>
                    <p className="font-brand text-xl tabular-nums">{formatEuros(booking.budgetCents, intlLocale)}</p>
                  </div>
                  <ContractNotice partner="customer" />
                  <RescheduleBox gigId={booking.id} status="pending_helper" scheduledAt={booking.scheduledAt} />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: booking.id,
                          accept: true,
                          expectedScheduledAt: booking.scheduledAt,
                          customerId: booking.customerId,
                        })
                      }
                    >
                      {t("app.common.acceptAndWrite")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: booking.id,
                          accept: false,
                          customerId: booking.customerId,
                        })
                      }
                    >
                      {t("app.common.decline")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Eigene Anfragen (Gebote) mit Status */}
      <HelperRequests intlLocale={intlLocale} />

      {/* Zugewiesene & laufende Aufträge */}
      <Card className="mt-6 border-border bg-card">
        <CardHeader>
          <CardTitle className="font-brand text-xl">
            <h2>{t("app.common.allJobs")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {qGigs.isLoading ? (
            <p className="text-sm text-muted-foreground">
              {t("common.loading")}
            </p>
          ) : qGigs.isLoadingError ? (
            <p className="text-sm text-destructive">
              {tm((qGigs.error as Error)?.message) ?? t("dashboard.helper.error.body")}
            </p>
          ) : !recentGigs.length ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <ClipboardList className="size-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                {t("dashboard.helper.orders.empty")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {recentGigs.map((gig) => {
                const info = describeGigStatus(gig.status, "helper", {
                  paymentState: gig.paymentState as PaymentState,
                  hasScheduledDate: !!gig.scheduledAt,
                });
                const payment = describePayment(gig.paymentState as PaymentState, "helper");
                const isRequest = gig.status === "pending_helper";
                const canCancel = isRequest || gig.status === "assigned";
                return (
                  <li key={gig.id} className="flex gap-3 py-5 first:pt-0 last:pb-0">
                    <ServiceTile type={gig.serviceType} className="size-11" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-medium leading-snug">{tm(gig.title)}</h3>
                          <p className="mt-0.5 text-sm text-muted-foreground">
                            {gig.customerName}
                            {gig.scheduledAt &&
                              `, ${new Date(gig.scheduledAt).toLocaleDateString(intlLocale, { timeZone: "Europe/Berlin" })}`}
                          </p>
                        </div>
                        <p className="shrink-0 font-medium tabular-nums">{formatEuros(gig.budgetCents, intlLocale)}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline" className={TONE_CLASSES[info.tone]}>
                          {tm(info.label)}
                        </Badge>
                        {payment && gig.status !== "cancelled" && (
                          <Badge variant="outline" className={TONE_CLASSES[payment.tone]}>
                            {tm(payment.label)}
                          </Badge>
                        )}
                      </div>
                      {info.next && <p className="max-w-2xl text-sm text-muted-foreground">{tm(info.next)}</p>}
                      {/* Offene Anfragen haben das Kästchen schon in der Karte darüber */}
                      {gig.status === "assigned" && (
                        <RescheduleBox gigId={gig.id} status={gig.status} scheduledAt={gig.scheduledAt} />
                      )}
                      {(isPlanned(gig.status) ||
                        (gig.status === "completed" && isPaymentReleasable(gig.paymentState))) && (
                        <JobRemindersFold
                          job={gig}
                          walks={walks}
                          startOpen={gig.id === nextId}
                          finished={gig.status === "completed"}
                        />
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {/* Annehmen gibt es nur bei einer offenen Anfrage - bei einem bestätigten Auftrag wäre der Knopf wirkungslos.
                            Der Vermittlerhinweis steht in der Karte darüber und in der Auftragsbestätigung. */}
                        {isRequest && (
                          <Button
                            size="sm"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              respondMutation.mutate({
                                gigId: gig.id,
                                accept: true,
                                expectedScheduledAt: gig.scheduledAt,
                                customerId: gig.customerId,
                              })
                            }
                          >
                            {gig.scheduledAt ? t("app.common.confirmAppointment") : t("app.gigs.acceptRequest")}
                          </Button>
                        )}
                        {!isRequest && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={messageMutation.isPending}
                            onClick={() => messageMutation.mutate({ otherUserId: gig.customerId, gigId: gig.id })}
                          >
                            <MessageSquare />
                            {t("app.gigs.message")}
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              // Eine Zusage zurückzunehmen trifft den Kunden: erst nachfragen.
                              gig.status === "assigned"
                                ? setCancelling(gig)
                                : respondMutation.mutate({ gigId: gig.id, accept: false, customerId: gig.customerId })
                            }
                          >
                            {gig.status === "assigned" ? t("app.common.cancel2") : t("app.common.decline")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent {...cancelFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.gigs.cancelTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelling &&
                t("app.gigs.cancelBody", { title: tm(cancelling.title), customerName: cancelling.customerName })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("app.gigs.cancelKeep")}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() =>
                cancelling &&
                respondMutation.mutate({
                  gigId: cancelling.id,
                  accept: false,
                  customerId: cancelling.customerId,
                  promised: true,
                })
              }
            >
              {t("app.gigs.cancelConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardShell>
  );
}
