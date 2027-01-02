import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  confirmLiveCheck,
  listMissingLiveChecks,
} from "@/lib/identity-verification.functions";

const KEY = ["admin-live-checks"] as const;

/** Admin: Eltern und Auftraggeber, die sich noch persönlich ausweisen müssen, bevor Jugendliche arbeiten dürfen. */
export function LiveCheckAdmin() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listMissingLiveChecks);
  const confirmFn = useServerFn(confirmLiveCheck);
  const { data, isLoadingError: isError } = useQuery({
    queryKey: KEY,
    queryFn: () => listFn(),
  });
  const confirm = useMutation({
    mutationFn: (v: { userId: string; how: "video" | "in_person" }) =>
      confirmFn({ data: v }),
    onSuccess: () => {
      toast.success("Persönlicher Abgleich gespeichert.");
      queryClient.invalidateQueries({ queryKey: KEY });
      queryClient.invalidateQueries({
        queryKey: ["admin-youth-verifications"],
      });
    },
    onError: () => toast.error("Das hat nicht geklappt."),
  });
  const items = data?.items ?? [];

  return (
    <section className="space-y-3 pt-4">
      <h3 className="font-semibold">Persönlicher Abgleich</h3>
      <p className="text-sm text-muted-foreground">
        Eltern und Auftraggeber von Jugendlichen zeigen den echten Ausweis
        einmal im Videogespräch oder vor Ort. Vergleiche Gesicht und Lichtbild,
        lass den Ausweis kippen (das Hologramm muss sich ändern) und frag das
        Geburtsdatum ab. Nichts aufzeichnen, keine Screenshots. Wer bei der
        Ausweisprüfung ein passendes Gesichtsbild mitgeschickt hat, steht hier
        nicht mehr.
      </p>
      {isError && (
        <p className="text-sm text-destructive">Konnte nicht geladen werden.</p>
      )}
      {data && items.length === 0 && (
        <p className="text-sm text-muted-foreground">Niemand offen.</p>
      )}
      {items.map((p) => (
        <Card
          key={p.userId}
          className="border-border bg-card"
        >
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium">
                {p.displayName}{" "}
                <span className="text-muted-foreground">
                  ({p.role === "guardian" ? "Elternteil" : "Auftraggeber"})
                </span>
              </p>
              {p.email && (
                <a
                  href={`mailto:${p.email}`}
                  className="text-xs text-primary underline"
                >
                  {p.email}
                </a>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={confirm.isPending}
                onClick={() =>
                  confirm.mutate({ userId: p.userId, how: "video" })
                }
              >
                Per Video abgeglichen
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={confirm.isPending}
                onClick={() =>
                  confirm.mutate({ userId: p.userId, how: "in_person" })
                }
              >
                Vor Ort abgeglichen
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
