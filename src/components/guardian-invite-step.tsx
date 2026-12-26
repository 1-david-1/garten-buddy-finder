import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Copy, Loader2, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NO_PARENT_EMAIL_OPTION } from "@/lib/consent-texts";
import { inviteGuardian } from "@/lib/guardian.functions";
import type { MyVerification } from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

const ERRORS: Record<string, string> = {
  server_misconfigured:
    "app.common.theServerIsntFullySet",
  recently_sent: "app.guardianInviteStep.theEmailWasOnlyJust",
  already_linked: "app.guardianInviteStep.theParentAccountIsAlready",
  not_youth: "app.guardianInviteStep.thisIsOnlyPossibleFor",
};

function errorText(e: unknown, t: (key: string) => string) {
  const m = (e as Error)?.message ?? "";
  for (const [code, text] of Object.entries(ERRORS)) if (m.includes(code)) return t(text);
  return t("app.common.thatDidntWorkPleaseTry2");
}

/** Zeigt die Meldung und - als Detail für den Betreiber - die technische Ursache. */
function showError(e: unknown, t: (key: string) => string, tm: (message: string) => string) {
  const detail = (e as Error)?.message ?? "";
  console.error("[Eltern-Einladung]", e);
  toast.error(errorText(e, t), detail ? { description: tm(detail).slice(0, 160) } : undefined);
}

/**
 * Schritt 1 der Jugend-Verifizierung: Eltern-Zusatzkonto (Pflicht).
 * Variante A: E-Mail der Eltern eingeben -> sie bekommen Einverständniserklärung + Einladung.
 * Variante B: "Ohne E-Mail" -> Kind bekommt einen Link und gibt ihn den Eltern selbst weiter.
 */
export function GuardianInviteStep({
  account,
  onChanged,
}: {
  account: NonNullable<MyVerification["guardianAccount"]>;
  onChanged: () => void;
}) {
  const { t, tm } = useI18n();
  const inviteFn = useServerFn(inviteGuardian);
  const [email, setEmail] = useState("");
  const [withoutEmail, setWithoutEmail] = useState(account.inviteWithoutEmail);
  const [link, setLink] = useState<string | null>(null);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const invite = useMutation({
    mutationFn: () =>
      withoutEmail
        ? inviteFn({ data: { withoutEmail: true } })
        : inviteFn({ data: { withoutEmail: false, email: email.trim() } }),
    onSuccess: (res) => {
      if (withoutEmail) {
        setLink(res.link);
        toast.success(t("app.guardianInviteStep.linkCreatedNowPassIt"));
      } else if (!res.emailSent) {
        // E-Mail-Versand nicht eingerichtet oder fehlgeschlagen: Eltern bekommen nichts - Link zum Weitergeben zeigen.
        setLink(res.link);
        toast.warning(
          t("app.guardianInviteStep.theEmailCouldntBeSent"),
          res.emailError
            ? { description: tm(res.emailError).slice(0, 220) }
            : {
                description:
                  t("app.guardianInviteStep.usuallyResendApiKeyOr"),
              },
        );
      } else {
        setLink(null);
        toast.success(
          res.accountCreated
            ? t("app.guardianInviteStep.weveCreatedAParentAccount", { emailMasked: res.emailMasked })
            : t("app.guardianInviteStep.consentFormAndInvitationSent", { emailMasked: res.emailMasked }),
        );
      }
      onChanged();
    },
    onError: (e) => showError(e, t, tm),
  });

  const shareText = link
    ? t("app.guardianInviteStep.hiIdLikeToDo", { link })
    : "";

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("app.guardianInviteStep.linkCopied"));
    } catch {
      toast.error(t("app.guardianInviteStep.copyingDidntWorkSelectThe"));
    }
  }

  async function share() {
    if (!link) return;
    try {
      await navigator.share({ title: t("app.guardianInviteStep.greenmatchParentAccount"), text: shareText });
    } catch {
      /* abgebrochen */
    }
  }

  return (
    <div className="space-y-4 border-t border-border pt-5">
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t("app.guardianInviteStep.step1ParentAccount")}</p>
        <p className="text-sm text-muted-foreground">
          {t("app.guardianInviteStep.forYourSafetyAParent")}
        </p>
      </div>

      {account.state === "invited" && !link && (
        <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
          {account.inviteWithoutEmail
            ? t("app.guardianInviteStep.parentalConfirmationPendingYouveCreated")
            : t("app.guardianInviteStep.invitationSentYourParentsHavent", { x: account.inviteEmailMasked ? t("app.guardianInviteStep.to", { inviteEmailMasked: account.inviteEmailMasked }) : "" })}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="parent-email">
          {t("app.common.yourParentsEmailAddress")}
        </Label>
        <Input
          id="parent-email"
          type="email"
          value={email}
          disabled={withoutEmail}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("app.guardianInviteStep.emailExample")}
        />
        <p className="text-sm text-muted-foreground">
          {t("app.guardianInviteStep.wellSendTheConsentForm")}
        </p>
      </div>

      <div className="flex items-start gap-3">
        <Checkbox
          id="without-email"
          checked={withoutEmail}
          onCheckedChange={(v) => {
            setWithoutEmail(v === true);
            setLink(null);
          }}
          className="mt-0.5"
        />
        <Label htmlFor="without-email" className="text-sm font-normal leading-relaxed">
          {NO_PARENT_EMAIL_OPTION}
        </Label>
      </div>

      <Button
        className="h-auto min-h-11 w-full whitespace-normal"
        disabled={invite.isPending || (!withoutEmail && !emailValid)}
        onClick={() => invite.mutate()}
      >
        {invite.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {withoutEmail
          ? t("app.guardianInviteStep.createALinkForMy")
          : account.state === "invited"
            ? t("app.guardianInviteStep.sendInvitationAgain")
            : t("app.guardianInviteStep.sendConsentFormToParents")}
      </Button>

      {link && (
        <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm">
            {t("app.guardianInviteStep.giveThisLinkToYour")}
          </p>
          <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="text-xs" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={copy} className="gap-1.5">
              <Copy className="size-3.5" />
              {t("app.guardianInviteStep.copy")}
            </Button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <Button size="sm" variant="outline" onClick={share} className="gap-1.5">
                <Share2 className="size-3.5" />
                {t("app.guardianInviteStep.share")}
              </Button>
            )}
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer noopener">
                <MessageCircle className="size-3.5" />
                {t("app.guardianInviteStep.whatsapp")}
              </a>
            </Button>
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <a
                href={`mailto:?subject=${encodeURIComponent("GreenMatch: Eltern-Konto")}&body=${encodeURIComponent(shareText)}`}
              >
                <Mail className="size-3.5" />
                {t("app.guardianInviteStep.emailItMyself")}
              </a>
            </Button>
            <Button size="sm" variant="outline" asChild className="gap-1.5">
              <a href="/einverstaendniserklaerung" target="_blank" rel="noreferrer">
                <Printer className="size-3.5" />
                {t("app.guardianInviteStep.printTheForm")}
              </a>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
