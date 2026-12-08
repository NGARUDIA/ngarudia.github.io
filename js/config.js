/* =====================================================================================
   config.js — os únicos endereços que a tela precisa. ESTE ARQUIVO É PÚBLICO (vai para o GitHub).
   Pode ter: o endereço do Supabase, a CHAVE PÚBLICA (publishable / anon) e o endereço /exec
   do ajudante. NUNCA coloque aqui: a chave secreta, senha, ID de planilha ou dado de cliente.

   Os valores abaixo são de EXEMPLO. O projeto do Supabase da NG ainda não foi criado.
   Troque os "COLOQUE_AQUI_..." quando o Irving mandar.
   Por que é seguro usar a chave pública: sem login, ela não lê nada (a RLS do banco barra).
   ===================================================================================== */
const CFG = {
  // Supabase → Project Settings → API: "Project URL".
  SUPABASE_URL: 'https://yegkgrmwtnmqccjidwdb.supabase.co',
  // Supabase → Project Settings → API Keys: a "Publishable key" (a chave pública do painel).
  SUPABASE_CHAVE_PUBLICA: 'sb_publishable_6vJnvYHNqOhhiABTNfhnzQ_wJvWK6zn',
  // Endereço /exec do ajudante (Apps Script). Com COLOQUE_AQUI, a tela guarda os arquivos na fila.
  AJUDANTE_URL: 'https://script.google.com/macros/s/AKfycbxLJZma47CkEjiblDfCgSNOqDm_Kh96ZtAvxM6uWgNtr9wYMvKOmdfxw9VR3-YhByO1/exec',
  // Domínio das contas técnicas (tem que ser igual ao public.dominio_conta() do 02-pessoas.sql).
  DOMINIO_CONTA: '@ng-ar.invalid',
  // Mude a cada entrega da tela (aparece embaixo do login), para saber qual versão está aberta.
  VERSAO: '2026-12-07.14',
  // Quem fez o sistema (aparece em "Sobre o sistema"). Preencha quando tiver o contato; vazio some da tela.
  DESENVOLVEDOR: { nome: '', whatsapp: '' }
};
