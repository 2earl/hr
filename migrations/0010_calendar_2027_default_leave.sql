-- WP-20: data migration for organizations already in HR.
-- 1. Turkey's 2027 Eid and public holidays (Diyanet dinî günler takvimi), so leave in 2027 never
--    counts them. Organizations that set HR up from now on get them at setup.
-- 2. An annual leave type (14 days, İş Kanunu md. 53 minimum) for organizations with no leave
--    type yet, so people can ask for leave without anyone adding one by hand.

WITH h(date, name, kind) AS (VALUES
  ('2027-01-01', 'Yılbaşı', 'national'),
  ('2027-03-09', 'Ramazan Bayramı 1. Gün', 'religious_eid'),
  ('2027-03-10', 'Ramazan Bayramı 2. Gün', 'religious_eid'),
  ('2027-03-11', 'Ramazan Bayramı 3. Gün', 'religious_eid'),
  ('2027-04-23', 'Ulusal Egemenlik ve Çocuk Bayramı', 'national'),
  ('2027-05-01', 'Emek ve Dayanışma Günü', 'national'),
  ('2027-05-16', 'Kurban Bayramı 1. Gün', 'religious_eid'),
  ('2027-05-17', 'Kurban Bayramı 2. Gün', 'religious_eid'),
  ('2027-05-18', 'Kurban Bayramı 3. Gün', 'religious_eid'),
  ('2027-07-15', 'Demokrasi ve Millî Birlik Günü', 'national'),
  ('2027-08-30', 'Zafer Bayramı', 'national'),
  ('2027-10-29', 'Cumhuriyet Bayramı', 'national'),
  ('2027-05-19', 'Kurban Bayramı 4. Gün · Atatürk’ü Anma, Gençlik ve Spor Bayramı', 'religious_eid')
)
INSERT OR IGNORE INTO org_holidays (id, org_id, date, name, kind, created_at)
SELECT 'hol_' || lower(hex(randomblob(9))), o.id, h.date, h.name, h.kind, CAST(strftime('%s', 'now') AS INTEGER)
FROM orgs o CROSS JOIN h;

INSERT INTO leave_policies (id, org_id, name, leave_type, annual_days, requires_approval, created_at)
SELECT 'lp_' || lower(hex(randomblob(9))), o.id, 'Yıllık izin', 'annual', 14, 1, CAST(strftime('%s', 'now') AS INTEGER)
FROM orgs o
WHERE NOT EXISTS (SELECT 1 FROM leave_policies lp WHERE lp.org_id = o.id);
