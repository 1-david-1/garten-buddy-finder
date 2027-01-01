import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { getMyRoles } from "@/lib/roles.functions";
import { simpleRoleOf } from "@/lib/simple-choice";

/** Welche einfache Ansicht passt zu diesem Konto? role null: keine (z. B. reine Admin-Konten). */
export function useSimpleRole() {
  const { user } = useAuth();
  const getRoles = useServerFn(getMyRoles);
  const query = useQuery({ queryKey: ["my-roles"], queryFn: () => getRoles() });
  return {
    role: query.data
      ? simpleRoleOf(query.data.roles ?? [], user?.user_metadata?.signup_role)
      : null,
    /** Steht die Antwort fest? Auch ohne Netz pausiert die Abfrage nur, dann ist sie weder „lädt“ noch „Fehler“. */
    known: !!query.data && !!user,
    isYouth: !!query.data?.roles?.includes("helper_youth"),
    // Scheitert nur das Auffrischen, gilt die bekannte Antwort weiter. Sonst verschwände ein halb ausgefülltes Formular.
    error: query.data ? null : query.error,
  };
}
