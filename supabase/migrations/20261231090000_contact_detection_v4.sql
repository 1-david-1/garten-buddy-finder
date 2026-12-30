-- Kontaktdaten erkennen: weniger Fehlalarme (Signal, „What apples“), dafür Internetadressen ohne www und Nummern ohne führende Null.
-- Gleiche Muster wie src/lib/contact-detection.ts, gemeinsam pflegen.
CREATE OR REPLACE FUNCTION public.contains_private_contact(_text text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT
    n ~ '[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}'
    OR n ~ '(https?://|www\.)\S+'
    OR n ~ '(\+|\m00)\d[\d\s/()-]{7,}\d'
    OR n ~ '\m0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}'
    OR n ~ '\d{9,}'
    -- einzelne Ziffern mit Trennzeichen: "0 1 7 6 1 2 3 4 5"
    OR n ~ '(\d[\s.*_-]){8,}\d'
    -- Messenger / soziale Netzwerke, auch mit Leetspeak und Trennzeichen (w h a t s a p p, 1nstagram)
    OR n ~ '(^|[^a-z])(w[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7][\s._*-]?[s5$][\s._*-]?[a4@][\s._*-]?p[\s._*-]?p|[t7][\s._*-]?[e3][\s._*-]?l[\s._*-]?[e3][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[s5$][\s._*-]?n[\s._*-]?[a4@][\s._*-]?p[\s._*-]?c[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7]|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@]|[t7][\s._*-]?[i1!|][\s._*-]?k[\s._*-]?[t7][\s._*-]?[o0][\s._*-]?k|d[\s._*-]?[i1!|][\s._*-]?[s5$][\s._*-]?c[\s._*-]?[o0][\s._*-]?r[\s._*-]?d|f[\s._*-]?[a4@][\s._*-]?c[\s._*-]?[e3][\s._*-]?b[\s._*-]?[o0][\s._*-]?[o0][\s._*-]?k|m[\s._*-]?[e3][\s._*-]?[s5$][\s._*-]?[s5$][\s._*-]?[e3][\s._*-]?n[\s._*-]?g[\s._*-]?[e3][\s._*-]?r)($|[^a-z])'
    -- ausgeschriebene Ziffern: "null eins sieben sechs ..." (mindestens 6 in Folge)
    OR n ~ '(^|[^a-zäöüß])((null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)[\s,.\-]+){5,}(null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)($|[^a-zäöüß])'
    -- Handynummer mit beliebigen Trennzeichen
    OR n ~ '(^|[^0-9])0\s?1\s?[567]\d([\s./()–-]{0,3}\d){6,}'
    -- Festnetz in Zweier- oder Dreiergruppen (Uhrzeiten wie 0800-1000 nicht)
    OR n ~ '(^|[^0-9.,:])0[2-9]\d{2,3}[\s/)–-]{1,3}\d{2,3}([\s/-]?\d{2,3}){2,3}($|[^0-9.:,])'
    -- null, dann mindestens 7 weitere Ziffern, auch gemischt oder zusammengeschrieben
    OR n ~ '(^|[^a-zäöüß])(null|zero)[\s,.-]*((null|eins|zwei|zwo|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|\d)[\s,.-]*){7,}'
    -- bekannte Mail-Anbieter ohne @
    OR n ~ '(^|[^a-z])(gmail|googlemail|gmx|outlook|hotmail|icloud|yahoo|posteo|t-online|web)\s*(\.|\(?(punkt|dot)\)?)\s*(com|de|net|ch|at)($|[^a-z])'
    OR n ~ '(^|[^a-z])(gmail|googlemail|gmx|hotmail|icloud)\s+(com|de|net)($|[^a-z])'
    -- Messenger, die oben fehlen
    OR n ~ 'whatsapp|whatapp|whats\s?app?($|[^a-z])|threema|instagramm|telegramm\s*[:@]|(^|[^a-z])snap($|[^a-z])|(^|[^a-z])(ig|tg)\s*[:@]|(^|[^a-z])t\.me/'
    -- Signal nur als Messenger ("auf Signal", "Signal-Gruppe", "s i g n a l"), nicht als Zeichen ("gib mir ein Signal")
    OR n ~ '(^|[^a-zäöüß])(auf|über|ueber|via|per|bei|hast du|habe|nutze|nutzt du|on|use|have)\s+signal($|[^a-zäöüß])|(^|[^a-z])signal[\s-]?(app|messenger|gruppe|nummer|number)|(^|[^a-z])signal\s*[:@]|^\s*signal[\s?!.]*$'
    OR n ~ '(^|[^a-z])(s[\s._*-]+i[\s._*-]+g[\s._*-]+n[\s._*-]+a[\s._*-]+l|[5$][i1!|]gn[a4@]l|s[1!|]gn[a4@]l|sign[4@]l)($|[^a-z])'
    -- Internetadresse ohne www: "max-garten.de"
    OR n ~ '(^|[^a-z0-9äöüß@.-])[a-z0-9äöüß-]{2,}\.(de|com|net|org|eu|shop|biz)($|[^a-z0-9äöüß])'
    -- Handynummer ohne führende Null: "176 1234 5678"
    OR n ~ '(^|[^0-9.,])1[567]\d[\s/-]{0,3}\d{3,4}[\s/-]?\d{4}($|[^0-9])'
  FROM (SELECT public.normalize_contact_text(_text) AS n) s
$$;
