import { parseEuroToCents } from "@/lib/money";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  acceptCounter,
  declineBid,
  getMyRequests,
  rebid,
  type HelperRequestItem,
  type RequestState,
} from "@/lib/negotiations.functions";
import { SERVICE_TYPES } from "@/lib/service-types";
import { useI18n } from "@/lib/i18n";

const STATE: Record<RequestState, { label: string; hint: string; className: string }> = {
  awaiting_guardian: {
    label: "app.helperRequests.waitingForYourParents",
    hint: "app.helperRequests.yourParentsHaveToApprove",
    className: "text-warning border-warning-line bg-warning-soft",
  },
  pending: {
    label: "app.common.open",
    hint: "app.helperRequests.theCustomerHasntAnsweredYet",
    className: "text-info border-info-line bg-info-soft",
  },
  countered: {
    label: "app.helperRequests.counterofferItsYourTurn",
    hint: "app.helperRequests.theCustomerSuggestedADifferent",
    className: "text-warning border-warning-line bg-warning-soft",
  },
  accepted: {
    label: "app.common.accepted",
    hint: "app.helperRequests.thePriceIsAgreedPlease",
    className: "text-success border-success-line bg-success-soft",
  },
  declined: {
    label: "app.common.declined",
    hint: "app.helperRequests.theCustomerDeclinedTheBid",
    className: "text-destructive border-destructive/30 bg-destructive/10",
  },
  withdrawn: {
    label: "app.common.withdrawn",
    hint: "app.helperRequests.youWithdrewTheBid",
    className: "text-muted-foreground border-border bg-muted/30",
  },
  guardian_declined: {
    label: "app.helperRequests.parentsDeclined",
    hint: "app.helperRequests.yourParentsDidntApproveThe",
    className: "text-destructive border-destructive/30 bg-destructive/10",
  },
  expired: {
    label: "app.common.expired",
    hint: "app.helperRequests.theParentalApprovalHasExpired",
    className: "text-muted-foreground border-border bg-muted/30",
  },
};

const euro = (cents: number, locale: string) =>
  (cents / 100).toLocaleString(locale, { style: "currency", currency: "EUR" });

