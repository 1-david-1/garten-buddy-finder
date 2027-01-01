import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { acceptGuardianInviteFn, getMyGuardianOverview } from "@/lib/guardian.functions";

export const GUARDIAN_OVERVIEW_KEY = ["guardian-overview"] as const;

/** Kinder, Anfragen und Prüfstand eines Eltern-Kontos, in der normalen wie in der einfachen Ansicht. */
export function useGuardianOverview() {
  const overviewFn = useServerFn(getMyGuardianOverview);
  const query = useQuery({ queryKey: GUARDIAN_OVERVIEW_KEY, queryFn: () => overviewFn() });
  const { user } = useAuth();
  const acceptFn = useServerFn(acceptGuardianInviteFn);

  // Konto wurde automatisch angelegt (Einladungs-Mail): Falls die Weiterleitung auf die Einladungsseite nicht
  // geklappt hat, steht der Einladungs-Token in den Konto-Daten - dann hier verknüpfen.
  const pendingInvite = user?.user_metadata?.guardian_invite as string | undefined;
  const autoLink = useMutation({
    mutationFn: () => acceptFn({ data: { token: pendingInvite! } }),
    onSuccess: () => query.refetch(),
  });
  useEffect(() => {
    if (pendingInvite && query.data && query.data.children.length === 0 && autoLink.isIdle) {
      autoLink.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInvite, query.data]);

  return query;
}
