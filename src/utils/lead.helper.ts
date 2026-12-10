import { DiaSemana, LEAD_FORM_RESPOSTA, MotoPropriedade, RaioEntrega } from "../constants/crm.enum.js";

export function normalizarTelefone(telefone: string): string {
  return telefone.replace(/\D/g, "").slice(-15);
}

export function respostaSimNao(valor?: string): boolean | null {
  const normalizado = valor?.trim().toLowerCase();
  if (normalizado === LEAD_FORM_RESPOSTA.SIM) return true;
  if (normalizado === LEAD_FORM_RESPOSTA.NAO || normalizado === LEAD_FORM_RESPOSTA.NAO_SEM_ACENTO) return false;
  return null;
}

export function propriedadeMoto(valor?: string): MotoPropriedade | null {
  const normalizado = valor?.trim().toLowerCase();
  if (normalizado === LEAD_FORM_RESPOSTA.PROPRIA || normalizado === LEAD_FORM_RESPOSTA.PROPRIA_SEM_ACENTO) return MotoPropriedade.PROPRIA;
  if (normalizado === LEAD_FORM_RESPOSTA.ALUGADA) return MotoPropriedade.ALUGADA;
  return null;
}

export function inteiroOuNulo(valor?: string): number | null {
  if (!valor) return null;
  const numero = Number.parseInt(valor.replace(/\D/g, ""), 10);
  return Number.isFinite(numero) && numero <= 32767 ? numero : null;
}

const HORARIO_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const TAXA_ENTREGA_MAXIMA = 100000;

export function horarioOuNulo(valor?: string): string | null {
  const horario = valor?.trim();
  return horario && HORARIO_REGEX.test(horario) ? horario : null;
}

export function valorMonetarioOuNulo(valor?: string): number | null {
  if (!valor) return null;
  let limpo = valor.replace(/[^\d,.]/g, "");
  if (limpo.includes(",")) limpo = limpo.replace(/\./g, "").replace(",", ".");
  const numero = Number.parseFloat(limpo);
  return Number.isFinite(numero) && numero >= 0 && numero < TAXA_ENTREGA_MAXIMA ? Math.round(numero * 100) / 100 : null;
}

export function diasSemanaOuNulo(valor?: string): DiaSemana[] | null {
  if (!valor) return null;
  const informados = new Set(valor.split(",").map((dia) => normalizarTexto(dia).toUpperCase()));
  const dias = Object.values(DiaSemana).filter((dia) => informados.has(dia));
  return dias.length ? dias : null;
}

export function raioEntregaOuNulo(valor?: string): RaioEntrega | null {
  const raio = valor?.trim().toUpperCase();
  return Object.values(RaioEntrega).find((opcao) => opcao === raio) ?? null;
}

export function normalizarTexto(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

export function parseCorpoTextoJson(corpo: string): unknown {
  return corpo.trim() === "" ? {} : JSON.parse(corpo);
}

const ROTULOS_CAMPOS_LEAD: Record<string, string> = {
  nome: "Nome",
  telefone: "Telefone",
  responsavel_id: "Responsável",
  proximo_contato_em: "Próximo contato",
  idade: "Idade",
  cidade: "Cidade",
  bairro: "Bairro",
  modelo_moto: "Moto",
  ano_moto: "Ano da moto",
  cnh_em_dia: "CNH em dia",
  doc_em_dia: "Documento em dia",
  manutencao_em_dia: "Manutenção em dia",
  moto_propria: "Moto própria",
  como_soube: "Como soube",
  empresa: "Empresa",
  segmento: "Segmento",
  entregas_dia: "Entregas por dia",
  area: "Região",
  observacoes: "Observações",
};

const formatadorDataHoraLead = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatarValorEdicao(campo: string, valor: unknown, nomeResponsavel?: string | null): string {
  if (valor === null || valor === undefined || valor === "") return "removido";
  if (campo === "responsavel_id") return nomeResponsavel ?? "alterado";
  if (campo === "proximo_contato_em") return formatadorDataHoraLead.format(new Date(String(valor)));
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  return String(valor);
}

/** Texto legível do histórico de edição, ex.: "Responsável: ANDRE SAID". */
export function descreverEdicaoLead(dados: Record<string, unknown>, nomeResponsavel?: string | null): string {
  return Object.entries(dados)
    .filter(([, valor]) => valor !== undefined)
    .map(([campo, valor]) => `${ROTULOS_CAMPOS_LEAD[campo] ?? campo}: ${formatarValorEdicao(campo, valor, nomeResponsavel)}`)
    .join("\n");
}
