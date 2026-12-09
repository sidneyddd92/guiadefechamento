/**
 * Guia de Fechamento — servidor (Google Apps Script)
 *
 * Guarda o FAQ Tasks 99, as dúvidas dos analistas e as conversas numa Planilha Google,
 * e os prints numa pasta do Google Drive. As duas são criadas sozinhas na primeira vez
 * que o app é aberto (ou quando você roda a função `configurar` no editor).
 *
 * Publicação recomendada: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  ·  Quem pode acessar: qualquer pessoa no domínio da empresa
 * Assim a planilha e a pasta ficam só com você, e cada pessoa é identificada pelo e-mail de trabalho.
 */

/** Muda a cada atualização: a página confere se o servidor é da mesma versão que ela. */
const VERSAO = '5';
/** Muda quando a planilha ganha abas ou colunas novas: o app recria o que faltar sozinho. */
const ESQUEMA = '2';

const ABAS = {
  faq:       { nome: 'FAQ',       colunas: ['id', 'titulo', 'tarefa', 'demanda', 'status', 'situacao', 'passos', 'obs', 'atualizado', 'autor', 'duvidaId'] },
  duvidas:   { nome: 'Duvidas',   colunas: ['id', 'criadoEm', 'autor', 'tarefa', 'demanda', 'refId', 'oQueAconteceu', 'oQueVerificou', 'anexos', 'status', 'atualizadoEm', 'faqId'] },
  mensagens: { nome: 'Mensagens', colunas: ['id', 'duvidaId', 'criadoEm', 'autor', 'texto', 'anexos'] },
  gestao:    { nome: 'Gestao',    colunas: ['email', 'observacao'] },
  feedback:  { nome: 'Feedback',  colunas: ['id', 'criadoEm', 'autor', 'tipo', 'contexto', 'texto', 'status'] }
};
const TIPOS_FEEDBACK = ['Sugestão', 'Erro no guia', 'Ideia nova', 'Outro'];
const STATUS_FEEDBACK = ['novo', 'lido', 'resolvido'];
const STATUS_FAQ = ['analise', 'respondida'];
const STATUS_DUVIDA = ['em_analise', 'respondida', 'encerrada']; // 'nova' só existe em dúvidas antigas e conta como Em análise
const TIPOS_IMAGEM = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_ANEXOS = 3;
const MAX_BYTES = 5 * 1024 * 1024;

/* ---------- página ---------- */

function doGet() {
  configurarSeNecessario_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Guia de Fechamento')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- configuração ---------- */

/** Rode uma vez pelo editor (botão Executar) para criar a planilha e a pasta e autorizar o app. */
function configurar() {
  const props = PropertiesService.getScriptProperties();
  let planilha;
  const idPlanilha = props.getProperty('PLANILHA_ID');
  if (idPlanilha) {
    planilha = SpreadsheetApp.openById(idPlanilha);
  } else {
    planilha = SpreadsheetApp.create('Guia de Fechamento - Dados');
    props.setProperty('PLANILHA_ID', planilha.getId());
  }
  Object.keys(ABAS).forEach(function (chave) {
    const def = ABAS[chave];
    let aba = planilha.getSheetByName(def.nome);
    if (!aba) aba = planilha.insertSheet(def.nome);
    if (aba.getLastRow() === 0) {
      // texto puro: impede o Sheets de transformar datas e IDs em outros formatos
      aba.getRange(1, 1, aba.getMaxRows(), def.colunas.length).setNumberFormat('@');
      aba.appendRow(def.colunas);
      aba.setFrozenRows(1);
    }
  });
  const padrao = planilha.getSheetByName('Sheet1') || planilha.getSheetByName('Página1');
  if (padrao && planilha.getSheets().length > 1) planilha.deleteSheet(padrao);

  if (!props.getProperty('PASTA_ID')) {
    props.setProperty('PASTA_ID', DriveApp.createFolder('Guia de Fechamento - Prints').getId());
  }
  const dono = Session.getEffectiveUser().getEmail();
  if (dono && !linhas_('gestao').some(function (g) { return normal_(g.email) === normal_(dono); })) {
    adicionar_('gestao', { email: dono, observacao: 'Responsável pelo app' });
  }
  props.setProperty('ESQUEMA', ESQUEMA);
  Logger.log('Planilha: ' + planilha.getUrl());
  return planilha.getUrl();
}

function configurarSeNecessario_() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PLANILHA_ID') || !props.getProperty('PASTA_ID') || props.getProperty('ESQUEMA') !== ESQUEMA) configurar();
}

