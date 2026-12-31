-- Geheimer Mindestpreis und PLZ von Angeboten sind über die Datenschnittstelle nicht mehr lesbar.
-- ERST NACH dem Veröffentlichen der neuen App ausführen: Die alte App liest noch alle Spalten und zeigt sonst keine Angebote mehr an.
-- Die neue App liest diese beiden Spalten über den Server und gibt sie nur an den Helfer selbst heraus.
REVOKE SELECT ON public.service_listings FROM authenticated;
GRANT SELECT (id, helper_id, title, description, service_type, listing_type, price_cents, start_price_cents, current_price_cents,
  buy_now_price_cents, auction_end_time, min_bid_increment_cents, status, location, photos, created_at, updated_at)
  ON public.service_listings TO authenticated;
