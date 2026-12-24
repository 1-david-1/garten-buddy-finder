import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyRoles } from "@/lib/roles.functions";

/** Ist das ein Auftraggeber-Konto? Gleiche Regel wie im Dashboard: Wer eine Helfer-Rolle hat, sieht die Helfer-Seiten. */
export function useIsEmployer() {
  const getRoles = useServerFn(getMyRoles);
  const query = useQuery({ queryKey: ["my-roles"], queryFn: () => getRoles() });
  const roles: string[] = query.data?.roles ?? [];
  return {
    isEmployer:
      roles.includes("customer") && !roles.some((r) => r.startsWith("helper_")),
    isLoading: query.isLoading,
    error: query.error,
  };
}
