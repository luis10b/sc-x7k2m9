-- Die Funktion «benachrichtige» braucht Zugriff auf die zwei neuen Tabellen.
grant select on public.cron_geheimnis to service_role;
grant select, update on public.erinnerung to service_role;
