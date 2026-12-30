-- Notizen aus Sicherheitsabbrüchen standen in gigs.cancellation_reason und waren damit auch für die andere Seite lesbar.
-- 1. als gewöhnliche Meldung ans Team sichern (nichts geht verloren), 2. im Auftrag nur noch "Sicherheitsabbruch" stehen lassen.
-- Mehrfach ausführbar: Nach dem ersten Lauf passt keine Zeile mehr. Erst NACH dem Veröffentlichen der neuen App ausführen.
INSERT INTO public.user_reports (reporter_id, reported_user_id, gig_id, reason, severity, details, created_at)
SELECT g.cancelled_by,
       CASE WHEN g.cancelled_by = g.customer_id THEN g.assigned_helper_id ELSE g.customer_id END,
       g.id, 'other_safety_risk', 'normal',
       'Notiz zum ' || g.cancellation_reason,
       coalesce(g.cancelled_at, now())
FROM public.gigs g
WHERE g.cancellation_reason LIKE 'Sicherheitsabbruch: %'
  AND g.cancelled_by IS NOT NULL AND g.assigned_helper_id IS NOT NULL
  AND g.assigned_helper_id <> g.customer_id;

UPDATE public.gigs SET cancellation_reason = 'Sicherheitsabbruch'
WHERE cancellation_reason LIKE 'Sicherheitsabbruch: %';
