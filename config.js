// URL pública do projeto Versatille Eventos
// A Publishable key é pública e pode ser usada no navegador.
// NUNCA coloque aqui uma Secret key/service_role.
//
// Fluxo atual: se houver chave salva no aparelho (localStorage), ela é usada.
// Senão, abre a tela de configuração inicial (setup) para colar a chave —
// uma única vez por aparelho.
//
// PRODUÇÃO (recomendado pelo dono): embutir a Publishable key abaixo,
// trocando "" pela chave pública sb_publishable_... copiada do Supabase.
// Isso elimina o setup por aparelho sem vazar nenhum segredo.
window.SUPABASE_CONFIG = {
  url: "https://iushyeftqcuwkmxvgqtt.supabase.co",
  anonKey: localStorage.getItem("versatille_publishable_key") || ""
};