/* ---------- planilha ---------- */

function aba_(chave) {
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  let aba = SpreadsheetApp.openById(id).getSheetByName(ABAS[chave].nome);
  if (!aba) { // aba apagada ou ainda não criada: recria as que faltarem
    configurar();
    aba = SpreadsheetApp.openById(id).getSheetByName(ABAS[chave].nome);
  }
  return aba;
}

function linhas_(chave) {
  const valores = aba_(chave).getDataRange().getValues();
  const colunas = ABAS[chave].colunas;
  return valores.slice(1).filter(function (l) { return l.join('') !== ''; }).map(function (l) {
    const obj = {};
    colunas.forEach(function (c, i) {
      const v = l[i];
      obj[c] = v instanceof Date ? v.toISOString() : (v === null || v === undefined ? '' : String(v));
    });
    return obj;
  });
}

function adicionar_(chave, obj) {
  aba_(chave).appendRow(ABAS[chave].colunas.map(function (c) { return obj[c] === undefined ? '' : String(obj[c]); }));
  return obj;
}

function linhaDoId_(chave, id) {
  const ids = aba_(chave).getDataRange().getValues().map(function (l) { return String(l[0]); });
  const i = ids.indexOf(String(id));
  return i < 1 ? -1 : i + 1; // número da linha na planilha (1 = cabeçalho)
}

function atualizar_(chave, id, alteracoes) {
  const linha = linhaDoId_(chave, id);
  if (linha < 0) throw new Error('Registro não encontrado.');
  const colunas = ABAS[chave].colunas;
  const intervalo = aba_(chave).getRange(linha, 1, 1, colunas.length);
  const atual = intervalo.getValues()[0];
  const nova = colunas.map(function (c, i) { return alteracoes[c] === undefined ? atual[i] : String(alteracoes[c]); });
  intervalo.setValues([nova]);
}

function excluir_(chave, id) {
  const linha = linhaDoId_(chave, id);
  if (linha > 0) aba_(chave).deleteRow(linha);
}

/* ---------- pessoas ---------- */

function normal_(email) { return String(email || '').trim().toLowerCase(); }

function eu_() {
  const email = normal_(Session.getActiveUser().getEmail());
  if (!email) throw new Error('Não foi possível identificar o seu e-mail. Entre com a conta de trabalho.');
  return email;
}

let listaGestao_ = null; // lida uma vez por chamada
function ehGestao_(email) {
  if (email === normal_(Session.getEffectiveUser().getEmail())) return true;
  if (!listaGestao_) listaGestao_ = linhas_('gestao').map(function (g) { return normal_(g.email); });
  return listaGestao_.indexOf(email) >= 0;
}

function ehDono_(email) { return email === normal_(Session.getEffectiveUser().getEmail()); }

function exigirGestao_() {
  const email = eu_();
  if (!ehGestao_(email)) throw new Error('Apenas a Gestão pode fazer isso.');
  return email;
}

function comTrava_(fn) {
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try { return fn(); } finally { trava.releaseLock(); }
}

function agora_() { return new Date().toISOString(); }
function novoId_() { return Utilities.getUuid().slice(0, 8); }
function texto_(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 5000); }

/* ---------- anexos (prints) ---------- */

function salvarAnexos_(arquivos, prefixo) {
  arquivos = arquivos || [];
  if (arquivos.length > MAX_ANEXOS) throw new Error('Envie no máximo ' + MAX_ANEXOS + ' prints por vez.');
  const pasta = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('PASTA_ID'));
  return arquivos.map(function (a, i) {
    if (TIPOS_IMAGEM.indexOf(a.type) < 0) throw new Error('O print precisa ser uma imagem (PNG, JPG, GIF ou WEBP).');
    const bytes = Utilities.base64Decode(a.data);
    if (bytes.length > MAX_BYTES) throw new Error('Cada print pode ter no máximo 5 MB.');
    const nome = prefixo + '-' + (i + 1) + '-' + texto_(a.name, 80).replace(/[^\w.\-]+/g, '_');
    return pasta.createFile(Utilities.newBlob(bytes, a.type, nome)).getId();
  });
}

function idsAnexos_(valor) { return String(valor || '').split(',').filter(Boolean); }

/* ---------- dados para a página ---------- */

function dadosIniciais() {
  configurarSeNecessario_();
  const email = eu_();
  const gestao = ehGestao_(email);
  return {
    versao: VERSAO,
    eu: { email: email, gestao: gestao, dono: ehDono_(email) },
    faq: linhas_('faq').map(faqParaCliente_),
    duvidas: duvidasVisiveis_(email, gestao)
  };
}