/** Anfragen (Gebote) des Helfers an Kundenaufträge mit Status - im Aufträge-Fenster. */
export function HelperRequests({ intlLocale }: { intlLocale: string }) {
  const { t, tm } = useI18n();
  const queryClient = useQueryClient();
  const getFn = useServerFn(getMyRequests);
  const acceptCounterFn = useServerFn(acceptCounter);
  const rebidFn = useServerFn(rebid);
  const withdrawFn = useServerFn(declineBid);
  const [rebidId, setRebidId] = useState<string | null>(null);
  const [rebidAmount, setRebidAmount] = useState("");

  const q = useQuery({ queryKey: ["helper-requests"], queryFn: () => getFn() });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["helper-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["helper-gigs"] });
    void queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["my-bids"] });
  };
  const onError = (err: unknown) => {
    toast.error(tm((err as Error).message));
    refresh();
  };

  const accept = useMutation({
    mutationFn: (negotiationId: string) => acceptCounterFn({ data: { negotiationId } }),
    onSuccess: () => {
      toast.success(t("app.helperRequests.counterofferAcceptedPleaseConfirmThe"));
      refresh();
    },
    onError,
  });
  const newBid = useMutation({
    mutationFn: (v: { negotiationId: string; bidCents: number }) => rebidFn({ data: v }),
    onSuccess: (res) => {
      if (res.awaitingGuardian) {
        toast.info(t("app.common.yourParentsHaveToAgree"), { description: tm(res.awaitingGuardian), duration: 10000 });
      } else {
        toast.success(t("app.common.newBidSent"), res.autoApproved ? { description: tm(res.autoApproved) } : undefined);
      }
      setRebidId(null);
      setRebidAmount("");
      refresh();
    },
    onError,
  });
  const withdraw = useMutation({
    mutationFn: (negotiationId: string) => withdrawFn({ data: { negotiationId } }),
    onSuccess: () => {
      toast.success(t("app.common.bidWithdrawn"));
      refresh();
    },
    onError,
  });

  const items = q.data ?? [];
  const open = items.filter((i) => ["awaiting_guardian", "pending", "countered"].includes(i.state));
  const done = items.filter((i) => !["awaiting_guardian", "pending", "countered"].includes(i.state));

  if (q.isLoading || (!q.isLoadingError && items.length === 0)) return null;

  const serviceLabel = (v: string) => SERVICE_TYPES.find((s) => s.value === v)?.label ?? v;

  const renderItem = (r: HelperRequestItem) => {
    const st = STATE[r.state];
    return (
      <Card key={`${r.source}-${r.id}`} className="border-border bg-card">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight">{tm(r.title)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t("app.helperRequests.for", { serviceType: tm(serviceLabel(r.serviceType)), customerName: r.customerName })}
              </p>
            </div>
            <Badge variant="outline" className={`shrink-0 text-xs ${st.className}`}>
              {t(st.label)}
            </Badge>
          </div>

          <div className="space-y-1 text-sm text-muted-foreground">
            {r.scheduledAt && (
              <p className="flex items-center gap-1">
                <CalendarClock className="size-3 shrink-0" />
                {new Date(r.scheduledAt).toLocaleString(intlLocale, {
                  timeZone: "Europe/Berlin",
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}
            <p>
              {t("app.helperRequests.yourBid")}{" "}<span className="font-medium text-foreground">{euro(r.bidCents, intlLocale)}</span>
              {r.gigBudgetCents > 0 && <>{t("app.helperRequests.customersPreferredPrice", { gigBudgetCents: euro(r.gigBudgetCents, intlLocale) })}</>}
            </p>
            {r.counterBidCents != null && r.state === "countered" && (
              <p>
                {t("app.helperRequests.counteroffer")}{" "}
                <span className="font-semibold text-warning">{euro(r.counterBidCents, intlLocale)}</span>
              </p>
            )}
            <p className="flex items-start gap-1">
              <Hourglass className="mt-0.5 size-3 shrink-0" />
              {t(st.hint)}
            </p>
          </div>

          {r.state === "countered" && r.counterBidCents != null && (
            <>
              {rebidId === r.id ? (
                <div className="flex flex-wrap gap-2">
                  <Input
                    type="number"
                    aria-label={t("app.common.newBid")}
                    className="min-w-0 basis-full"
                    min="1"
                    step="0.5"
                    placeholder={t("app.common.newBid")}
                    value={rebidAmount}
                    onChange={(e) => setRebidAmount(e.target.value)}
                  />
                  <Button size="sm" variant="outline" onClick={() => setRebidId(null)}>
                    {t("app.common.cancel")}
                  </Button>
                  <Button
                    size="sm"
                    disabled={parseEuroToCents(rebidAmount) === null || newBid.isPending}
                    onClick={() =>
                      newBid.mutate({ negotiationId: r.id, bidCents: parseEuroToCents(rebidAmount) ?? 0 })
                    }
                  >
                    {t("app.common.send")}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(r.id)}>
                    {t("app.helperRequests.accept", { counterBidCents: euro(r.counterBidCents, intlLocale) })}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    setRebidAmount("");
                    setRebidId(r.id);
                  }}>
                    {t("app.common.newBid2")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={withdraw.isPending}
                    onClick={() => withdraw.mutate(r.id)}
                  >
                    {t("app.common.decline")}
                  </Button>
                </div>
              )}
            </>
          )}
          {r.state === "pending" && r.source === "negotiation" && (
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              disabled={withdraw.isPending}
              onClick={() => withdraw.mutate(r.id)}
            >
              {t("app.common.withdrawBid")}
            </Button>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <Card className="mt-6 border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-brand text-xl">
          {t("app.helperRequests.myRequests")}
          {open.length > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sun px-1.5 text-xs font-semibold">
              {open.length}
            </span>
          )}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          {t("app.helperRequests.customerJobsYouveBidOn")}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {q.isLoadingError && (
          <p className="text-sm text-destructive">{tm((q.error as Error)?.message) ?? t("app.helperRequests.requestsCouldntBeLoaded")}</p>
        )}
        {open.length > 0 && <div className="grid gap-3 lg:grid-cols-2">{open.map(renderItem)}</div>}
        {done.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground">{t("app.helperRequests.previousRequests")}</h3>
            <div className="grid gap-3 lg:grid-cols-2">{done.map(renderItem)}</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
