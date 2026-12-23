export const PERMISSIONS = {
    USUARIOS: {
        VER: 'usuarios:ver',
        CRIAR: 'usuarios:criar',
        EDITAR: 'usuarios:editar',
        DELETAR: 'usuarios:deletar',
        STATUS: 'usuarios:status',
    },
    PERFIS: {
        VER: 'perfis:ver',
        CRIAR: 'perfis:criar',
        EDITAR: 'perfis:editar',
        DELETAR: 'perfis:deletar',
    },
    CLIENTES: {
        VER: 'clientes:ver',
        CRIAR: 'clientes:criar',
        EDITAR: 'clientes:editar',
        DELETAR: 'clientes:deletar',
        STATUS: 'clientes:status',
    },
    EMPRESAS: {
        VER: 'empresas:ver',
        CRIAR: 'empresas:criar',
        EDITAR: 'empresas:editar',
        DELETAR: 'empresas:deletar',
        STATUS: 'empresas:status',
    },
    PONTO: {
        ADMIN_VER: 'ponto:admin_ver', // Painel: Ver lista de todos
        ADMIN_CRIAR: 'ponto:admin_criar', // Painel: Inserir atividade manualmente
        ADMIN_EDITAR: 'ponto:admin_editar', // Painel: Corrigir linha
        ADMIN_DELETAR: 'ponto:admin_deletar', // Painel: Excluir linha
        VER_MEU: 'ponto:ver_meu', // App: Ver o próprio espelho de atividade
    },
    CONFIGURACAO: {
        VER: 'configuracoes:ver',
        EDITAR: 'configuracoes:editar',
    },
    OCORRENCIAS: {
        VER: 'ocorrencias:ver',
        CRIAR: 'ocorrencias:criar',
        EDITAR: 'ocorrencias:editar',
        DELETAR: 'ocorrencias:deletar',
        TIPOS: 'ocorrencias:tipos',
    },
    FINANCEIRO: {
        EXTRATO: 'financeiro:extrato',
        FECHAR: 'financeiro:fechar',
        PAGAR: 'financeiro:pagar',
        VER_MEU: 'financeiro:ver_meu', // App: Ver o próprio financeiro
    },
    FERIADOS: {
        VER: 'feriados:ver',
        EDITAR: 'feriados:editar',
    },
    EQUIPAMENTOS: {
        VER: 'equipamentos:ver',
        EDITAR: 'equipamentos:editar',
    },
    CHAMADOS: {
        VER: 'chamados:ver',
        CRIAR: 'chamados:criar',
        STATUS: 'chamados:status',
        DELETAR: 'chamados:deletar',
    },
    CONVENIOS: {
        VER: 'convenios:ver',
        EDITAR: 'convenios:editar',
    },
    FATURAMENTO: {
        VER: 'faturamento:ver',
        EDITAR: 'faturamento:editar',
    },
    DRE: {
        VER: 'dre:ver',
    },
    FLUXO_CAIXA: {
        VER: 'fluxo_caixa:ver',
        EDITAR: 'fluxo_caixa:editar',
    },
    DESPESAS: {
        VER: 'despesas:ver',
        EDITAR: 'despesas:editar',
    },
    RETAGUARDA: {
        VER: 'retaguarda:ver',
        ALOCAR: 'retaguarda:alocar',
    },
    MOVIMENTACOES_AVULSAS: {
        VER: 'movimentacoes_avulsas:ver',
        EDITAR: 'movimentacoes_avulsas:editar',
    },
    CONTAS_BANCARIAS: {
        VER: 'contas_bancarias:ver',
        EDITAR: 'contas_bancarias:editar',
    },
    ANIVERSARIANTES: {
        VER: 'aniversariantes:ver',
    },
    CRM_MOTOBOYS: {
        VER: 'crm_motoboys:ver',
        EDITAR: 'crm_motoboys:editar',
    },
    CRM_CLIENTES: {
        VER: 'crm_clientes:ver',
        EDITAR: 'crm_clientes:editar',
    },
} as const;

export const ROLES = {
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    MOTOBOY: 'motoboy',
    CLIENTE: 'cliente',
} as const;

export const PERFIS_ADMINISTRATIVOS: string[] = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

export const PROTECTED_ROLES_NAMES = [
    ROLES.SUPER_ADMIN,
    ROLES.ADMIN,
    ROLES.CLIENTE,
    ROLES.MOTOBOY
];

// Typescript Magic to convert the object values into a literal Union string
// Ex: "usuarios:ver" | "usuarios:criar" | ...
type ObjectValues<T> = T[keyof T];
export type PermissionKey = ObjectValues<{
    [K in keyof typeof PERMISSIONS]: ObjectValues<typeof PERMISSIONS[K]>;
}>;