function faqParaCliente_(f) {
  return { id: f.id, titulo: f.titulo, tarefa: f.tarefa, demanda: f.demanda, status: f.status, situacao: f.situacao,
    passos: String(f.passos || '').split('\n').filter(Boolean), obs: f.obs, atualizado: f.atualizado, duvidaId: f.duvidaId };
}

function duvidasVisiveis_(email, gestao) {
  // todos da empresa veem as dúvidas da equipe (só leitura); apenas a Gestão responde
  return linhas_('duvidas')
    .map(function (d) { d.anexos = idsAnexos_(d.anexos); return d; })
    .sort(function (a, b) { return String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)); });
}

function listarDuvidas() {
  const email = eu_();
  return duvidasVisiveis_(email, ehGestao_(email));
}

function podeVerDuvida_(d, email) { return !!d && !!email; }

function conversa(duvidaId) {
  const email = eu_();
  const d = linhas_('duvidas').filter(function (x) { return x.id === String(duvidaId); })[0];
  if (!podeVerDuvida_(d, email)) throw new Error('Dúvida não encontrada.');
  d.anexos = idsAnexos_(d.anexos);
  const msgs = linhas_('mensagens').filter(function (m) { return m.duvidaId === d.id; })
    .map(function (m) { m.anexos = idsAnexos_(m.anexos); m.daGestao = ehGestao_(normal_(m.autor)) && normal_(m.autor) !== normal_(d.autor); return m; })
    .sort(function (a, b) { return String(a.criadoEm).localeCompare(String(b.criadoEm)); });
  return { duvida: d, mensagens: msgs };
}

/** Devolve um print como dados. Só entrega arquivos enviados por este app (nunca outro arquivo do Drive do dono). */
function anexo(fileId) {
  eu_();
  fileId = String(fileId);
  const ids = {};
  linhas_('duvidas').forEach(function (d) { idsAnexos_(d.anexos).forEach(function (a) { ids['f' + a] = true; }); });
  linhas_('mensagens').forEach(function (m) { idsAnexos_(m.anexos).forEach(function (a) { ids['f' + a] = true; }); });
  if (!ids['f' + fileId]) throw new Error('Print não encontrado.');
  const blob = DriveApp.getFileById(fileId).getBlob();
  return { tipo: blob.getContentType(), dados: Utilities.base64Encode(blob.getBytes()) };
}

/* ---------- ações dos analistas ---------- */

function enviarDuvida(p) {
  const email = eu_();
  p = p || {};
  const duvida = {
    id: novoId_(), criadoEm: agora_(), autor: email, tarefa: texto_(p.tarefa, 120), demanda: texto_(p.demanda, 120),
    refId: texto_(p.refId, 120), oQueAconteceu: texto_(p.oQueAconteceu), oQueVerificou: texto_(p.oQueVerificou),
    anexos: '', status: 'em_analise', atualizadoEm: '', faqId: ''
  };
  if (!duvida.tarefa || !duvida.oQueAconteceu) throw new Error('Preencha a tarefa e o que aconteceu.');
  duvida.anexos = salvarAnexos_(p.anexos, 'duvida-' + duvida.id).join(',');
  duvida.atualizadoEm = duvida.criadoEm;
  comTrava_(function () { adicionar_('duvidas', duvida); });
  duvida.anexos = idsAnexos_(duvida.anexos);
  return duvida;
}

/**
 * Resposta da Gestão. A dúvida passa para Respondida e, salvo se `incluirFaq` for false,
 * a pergunta e esta resposta entram (ou são atualizadas) no FAQ como Respondida.
 */
