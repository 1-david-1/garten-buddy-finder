import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getLoginOptions } from "@/lib/email-login.functions";

/** Gibt es die Anmeldung per E-Mail? Lässt sich das nicht klären, gilt nein, und alles bleibt bei Passwort und Google. */
export function useLoginOptions(): { loading: boolean; emailLogin: boolean } {
  const loadFn = useServerFn(getLoginOptions);
  const { data, isLoading } = useQuery({
    queryKey: ["login-options"],
    queryFn: () => loadFn(),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return { loading: isLoading, emailLogin: data?.emailLogin === true };
}
