CREATE UNIQUE INDEX IF NOT EXISTS idx_ativmob_events_unico_por_loja
  ON public.ativmob_webhook_events (COALESCE(store_cnpj, ''), event_id)
  WHERE event_id IS NOT NULL;
