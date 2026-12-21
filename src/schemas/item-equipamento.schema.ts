import { z } from "zod";

const DATA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const categoriaItemSchema = z.object({
  nome: z.string().min(2, "O nome da categoria deve ter pelo menos 2 caracteres"),
});

export const itemEquipamentoSchema = z.object({
  nome: z.string().min(2, "O nome do item deve ter pelo menos 2 caracteres"),
  categoria_id: z.number().int("Selecione uma categoria válida"),
  ativo: z.boolean().optional().default(true),
});

export const associarItemSchema = z.object({
  colaborador_id: z.string().uuid("Selecione um colaborador válido"),
  itens_ids: z.array(z.number().int()).min(1, "Selecione ao menos um item para alocar"),
  data_alocacao: z.string().regex(DATA_ISO_REGEX, "Data deve estar no formato YYYY-MM-DD"),
  observacao: z.string().optional().nullable(),
});

export const devolverItemSchema = z.object({
  data_devolucao: z.string().regex(DATA_ISO_REGEX, "Data deve estar no formato YYYY-MM-DD"),
  observacao_devolucao: z.string().optional().nullable(),
});
