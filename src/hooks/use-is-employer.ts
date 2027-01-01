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
    /** Steht die Antwort fest? Auch ohne Netz pausiert die Abfrage nur, dann ist sie weder „lädt“ noch „Fehler“. */
    known: !!query.data,
    isLoading: query.isLoading,
    // Scheitert nur das Auffrischen, gilt die bekannte Antwort weiter. Sonst verschwände ein halb ausgefülltes Formular.
    error: query.data ? null : query.error,
  };
}