function enviarMensagem(duvidaId, textoMsg, arquivos, incluirFaq) {
  const email = exigirGestao_();
  const d = linhas_('duvidas').filter(function (x) { return x.id === String(duvidaId); })[0];
  if (!podeVerDuvida_(d, email)) throw new Error('Dúvida não encontrada.');
  const t = texto_(textoMsg);
  if (!t && !(arquivos && arquivos.length)) throw new Error('Escreva uma mensagem ou anexe um print.');
  const msg = { id: novoId_(), duvidaId: d.id, criadoEm: agora_(), autor: email, texto: t, anexos: '' };
  msg.anexos = salvarAnexos_(arquivos, 'msg-' + msg.id).join(',');
  comTrava_(function () {
    adicionar_('mensagens', msg);
    const alt = { atualizadoEm: msg.criadoEm };
    if (d.status !== 'encerrada') alt.status = 'respondida';
    if (incluirFaq !== false && t) {
      const passos = t.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
      const existente = d.faqId && linhaDoId_('faq', d.faqId) > 0;
      if (existente) {
        // a resposta mais recente passa a ser o "Como proceder" da pergunta no FAQ
        atualizar_('faq', d.faqId, { passos: passos, status: 'respondida', atualizado: agora_().slice(0, 10), autor: email });
      } else {
        const titulo = String(d.oQueAconteceu).split('\n')[0].slice(0, 160);
        const faq = { id: novoId_(), titulo: titulo, tarefa: d.tarefa, demanda: d.demanda, status: 'respondida',
          situacao: [d.oQueAconteceu, d.oQueVerificou ? 'O que já foi verificado: ' + d.oQueVerificou : ''].filter(Boolean).join('\n\n'),
          passos: passos, obs: '', atualizado: agora_().slice(0, 10), autor: email, duvidaId: d.id };
        adicionar_('faq', faq);
        alt.faqId = faq.id;
      }
    }
    atualizar_('duvidas', d.id, alt);
  });
  const r = conversa(d.id);
  r.faq = linhas_('faq').map(faqParaCliente_);
  return r;
}

/* ---------- ações da Gestão ---------- */

function mudarStatusDuvida(duvidaId, status) {
  exigirGestao_();
  if (STATUS_DUVIDA.indexOf(status) < 0) throw new Error('Status inválido.');
  comTrava_(function () { atualizar_('duvidas', duvidaId, { status: status, atualizadoEm: agora_() }); });
  return conversa(duvidaId);
}

function salvarFaq(e) {
  const email = exigirGestao_();
  e = e || {};
  const passos = (e.passos || []).map(function (p) { return texto_(p, 1000); }).filter(Boolean);
  const item = {
    id: e.id || novoId_(), titulo: texto_(e.titulo, 200), tarefa: texto_(e.tarefa, 120), demanda: texto_(e.demanda, 120),
    status: STATUS_FAQ.indexOf(e.status) >= 0 ? e.status : 'analise', situacao: texto_(e.situacao), passos: passos.join('\n'),
    obs: texto_(e.obs), atualizado: agora_().slice(0, 10), autor: email, duvidaId: texto_(e.duvidaId, 40)
  };
  if (!item.titulo || !item.situacao) throw new Error('Preencha o título e a situação.');
  if (item.status === 'respondida' && !passos.length) throw new Error('Para publicar como Respondida, escreva o passo a passo.');
  comTrava_(function () {
    if (e.id && linhaDoId_('faq', e.id) > 0) atualizar_('faq', e.id, item); else adicionar_('faq', item);
    if (item.duvidaId && linhaDoId_('duvidas', item.duvidaId) > 0) {
      const alt = { faqId: item.id, atualizadoEm: agora_() };
      if (item.status === 'respondida') alt.status = 'respondida';
      atualizar_('duvidas', item.duvidaId, alt);
    }
  });
  return linhas_('faq').map(faqParaCliente_);
}

function excluirFaq(id) {
  exigirGestao_();
  comTrava_(function () { excluir_('faq', id); });
  return linhas_('faq').map(faqParaCliente_);
}

/* ---------- feedback sobre o guia (só o responsável pelo app lê) ---------- */

function enviarFeedback(f) {
  const email = eu_();
  f = f || {};
  const item = {
    id: novoId_(), criadoEm: agora_(),
    autor: f.anonimo ? '' : email, // anônimo: o e-mail não é gravado
    tipo: TIPOS_FEEDBACK.indexOf(f.tipo) >= 0 ? f.tipo : 'Outro',
    contexto: texto_(f.contexto, 200), texto: texto_(f.texto), status: 'novo'
  };
  if (!item.texto) throw new Error('Escreva o seu comentário.');
  comTrava_(function () { adicionar_('feedback', item); });
  return true;
}

function listarFeedback() {
  if (!ehDono_(eu_())) throw new Error('Só o responsável pelo app vê o feedback.');
  return linhas_('feedback').sort(function (a, b) { return String(b.criadoEm).localeCompare(String(a.criadoEm)); });
}

function mudarStatusFeedback(id, status) {
  if (!ehDono_(eu_())) throw new Error('Só o responsável pelo app vê o feedback.');
  if (STATUS_FEEDBACK.indexOf(status) < 0) throw new Error('Status inválido.');
  comTrava_(function () { atualizar_('feedback', id, { status: status }); });
  return listarFeedback();
}
