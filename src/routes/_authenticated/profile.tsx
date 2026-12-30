import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { checkName } from "@/lib/sanitize";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  MapPin,
  Building2,
  Pencil,
  Save,
  X,
  Shield,
  Heart,
  Bell,
  Trash2,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ROLE_LABELS } from "@/lib/role-labels";
import { useAppNavItems } from "@/lib/use-app-nav";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  getMyProfile,
  updateProfile,
  getMyFavorites,
  updateNotificationPrefs,
  deleteMyAccount,
} from "@/lib/profile.functions";
import { toast } from "sonner";
import { TourStartButton, useAppTour } from "@/components/tour/app-tour";
import { OwnTrustCard } from "@/components/trust-badge";
import { VerificationCard, useVerification } from "@/components/verification-card";
import { useLoginOptions } from "@/hooks/use-login-options";
import { RecurringBlocksCard } from "@/components/booking/recurring-blocks-card";
import { FREIBURG_AREA_ERROR, isWithinFreiburgArea } from "@/lib/freiburg-area";
import { AddressCard } from "@/components/address-choice";
import { LoginMethodCard } from "@/components/auth/login-method-card";
import { SavedAddressCard } from "@/components/booking/saved-address";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });

function ProfilePage() {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { audience: tour } = useAppTour();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const getProfileFn = useServerFn(getMyProfile);
  const updateProfileFn = useServerFn(updateProfile);
  const getFavoritesFn = useServerFn(getMyFavorites);
  const deleteAccountFn = useServerFn(deleteMyAccount);

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => getProfileFn(),
  });

  const favoritesQuery = useQuery({
    queryKey: ["my-favorites"],
    queryFn: () => getFavoritesFn(),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      // Namen streng prüfen (Positivliste), damit kein Code im Anzeigenamen landet.
      const name = checkName(form.displayName ?? "", "displayName");
      if (!name.ok) throw new Error(name.error);
      const city = (form.city ?? "").trim() ? checkName(form.city ?? "", "city") : { ok: true as const, value: "" };
      if (!city.ok) throw new Error(city.error);
      const business = (form.businessName ?? "").trim()
        ? checkName(form.businessName ?? "", "businessName")
        : { ok: true as const, value: "" };
      if (!business.ok) throw new Error(business.error);
      const rolesNow = profileQuery.data?.roles ?? [];
      const isCustomer = rolesNow.includes("customer");
      if (isCustomer && !isWithinFreiburgArea(form.postalCode)) {
        throw new Error(FREIBURG_AREA_ERROR);
      }
      return updateProfileFn({
        data: {
          displayName: name.value,
          city: city.value,
          postalCode: form.postalCode,
          bio: form.bio,
          businessName: business.value,
          ustId: form.ustId,
        },
      });
    },
    onSuccess: () => {
      toast.success(t("app.profile.profileSaved"));
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setEditing(false);
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => deleteAccountFn({ data: { reason: deleteReason.trim() } }),
    onSuccess: async () => {
      toast.success(t("app.profile.accountDeleted"));
      setDeleteOpen(false);
      await signOut();
      navigate({ to: "/" });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const notificationPrefsFn = useServerFn(updateNotificationPrefs);
  const notificationPrefsMutation = useMutation({
    mutationFn: (input: {
      enabled?: boolean;
      newBid?: boolean;
      bidUpdates?: boolean;
      gigUpdates?: boolean;
    }) => notificationPrefsFn({ data: input }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["my-profile"] }),
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const startEditing = () => {
    const p = profileQuery.data?.profile;
    if (!p) return;
    setForm({
      displayName: p.display_name ?? "",
      city: p.city ?? "",
      postalCode: p.postal_code ?? "",
      bio: p.bio ?? "",
      businessName: p.business_name ?? "",
      ustId: p.ust_id ?? "",
    });
    setEditing(true);
  };

  const { navItems } = useAppNavItems();

  const profile = profileQuery.data?.profile;
  const roles = profileQuery.data?.roles ?? [];
  const isHelper = roles.some((r) => r.startsWith("helper_"));
  const isCustomer = roles.includes("customer");
  const isAdmin = roles.includes("admin");
  const isPro = roles.includes("helper_pro");
  const favorites = favoritesQuery.data?.favorites ?? [];
  const rawPrefs = (profile?.notification_prefs ?? {}) as Record<
    string,
    boolean
  >;
  const notificationPrefs = {
    enabled: rawPrefs.enabled ?? true,
    newBid: rawPrefs.new_bid ?? true,
    bidUpdates: rawPrefs.bid_updates ?? true,
    gigUpdates: rawPrefs.gig_updates ?? true,
  };

  const verification = useVerification();
  const idFirst = !!verification.data?.kind && verification.data.status !== "verified";
  const { emailLogin } = useLoginOptions();
  const sections: [string, string][] = [
    ["verification", "app.verificationCard.verification"],
    ...(isHelper ? [["sperrzeiten", "app.profile.jumpTimes"] as [string, string]] : []),
    ...(emailLogin ? [["anmeldung", "app.emailLogin.cardTitle"] as [string, string]] : []),
    ["benachrichtigungen", "app.common.notifications"],
    ["anrede", "app.profile.jumpAddress"],
  ];
  // Wer über „Ausweisprüfung“ kommt, landet dort. Beim Öffnen gibt es die Karte noch nicht, deshalb erst, wenn alles geladen ist.
  const ready = !!profile && !verification.isLoading;
  const { hash } = useLocation();
  useEffect(() => {
    if (ready && hash) jumpTo(hash);
  }, [ready, hash]);

  return (
    <DashboardShell title={t("app.common.myProfile")} navItems={navItems} activeKey="profile">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-brand text-3xl">{t("app.common.myProfile")}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t("app.profile.manageYourPersonalDetailsAnd")}
          </p>
        </div>
        {!editing && profile && (
          <Button variant="outline" size="sm" onClick={startEditing}>
            <Pencil className="size-4" />
            {t("app.common.edit")}
          </Button>
        )}
      </div>

      {profileQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      ) : !profile ? (
        <p className="text-sm text-destructive">
          {t("app.profile.theProfileCouldntBeLoaded")}
        </p>
      ) : (
        <>
        <nav aria-label={t("app.profile.jumpTo")} className="-mt-2 mb-6 flex flex-wrap gap-2">
          {sections.map(([id, label]) => (
            <Link
              key={id}
              to="/profile"
              hash={id}
              // Ein zweiter Tipp auf dieselbe Stelle ändert die Adresse nicht mehr, soll aber wieder hinführen.
              onClick={() => jumpTo(id)}
              className="inline-flex min-h-11 items-center rounded-full border border-input bg-card px-4 text-sm font-medium hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(label)}
            </Link>
          ))}
        </nav>
        {/* Solange der Ausweis fehlt, ist er das Wichtigste auf dieser Seite. */}
        {idFirst && (
          <div className="mb-6">
            <VerificationCard />
          </div>
        )}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Hauptprofil */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="border-border bg-card">
              <CardHeader className="pb-4">
                <div className="flex items-start gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarFallback className="bg-primary/15 text-primary text-xl font-semibold">
                      {(profile.display_name ?? "?").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    {!editing ? (
                      <>
                        <h2 className="text-xl font-bold">
                          {profile.display_name || t("app.profile.nameNotSet")}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          {profileQuery.data?.email}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {roles.map((role) => (
                            <Badge
                              key={role}
                              variant="secondary"
                              className="text-xs"
                            >
                              {tm(ROLE_LABELS[role] ?? role)}
                            </Badge>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <Label htmlFor="profile-name" className="text-xs">{t("app.profile.displayName")}</Label>
                          <Input
                            id="profile-name"
                          value={form.displayName ?? ""}
                            maxLength={60}
                            autoComplete="nickname"
                            onChange={(e) =>
                              setForm({ ...form, displayName: e.target.value })
                            }
                            className="mt-1"
                          />
                          {profile?.verified_at && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {t("app.profile.ifYouChangeYourName")}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </CardHeader>

              <Separator className="bg-border" />

              <CardContent className="pt-[var(--card-pad)] space-y-4">
                {!editing ? (
                  <>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground mb-0.5 flex items-center gap-1">
                          <MapPin className="size-3" />{" "}{t("app.profile.location")}
                        </p>
                        <p className="font-medium">
                          {[profile.city, profile.postal_code]
                            .filter(Boolean)
                            .join(", ") || t("app.profile.notSpecified")}
                        </p>
                      </div>
                      {isPro && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-0.5 flex items-center gap-1">
                            <Building2 className="size-3" />{" "}{t("app.profile.businessName")}
                          </p>
                          <p className="font-medium">
                            {profile.business_name || "—"}
                          </p>
                        </div>
                      )}
                    </div>

                    {profile.bio && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">
                          {t("app.profile.aboutMe")}
                        </p>
                        <p className="text-sm">{profile.bio}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="profile-city" className="text-xs">{t("app.profile.city")}</Label>
                        <Input
                          id="profile-city"
                          value={form.city ?? ""}
                          onChange={(e) =>
                            setForm({ ...form, city: e.target.value })
                          }
                          placeholder={t("app.profile.freiburg")}
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="profile-postal" className="text-xs">{t("app.common.postalCode")}</Label>
                        <Input
                          id="profile-postal"
                          value={form.postalCode ?? ""}
                          onChange={(e) =>
                            setForm({ ...form, postalCode: e.target.value })
                          }
                          placeholder="79100"
                          className="mt-1"
                        />
                      </div>
                    </div>
                    {isCustomer && (
                      <p className="text-xs text-muted-foreground">
                        {t("app.profile.asACustomerCurrentlyOnly")}
                      </p>
                    )}

                    {isPro && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label htmlFor="profile-business" className="text-xs">{t("app.profile.businessName")}</Label>
                          <Input
                            id="profile-business"
                          value={form.businessName ?? ""}
                            onChange={(e) =>
                              setForm({ ...form, businessName: e.target.value })
                            }
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="profile-vat" className="text-xs">{t("app.profile.vatId")}</Label>
                          <Input
                            id="profile-vat"
                          value={form.ustId ?? ""}
                            onChange={(e) =>
                              setForm({ ...form, ustId: e.target.value })
                            }
                            placeholder="DE123456789"
                            className="mt-1"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <Label htmlFor="profile-bio" className="text-xs">{t("app.profile.aboutMeBio")}</Label>
                      <Textarea
                        id="profile-bio"
                          value={form.bio ?? ""}
                        onChange={(e) =>
                          setForm({ ...form, bio: e.target.value })
                        }
                        placeholder={t("app.profile.describeYourExperienceStrengthsAnd")}
                        className="mt-1 resize-none"
                        rows={4}
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <Button
                        onClick={() => updateMutation.mutate()}
                        disabled={updateMutation.isPending}
                        size="sm"
                      >
                        <Save className="size-4" />
                        {updateMutation.isPending ? t("app.profile.saving") : t("app.common.save")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing(false)}
                        disabled={updateMutation.isPending}
                      >
                        <X className="size-4" />
                        {t("app.common.cancel")}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Favoriten (nur für Customers) */}
            {!isHelper && (
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Heart className="size-4 text-primary" />
                    {t("app.profile.myGardenCrew")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {favoritesQuery.isLoading ? (
                    <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
                  ) : favorites.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("app.profile.youHaventSavedAnyHelpers")}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {favorites.map((fav: any) => (
                        <div
                          key={fav.helper_id}
                          className="flex items-center gap-3 rounded-xl border border-border p-3"
                        >
                          <Avatar className="size-9">
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">
                              {(fav.profiles?.display_name ?? "H")
                                .slice(0, 2)
                                .toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">
                              {fav.profiles?.display_name ?? t("app.common.helper")}
                            </p>
                            {fav.profiles?.city && (
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <MapPin className="size-3" />
                                {fav.profiles.city}
                              </p>
                            )}
                          </div>
                          {fav.profiles?.available_today && (
                            <Badge className="text-xs bg-primary/15 text-primary border-primary/30">
                              {t("app.common.available")}
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <Card className="border-border bg-card">
              <CardContent className="pt-[var(--card-pad)] space-y-3">
                <p className="font-semibold">
                  {t("app.profile.account")}
                </p>

                {/* Helfer sehen stattdessen ihr Schild mit den Zahlen dahinter (OwnTrustCard) */}
                {!isHelper && (<>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Shield className="size-3.5" />
                      {t("app.common.trust")}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${profile.trust_score ?? 50}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium tabular-nums">
                        {t("app.profile.of100", { x: profile.trust_score ?? 50 })}
                      </span>
                    </div>
                  </div>

                </div>

                <Separator className="bg-border" />
                </>)}

                <p className="text-xs text-muted-foreground">
                  {t("app.profile.memberSince", { x: new Date(profile.created_at).toLocaleDateString(intl, {
                    month: "long",
                    year: "numeric",
                  }) })}
                </p>
              </CardContent>
            </Card>

            {isHelper && <OwnTrustCard />}

            {!idFirst && <VerificationCard />}

            {isCustomer && <SavedAddressCard />}

            <AddressCard />

            <LoginMethodCard isAdmin={isAdmin} />

            {tour && (
              <Card className="border-border bg-card">
                <CardContent className="space-y-3 pt-[var(--card-pad)]">
                  <p className="font-semibold">{t("app.tour.cardTitle")}</p>
                  <p className="text-sm text-muted-foreground">{t("app.tour.cardText")}</p>
                  <TourStartButton />
                </CardContent>
              </Card>
            )}

            <Card id="benachrichtigungen" className="scroll-mt-20 border-border bg-card">
              <CardContent className="pt-[var(--card-pad)] space-y-3">
                <p className="font-semibold flex items-center gap-1.5">
                  <Bell className="size-3.5" />
                  {t("app.common.notifications")}
                </p>

                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{t("app.profile.emailNotifications")}</span>
                  <Switch
                    checked={notificationPrefs.enabled}
                    disabled={notificationPrefsMutation.isPending}
                    onCheckedChange={(checked) =>
                      notificationPrefsMutation.mutate({ enabled: checked })
                    }
                  />
                </label>

                {notificationPrefs.enabled && (
                  <div className="space-y-2 pl-0.5">
                    {!isHelper && (
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">
                          {t("app.profile.newBidsOnMyJobs")}
                        </span>
                        <Switch
                          checked={notificationPrefs.newBid}
                          disabled={notificationPrefsMutation.isPending}
                          onCheckedChange={(checked) =>
                            notificationPrefsMutation.mutate({
                              newBid: checked,
                            })
                          }
                        />
                      </label>
                    )}
                    {isHelper && (
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">
                          {t("app.profile.responsesToMyBids")}
                        </span>
                        <Switch
                          checked={notificationPrefs.bidUpdates}
                          disabled={notificationPrefsMutation.isPending}
                          onCheckedChange={(checked) =>
                            notificationPrefsMutation.mutate({
                              bidUpdates: checked,
                            })
                          }
                        />
                      </label>
                    )}
                    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">
                        {t("app.profile.jobStatusUpdates")}
                      </span>
                      <Switch
                        checked={notificationPrefs.gigUpdates}
                        disabled={notificationPrefsMutation.isPending}
                        onCheckedChange={(checked) =>
                          notificationPrefsMutation.mutate({
                            gigUpdates: checked,
                          })
                        }
                      />
                    </label>
                  </div>
                )}
              </CardContent>
            </Card>

            {isHelper && <RecurringBlocksCard />}

            {isHelper && (
              <Card className="border-primary/20 bg-primary/5">
                <CardContent className="pt-[var(--card-pad)] space-y-2">
                  <p className="text-xs font-semibold text-primary">
                    {t("app.profile.tipsForHelpers")}
                  </p>
                  <ul className="space-y-1.5 text-xs text-muted-foreground">
                    <li className="flex gap-1.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {t("app.profile.addABioCustomersPrefer")}
                    </li>
                    <li className="flex gap-1.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {t("app.profile.turnOnWorkingTodayIn")}
                    </li>
                    <li className="flex gap-1.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {t("app.profile.enterYourTimetableUnderTimetable")}
                    </li>
                    <li className="flex gap-1.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {t("app.profile.youSetYourOwnPrice")}
                    </li>
                  </ul>
                </CardContent>
              </Card>
            )}

            {!isAdmin && (
              <Card className="border-destructive/30 bg-destructive/5">
                <CardContent className="pt-[var(--card-pad)] space-y-3">
                  <p className="text-xs font-semibold text-destructive flex items-center gap-1.5">
                    <Trash2 className="size-3.5" />
                    {t("app.profile.deleteAccount")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("app.profile.yourProfileAndLoginWill")}
                  </p>
                  <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full border-destructive/40 text-destructive hover:bg-destructive/10"
                      >
                        {t("app.profile.deleteProfile")}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("app.profile.reallyDeleteYourAccount")}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t("app.profile.thisCantBeUndoneAll")}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <div className="space-y-2 py-2">
                        <Label htmlFor="delete-reason">{t("app.profile.reasonOptional")}</Label>
                        <Textarea
                          id="delete-reason"
                          value={deleteReason}
                          onChange={(e) => setDeleteReason(e.target.value)}
                          placeholder={t("app.profile.whyWouldYouLikeTo")}
                          rows={3}
                          maxLength={500}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("app.profile.deletionRecord")}
                        </p>
                      </div>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteAccountMutation.isPending}>
                          {t("app.common.cancel")}
                        </AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          disabled={
                            deleteAccountMutation.isPending
                          }
                          onClick={(e) => {
                            e.preventDefault();
                            deleteAccountMutation.mutate();
                          }}
                        >
                          {deleteAccountMutation.isPending
                            ? t("app.profile.deleting")
                            : t("app.profile.deletePermanently")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        </>
      )}
    </DashboardShell>
  );
}
