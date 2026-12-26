import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

/** Fragen zum Aufklappen, jede als eigene Karte. Die offene Karte wird farbig. */
export function FoldCards({ items }: { items: { id: string; q: string; a: string }[] }) {
  return (
    <Accordion type="single" collapsible className="w-full space-y-3">
      {items.map((i) => (
        <AccordionItem
          key={i.id}
          value={i.id}
          className="rounded-2xl border-2 border-border bg-card px-4 transition-colors data-[state=open]:border-primary data-[state=open]:bg-success-soft sm:px-5"
        >
          <AccordionTrigger className="py-4 text-left text-base font-semibold hover:no-underline [&>svg]:size-5 [&>svg]:text-primary">
            {i.q}
          </AccordionTrigger>
          <AccordionContent className="max-w-2xl pb-5 text-base leading-relaxed">{i.a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
