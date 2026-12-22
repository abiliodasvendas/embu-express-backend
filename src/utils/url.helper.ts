const TEXTO_OCULTO = "***";
const TOKEN_NO_CAMINHO = /(\/convenios\/public\/|\/public\/c\/)[^/?#]+/g;
const PARAMETRO_SENSIVEL = /([?&](?:token|access_token|refresh_token|password|senha|cpf)=)[^&#]*/gi;

export function limparUrl(url: string): string {
  return url
    .replace(TOKEN_NO_CAMINHO, `$1${TEXTO_OCULTO}`)
    .replace(PARAMETRO_SENSIVEL, `$1${TEXTO_OCULTO}`);
}
