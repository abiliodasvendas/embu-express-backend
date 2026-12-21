import { IndicadoresCaixaDTO } from "./caixa.dto.js";

export interface PontoFluxoDiaDTO {
  dia: number;
  data: string;
  entradas_projetadas: number;
  entradas_realizadas: number;
  saidas_projetadas: number;
  saidas_realizadas: number;
  saldo_projetado_acumulado: number;
  saldo_realizado_acumulado: number;
  eventos: string[];
}

export interface FluxoCaixaDTO {
  periodo: { mes: number; ano: number };
  empresa_id: number | null;
  indicadores: IndicadoresCaixaDTO;
  saldo_retido_convenios: number;
  curva_diaria: PontoFluxoDiaDTO[];
  config_dias: {
    dia_salarios: number;
    dia_vales: number;
  };
}
