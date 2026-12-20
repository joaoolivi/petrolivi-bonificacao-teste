/* App de teste · Plano de Bonificação dos Motoristas · Petrolivi TRR
   Dois modos:
   - Demonstração: dados fictícios guardados só neste aparelho.
   - Supabase: liga no projeto do João (URL + chave anon public). Quem protege os dados é o RLS do banco. */
(function () {
  'use strict';

  const SUPABASE_JS = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js',
    'https://unpkg.com/@supabase/supabase-js@2.120.1/dist/umd/supabase.js'
  ];
  const CHAVE_CONFIG = 'bonif_config_v1';
  const CHAVE_DEMO = 'bonif_demo_v1';
  const CHAVE_VER_COMO = 'bonif_ver_como_v1';

  const ITENS = [
    { id: 'pneus', nome: 'Pneus (calibragem e desgaste)', seg: true },
    { id: 'cinto', nome: 'Cinto de segurança', seg: true },
    { id: 'extintor', nome: 'Extintor (carga e validade)', seg: true },
    { id: 'freios', nome: 'Freios', seg: true },
    { id: 'luzes', nome: 'Luzes e setas', seg: true },
    { id: 'kit_emergencia', nome: 'Kit de emergência', seg: true },
    { id: 'vazamentos', nome: 'Vazamentos (óleo, combustível)', seg: true },
    { id: 'documentos', nome: 'Documentos do veículo', seg: false },
    { id: 'limpeza_interna', nome: 'Limpeza da cabine', seg: false },
    { id: 'limpeza_externa', nome: 'Limpeza externa', seg: false }
  ];
  const NOME_ITEM = Object.fromEntries(ITENS.map(i => [i.id, i.nome]));

  const TIPOS_INFRACAO = [
    'Limite operacional / interstício', 'Álcool e drogas', 'Cinto de segurança', 'Celular e direção',
    'Comboio / distância', 'Fumar no veículo', 'Má conduta', 'Carona não autorizada', 'EPIs',
    'Comportamento', 'Desvio de rota', 'Paradas não autorizadas', 'Acidente leve', 'Acidente grave',
    'Não reportar ocorrência', 'Outra'
  ];
  const STATUS_COMP = {
    aberta: ['Aberta para lançamentos', ''],
    em_aprovacao: ['Com a Diretoria para aprovar', 'warn'],
    aprovada: ['Aprovada', 'ac'],
    publicada: ['Publicada aos motoristas', 'ok']
  };
  const STATUS_INFR = { registrada: 'Registrada', em_defesa: 'Em defesa', procedente: 'Procedente', improcedente: 'Improcedente' };
  const PAPEL_NOME = { motorista: 'Motorista', borracheiro: 'Borracheiro', oficina: 'Oficina', escritorio: 'Escritório', diretoria: 'Diretoria' };
  const TABELA = { tipos: 'tipos_veiculo' };

  const TELAS_POR_PAPEL = {
    motorista: ['meu_mes', 'checklist', 'viagem', 'avisos'],
    borracheiro: ['calibragem', 'pneus', 'avisos'],
    oficina: ['formularios', 'registros', 'defeitos', 'avisos'],
    escritorio: ['painel', 'diarios', 'importar', 'infracoes', 'defeitos', 'registros', 'cadastro', 'rotas', 'avisos'],
    diretoria: ['painel', 'aprovar', 'diarios', 'importar', 'infracoes', 'defeitos', 'registros', 'cadastro', 'rotas', 'regua', 'avisos']
  };
  const NOME_TELA = {
    meu_mes: 'Meu mês', checklist: 'Checklist', avisos: 'Avisos', calibragem: 'Calibragem', pneus: 'Pneus com defeito',
    painel: 'Painel', aprovar: 'Aprovação', importar: 'Importar', infracoes: 'Infrações', defeitos: 'Defeitos',
    cadastro: 'Placas e motoristas', rotas: 'Rotas', regua: 'Régua', formularios: 'Checklists', registros: 'Registros',
    viagem: 'Viagens', diarios: 'Diários de viagem'
  };
  // Tabelas dos arquivos 04 e 05: se ainda não foram rodados no Supabase, o app segue sem elas
  const TABELAS_EXTRA = ['checklist_modelos', 'checklist_itens', 'checklist_registros', 'layouts', 'layout_eixos', 'layout_posicoes', 'pneus', 'calibragem_pneus', 'vinculos_historico', 'diarios_viagem', 'diario_notas', 'cadastros_motorista', 'carregamentos_rodotrem', 'motorista_apelidos'];
  const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const nomeDefeito = d => d.item_nome || NOME_ITEM[d.item] || d.item;

  // ---------------- utilidades ----------------
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const h = v => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => (v === null || v === undefined || v === '' ? 0 : Number(v)) || 0;
  const reais = v => num(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const n1 = (v, d) => num(v).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const pts = v => n1(v, Number.isInteger(Math.round(num(v) * 10) / 10) ? 0 : 1);
  // arquivo 09: o que o motorista deixou de mandar (calculado dos próprios campos, igual ao banco)
  const tem09 = v => v !== null && v !== undefined && v !== '';
  const faltasDiario = x => [!tem09(x.foto_km_saida) ? 'foto_km_saida' : '', tem09(x.km_chegada) && !tem09(x.foto_km_chegada) ? 'foto_km_chegada' : ''].filter(Boolean);
  const faltasNota = n => (!n.entregue_em ? [] : [!tem09(n.litros) ? 'litros' : '', !tem09(n.foto_canhoto) ? 'foto_canhoto' : ''].filter(Boolean));
  const FOTO_EX = 'demo/exemplo.svg';
  // ---- cadastro do motorista (arquivo 10): nome completo, celular, e-mail e senha ----
  const soDigitos = s => String(s || '').replace(/\D/g, '');
  const limparCelular = s => { const d = soDigitos(s); return /^55\d{10,11}$/.test(d) ? d.slice(2) : d; };
  const fmtCel = s => {
    const d = limparCelular(s);
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return d;
  };
  const limparNome = s => String(s || '').replace(/\s+/g, ' ').trim();
  function validarPessoa(v, comSenha) {
    const nome = limparNome(v.nome), celular = limparCelular(v.celular), email = String(v.email || '').trim().toLowerCase();
    if (nome.split(' ').filter(p => p.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 2).length < 2) throw new Error('Escreva o nome completo, com nome e sobrenome');
    if (!/^[1-9][1-9]9\d{8}$/.test(celular)) throw new Error('Escreva o celular com DDD, por exemplo (94) 99123-4567');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Confira o e-mail');
    if (comSenha) {
      if (String(v.senha || '').length < 8) throw new Error('A senha precisa de pelo menos 8 caracteres');
      if (v.senha !== v.senha2) throw new Error('As duas senhas não são iguais');
    }
    return { nome, celular, email };
  }
  function traduzirAuth(m) {
    m = String(m || '');
    if (/already registered|already been registered|already exists/i.test(m)) return 'Esse e-mail já tem cadastro. Use Entrar ou Esqueci a senha.';
    if (/rate limit|too many/i.test(m)) return 'Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo.';
    if (/password should|at least|weak/i.test(m)) return 'A senha precisa de pelo menos 8 caracteres.';
    if (/signups? not allowed|signup.*disabled/i.test(m)) return 'O cadastro pelo app está desligado no Supabase. Fale com o escritório.';
    if (/different from the old|same password/i.test(m)) return 'A senha nova precisa ser diferente da antiga.';
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha não conferem';
    if (/Email not confirmed/i.test(m)) return 'Confirme o seu e-mail antes: abra o link que chegou na sua caixa de entrada.';
    if (/invalid.*email|email.*invalid/i.test(m)) return 'Confira o e-mail';
    if (/motoristas_email_unico/i.test(m)) return 'Esse e-mail já está no cadastro de outro motorista';
    return m;
  }
  const dataBR = iso => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  const somarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // dia de um carimbo de hora no horário de Brasília (igual ao banco: at time zone 'America/Sao_Paulo')
  const dataSP = ts => { if (!ts) return null; const t = new Date(ts); if (isNaN(t)) return String(ts).slice(0, 10); return new Date(t.getTime() - 3 * 3600000).toISOString().slice(0, 10); };
  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() :
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const clone = o => JSON.parse(JSON.stringify(o));
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } }

  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.style.display = 'none'; }, ms || 3500);
  }
  function abrirDialogo(titulo, html, ligar) {
    const d = $('#dlg'); $('#dlg-tit').textContent = titulo; $('#dlg-corpo').innerHTML = html;
    if (ligar) ligar($('#dlg-corpo'));
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  function fecharDialogo() { const d = $('#dlg'); if (d.close) d.close(); else d.removeAttribute('open'); }
  // Pergunta na própria página (o confirm do navegador não funciona em todo lugar)
  function perguntar(texto, sim) {
    return new Promise(ok => {
      let resp = false;
      const d = $('#dlg');
      const fim = () => { d.removeEventListener('close', fim); ok(resp); };
      d.addEventListener('close', fim);
      abrirDialogo('Confirmar', `<p>${h(texto)}</p><div class="acoes"><button class="btn pri" type="button" id="p-sim">${h(sim || 'Sim')}</button><button class="btn" type="button" id="p-nao">Cancelar</button></div>`, c => {
        $('#p-sim', c).onclick = () => { resp = true; fecharDialogo(); };
        $('#p-nao', c).onclick = () => fecharDialogo();
      });
      if (!d.showModal) { $('#p-sim').addEventListener('click', () => ok(true)); $('#p-nao').addEventListener('click', () => ok(false)); }
    });
  }
  function erro(e) {
    console.error(e);
    const m = (e && (e.message || e.error_description || e.msg)) || String(e);
    toast('Não deu certo: ' + m, 6000);
  }

  // ---------------- diário de viagem: mesmas contas do arquivo 08 ----------------
  // Chave de acesso da NF-e (44 números do código de barras do DANFE)
  function lerChaveNFe(txt) {
    const v = String(txt || '').replace(/\D/g, '');
    if (v.length !== 44) throw new Error(`A chave da NF tem 44 números (veio com ${v.length})`);
    let s = 0, p = 2;
    for (let i = 42; i >= 0; i--) { s += Number(v[i]) * p; p = p === 9 ? 2 : p + 1; }
    const dv = s % 11 < 2 ? 0 : 11 - s % 11;
    if (dv !== Number(v[43])) throw new Error('Código de barras da NF não confere (dígito verificador). Leia de novo ou digite a chave');
    if (v.slice(20, 22) !== '55') throw new Error(`Essa chave não é de NF-e (modelo ${v.slice(20, 22)})`);
    return { chave: v, mes_emissao: `20${v.slice(2, 4)}-${v.slice(4, 6)}-01`, cnpj_emitente: v.slice(6, 20),
      serie: Number(v.slice(22, 25)), numero_nf: Number(v.slice(25, 34)) };
  }
  // Monta uma chave válida (só para a demonstração; CNPJ de exemplo 11.222.333/0001-81)
  function chaveExemplo(nf, aamm) {
    const b = '15' + (aamm || hojeISO().slice(2, 4) + hojeISO().slice(5, 7)) + '11222333000181' + '55' + '001' +
      String(nf).padStart(9, '0') + '1' + String(nf).padStart(8, '0').slice(-8);
    let s = 0, p = 2;
    for (let i = b.length - 1; i >= 0; i--) { s += Number(b[i]) * p; p = p === 9 ? 2 : p + 1; }
    return b + (s % 11 < 2 ? 0 : 11 - s % 11);
  }
  function distKm(la1, lo1, la2, lo2) {
    const r = x => x * Math.PI / 180;
    const a = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.sqrt(a));
  }
  const um = v => Math.round(v * 10) / 10;
  // QR do topo: link do Google Maps com a base e as entregas em ordem.
  // km previsto = linha reta ida e volta x 1,45 (bateu com um diário real)
  function lerRota(link) {
    if (!/^https?:\/\/(www\.)?google\.[a-z.]+\/maps\/dir\//i.test(String(link || ''))) throw new Error('Esse QR não é a rota do diário de viagem (esperado um link do Google Maps com /maps/dir/)');
    const cam = String(link).split(/\/maps\/dir\//i)[1].split('@')[0].split('?')[0];
    const pts = Array.from(cam.matchAll(/(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/g)).map(m => [Number(m[1]), Number(m[2])]);
    if (pts.length < 2) throw new Error('A rota do QR precisa ter a base e pelo menos uma entrega');
    let reta = 0; const paradas = [];
    for (let i = 1; i < pts.length; i++) {
      const tr = distKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
      reta += tr; paradas.push({ ordem: i, lat: pts[i][0], lng: pts[i][1], km_trecho: um(tr * 1.45) });
    }
    reta += distKm(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]);
    return { origem_lat: pts[0][0], origem_lng: pts[0][1], paradas, km_previsto: um(reta * 1.45) };
  }

  // Reduz a foto antes de enviar (celular tira 4 a 12 MB)
  function comprimirFoto(arquivo, lado, qualidade) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(arquivo);
      const img = new Image();
      img.onload = () => {
        const esc = Math.min(1, (lado || 1280) / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => (b ? ok(b) : falha(new Error('Não consegui ler a foto'))), 'image/jpeg', qualidade || 0.72);
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Arquivo não é uma imagem')); };
      img.src = url;
    });
  }
  const blobParaDataURL = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });

  // ---------------- estado ----------------
  const S = {
    modo: null, D: null, perfil: null, dados: null, tela: null, comp: null,
    compararB: false, verComo: null
  };

  // ---------------- dados: modo demonstração ----------------
  const Demo = {
    nome: 'demo',
    base() {
      const d = clone(window.DEMO_DADOS || {});
      d.regua = Object.assign({ id: 1 }, window.Motor.REGUA_PADRAO);
      d.apuracoes = []; d.notificacoes = []; d.fotos = {};
      this.juntarExtra(d);
      return d;
    },
    // checklists e desenho dos pneus (demo-extra.js); também completa uma demonstração salva antes
    juntarExtra(d) {
      const x = window.DEMO_EXTRA || {};
      for (const t of TABELAS_EXTRA) if (!Array.isArray(d[t])) d[t] = clone(x[t] || []);
      // modelos e itens dos checklists vêm sempre do arquivo atual (ex.: só o diário ativo)
      for (const t of ['checklist_modelos', 'checklist_itens']) if (Array.isArray(x[t]) && x[t].length) d[t] = clone(x[t]);
      if (Array.isArray(x.defeitos)) for (const df of x.defeitos) if (!d.defeitos.some(y => y.id === df.id)) d.defeitos.push(clone(df));
      const lp = x.layout_padrao || {};
      for (const t of d.tipos || []) if (!t.layout_padrao && lp[t.codigo]) t.layout_padrao = lp[t.codigo];
      for (const v of d.veiculos || []) if (!v.layout) { const t = (d.tipos || []).find(y => y.codigo === v.tipo); if (t && t.layout_padrao) v.layout = t.layout_padrao; }
      if (d._diarios_v !== 2) { this.semearDiarios(d); d._diarios_v = 2; }
      if (d._cadastro_v !== 1) { this.semearCadastro(d); d._cadastro_v = 1; }
      if (d._rodo_v !== 1) { this.semearRodotrem(d); d._rodo_v = 1; }
      if (!d.vinculos_historico.length) for (const v of d.vinculos || []) {
        d.vinculos_historico.push({ id: uuid(), vinculo_id: v.id, acao: 'inicio', motorista_id: v.motorista_id, placa: v.placa, inicio: v.inicio, fim: v.fim || null,
          motivo: v.motivo || 'cadastro inicial', feito_por: null, feito_em: (v.inicio || hojeISO()) + 'T08:00:00.000Z' });
      }
    },
    // Diários fictícios do mês atual (rotas e notas inventadas; só para a demonstração)
    semearDiarios(d) {
      d.diarios_viagem = []; d.diario_notas = [];
      d.fotos = d.fotos || {};
      d.fotos[FOTO_EX] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#e9eef2"/><text x="160" y="105" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#333">Foto de exemplo</text></svg>');
      const c = window.Motor.competenciaDaData(hojeISO());
      const hoje = hojeISO();
      const base = [-5.4200, -49.0800];
      const destinos = [[-5.3000, -49.0700], [-5.2500, -49.1500], [-5.6000, -49.2000], [-5.1500, -48.9500], [-5.7500, -48.9000], [-5.3800, -49.3500]];
      const qtd = [5, 8, 3, 10, 6, 4];
      let numero = 810100, nf = 4100;
      const link = paradas => 'https://www.google.com/maps/dir/' + [base].concat(paradas).map(x => x[0].toFixed(4) + ',' + x[1].toFixed(4)).join('/') + '/';
      const mots = (d.motoristas || []).slice(0, qtd.length);
      mots.forEach((m, k) => {
        const v = (d.vinculos || []).find(x => x.motorista_id === m.id && !x.fim);
        if (!v) return;
        for (let i = 0; i < qtd[k]; i++) {
          let dia = somaDias(hoje, -(i * 2 + 1));
          if (dia < c.inicio) dia = c.inicio;
          if (dia >= hoje) continue;
          const par = [destinos[(i + k) % destinos.length]].concat(i % 3 === 0 ? [destinos[(i + k + 2) % destinos.length]] : []);
          const r = lerRota(link(par));
          const kmS = 120000 + k * 9000 + i * 300;
          const id = uuid();
          const conferida = i >= 3;
          // exemplos de informação não enviada (arquivo 09): Motorista Teste 02 deixou faltar foto e litros
          const semFotoCheg = k === 1 && (i === 1 || i === 4), semCanhoto = k === 1 && (i === 1 || i === 4), semLitros = k === 1 && i === 1;
          const avaliado = k === 1 && i === 4, comPendente = k === 3 && i === 5;
          const dv = Object.assign({ id, numero: numero++, placa: v.placa, motorista_id: m.id, data: dia, competencia: c.id, rota_link: link(par),
            km_saida: kmS, foto_km_saida: FOTO_EX, saida_em: dia + 'T10:40:00.000Z', km_chegada: Math.round(kmS + r.km_previsto * (0.9 + (i % 4) * 0.08)),
            foto_km_chegada: semFotoCheg ? null : FOTO_EX, chegada_em: dia + 'T19:10:00.000Z', status: conferida ? 'conferida' : 'concluida',
            conferido_em: conferida ? dia + 'T20:00:00.000Z' : null, conferido_por: null, obs: null, criado_por: null, criado_em: dia + 'T10:40:00.000Z',
            zelo_desconto: avaliado ? 2 : null, avaliacao_obs: avaliado ? 'Exemplo: sem foto do km na chegada e sem foto do canhoto' : null,
            avaliado_por: null, avaliado_em: avaliado ? dia + 'T20:00:00.000Z' : null }, r);
          d.diarios_viagem.push(dv);
          par.forEach((x, j) => {
            const n = nf++;
            d.diario_notas.push(Object.assign({ id: uuid(), diario_id: id, prevista: true, alerta: null, ordem_parada: j + 1,
              litros: semLitros && j === 0 ? null : 1500 + ((n * 37) % 8) * 500, foto_canhoto: semCanhoto && j === 0 ? null : FOTO_EX,
              entregue_em: dia + 'T' + String(12 + j * 2).padStart(2, '0') + ':15:00.000Z',
              confirmado_por: null, conferida, conferida_em: conferida ? dia + 'T20:00:00.000Z' : null, obs: null, criado_em: dia + 'T10:45:00.000Z' },
              lerChaveNFe(chaveExemplo(n, dia.slice(2, 4) + dia.slice(5, 7)))));
          });
          if (comPendente) {
            const n = nf++;
            d.diario_notas.push(Object.assign({ id: uuid(), diario_id: id, prevista: true, alerta: 'pendente', ordem_parada: null,
              litros: null, foto_canhoto: null, entregue_em: null, confirmado_por: null, conferida: false, conferida_em: null, obs: null,
              criado_em: dia + 'T10:46:00.000Z' }, lerChaveNFe(chaveExemplo(n, dia.slice(2, 4) + dia.slice(5, 7)))));
          }
        }
      });
      // Motorista Teste 01: uma viagem em andamento hoje, com 3 NF e a primeira já entregue
      const m1 = mots[0], v1 = m1 && (d.vinculos || []).find(x => x.motorista_id === m1.id && !x.fim);
      if (v1) {
        const par = [destinos[0], destinos[1], destinos[3]];
        const id = uuid();
        d.diarios_viagem.push(Object.assign({ id, numero: numero++, placa: v1.placa, motorista_id: m1.id, data: hoje, competencia: c.id, rota_link: link(par),
          km_saida: 121900, foto_km_saida: FOTO_EX, saida_em: hoje + 'T10:35:00.000Z', km_chegada: null, foto_km_chegada: null, chegada_em: null,
          status: 'em_rota', conferido_em: null, conferido_por: null, obs: null, criado_por: null, criado_em: hoje + 'T10:35:00.000Z',
          zelo_desconto: null, avaliacao_obs: null, avaliado_por: null, avaliado_em: null }, lerRota(link(par))));
        [0, 1, 2].forEach(j => {
          const n = nf++;
          d.diario_notas.push(Object.assign({ id: uuid(), diario_id: id, prevista: true, alerta: null, ordem_parada: j === 0 ? 1 : null,
            litros: j === 0 ? 3000 : null, foto_canhoto: j === 0 ? FOTO_EX : null, entregue_em: j === 0 ? hoje + 'T12:20:00.000Z' : null, confirmado_por: null,
            conferida: false, conferida_em: null, obs: null, criado_em: hoje + 'T10:38:00.000Z' }, lerChaveNFe(chaveExemplo(n))));
        });
      }
      for (const x of d.diarios_viagem) x.faltas = faltasDiario(x);
      for (const n of d.diario_notas) n.faltas = faltasNota(n);
    },
    // ---- mesmas regras do arquivo 08 (diário de viagem e entregas por NF) ----
    prepDiario(r, old) {
      const papel = S.perfil.papel, mot = papel === 'motorista', equipe = ['escritorio', 'diretoria'].includes(papel);
      const agora = new Date().toISOString();
      if (!mot && !equipe) throw new Error('Este perfil não lança viagens');
      if (!old) {
        r.data = r.data || hojeISO();
        r.numero = Math.trunc(num(r.numero));
        if (!(r.numero > 0)) throw new Error('Digite o número do diário de viagem');
        const outro = this.d.diarios_viagem.find(x => x.numero === r.numero && x.status !== 'cancelada');
        if (outro) throw new Error(`Diário nº ${r.numero} já foi lançado (placa ${outro.placa}, ${dataBR(outro.data)})`);
        if (r.km_saida === undefined || r.km_saida === null || r.km_saida === '') throw new Error('Informe o km do painel na saída');
        if (mot) {
          if (Math.abs(diasEntre(r.data, hojeISO())) > 1) throw new Error('A viagem tem que ser de hoje');
          if (!this.placaOk(S.perfil.motorista_id, r.placa, r.data)) throw new Error('Você só pode lançar viagem do caminhão vinculado a você. Fale com o escritório se trocou de caminhão.');
          r.motorista_id = S.perfil.motorista_id;
        } else if (!r.motorista_id) r.motorista_id = window.Motor.motoristaDaPlaca(this.d.vinculos, r.placa, r.data);
        Object.assign(r, { status: 'em_rota', saida_em: agora, criado_em: agora, criado_por: S.perfil.id, km_chegada: null, foto_km_chegada: null,
          chegada_em: null, conferido_em: null, conferido_por: null, zelo_desconto: null, avaliacao_obs: null, avaliado_por: null, avaliado_em: null });
        if (!tem09(r.foto_km_saida)) r.foto_km_saida = null;
      } else {
        if (mot) {
          if (old.status !== 'em_rota' || !this.placaOk(S.perfil.motorista_id, old.placa, old.data)) throw new Error('Essa viagem já foi encerrada');
          for (const k of ['numero', 'placa', 'motorista_id', 'data', 'rota_link', 'km_saida', 'foto_km_saida', 'saida_em', 'status', 'conferido_em', 'conferido_por', 'criado_por',
            'zelo_desconto', 'avaliacao_obs', 'avaliado_por', 'avaliado_em']) r[k] = old[k];
        } else if (r.zelo_desconto !== old.zelo_desconto || r.avaliacao_obs !== old.avaliacao_obs) {
          if (tem09(r.zelo_desconto) && !(num(r.zelo_desconto) >= 0)) throw new Error('O desconto no Zelo não pode ser negativo');
          r.zelo_desconto = tem09(r.zelo_desconto) ? num(r.zelo_desconto) : null;
          r.avaliado_em = agora; r.avaliado_por = S.perfil.id;
        }
        if (r.status !== old.status && ['conferida', 'divergente'].includes(r.status)) { r.conferido_em = agora; r.conferido_por = S.perfil.id; }
      }
      if (!old || r.rota_link !== old.rota_link) Object.assign(r, lerRota(r.rota_link));
      r.competencia = window.Motor.competenciaDaData(r.data).id;
      const temKm = v => v !== null && v !== undefined && v !== '';
      if (temKm(r.km_chegada) && (!old || !temKm(old.km_chegada))) {
        if (num(r.km_chegada) < num(r.km_saida)) throw new Error(`Km da chegada (${n1(r.km_chegada)}) menor que o da saída (${n1(r.km_saida)})`);
        r.chegada_em = agora;
        if (r.status === 'em_rota') r.status = 'concluida';
      }
      r.faltas = faltasDiario(r);
    },
    avisarFimDiario(r, old) {
      if (!(r.status === 'concluida' && old.status === 'em_rota')) return;
      const notas = this.d.diario_notas.filter(n => n.diario_id === r.id);
      const pend = notas.filter(n => !n.entregue_em).length, fora = notas.filter(n => n.alerta === 'fora_da_lista').length;
      const km = num(r.km_chegada) - num(r.km_saida);
      const sc = notas.filter(n => n.entregue_em && !n.foto_canhoto).length, sl = notas.filter(n => n.entregue_em && !tem09(n.litros)).length;
      const falta = [(r.faltas || []).includes('foto_km_saida') ? 'sem foto do km na saída' : '', (r.faltas || []).includes('foto_km_chegada') ? 'sem foto do km na chegada' : '',
        sc ? `${sc} NF sem foto do canhoto` : '', sl ? `${sl} NF sem litros` : ''].filter(Boolean);
      const txt = [pend ? `${pend} NF sem entrega confirmada.` : '', fora ? `${fora} NF fora da lista da saída.` : '',
        r.km_previsto > 0 && Math.abs(km - r.km_previsto) > r.km_previsto * 0.3 ? `Rodou ${n1(km)} km para ${n1(r.km_previsto)} km previstos.` : '',
        falta.length ? `Informação não enviada: ${falta.join(', ')}.` : ''].filter(Boolean).join(' ');
      const m = this.d.motoristas.find(x => x.id === r.motorista_id);
      if (txt) this.avisar(['escritorio', 'diretoria'], `Diário nº ${r.numero} · ${r.placa} para conferir`, txt + (m ? ' · ' + m.nome : ''));
    },
    prepNota(r, old) {
      const papel = S.perfil.papel, mot = papel === 'motorista', equipe = ['escritorio', 'diretoria'].includes(papel);
      const agora = new Date().toISOString();
      if (!mot && !equipe) throw new Error('Este perfil não lança viagens');
      const dv = this.d.diarios_viagem.find(x => x.id === (old ? old.diario_id : r.diario_id));
      if (!dv) throw new Error('Viagem não encontrada');
      if (mot && (dv.status !== 'em_rota' || !this.placaOk(S.perfil.motorista_id, dv.placa, dv.data))) throw new Error('Essa viagem já foi encerrada');
      const tem = tem09;
      // fim da descarga: o app manda a hora (entregue_em) e, se tiver, os litros (arquivo 09)
      const confirma = (tem(r.entregue_em) || tem(r.litros)) && (!old || !old.entregue_em);
      if (!old) {
        Object.assign(r, lerChaveNFe(r.chave));
        if (this.d.diario_notas.some(n => n.diario_id === dv.id && n.chave === r.chave)) throw new Error(`NF ${r.numero_nf} já está nesta viagem`);
        const outra = this.d.diario_notas.find(n => n.chave === r.chave && n.diario_id !== dv.id &&
          (this.d.diarios_viagem.find(x => x.id === n.diario_id) || {}).status !== 'cancelada');
        if (outra) throw new Error(`NF ${r.numero_nf} já está no diário nº ${(this.d.diarios_viagem.find(x => x.id === outra.diario_id) || {}).numero}`);
        if (mot && !confirma && this.d.diario_notas.some(n => n.diario_id === dv.id && n.entregue_em)) throw new Error('A lista de NF fecha na primeira entrega. Leia esta NF na descarga do cliente');
        r.prevista = !confirma;
        r.alerta = r.prevista ? null : 'fora_da_lista';
        Object.assign(r, { conferida: false, conferida_em: null, entregue_em: null, confirmado_por: null, criado_em: agora });
      } else {
        if (mot) {
          if (old.entregue_em) throw new Error(`Entrega da NF ${old.numero_nf} já foi confirmada`);
          for (const k of ['chave', 'prevista', 'alerta', 'conferida', 'conferida_em', 'diario_id']) r[k] = old[k];
        }
        for (const k of ['cnpj_emitente', 'serie', 'numero_nf', 'mes_emissao']) r[k] = old[k];
        if (!confirma) { r.entregue_em = old.entregue_em; r.confirmado_por = old.confirmado_por; }
        if (r.conferida && !old.conferida) r.conferida_em = agora;
      }
      if (tem(r.litros)) { if (!(num(r.litros) > 0)) throw new Error('Os litros têm que ser maiores que zero'); r.litros = num(r.litros); } else r.litros = null;
      if (!tem(r.foto_canhoto)) r.foto_canhoto = null;
      if (confirma) {
        r.entregue_em = agora; r.confirmado_por = S.perfil.id;
        if (r.alerta === 'pendente') r.alerta = null;
      }
      r.faltas = faltasNota(r);
    },
    // arquivo 09: viagem conferida com NF da saída sem entrega deixa essa NF como pendente
    marcarPendentes(dv, antes) {
      const fech = s => ['conferida', 'divergente'].includes(s);
      if (fech(dv.status) && !fech(antes)) { for (const n of this.d.diario_notas) if (n.diario_id === dv.id && !n.entregue_em && !n.alerta) n.alerta = 'pendente'; }
      else if (!fech(dv.status) && fech(antes)) { for (const n of this.d.diario_notas) if (n.diario_id === dv.id && n.alerta === 'pendente') n.alerta = null; }
    },
    avisarNota(r) {
      if (r.alerta !== 'fora_da_lista') return;
      const dv = this.d.diarios_viagem.find(x => x.id === r.diario_id) || {};
      this.avisar(['escritorio', 'diretoria'], 'NF fora da lista · ' + dv.placa, `NF ${r.numero_nf} entregue no diário nº ${dv.numero} sem ter sido lida na saída`);
    },
    // conferir_notas do arquivo 08
    async rpc(fn, a) {
      if (fn === 'aprovar_cadastro' || fn === 'recusar_cadastro') return this.rpcCadastro(fn, a);
      if (fn !== 'conferir_notas') throw new Error('Função ' + fn + ' não existe na demonstração');
      if (!['escritorio', 'diretoria'].includes(S.perfil.papel)) throw new Error('Só o escritório e a Diretoria conferem as viagens');
      let marcadas = 0; const naoAchadas = []; const agora = new Date().toISOString();
      for (let it of a.p_itens || []) {
        it = String(it).trim(); if (!it) continue;
        const dig = it.replace(/\D/g, '');
        let alvo;
        if (/^\d{44}$/.test(dig)) alvo = n => n.chave === dig;
        else if (/^\d+\s*[-/]\s*\d+$/.test(it)) { const [se, nu] = it.replace(/\s/g, '').split(/[-/]/).map(Number); alvo = n => n.numero_nf === nu && n.serie === se; }
        else if (/^\d+$/.test(it)) { const nu = Number(it); alvo = n => n.numero_nf === nu; }
        else { naoAchadas.push(it); continue; }
        const achou = this.d.diario_notas.filter(n => n.entregue_em && alvo(n));
        for (const n of achou) { if (!n.conferida) n.conferida_em = agora; n.conferida = true; }
        if (!achou.length) naoAchadas.push(it);
        marcadas += achou.length;
      }
      let fechados = 0;
      for (const d of this.d.diarios_viagem.filter(x => x.status === 'concluida')) {
        const ent = this.d.diario_notas.filter(n => n.diario_id === d.id && n.entregue_em);
        if (ent.length && ent.every(n => n.conferida)) { d.status = 'conferida'; d.conferido_em = agora; d.conferido_por = S.perfil.id; this.marcarPendentes(d, 'concluida'); fechados++; }
      }
      const sobra = [];
      for (const n of this.d.diario_notas.filter(x => x.entregue_em && !x.conferida)) {
        const d = this.d.diarios_viagem.find(x => x.id === n.diario_id);
        if (!d || d.status === 'cancelada' || (a.p_competencia && d.competencia !== a.p_competencia)) continue;
        sobra.push({ diario: d.numero, placa: d.placa, nf: n.numero_nf, serie: n.serie });
      }
      sobra.sort((x, y) => x.diario - y.diario || x.nf - y.nf);
      const pend = [];
      for (const n of this.d.diario_notas.filter(x => x.alerta === 'pendente')) {
        const d = this.d.diarios_viagem.find(x => x.id === n.diario_id);
        if (!d || d.status === 'cancelada' || (a.p_competencia && d.competencia !== a.p_competencia)) continue;
        pend.push({ diario: d.numero, placa: d.placa, nf: n.numero_nf, serie: n.serie });
      }
      pend.sort((x, y) => x.diario - y.diario || x.nf - y.nf);
      this.salvar();
      return { notas_conferidas: marcadas, diarios_conferidos: fechados, do_relatorio_sem_app: naoAchadas, do_app_sem_relatorio: sobra, nf_pendentes: pend };
    },
    // ---- carregamentos do rodotrem (arquivo 12): alguns de exemplo no mês aberto ----
    semearRodotrem(d) {
      const c = (d.competencias || []).find(x => x.status === 'aberta');
      if (!c) return;
      const hoje = hojeISO(), lim = hoje < c.fim ? hoje : c.fim;
      const rodos = (d.veiculos || []).filter(v => v.tipo === 'rodotrem' && v.ativo !== false).map(v => v.placa).sort().slice(0, 2);
      const exemplos = [[0, 3, 45000, 'S10'], [0, 9, 45000, 'S500'], [0, 15, 42000, 'S10'], [1, 5, 40000, 'S10'], [1, 12, 45000, 'S10']];
      for (const [i, dia, litros, produto] of exemplos) {
        const placa = rodos[i]; if (!placa) continue;
        const data = somarDias(c.inicio, dia); if (data > lim) continue;
        d.carregamentos_rodotrem.push({ id: uuid(), competencia: c.id, data, placa, motorista_id: window.Motor.motoristaDaPlaca(d.vinculos || [], placa, data),
          origem: 'Base de exemplo → Cliente de exemplo', litros, produto, obs: null, criado_por: null, criado_em: data + 'T10:00:00.000Z' });
      }
    },
    prepCarregamento(r) {
      if (!['escritorio', 'diretoria'].includes(S.perfil.papel)) throw new Error('Só o escritório e a Diretoria lançam carregamentos do rodotrem');
      r.origem = String(r.origem || '').trim();
      if (!r.origem) throw new Error('Informe a origem e o destino');
      if (!(num(r.litros) > 0)) throw new Error('Informe os litros carregados');
      if (!r.data) throw new Error('Informe a data do carregamento');
      if (!r.competencia) r.competencia = window.Motor.competenciaDaData(r.data).id;
      this.checarAberta(r.competencia, r.data);
      if (!r.motorista_id) r.motorista_id = window.Motor.motoristaDaPlaca(this.d.vinculos, r.placa, r.data);
      r.criado_por = S.perfil.id || null; r.criado_em = new Date().toISOString();
    },
    checarAberta(comp, data) {
      const c = this.d.competencias.find(x => x.id === comp);
      if (!c) throw new Error(`O mês da bonificação de ${dataBR(data)} ainda não foi aberto`);
      if (c.status !== 'aberta') throw new Error(`O mês ${comp} já foi enviado à Diretoria. Para lançar, ele precisa voltar para lançamentos.`);
    },
    // ---- cadastro do motorista (arquivo 10) ----
    semearCadastro(d) {
      (d.motoristas || []).forEach((m, i) => {
        const n = String(i + 1).padStart(2, '0');
        if (!m.email) m.email = `motorista${n}.teste@exemplo.com`;
        if (!m.celular) m.celular = '9490000' + n.padStart(4, '0');
        delete m.matricula;
      });
      d.cadastros_motorista = d.cadastros_motorista || [];
      const ontem = somaDias(hojeISO(), -1);
      [['Motorista Teste 17', '94991110017'], ['Motorista Teste 18', '94991110018']].forEach(([nome, celular], i) => {
        if (d.cadastros_motorista.some(x => x.nome === nome)) return;
        d.cadastros_motorista.push({ id: uuid(), nome, celular, email: `motorista${17 + i}.teste@exemplo.com`, status: 'aguardando',
          motorista_id: null, placa: null, motivo: null, analisado_por: null, analisado_em: null, criado_em: ontem + 'T1' + (i + 3) + ':20:00.000Z' });
      });
    },
    checarMotorista(r, id) {
      if (r.email !== undefined && r.email !== null) {
        r.email = String(r.email).trim().toLowerCase();
        const outro = this.d.motoristas.find(m => m.id !== id && (m.email || '').toLowerCase() === r.email);
        if (outro) throw new Error(`O e-mail ${r.email} já está no cadastro de ${outro.nome}`);
      }
      if (r.celular !== undefined && r.celular !== null) r.celular = limparCelular(r.celular);
    },
    cadastrar(v) {
      const p = validarPessoa(v, true);
      if (this.d.cadastros_motorista.some(x => x.email === p.email && x.status !== 'recusado')) throw new Error('Esse e-mail já tem cadastro. Use Entrar ou Esqueci a senha.');
      const r = Object.assign({ id: uuid(), status: 'aguardando', motorista_id: null, placa: null, motivo: null, analisado_por: null, analisado_em: null,
        criado_em: new Date().toISOString() }, p);
      this.d.cadastros_motorista.push(r);
      this.avisar(['escritorio', 'diretoria'], 'Novo cadastro de motorista', `${p.nome} pediu acesso ao app. Aprove em Placas e motoristas.`);
      this.salvar(); return r;
    },
    // aprovar_cadastro e recusar_cadastro do arquivo 10
    rpcCadastro(fn, a) {
      if (!['escritorio', 'diretoria'].includes(S.perfil.papel)) throw new Error(fn === 'aprovar_cadastro' ? 'Só o escritório e a Diretoria aprovam cadastros' : 'Só o escritório e a Diretoria recusam cadastros');
      const c = this.d.cadastros_motorista.find(x => x.id === a.p_id);
      if (!c) throw new Error('Cadastro não encontrado');
      const agora = new Date().toISOString();
      if (fn === 'recusar_cadastro') {
        if (!String(a.p_motivo || '').trim()) throw new Error('Escreva o motivo da recusa');
        if (c.status === 'aprovado') throw new Error('Esse cadastro já foi aprovado. Para tirar o acesso, fale com a Diretoria.');
        Object.assign(c, { status: 'recusado', motivo: String(a.p_motivo).trim(), analisado_por: S.perfil.id, analisado_em: agora });
        this.salvar(); return null;
      }
      if (c.status === 'aprovado') throw new Error('Esse cadastro já foi aprovado');
      let m = a.p_motorista ? this.d.motoristas.find(x => x.id === a.p_motorista) : this.d.motoristas.find(x => (x.email || '').toLowerCase() === c.email);
      if (a.p_motorista && !m) throw new Error('Motorista não encontrado no cadastro');
      if (m && this.d.cadastros_motorista.some(x => x.id !== c.id && x.status === 'aprovado' && x.motorista_id === m.id)) throw new Error('Esse motorista já tem um login ativo no app');
      const outro = this.d.motoristas.find(x => x !== m && (x.email || '').toLowerCase() === c.email);
      if (outro) throw new Error(`O e-mail ${c.email} já está no cadastro de ${outro.nome}`);
      const placa = String(a.p_placa || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || null;
      if (placa && !this.d.veiculos.some(v => v.placa === placa)) throw new Error(`Placa ${placa} não está no cadastro`);
      const hoje = hojeISO();
      const vHoje = x => x.inicio <= hoje && (!x.fim || x.fim >= hoje);
      if (placa) {
        const v = this.d.vinculos.find(x => x.placa === placa && vHoje(x));
        if (v && (!m || v.motorista_id !== m.id)) throw new Error(`A placa ${placa} já tem motorista nesse período. Encerre o vínculo atual antes (Trocar).`);
      }
      if (m) Object.assign(m, { nome: c.nome, celular: c.celular, email: c.email, ativo: true });
      else { m = { id: uuid(), nome: c.nome, celular: c.celular, email: c.email, ativo: true }; this.d.motoristas.push(m); }
      if (placa && !this.d.vinculos.some(x => x.placa === placa && x.motorista_id === m.id && vHoje(x))) {
        const vn = { id: uuid(), motorista_id: m.id, placa, inicio: hoje, fim: null, motivo: 'Cadastro aprovado no app' };
        this.d.vinculos.push(vn); this.logVinculo(vn, 'inicio');
      }
      Object.assign(c, { status: 'aprovado', motorista_id: m.id, placa, motivo: null, analisado_por: S.perfil.id, analisado_em: agora });
      this.d.notificacoes.push({ id: uuid(), perfil_id: 'demo-' + m.id, titulo: 'Cadastro aprovado',
        corpo: 'Seu acesso ao app da bonificação foi liberado. Entre com o seu e-mail e a sua senha.', lida: false, criado_em: agora });
      this.salvar(); return m.id;
    },
    abrir() {
      const salvo = lsGet(CHAVE_DEMO);
      try { this.d = salvo ? JSON.parse(salvo) : this.base(); } catch (e) { this.d = this.base(); }
      if (!this.d.fotos) this.d.fotos = {};
      if (!this.d.notificacoes) this.d.notificacoes = [];
      this.juntarExtra(this.d);
    },
    salvar() {
      if (!lsSet(CHAVE_DEMO, JSON.stringify(this.d))) {
        // sem espaço: tira as fotos da demonstração e tenta de novo
        this.d.fotos = {}; lsSet(CHAVE_DEMO, JSON.stringify(this.d));
      }
    },
    restaurar() { lsDel(CHAVE_DEMO); this.abrir(); },
    async carregar() {
      const d = clone(Object.assign({}, this.d, { fotos: undefined }));
      return (S.perfil && S.perfil.papel === 'motorista') ? this.soDoMotorista(d, S.perfil.motorista_id) : d;
    },
    // ---- mesmas regras do arquivo 06: o motorista só vê o caminhão vinculado a ele ----
    placaOk(mid, placa, data) {
      const dt = String(data || hojeISO()).slice(0, 10);
      return !!placa && this.d.vinculos.some(v => v.motorista_id === mid && v.placa === placa && v.inicio <= dt && (!v.fim || v.fim >= dt));
    },
    soDoMotorista(d, mid) {
      const ok = (placa, data) => this.placaOk(mid, placa, data);
      const hoje = hojeISO();
      d.veiculos = d.veiculos.filter(v => ok(v.placa, hoje));
      d.vinculos = d.vinculos.filter(v => v.motorista_id === mid);
      d.vinculos_historico = [];
      d.cadastros_motorista = [];
      d.motorista_apelidos = [];
      d.carregamentos_rodotrem = (d.carregamentos_rodotrem || []).filter(k => k.motorista_id === mid);
      d.checklists = d.checklists.filter(k => ok(k.placa, k.data));
      d.calibragens = d.calibragens.filter(k => ok(k.placa, k.data));
      d.defeitos = d.defeitos.filter(k => ok(k.placa, dataSP(k.aberto_em)));
      d.checklist_registros = (d.checklist_registros || []).filter(k => ok(k.placa, k.data));
      d.pneus = (d.pneus || []).filter(k => ok(k.placa, hoje));
      d.calibragem_pneus = (d.calibragem_pneus || []).filter(k => ok(k.placa, k.data));
      d.diarios_viagem = (d.diarios_viagem || []).filter(k => ok(k.placa, k.data));
      const meusDv = new Set(d.diarios_viagem.map(k => k.id));
      d.diario_notas = (d.diario_notas || []).filter(k => meusDv.has(k.diario_id));
      return d;
    },
    checarPlacaMotorista(t, r) {
      if (!S.perfil || S.perfil.papel !== 'motorista' || !['checklists', 'defeitos', 'checklist_registros'].includes(t)) return;
      const data = t === 'defeitos' ? hojeISO() : (r.data || hojeISO());
      if (t !== 'defeitos' && Math.abs(diasEntre(data, hojeISO())) > 1) throw new Error('O checklist tem que ser do dia (ontem, hoje ou amanhã)');
      if (!this.placaOk(S.perfil.motorista_id, r.placa, data)) throw new Error('Você só pode fazer checklist do caminhão vinculado a você. Fale com o escritório se trocou de caminhão.');
    },
    checarVinculo(r, ignorar) {
      if (r.fim && r.fim < r.inicio) throw new Error('A data final do vínculo é antes da inicial');
      const fim = r.fim || '9999-12-31';
      const choca = this.d.vinculos.some(v => v.id !== ignorar && v.placa === r.placa && v.inicio <= fim && (!v.fim || v.fim >= r.inicio));
      if (choca) throw new Error(`A placa ${r.placa} já tem motorista nesse período. Encerre o vínculo atual antes (Trocar).`);
    },
    logVinculo(v, acao, motivo) {
      if (!this.d.vinculos_historico) this.d.vinculos_historico = [];
      this.d.vinculos_historico.push({ id: uuid(), vinculo_id: v.id, acao, motorista_id: v.motorista_id, placa: v.placa, inicio: v.inicio, fim: v.fim || null,
        motivo: motivo || v.motivo || null, feito_por: S.perfil ? S.perfil.id : null, feito_em: new Date().toISOString() });
    },
    async inserir(t, linha) {
      const r = Object.assign({ id: uuid() }, linha);
      if (['viagens', 'abastecimentos', 'calibragens'].includes(t) && !r.motorista_id && r.placa) {
        const c = this.d.competencias.find(x => x.id === r.competencia);
        r.motorista_id = window.Motor.motoristaDaPlaca(this.d.vinculos, r.placa, r.data || (c ? c.fim : hojeISO()));
      }
      if (t === 'apuracoes') this.checarTrava(r.competencia);
      if (t === 'motoristas') this.checarMotorista(r, null);
      if (t === 'vinculos') this.checarVinculo(r, null);
      if (t === 'checklists' || t === 'defeitos') r.criado_em = r.aberto_em = new Date().toISOString();
      if (t === 'checklist_registros') this.validarRegistro(r);
      this.checarPlacaMotorista(t, r);
      if (t === 'calibragem_pneus') this.conferirPneu(r);
      if (t === 'diarios_viagem') this.prepDiario(r, null);
      if (t === 'diario_notas') this.prepNota(r, null);
      if (t === 'carregamentos_rodotrem') this.prepCarregamento(r);
      if (t === 'veiculos' && !r.layout) { const tp = this.d.tipos.find(y => y.codigo === r.tipo); r.layout = tp ? tp.layout_padrao || null : null; }
      if (!this.d[t]) this.d[t] = [];
      this.d[t].push(r);
      if (t === 'defeitos') this.avisarDefeito(r);
      if (t === 'checklist_registros') this.abrirDefeitos(r);
      if (t === 'calibragem_pneus') this.avisarPneu(r);
      if (t === 'diario_notas') this.avisarNota(r);
      if (t === 'vinculos') this.logVinculo(r, 'inicio');
      this.salvar(); return r;
    },
    // ---- mesmas regras dos arquivos 04 e 05 do banco ----
    avisar(papeis, titulo, corpo) {
      const agora = new Date().toISOString();
      for (const p of papeis) this.d.notificacoes.push({ id: uuid(), perfil_id: 'demo-' + p, titulo, corpo, lida: false, criado_em: agora });
    },
    avisarDefeito(df) {
      const papeis = ['escritorio', 'diretoria', 'oficina'].concat(df.item === 'pneus' ? ['borracheiro'] : []);
      this.avisar(papeis, 'Defeito · ' + df.placa + (df.seguranca ? ' · segurança' : ''), nomeDefeito(df) + (df.descricao ? ': ' + df.descricao : ''));
    },
    validarRegistro(r) {
      const mod = this.d.checklist_modelos.find(m => m.codigo === r.modelo);
      if (!mod || mod.ativo === false) throw new Error(`Modelo de checklist ${r.modelo} não existe ou está desativado`);
      const papel = S.perfil.papel;
      if (!['escritorio', 'diretoria'].includes(papel) && mod.publico !== papel) throw new Error('Este checklist não é do seu perfil');
      if (mod.pede_placa && !r.placa) throw new Error('Escolha a placa');
      const resp = r.respostas || [];
      let problemas = 0;
      for (const it of this.d.checklist_itens.filter(i => i.modelo === r.modelo)) {
        const x = resp.find(y => y.item === it.codigo);
        const v = x ? String(x.valor === null || x.valor === undefined ? '' : x.valor).trim() : '';
        if (!v) { if (it.obrigatorio) throw new Error('Responda o item: ' + it.texto); continue; }
        if (it.tipo === 'escolha' && !(it.opcoes || []).includes(v)) throw new Error(`Resposta "${v}" não vale para o item: ${it.texto}`);
        if (it.tipo === 'escolha' && (it.opcoes_ok || []).length && !it.opcoes_ok.includes(v)) {
          if (!x.foto) throw new Error('Tire a foto do item que não está OK: ' + it.texto);
          problemas++;
        }
      }
      r.problemas = problemas;
      r.criado_em = new Date().toISOString();
      r.autor_nome = S.perfil.nome; r.autor_papel = papel;
      r.motorista_id = papel === 'motorista' ? S.perfil.motorista_id : (r.placa ? window.Motor.motoristaDaPlaca(this.d.vinculos, r.placa, r.data) : null);
    },
    abrirDefeitos(r) {
      const mod = this.d.checklist_modelos.find(m => m.codigo === r.modelo);
      const zelo = !!mod.pontua_zelo && !!r.motorista_id;
      let ck = null;
      if (zelo) {
        const itens = {}; for (const x of r.respostas || []) itens[x.item] = x.valor;
        ck = { id: uuid(), motorista_id: r.motorista_id, placa: r.placa, data: r.data, itens, observacao: r.observacao || null,
          foto_paths: r.foto_paths || [], enviado_por: S.perfil.id || null, registro_id: r.id, criado_em: r.criado_em };
        if (!this.d.checklists) this.d.checklists = [];
        this.d.checklists.push(ck);
      }
      for (const it of this.d.checklist_itens.filter(i => i.modelo === r.modelo && i.tipo === 'escolha' && (i.opcoes_ok || []).length)) {
        const x = (r.respostas || []).find(y => y.item === it.codigo);
        if (!x || !x.valor || it.opcoes_ok.includes(x.valor)) continue;
        const item = mod.pontua_zelo ? it.codigo : r.modelo + ':' + it.codigo;
        if (this.d.defeitos.some(d => d.item === item && !d.corrigido_em && (d.placa || null) === (r.placa || null))) continue;
        const local = r.placa || [r.campos && r.campos.cliente, r.campos && r.campos.patrimonio].filter(Boolean).join(' ') || null;
        const df = { id: uuid(), registro_id: r.id, checklist_id: ck ? ck.id : null, motorista_id: r.motorista_id, placa: r.placa || null, item,
          item_nome: mod.pontua_zelo ? it.texto : mod.nome + ' · ' + it.texto, seguranca: !!it.seguranca, foto_path: x.foto || null, aberto_em: new Date().toISOString(),
          descricao: ['Resposta: ' + x.valor, x.obs, r.placa ? null : local].filter(Boolean).join(' · ') };
        this.d.defeitos.push(df); this.avisarDefeito(df);
      }
    },
    conferirPneu(r) {
      if (!['escritorio', 'diretoria', 'borracheiro'].includes(S.perfil.papel)) throw new Error('Só o borracheiro ou o escritório lançam calibragem');
      const v = this.d.veiculos.find(x => x.placa === r.placa);
      if (!v || !v.layout) throw new Error(`A placa ${r.placa} está sem desenho de pneus no cadastro`);
      const p = this.d.layout_posicoes.find(x => x.layout === v.layout && x.codigo === r.posicao);
      if (!p) throw new Error(`Posição ${r.posicao} não existe no desenho da placa ${r.placa}`);
      r.numero_encontrado = String(r.numero_encontrado || '').trim().toUpperCase();
      if (!r.numero_encontrado) throw new Error('Informe o número de fogo encontrado');
      const pn = this.d.pneus.find(x => x.placa === r.placa && x.posicao === r.posicao && x.status === 'em_uso');
      r.numero_esperado = pn ? pn.numero_fogo : null;
      r.confere = !!pn && r.numero_encontrado === pn.numero_fogo;
      if (!r.confere && !r.foto_path) throw new Error('Número diferente do cadastro: tire a foto do número de fogo');
      const lay = this.d.layouts.find(x => x.codigo === v.layout) || {};
      r.psi_min = p.psi_min; r.psi_max = p.psi_max;
      r.fora_faixa = num(r.psi) < num(p.psi_min) || num(r.psi) > num(p.psi_max);
      r.sulco_baixo = r.sulco_mm !== null && r.sulco_mm !== undefined && r.sulco_mm !== '' && num(r.sulco_mm) < num(lay.sulco_alerta_mm || 3);
      r.data = r.data || hojeISO();
      r.motorista_id = window.Motor.motoristaDaPlaca(this.d.vinculos, r.placa, r.data);
      r.criado_em = new Date().toISOString();
      let cal = this.d.calibragens.find(c => c.placa === r.placa && c.data === r.data);
      if (!cal) { cal = { id: uuid(), placa: r.placa, data: r.data, motorista_id: r.motorista_id, observacao: 'Conferência pneu a pneu', foto_path: null }; this.d.calibragens.push(cal); }
      r.calibragem_id = cal.id;
    },
    avisarPneu(r) {
      const v = this.d.veiculos.find(x => x.placa === r.placa);
      const p = this.d.layout_posicoes.find(x => x.layout === v.layout && x.codigo === r.posicao);
      const rot = p ? p.rotulo : r.posicao;
      if (!r.confere || r.fora_faixa) {
        const msg = [!r.confere ? `Número de fogo ${r.numero_encontrado}, cadastro diz ${r.numero_esperado || 'nenhum pneu'}` : null,
          r.fora_faixa ? `Pressão ${n1(r.psi, 1).replace(/,0$/, '')} PSI, faixa ${n1(r.psi_min)} a ${n1(r.psi_max)}` : null].filter(Boolean).join(' · ');
        this.avisar(['escritorio', 'diretoria', 'oficina'], 'Pneu · ' + r.placa + ' · ' + r.posicao, rot + ': ' + msg);
      }
      if (r.sulco_baixo && !this.d.defeitos.some(d => d.placa === r.placa && d.item === 'pneus' && d.item_nome === 'Pneu ' + r.posicao && !d.corrigido_em)) {
        const df = { id: uuid(), checklist_id: null, motorista_id: r.motorista_id, placa: r.placa, item: 'pneus', item_nome: 'Pneu ' + r.posicao,
          descricao: `${rot}: sulco ${n1(r.sulco_mm, 1).replace(/,0$/, '')} mm (pneu ${r.numero_encontrado})`, seguranca: true, foto_path: r.foto_path || null, aberto_em: new Date().toISOString() };
        this.d.defeitos.push(df); this.avisarDefeito(df);
      }
    },
    async inserirVarios(t, linhas) { const out = []; for (const l of linhas) out.push(await this.inserir(t, l)); return out; },
    async atualizar(t, filtro, mud) {
      if (t === 'regua') { Object.assign(this.d.regua, mud); this.salvar(); return; }
      const alvo = this.d[t].filter(x => Object.keys(filtro).every(k => x[k] === filtro[k]));
      if (t === 'diarios_viagem' || t === 'diario_notas') {
        for (const x of alvo) {
          const novo = Object.assign({}, x, mud), antes = clone(x);
          if (t === 'diarios_viagem') this.prepDiario(novo, x); else this.prepNota(novo, x);
          Object.assign(x, novo);
          if (t === 'diarios_viagem') { this.avisarFimDiario(x, antes); this.marcarPendentes(x, antes.status); }
        }
        this.salvar(); return;
      }
      for (const x of alvo) {
        if (t === 'competencias' && mud.status && mud.status !== x.status) this.fluxo(x, mud.status);
        if (t === 'apuracoes') this.checarTrava(x.competencia);
        if (t === 'motoristas') { mud = Object.assign({}, mud); this.checarMotorista(mud, x.id); }
        if (t === 'vinculos') { this.checarVinculo(Object.assign({}, x, mud), x.id); if (mud.fim && !x.fim) this.logVinculo(Object.assign({}, x, mud), 'encerrado', mud.motivo); }
        Object.assign(x, mud);
      }
      this.salvar();
    },
    async upsert(t, linhas, chaves) {
      if (!this.d[t]) this.d[t] = [];
      for (const l of linhas) {
        const x = this.d[t].find(y => chaves.every(k => y[k] === l[k]));
        if (t === 'apuracoes') this.checarTrava(l.competencia);
        if (x) Object.assign(x, l); else this.d[t].push(Object.assign({ id: uuid() }, l));
      }
      this.salvar();
    },
    async excluir(t, filtro) {
      if (t === 'apuracoes') this.checarTrava(filtro.competencia);
      if (t === 'vinculos') for (const x of this.d[t].filter(x => Object.keys(filtro).every(k => x[k] === filtro[k]))) this.logVinculo(x, 'apagado');
      if (t === 'diario_notas' && S.perfil.papel === 'motorista') for (const x of this.d[t].filter(x => Object.keys(filtro).every(k => x[k] === filtro[k]))) {
        const dv = this.d.diarios_viagem.find(y => y.id === x.diario_id) || {};
        if (x.entregue_em || dv.status !== 'em_rota') throw new Error('Essa NF não pode mais sair da viagem');
      }
      if (t === 'diarios_viagem' && S.perfil.papel !== 'diretoria') throw new Error('Só a Diretoria apaga um diário. Use Cancelar.');
      if (t === 'carregamentos_rodotrem') {
        if (!['escritorio', 'diretoria'].includes(S.perfil.papel)) throw new Error('Só o escritório e a Diretoria excluem carregamentos');
        for (const x of this.d[t].filter(x => Object.keys(filtro).every(k => x[k] === filtro[k]))) this.checarAberta(x.competencia, x.data);
      }
      this.d[t] = this.d[t].filter(x => !Object.keys(filtro).every(k => x[k] === filtro[k])); this.salvar();
    },
    checarTrava(comp) {
      const c = this.d.competencias.find(x => x.id === comp);
      if (c && ['aprovada', 'publicada'].includes(c.status)) throw new Error(`Apuração ${comp} já aprovada: peça à Diretoria para reabrir`);
    },
    // mesmas regras do banco (trigger controlar_competencia e avisar_resultado)
    fluxo(c, novo) {
      const papel = S.perfil.papel;
      if (['aprovada', 'publicada'].includes(novo) && papel !== 'diretoria') throw new Error('Só a Diretoria aprova ou publica a apuração');
      if (['aprovada', 'publicada'].includes(c.status) && ['aberta', 'em_aprovacao'].includes(novo) && papel !== 'diretoria')
        throw new Error('Só a Diretoria reabre uma apuração aprovada');
      const agora = new Date().toISOString();
      if (novo === 'em_aprovacao') c.enviada_em = agora;
      if (novo === 'aprovada') c.aprovada_em = agora;
      if (novo === 'publicada' && c.status !== 'publicada') {
        c.publicada_em = agora;
        const corte = num(this.d.regua.corte) || 80;
        for (const m of this.d.motoristas) {
          const a = this.d.apuracoes.find(x => x.competencia === c.id && x.motorista_id === m.id);
          this.d.notificacoes.push({
            id: uuid(), perfil_id: 'demo-' + m.id, titulo: 'Resultado da bonificação ' + c.id, lida: false, criado_em: agora,
            corpo: !a ? 'O resultado do mês saiu. Abra o app para ver.'
              : a.apto ? `Você fez ${pts(a.pontos)} pontos e vai receber ${reais(a.valor)}`
                : `Você fez ${pts(a.pontos)} pontos. Faltaram ${pts(Math.max(0, corte - num(a.pontos)))} para receber.`
          });
        }
      }
    },
    async enviarFoto(blob) {
      const p = 'demo/' + uuid() + '.jpg';
      this.d.fotos[p] = await blobParaDataURL(blob); this.salvar(); return p;
    },
    async urlFoto(p) { return (this.d.fotos || {})[p] || null; },
    async sair() { }
  };

  // ---------------- dados: modo Supabase ----------------
  const Supa = {
    nome: 'supa', sb: null, uid: null, canal: null,
    async iniciar(cfg) {
      if (!window.supabase) await carregarScript(SUPABASE_JS);
      this.recuperando = /type=recovery/.test(location.hash || '');
      this.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
      this.sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') this.recuperando = true; });
      const { data } = await this.sb.auth.getSession();
      this.uid = data && data.session ? data.session.user.id : null;
      return !!this.uid;
    },
    async entrar(email, senha) {
      const { data, error } = await this.sb.auth.signInWithPassword({ email, password: senha });
      if (error) throw new Error(traduzirAuth(error.message));
      this.uid = data.user.id;
    },
    async sair() { if (this.canal) this.sb.removeChannel(this.canal); await this.sb.auth.signOut(); this.uid = null; },
    async perfil() {
      const { data, error } = await this.sb.from('perfis').select('*').eq('id', this.uid).maybeSingle();
      if (error) throw error;
      return data;
    },
    async meuCadastro() {
      try {
        const { data, error } = await this.sb.from('cadastros_motorista').select('status,motivo').eq('id', this.uid).maybeSingle();
        return error ? null : data;
      } catch (e) { return null; }
    },
    async cadastrar(v) {
      const p = validarPessoa(v, true);
      const { data, error } = await this.sb.auth.signUp({
        email: p.email, password: v.senha,
        options: { data: { cadastro: 'motorista', nome: p.nome, celular: p.celular }, emailRedirectTo: location.origin + location.pathname }
      });
      if (error) throw new Error(traduzirAuth(error.message));
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('Esse e-mail já tem cadastro. Use Entrar ou Esqueci a senha.');
      const sessao = !!data.session;
      if (sessao) await this.sb.auth.signOut();
      this.uid = null;
      return { sessao, email: p.email, nome: p.nome };
    },
    async esqueci(email) {
      const e = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error('Confira o e-mail');
      const { error } = await this.sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + location.pathname });
      if (error) throw new Error(traduzirAuth(error.message));
    },
    async novaSenha(senha) {
      const { error } = await this.sb.auth.updateUser({ password: senha });
      if (error) throw new Error(traduzirAuth(error.message));
      this.recuperando = false;
    },
    async tudo(tabela) {
      const out = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await this.sb.from(tabela).select('*').range(de, de + 999);
        if (error) throw error;
        out.push(...data);
        if (data.length < 1000) break;
      }
      return out;
    },
    async carregar() {
      const nomes = ['tipos', 'motoristas', 'veiculos', 'vinculos', 'competencias', 'viagens', 'abastecimentos',
        'calibragens', 'checklists', 'defeitos', 'infracoes', 'rotas', 'apuracoes', 'notificacoes'];
      const res = await Promise.all(nomes.map(n => this.tudo(TABELA[n] || n)));
      const d = {}; nomes.forEach((n, i) => { d[n] = res[i]; });
      // 04 e 05 são opcionais: sem eles o app funciona como antes
      const extra = await Promise.all(TABELAS_EXTRA.map(n => this.tudo(n).catch(e => { console.warn('Tabela ' + n + ' indisponível:', e.message || e); return null; })));
      d.faltam = [];
      TABELAS_EXTRA.forEach((n, i) => { d[n] = extra[i] || []; if (!extra[i]) d.faltam.push(n); });
      const r = await this.sb.from('regua').select('*').eq('id', 1).maybeSingle();
      if (r.error) throw r.error;
      d.regua = r.data || Object.assign({ id: 1 }, window.Motor.REGUA_PADRAO);
      for (const t of d.tipos) { t.meta_viagens = num(t.meta_viagens); t.meta_kml = num(t.meta_kml); }
      d.tipos.sort((a, b) => a.ordem - b.ordem);
      return d;
    },
    async inserir(t, linha) {
      const { data, error } = await this.sb.from(TABELA[t] || t).insert(linha).select().single();
      if (error) throw error; return data;
    },
    async inserirVarios(t, linhas) {
      for (let i = 0; i < linhas.length; i += 500) {
        const { error } = await this.sb.from(TABELA[t] || t).insert(linhas.slice(i, i + 500));
        if (error) throw error;
      }
    },
    async atualizar(t, filtro, mud) {
      let q = this.sb.from(TABELA[t] || t).update(mud);
      for (const k of Object.keys(filtro)) q = q.eq(k, filtro[k]);
      const { error } = await q; if (error) throw error;
    },
    async upsert(t, linhas, chaves) {
      const { error } = await this.sb.from(TABELA[t] || t).upsert(linhas, { onConflict: chaves.join(',') });
      if (error) throw error;
    },
    async excluir(t, filtro) {
      let q = this.sb.from(TABELA[t] || t).delete();
      for (const k of Object.keys(filtro)) q = q.eq(k, filtro[k]);
      const { error } = await q; if (error) throw error;
    },
    async rpc(fn, args) {
      const { data, error } = await this.sb.rpc(fn, args);
      if (error) throw error; return data;
    },
    async enviarFoto(blob) {
      const p = `${this.uid}/${hojeISO()}-${uuid().slice(0, 8)}.jpg`;
      const { error } = await this.sb.storage.from('fotos').upload(p, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error; return p;
    },
    async urlFoto(p) {
      const { data, error } = await this.sb.storage.from('fotos').createSignedUrl(p, 3600);
      return error ? null : data.signedUrl;
    },
    ouvirAvisos(fn) {
      try {
        this.canal = this.sb.channel('avisos-' + this.uid)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificacoes', filter: 'perfil_id=eq.' + this.uid }, p => fn(p.new))
          .subscribe();
      } catch (e) { console.warn('Avisos em tempo real indisponíveis', e); }
    }
  };

  function carregarScript(urls) {
    return urls.reduce((p, url) => p.catch(() => new Promise((ok, falha) => {
      const s = document.createElement('script'); s.src = url; s.async = true;
      s.onload = () => (window.supabase ? ok() : falha(new Error('biblioteca não carregou')));
      s.onerror = () => falha(new Error('Não consegui baixar a biblioteca do Supabase (sem internet?)'));
      document.head.appendChild(s);
    })), Promise.reject(new Error('início')));
  }

  // ---------------- cálculo ----------------
  function competencias() { return (S.dados.competencias || []).slice().sort((a, b) => (a.id < b.id ? 1 : -1)); }
  function compAtual() { return S.dados.competencias.find(c => c.id === S.comp) || competencias()[0] || null; }
  function compPadrao() {
    const hoje = window.Motor.competenciaDaData(hojeISO()).id;
    const lista = competencias();
    return (lista.find(c => c.id === hoje) || lista[0] || {}).id || null;
  }
  function calcular(comp, regua) {
    const d = S.dados;
    return window.Motor.calcular(clone({
      regua: d.regua, tipos: d.tipos, motoristas: d.motoristas, veiculos: d.veiculos, vinculos: d.vinculos,
      competencia: comp, viagens: d.viagens, abastecimentos: d.abastecimentos, calibragens: d.calibragens,
      checklists: d.checklists, defeitos: d.defeitos, infracoes: d.infracoes, rotas: d.rotas, diarios: d.diarios_viagem || [], carregamentos: d.carregamentos_rodotrem || []
    }), regua || d.regua);
  }
  // Depois de aprovada, vale a foto tirada no envio à Diretoria
  function resultado(comp) {
    if (comp && ['aprovada', 'publicada'].includes(comp.status)) {
      const ap = (S.dados.apuracoes || []).filter(a => a.competencia === comp.id && a.detalhe && a.detalhe.criterios);
      if (ap.length) {
        const vivo = calcular(comp);
        const linhas = ap.map(a => Object.assign({}, a.detalhe, { valor: num(a.valor), apto: a.apto, total: num(a.pontos) }))
          .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
        const aptos = linhas.filter(l => l.apto);
        return Object.assign({}, vivo, {
          linhas, travado: true, regua: comp.regua_usada || vivo.regua,
          totais: { motoristas: linhas.length, aptos: aptos.length, valor: aptos.reduce((s, l) => s + l.valor, 0), pendente: false }
        });
      }
    }
    return calcular(comp);
  }
  function reguaPlanoB() {
    const B = window.Motor.REGUA_PLANO_B;
    return Object.assign({}, S.dados.regua, {
      modo_autonomia: B.modo_autonomia, rotas_sem_relatorio: B.rotas_sem_relatorio,
      defeito_aberto_zera_zelo: B.defeito_aberto_zera_zelo, fkm_teto: B.fkm_teto
    });
  }
  const nomeMot = id => { const m = S.dados.motoristas.find(x => x.id === id); return m ? m.nome : '(sem motorista)'; };
  function vinculoHoje(placa, data) {
    const d = data || hojeISO();
    return S.dados.vinculos.filter(v => v.placa === placa && v.inicio <= d && (!v.fim || v.fim >= d))
      .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0] || null;
  }
  // placas que o motorista pode usar na data (vínculo vigente); o banco faz a mesma conta no 06
  function minhasPlacas(data) {
    const d = data || hojeISO(), mid = S.perfil.motorista_id;
    return [...new Set(S.dados.vinculos.filter(x => x.motorista_id === mid && x.inicio <= d && (!x.fim || x.fim >= d)).map(x => x.placa))].sort();
  }
  const SEM_CAMINHAO = '<div class="vazio">Você não está vinculado a nenhum caminhão hoje. Fale com o escritório.</div>';
  function placaDoMotorista(mid, data) {
    const d = data || hojeISO();
    const v = S.dados.vinculos.filter(x => x.motorista_id === mid && x.inicio <= d && (!x.fim || x.fim >= d))
      .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
    return v ? v.placa : null;
  }

  // ---------------- início ----------------
  async function iniciar() {
    try { if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { /* página sem service worker */ }
    $('#dlg-fechar').addEventListener('click', fecharDialogo);
    const cfgArq = window.APP_CONFIG || {};
    let cfg = null; try { cfg = JSON.parse(lsGet(CHAVE_CONFIG) || 'null'); } catch (e) { cfg = null; }
    if (cfgArq.supabaseUrl && cfgArq.supabaseAnonKey) cfg = { modo: 'supa', supabaseUrl: cfgArq.supabaseUrl, supabaseAnonKey: cfgArq.supabaseAnonKey, fixo: true };
    if (cfg && cfg.modo === 'supa') return abrirSupabase(cfg);
    if (cfg && cfg.modo === 'demo') return abrirDemo();
    telaCapa();
  }

  function telaCapa(msg) {
    $('#app').innerHTML = `
    <div class="capa"><div class="caixa">
      <div class="marca"><img src="logo-petrolivi.png" alt="Petrolivi"><div><h1>Bonificação dos motoristas</h1><span class="mut">App de teste · Petrolivi TRR</span></div></div>
      ${msg ? `<div class="aviso-box bad">${h(msg)}</div>` : ''}
      <div class="cartao tom">
        <h2>Ver a demonstração</h2>
        <p>Dados fictícios (Motorista Teste 01 a 16), guardados só neste aparelho. Dá para ver o app como motorista, borracheiro, escritório ou Diretoria.</p>
        <div class="acoes"><button class="btn pri" id="ir-demo" type="button">Abrir a demonstração</button><button class="btn" id="ir-cad-demo" type="button">Ver a tela de cadastro do motorista</button></div>
      </div>
      <div class="cartao" style="margin-top:14px">
        <h2>Ligar no Supabase</h2>
        <p class="mut">Em Settings &gt; API do seu projeto. A chave certa é a <b>anon public</b>. Nunca use a service_role aqui.</p>
        <form id="f-supa">
          <label for="s-url">URL do projeto</label>
          <input id="s-url" type="url" inputmode="url" autocomplete="off" placeholder="https://xxxx.supabase.co" required>
          <label for="s-key">Chave anon public</label>
          <input id="s-key" type="password" autocomplete="off" data-restore="skip" required>
          <div class="acoes"><button class="btn pri" type="submit">Ligar</button></div>
        </form>
      </div>
    </div></div>`;
    $('#ir-demo').onclick = () => { lsSet(CHAVE_CONFIG, JSON.stringify({ modo: 'demo' })); abrirDemo(); };
    $('#ir-cad-demo').onclick = () => { S.modo = 'demo'; S.D = Demo; Demo.abrir(); telaCadastro(null, true); };
    $('#f-supa').onsubmit = ev => {
      ev.preventDefault();
      const url = $('#s-url').value.trim().replace(/\/+$/, ''), key = $('#s-key').value.trim();
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) { toast('A URL deve ser como https://xxxx.supabase.co'); return; }
      if (/service_role/.test(atobSeguro(key))) { toast('Essa é a chave service_role. Use a anon public.', 6000); return; }
      const cfg = { modo: 'supa', supabaseUrl: url, supabaseAnonKey: key };
      lsSet(CHAVE_CONFIG, JSON.stringify(cfg)); abrirSupabase(cfg);
    };
  }
  function atobSeguro(jwt) { try { return atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return ''; } }

  async function abrirDemo() {
    S.modo = 'demo'; S.D = Demo; Demo.abrir();
    S.verComo = lsGet(CHAVE_VER_COMO) || 'diretoria';
    aplicarVerComo(); await recarregar(); montar();
  }
  function aplicarVerComo() {
    const v = S.verComo;
    if (v.startsWith('m:')) {
      const m = Demo.d.motoristas.find(x => x.id === v.slice(2)) || Demo.d.motoristas[0];
      S.perfil = { id: 'demo-' + m.id, papel: 'motorista', nome: m.nome, motorista_id: m.id, ativo: true };
    } else {
      S.perfil = { id: 'demo-' + v, papel: v, nome: PAPEL_NOME[v] + ' (demonstração)', ativo: true };
    }
    S.tela = TELAS_POR_PAPEL[S.perfil.papel][0];
  }

  async function abrirSupabase(cfg) {
    S.modo = 'supa'; S.D = Supa;
    $('#app').innerHTML = '<div class="capa"><div class="caixa"><h1>Bonificação dos motoristas</h1><p class="mut">Ligando no Supabase...</p></div></div>';
    try {
      const logado = await Supa.iniciar(cfg);
      if (!logado) return telaLogin(cfg);
      if (Supa.recuperando) return telaNovaSenha(cfg);
      if (/access_token=/.test(location.hash || '')) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sem histórico */ } }
      await posLogin(cfg);
    } catch (e) { console.error(e); telaCapa('Não consegui ligar no Supabase: ' + (e.message || e)); }
  }
  // ---- telas de entrada do motorista: cadastro, esqueci a senha, senha nova (arquivo 10) ----
  function capaHTML(titulo, sub, corpo, msg, ok) {
    return `<div class="capa"><div class="caixa">
      <div class="marca"><img src="logo-petrolivi.png" alt="Petrolivi"><div><h1>${h(titulo)}</h1><span class="mut">${h(sub)}</span></div></div>
      ${msg ? `<div class="aviso-box ${ok ? '' : 'bad'}">${h(msg)}</div>` : ''}${corpo}</div></div>`;
  }
  function telaRecado(titulo, texto, voltar) {
    $('#app').innerHTML = capaHTML(titulo, 'Bonificação dos motoristas',
      `<div class="cartao"><p class="recado">${h(texto)}</p><div class="acoes"><button class="btn pri" type="button" id="r-ok">Voltar ao início</button></div></div>`);
    $('#r-ok').onclick = voltar;
  }
  function telaCadastro(cfg, demo) {
    $('#app').innerHTML = capaHTML('Criar meu cadastro', 'Motorista · Bonificação dos motoristas', `
      <form id="f-cad" class="cartao" novalidate>
        <label for="c-nome">Nome completo</label><input id="c-nome" autocomplete="name" required>
        <label for="c-cel">Celular com DDD</label><input id="c-cel" type="tel" inputmode="tel" autocomplete="tel" placeholder="(94) 99123-4567" required>
        <label for="c-email">E-mail</label><input id="c-email" type="email" inputmode="email" autocomplete="email" required>
        <p class="mut"><small>O e-mail é o seu usuário para entrar no app.</small></p>
        <label for="c-senha">Senha</label><input id="c-senha" type="password" autocomplete="new-password" data-restore="skip" required>
        <label for="c-senha2">Repita a senha</label><input id="c-senha2" type="password" autocomplete="new-password" data-restore="skip" required>
        <p class="mut"><small>Pelo menos 8 caracteres. Depois de enviar, o escritório aprova o cadastro e liga você ao seu caminhão.</small></p>
        <div class="acoes"><button class="btn pri" type="submit" id="c-ok">Enviar cadastro</button><button class="btn" type="button" id="c-volta">Voltar</button></div>
      </form>`);
    const voltar = () => (demo ? telaCapa() : telaLogin(cfg));
    $('#c-volta').onclick = voltar;
    $('#c-cel').onblur = e => { const f = fmtCel(e.target.value); if (f.length >= 14) e.target.value = f; };
    $('#f-cad').onsubmit = async ev => {
      ev.preventDefault();
      const v = { nome: $('#c-nome').value, celular: $('#c-cel').value, email: $('#c-email').value, senha: $('#c-senha').value, senha2: $('#c-senha2').value };
      const bt = $('#c-ok'); bt.disabled = true;
      try {
        if (demo) {
          const r = Demo.cadastrar(v);
          telaRecado('Cadastro enviado', `Pronto, ${r.nome.split(' ')[0]}. O escritório recebeu o seu cadastro e vai aprovar e ligar você ao caminhão. Na demonstração, o pedido aparece para o Escritório em Placas e motoristas.`, voltar);
          return;
        }
        const r = await Supa.cadastrar(v);
        telaRecado('Cadastro enviado', r.sessao
          ? `Pronto, ${r.nome.split(' ')[0]}. O escritório recebeu o seu cadastro. Quando ele aprovar, você entra com o seu e-mail e a sua senha.`
          : `Pronto, ${r.nome.split(' ')[0]}. Enviamos um e-mail de confirmação para ${r.email}. Abra o link do e-mail e espere o escritório aprovar. Depois é só entrar com o seu e-mail e a sua senha.`, voltar);
      } catch (e) { bt.disabled = false; toast(e.message || String(e), 6000); }
    };
  }
  function telaEsqueci(cfg) {
    $('#app').innerHTML = capaHTML('Esqueci a senha', 'Bonificação dos motoristas', `
      <form id="f-esq" class="cartao"><label for="e-email">E-mail do cadastro</label><input id="e-email" type="email" inputmode="email" autocomplete="username" required>
        <p class="mut"><small>Chega um link no seu e-mail para criar uma senha nova.</small></p>
        <div class="acoes"><button class="btn pri" type="submit">Enviar o link</button><button class="btn" type="button" id="e-volta">Voltar</button></div></form>`);
    $('#e-volta').onclick = () => telaLogin(cfg);
    $('#f-esq').onsubmit = async ev => {
      ev.preventDefault();
      try {
        await Supa.esqueci($('#e-email').value);
        telaRecado('Link enviado', 'Se esse e-mail tiver cadastro, chega um link para criar a senha nova. Abra o link no celular em que você usa o app.', () => telaLogin(cfg));
      } catch (e) { toast(e.message || String(e), 6000); }
    };
  }
  function telaNovaSenha(cfg) {
    $('#app').innerHTML = capaHTML('Senha nova', 'Bonificação dos motoristas', `
      <form id="f-ns" class="cartao"><label for="ns-1">Senha nova</label><input id="ns-1" type="password" autocomplete="new-password" data-restore="skip" required>
        <label for="ns-2">Repita a senha</label><input id="ns-2" type="password" autocomplete="new-password" data-restore="skip" required>
        <p class="mut"><small>Pelo menos 8 caracteres.</small></p>
        <div class="acoes"><button class="btn pri" type="submit">Salvar a senha</button></div></form>`);
    $('#f-ns').onsubmit = async ev => {
      ev.preventDefault();
      const a = $('#ns-1').value, b = $('#ns-2').value;
      if (a.length < 8) { toast('A senha precisa de pelo menos 8 caracteres'); return; }
      if (a !== b) { toast('As duas senhas não são iguais'); return; }
      try {
        await Supa.novaSenha(a);
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sem histórico */ }
        toast('Senha nova salva');
        await posLogin(cfg);
      } catch (e) { toast(e.message || String(e), 6000); }
    };
  }
  function telaLogin(cfg, msg, ok) {
    $('#app').innerHTML = `
    <div class="capa"><div class="caixa">
      <div class="marca"><img src="logo-petrolivi.png" alt="Petrolivi"><div><h1>Entrar</h1><span class="mut">Bonificação dos motoristas</span></div></div>
      ${msg ? `<div class="aviso-box ${ok ? '' : 'bad'}">${h(msg)}</div>` : ''}
      <form id="f-login" class="cartao">
        <label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" required>
        <label for="l-senha">Senha</label><input id="l-senha" type="password" autocomplete="current-password" data-restore="skip" required>
        <div class="acoes"><button class="btn pri" type="submit">Entrar</button><button class="btn peq" id="l-esq" type="button">Esqueci a senha</button></div>
      </form>
      <div class="cartao" style="margin-top:14px"><h2>Primeiro acesso do motorista</h2><p class="mut">Crie o seu cadastro com nome completo, celular, e-mail e senha. O escritório aprova e libera o acesso.</p>
        <div class="acoes"><button class="btn" id="l-criar" type="button">Criar meu cadastro</button></div></div>
      ${cfg.fixo ? '' : '<p class="mut" style="margin-top:14px"><button class="btn peq" id="trocar" type="button">Trocar de projeto ou ver a demonstração</button></p>'}
    </div></div>`;
    $('#f-login').onsubmit = async ev => {
      ev.preventDefault();
      try { await Supa.entrar($('#l-email').value.trim(), $('#l-senha').value); await posLogin(cfg); }
      catch (e) { telaLogin(cfg, e.message || String(e)); }
    };
    $('#l-criar').onclick = () => telaCadastro(cfg, false);
    $('#l-esq').onclick = () => telaEsqueci(cfg);
    const t = $('#trocar'); if (t) t.onclick = () => { lsDel(CHAVE_CONFIG); telaCapa(); };
  }
  async function posLogin(cfg) {
    const p = await Supa.perfil();
    if (!p || !p.ativo || !p.papel) {
      const cad = p ? await Supa.meuCadastro() : null;
      await Supa.sair();
      if (cad && cad.status === 'aguardando') return telaLogin(cfg, 'Seu cadastro foi recebido e está esperando a aprovação do escritório. Você entra assim que ele aprovar.', true);
      if (cad && cad.status === 'recusado') return telaLogin(cfg, 'O escritório não aprovou o seu cadastro' + (cad.motivo ? ': ' + cad.motivo : '') + '. Fale com o escritório.');
      return telaLogin(cfg, 'Seu login ainda não foi liberado. Fale com o escritório.');
    }
    S.perfil = p; S.tela = TELAS_POR_PAPEL[p.papel][0];
    await recarregar(); montar();
    Supa.ouvirAvisos(n => {
      S.dados.notificacoes.unshift(n); toast(n.titulo + ': ' + (n.corpo || ''), 7000); avisoNoAparelho(n); montarAbas();
    });
  }
  function avisoNoAparelho(n) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(r => r.showNotification(n.titulo, { body: n.corpo || '', icon: 'icone-192.png', badge: 'icone-192.png' }));
      } else { new Notification(n.titulo, { body: n.corpo || '' }); }
    } catch (e) { /* aparelho sem aviso */ }
  }

  async function recarregar() {
    S.dados = await S.D.carregar();
    if (!S.comp || !S.dados.competencias.some(c => c.id === S.comp)) S.comp = compPadrao();
  }

  // ---------------- moldura ----------------
  function montar() {
    const p = S.perfil;
    let seletor = '';
    if (S.modo === 'demo') {
      const opts = ['diretoria', 'escritorio', 'borracheiro'].map(k => `<option value="${k}" ${S.verComo === k ? 'selected' : ''}>${PAPEL_NOME[k]}</option>`).join('') +
        `<optgroup label="Motorista">${Demo.d.motoristas.map(m => `<option value="m:${m.id}" ${S.verComo === 'm:' + m.id ? 'selected' : ''}>${h(m.nome)}</option>`).join('')}</optgroup>`;
      seletor = `<label class="quem" for="ver-como" style="margin:0;font-weight:500">Ver como</label><select id="ver-como">${opts}</select>`;
    } else {
      seletor = `<span class="quem">${h(p.nome || p.email)} · ${PAPEL_NOME[p.papel]}</span>`;
    }
    $('#app').innerHTML = `
      ${S.modo === 'demo' ? '<div class="faixa">Demonstração com dados fictícios, guardados só neste aparelho. Nada aqui vai para o Supabase.</div>' : ''}
      <header class="topo"><span class="nome"><img class="logo" src="logo-petrolivi.png" alt="Petrolivi"><b>Bonificação<small>dos motoristas</small></b></span>${seletor}<span class="esp"></span>
        ${S.modo === 'demo' ? '<button class="btn" id="restaurar" type="button">Restaurar exemplo</button>' : ''}
        <button class="btn" id="sair" type="button">${S.modo === 'demo' ? 'Trocar de modo' : 'Sair'}</button></header>
      <nav class="abas" id="abas" role="tablist"></nav>
      <main id="tela"></main>`;
    const vc = $('#ver-como');
    if (vc) vc.onchange = async () => { S.verComo = vc.value; lsSet(CHAVE_VER_COMO, vc.value); aplicarVerComo(); await recarregar(); montar(); };
    const rs = $('#restaurar');
    if (rs) rs.onclick = async () => { if (!(await perguntar('Voltar todos os dados da demonstração ao exemplo original?', 'Restaurar'))) return; Demo.restaurar(); await recarregar(); montar(); toast('Dados de exemplo restaurados'); };
    $('#sair').onclick = async () => {
      if (S.modo === 'demo') { lsDel(CHAVE_CONFIG); telaCapa(); return; }
      await Supa.sair(); telaLogin(JSON.parse(lsGet(CHAVE_CONFIG) || '{}').modo ? JSON.parse(lsGet(CHAVE_CONFIG)) : Object.assign({ fixo: true }, window.APP_CONFIG));
    };
    montarAbas(); abrirTela(S.tela);
  }
  function naoLidas() {
    const pid = S.perfil.id;
    return (S.dados.notificacoes || []).filter(n => n.perfil_id === pid && !n.lida).length;
  }
  function montarAbas() {
    const telas = TELAS_POR_PAPEL[S.perfil.papel];
    const abertos = S.dados.defeitos.filter(d => !d.corrigido_em);
    const contar = {
      avisos: naoLidas(),
      pneus: abertos.filter(d => d.item === 'pneus').length,
      defeitos: abertos.length,
      aprovar: S.dados.competencias.filter(c => c.status === 'em_aprovacao').length,
      cadastro: (S.dados.cadastros_motorista || []).filter(c => c.status === 'aguardando').length
    };
    $('#abas').innerHTML = telas.map(t => `<button role="tab" type="button" data-tela="${t}" aria-selected="${t === S.tela}">${NOME_TELA[t]}${contar[t] ? `<span class="n">${contar[t]}</span>` : ''}</button>`).join('');
    $$('#abas button').forEach(b => { b.onclick = () => abrirTela(b.dataset.tela); });
  }
  async function abrirTela(t) {
    S.tela = t; $$('#abas button').forEach(b => b.setAttribute('aria-selected', b.dataset.tela === t));
    const el = $('#tela');
    try { await TELAS[t](el); } catch (e) { erro(e); el.innerHTML = `<div class="aviso-box bad">${h(e.message || e)}</div>`; }
    try { window.scrollTo(0, 0); } catch (e) { /* sem rolagem */ }
  }
  async function depoisDeGravar(msg) { await recarregar(); montarAbas(); await abrirTela(S.tela); if (msg) toast(msg); }

  function barraComp(el, extra) {
    const lista = competencias();
    const c = compAtual();
    const st = c ? STATUS_COMP[c.status] : null;
    const opts = lista.map(x => `<option value="${x.id}" ${c && x.id === c.id ? 'selected' : ''}>${x.id.slice(5)}/${x.id.slice(0, 4)} (${dataBR(x.inicio).slice(0, 5)} a ${dataBR(x.fim).slice(0, 5)})</option>`).join('');
    const hoje = window.Motor.competenciaDaData(hojeISO());
    const podeAbrir = ['escritorio', 'diretoria'].includes(S.perfil.papel) && !lista.some(x => x.id === hoje.id);
    return `<div class="acoes" style="align-items:center">
      <label for="sel-comp" style="margin:0">Mês da bonificação</label>
      <select id="sel-comp" style="width:auto">${opts}</select>
      ${st ? `<span class="pill ${st[1]}">${st[0]}</span>` : ''}
      ${podeAbrir ? `<button class="btn peq" id="abrir-comp" type="button">Abrir ${hoje.id.slice(5)}/${hoje.id.slice(0, 4)}</button>` : ''}
      ${extra || ''}</div>`;
  }
  function ligarBarraComp(el) {
    const s = $('#sel-comp', el); if (s) s.onchange = () => { S.comp = s.value; abrirTela(S.tela); };
    const a = $('#abrir-comp', el);
    if (a) a.onclick = async () => {
      const c = window.Motor.competenciaDaData(hojeISO());
      try { await S.D.inserir('competencias', { id: c.id, inicio: c.inicio, fim: c.fim, status: 'aberta' }); S.comp = c.id; await depoisDeGravar('Mês aberto'); } catch (e) { erro(e); }
    };
  }
  function pillLinha(l, pendenteGeral) {
    if (l.zera) return '<span class="pill bad">Perdeu o prêmio</span>';
    if (l.apto) return '<span class="pill ok">Recebe</span>';
    if (pendenteGeral && l.total + l.pendente >= (S.dados.regua.corte || 80)) return `<span class="pill">Faltam ${pts(l.faltam)} · aguarda relatórios</span>`;
    return `<span class="pill warn">Faltam ${pts(l.faltam)}</span>`;
  }

  // ---------------- telas ----------------
  const TELAS = {};

  // ===== Motorista: Meu mês =====
  TELAS.meu_mes = async el => {
    const mid = S.perfil.motorista_id;
    const lista = competencias();
    if (!lista.length) { el.innerHTML = '<div class="vazio">O escritório ainda não abriu o mês da bonificação.</div>'; return; }
    const c = compAtual();
    const res = resultado(c);
    const l = res.linhas.find(x => x.motorista_id === mid);
    const corte = num(res.regua.corte) || 80;
    const opts = lista.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${x.id.slice(5)}/${x.id.slice(0, 4)}</option>`).join('');
    if (!l) { el.innerHTML = `<div class="vazio">Não encontrei seus dados neste mês.</div>`; return; }
    const publicado = c.status === 'publicada';
    const oficial = publicado ? (S.dados.apuracoes || []).find(a => a.competencia === c.id && a.motorista_id === mid) : null;
    const pendente = res.totais.pendente ? l.pendente : 0;
    let frase;
    if (oficial) frase = oficial.apto ? `Resultado aprovado: você vai receber <b>${reais(oficial.valor)}</b>.` : `Resultado aprovado: faltaram ${pts(Math.max(0, corte - num(oficial.pontos)))} pontos para receber.`;
    else if (l.zera) frase = 'Uma infração deste mês tira o prêmio. Fale com o escritório se quiser se defender.';
    else if (l.apto) frase = `Você já passou de ${corte}. Prêmio estimado: <b>${reais(l.preliminar)}</b> pelos ${n1(l.km)} km rodados.`;
    else frase = `Faltam <b>${pts(l.faltam)} pontos</b> para chegar a ${corte}.`;
    const fazer = [];
    const zelo = l.criterios.zelo, pneus = l.criterios.pneus;
    const nCk = parseInt(zelo.detalhe, 10) || 0, nCal = parseInt(pneus.detalhe, 10) || 0;
    if (!publicado && nCk < res.regua.min_checklists) fazer.push(`Faça mais ${res.regua.min_checklists - nCk} checklist(s) até ${dataBR(c.fim)} (vale ${res.regua.peso_zelo} pontos).`);
    if (!publicado && nCal < res.regua.min_calibragens) fazer.push(`Passe na borracharia para calibrar: falta(m) ${res.regua.min_calibragens - nCal} até ${dataBR(c.fim)} (vale ${res.regua.peso_pneus} pontos).`);
    const meusDef = S.dados.defeitos.filter(d => d.motorista_id === mid && !d.corrigido_em);
    for (const d of meusDef) fazer.push(`Defeito em aberto: ${NOME_ITEM[d.item] || d.item}. Fica aberto até a correção.`);
    el.innerHTML = `
      <div class="acoes" style="align-items:center"><label for="sel-comp" style="margin:0">Mês</label><select id="sel-comp" style="width:auto">${opts}</select>
        <span class="mut">${dataBR(c.inicio)} a ${dataBR(c.fim)}</span></div>
      <section class="cartao tom">
        <h1>Olá, ${h((S.perfil.nome || '').split(' ')[0] || 'motorista')}</h1>
        <button type="button" class="placar placar-btn" id="mm-det" aria-label="Ver os detalhes dos seus pontos"><b>${pts(oficial ? oficial.pontos : l.total)}</b><span class="mut">de 100 pontos ${oficial ? '' : '· prévia'}</span><span class="ver">Ver detalhes ›</span></button>
        <div class="medidor" role="img" aria-label="${pts(l.total)} de 100 pontos, corte em ${corte}">
          ${pendente ? `<i class="pend" style="left:${Math.min(100, l.total)}%;width:${Math.min(100 - l.total, pendente)}%"></i>` : ''}
          <i style="width:${Math.min(100, oficial ? oficial.pontos : l.total)}%"></i><s style="left:${corte}%"></s></div>
        <p>${frase}</p>
        ${pendente && !oficial ? `<p class="mut">Viagens e consumo entram quando o escritório importar os relatórios do mês: até mais ${pendente} pontos (faixa listrada).</p>` : ''}
        ${l.criterios.produtividade.status === 'provisorio' && !oficial ? `<p class="mut">As viagens que você lança no app já contam, mas ficam provisórias até o escritório conferir com o relatório.</p>` : ''}
      </section>
      ${fazer.length ? `<section class="cartao" style="margin-top:14px"><h2>O que dá para fazer</h2><ul>${fazer.map(f => `<li>${h(f)}</li>`).join('')}</ul></section>` : ''}
      <section class="cartao" style="margin-top:14px"><h2>Seus pontos por critério</h2><p class="mut"><small>Toque num critério para ver o que você já comprovou e o que ainda falta.</small></p>
        ${window.Motor.CRITERIOS.map(k => { const x = l.criterios[k.id]; return `<div class="crit crit-btn" role="button" tabindex="0" data-crit="${k.id}"><b>${k.nome} <span class="ver">›</span></b><span>${x.status === 'pendente' ? '<span class="pill">Aguardando</span>' : `${pts(x.pontos)} de ${x.peso}${x.status === 'provisorio' ? ' <span class="pill warn">provisório</span>' : ''}`}</span>
          <div class="barra"><i style="width:${x.peso ? Math.round(100 * x.pontos / x.peso) : 0}%"></i></div><small>${h(x.detalhe)}</small></div>`; }).join('')}
        ${l.infracoes ? `<div class="crit crit-btn" role="button" tabindex="0" data-crit="infracoes"><b>Infrações <span class="ver">›</span></b><span>−${pts(l.deducao_aplicada)}</span><small>${l.infracoes} infração(ões) no mês</small></div>` : ''}
      </section>`;
    $('#sel-comp', el).onchange = e => { S.comp = e.target.value; abrirTela('meu_mes'); };
    const abrirDet = alvo => dialogoDetalheMes(l, c, res, alvo);
    $('#mm-det', el).onclick = () => abrirDet(null);
    $$('[data-crit]', el).forEach(x => { x.onclick = () => abrirDet(x.dataset.crit); x.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirDet(x.dataset.crit); } }; });
  };
  // ---- Meu mês: detalhe de cada critério (o que o motorista já comprovou e o que falta) ----
  function detalheDoMes(l, c, res) {
    const R = res.regua, mid = l.motorista_id, cr = l.criterios;
    const noMes = d => !!d && d >= c.inicio && d <= c.fim;
    const dm = d => dataBR(d).slice(0, 5);
    const fim = dataBR(c.fim);
    const sec = {};
    const titulo = k => { const x = cr[k]; return x.status === 'pendente' ? 'Aguardando relatório' : `${pts(x.pontos)} de ${x.peso} pontos`; };
    // Produtividade
    const stV = { em_rota: 'em rota', concluida: 'a conferir pelo escritório', conferida: 'conferida', divergente: 'divergente' };
    const dv = (S.dados.diarios_viagem || []).filter(x => x.motorista_id === mid && x.competencia === c.id && x.status !== 'cancelada')
      .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.numero - b.numero));
    const relV = (S.dados.viagens || []).filter(x => x.competencia === c.id && x.motorista_id === mid);
    const carV = (S.dados.carregamentos_rodotrem || []).filter(x => x.competencia === c.id && x.motorista_id === mid).sort((a, b) => (a.data < b.data ? -1 : 1));
    const mProd = cr.produtividade.meta !== undefined ? [null, String(cr.produtividade.feitas), String(cr.produtividade.meta)] : /([\d.,]+) de ([\d.,]+)/.exec(cr.produtividade.detalhe || '');
    const pf = [];
    if (cr.produtividade.status === 'pendente') pf.push(/rodotrem/.test(cr.produtividade.detalhe || '') ? 'O escritório ainda vai lançar os carregamentos do rodotrem.' : 'O escritório ainda vai importar o relatório de viagens do mês.');
    else if (mProd) {
      const feitas = Number(mProd[1].replace(',', '.')), meta = Number(mProd[2].replace(',', '.'));
      if (meta > feitas) pf.push(`Faltam ${String(Math.round((meta - feitas) * 10) / 10).replace('.', ',')} viagem(ns) para a meta do mês (${String(meta).replace('.', ',')}).`);
    }
    const aConf = dv.filter(x => x.status !== 'conferida').length;
    if (aConf && !relV.length) pf.push(`${aConf} viagem(ns) lançada(s) no app ainda não conferida(s) pelo escritório.`);
    sec.produtividade = {
      feito: (relV.length ? relV.map(x => `Relatório de viagens: <b>${num(x.viagens)}</b> viagem(ns) na placa ${h(x.placa)}`) : [])
        .concat(carV.map(x => `Carregamento do rodotrem · ${dm(x.data)} · ${h(x.placa)} · ${h(x.origem)}`))
        .concat(dv.map(x => `Diário nº ${h(x.numero)} · ${dm(x.data)} · ${h(stV[x.status] || x.status)}`)),
      vazio: 'Nenhuma viagem lançada no app neste mês.', falta: pf
    };
    // Autonomia
    const ab = (S.dados.abastecimentos || []).filter(x => x.competencia === c.id && x.motorista_id === mid).sort((a, b) => (a.data < b.data ? -1 : 1));
    const tp = (S.dados.tipos || []).find(t => t.codigo === l.tipo);
    const af = [];
    if (cr.autonomia.status === 'pendente') af.push('O escritório ainda vai importar o relatório de abastecimento do mês.');
    else if (cr.autonomia.pontos < cr.autonomia.peso && tp) af.push(`A média do mês ficou abaixo da meta de ${num(tp.meta_kml).toFixed(2).replace('.', ',')} km/L do ${h(tp.nome)}.`);
    sec.autonomia = {
      feito: (cr.autonomia.kml ? [`Média do mês: <b>${num(cr.autonomia.kml).toFixed(2).replace('.', ',')} km/L</b> (${n1(cr.autonomia.km)} km com ${n1(cr.autonomia.litros)} L)`] : [])
        .concat(ab.map(x => `${dm(x.data)} · ${h(x.placa)} · ${n1(x.km)} km · ${n1(x.litros)} L`)),
      vazio: 'Nenhum abastecimento no relatório ainda.', falta: af
    };
    // Pneus
    const cal = (S.dados.calibragens || []).filter(x => x.motorista_id === mid && noMes(x.data)).sort((a, b) => (a.data < b.data ? -1 : 1));
    const faltaCal = Math.max(0, R.min_calibragens - cal.length);
    sec.pneus = {
      feito: cal.map(x => `Calibragem em ${dm(x.data)} · ${h(x.placa)}`), vazio: 'Nenhuma calibragem registrada pelo borracheiro neste mês.',
      falta: faltaCal ? [`Falta(m) ${faltaCal} calibragem(ns) até ${fim}. Passe na borracharia.`] : []
    };
    // Zelo
    const ck = (S.dados.checklists || []).filter(x => x.motorista_id === mid && noMes(x.data)).sort((a, b) => (a.data < b.data ? -1 : 1));
    const dias = [...new Set(ck.map(x => x.data))];
    const desc = dv.filter(x => num(x.zelo_desconto) > 0);
    const semAval = dv.filter(x => num(x.zelo_desconto) <= 0 && !x.avaliado_em && !['em_rota'].includes(x.status) && faltasDaViagem(x).length);
    const defs = (S.dados.defeitos || []).filter(x => x.motorista_id === mid && !x.corrigido_em);
    const zf = [];
    if (dias.length < R.min_checklists) zf.push(`Falta(m) ${R.min_checklists - dias.length} checklist(s) em dias diferentes até ${fim}.`);
    for (const x of semAval) zf.push(`Diário nº ${h(x.numero)} (${dm(x.data)}): ${h(faltasDaViagem(x).join(', '))}. O escritório ainda vai avaliar.`);
    for (const d of defs) zf.push(`Defeito em aberto: ${h(nomeDefeito(d))}. Fica aberto até a correção ser lançada.`);
    sec.zelo = {
      feito: dias.map(d => `Checklist em ${dm(d)} · ${h((ck.find(x => x.data === d) || {}).placa || '')}`)
        .concat(desc.map(x => `<span class="neg">−${pts(num(x.zelo_desconto))}</span> no diário nº ${h(x.numero)} (${dm(x.data)})${x.avaliacao_obs ? ': ' + h(x.avaliacao_obs) : ''}`)),
      vazio: 'Nenhum checklist neste mês.', falta: zf
    };
    // Rotas
    const rf = [];
    if (cr.rotas.status === 'premissa') rf.push('Ainda sem o relatório do rastreador. Quando o escritório lançar, este critério pode mudar.');
    else if (cr.rotas.pontos < cr.rotas.peso) rf.push('A conferência de rotas e horários tirou pontos neste mês. Fale com o escritório para saber o motivo.');
    sec.rotas = { feito: [h(cr.rotas.detalhe)], vazio: '', falta: rf };
    // Infrações
    const inf = (S.dados.infracoes || []).filter(x => x.competencia === c.id && x.motorista_id === mid && x.status !== 'improcedente');
    const NP = window.Motor.NIVEL_PONTOS || {};
    sec.infracoes = {
      feito: inf.map(x => `${dm(x.data)} · ${h(x.tipo || 'Infração')} · nível ${h(x.nivel)} <span class="neg">−${NP[x.nivel] || 0}</span>${x.zera_premio ? ' · tira o prêmio do mês' : ''}${x.descricao ? '<br><small>' + h(x.descricao) + '</small>' : ''}`),
      vazio: 'Nenhuma infração neste mês.', falta: []
    };
    const nomes = Object.fromEntries(window.Motor.CRITERIOS.map(k => [k.id, k.nome]));
    nomes.infracoes = 'Infrações';
    const cabs = Object.fromEntries(window.Motor.CRITERIOS.map(k => [k.id, titulo(k.id)]));
    cabs.infracoes = inf.length ? `−${pts(l.deducao_aplicada)} pontos` : 'nenhuma';
    return { sec, nomes, cabs };
  }
  function dialogoDetalheMes(l, c, res, alvo) {
    const { sec, nomes, cabs } = detalheDoMes(l, c, res);
    const ordem = window.Motor.CRITERIOS.map(k => k.id).concat('infracoes');
    const ids = alvo ? [alvo] : ordem;
    const lista = (itens, vazio) => (itens.length ? `<ul class="det-lista">${itens.map(t => `<li>${t}</li>`).join('')}</ul>` : `<p class="mut">${h(vazio)}</p>`);
    const corte = num(res.regua.corte) || 80;
    const corpo = (alvo ? '' : `<p class="det-topo"><b>${pts(l.total)} de 100 pontos</b> · o prêmio começa em ${corte}${l.faltam > 0 ? ` · faltam ${pts(l.faltam)}` : ''}</p>`) +
      ids.map(k => `<section class="det-sec"><h3>${h(nomes[k])} <small class="mut">${h(cabs[k])}</small></h3>
        <h4>O que você já comprovou</h4>${lista(sec[k].feito, sec[k].vazio)}
        ${k === 'infracoes' ? '' : `<h4>O que ainda falta</h4>${sec[k].falta.length ? `<ul class="det-lista falta">${sec[k].falta.map(t => `<li>${t}</li>`).join('')}</ul>` : '<p class="mut">Nada: este critério está completo.</p>'}`}</section>`).join('') +
      (alvo ? '<div class="acoes"><button class="btn" type="button" id="det-todos">Ver todos os critérios</button></div>' : '');
    abrirDialogo(alvo ? nomes[alvo] : 'Seus pontos em detalhe', corpo, cx => {
      const t = $('#det-todos', cx); if (t) t.onclick = () => { fecharDialogo(); dialogoDetalheMes(l, c, res, null); };
    });
  }

  // ===== Motorista: Checklist diário (arquivo 07: o diário é o checklist que conta no Zelo) =====
  TELAS.checklist = async el => {
    const diario = modelosDoPapel('motorista').find(m => m.pontua_zelo);
    if (diario) return telaFormulario(el, diario.codigo, '');
    return telaZelo(el, '');
  };
  // versão anterior (zelo + checklists de registro lado a lado), guardada para quando voltarem os outros checklists
  TELAS.checklistVarios = async el => {
    const mods = modelosDoPapel('motorista');
    if (!mods.length) return telaZelo(el, '');
    if (!S.ckModelo || (S.ckModelo !== 'zelo' && !mods.some(m => m.codigo === S.ckModelo))) S.ckModelo = 'zelo';
    const botoes = [{ codigo: 'zelo', nome: 'Zelo do caminhão' }].concat(mods)
      .map(m => `<button type="button" class="neu" data-mod="${h(m.codigo)}" aria-pressed="${S.ckModelo === m.codigo}">${h(m.nome)}</button>`).join('');
    const topo = `<div class="seg" role="group" aria-label="Qual checklist" style="margin-bottom:12px;flex-wrap:wrap">${botoes}</div>`;
    if (S.ckModelo === 'zelo') await telaZelo(el, topo);
    else await telaFormulario(el, S.ckModelo, topo);
    $$('[data-mod]', el).forEach(b => { b.onclick = () => { S.ckModelo = b.dataset.mod; abrirTela(S.tela); }; });
  };
  async function telaZelo(el, topo) {
    const mid = S.perfil.motorista_id;
    const placaVinc = placaDoMotorista(mid);
    const placas = S.perfil.papel === 'motorista' ? minhasPlacas() : S.dados.veiculos.filter(v => v.ativo !== false).map(v => v.placa).sort();
    if (!placas.length) { el.innerHTML = `${topo}<h1>Checklist do caminhão</h1>${SEM_CAMINHAO}`; return; }
    const c = S.dados.competencias.find(x => x.id === window.Motor.competenciaDaData(hojeISO()).id);
    const feitos = c ? new Set(S.dados.checklists.filter(k => k.motorista_id === mid && k.data >= c.inicio && k.data <= c.fim).map(k => k.data)).size : 0;
    const abertos = S.dados.defeitos.filter(d => d.motorista_id === mid && !d.corrigido_em);
    const marc = {};
    const fotos = [];
    const fotoItem = {};
    el.innerHTML = `${topo}
      <h1>Checklist do caminhão</h1>
      <p class="mut">${c ? `Neste mês: ${feitos} de ${S.dados.regua.min_checklists} feitos (dias diferentes). ` : ''}Conta pontos no Zelo. Marque o que tiver defeito, tire a foto de cada defeito e pelo menos uma foto do caminhão.</p>
      ${abertos.length ? `<ul class="alertas">${abertos.map(d => `<li class="bad">${h(nomeDefeito(d))} em aberto desde ${dataBR(d.aberto_em)}: continua aberto até a correção ser lançada.</li>`).join('')}</ul>` : ''}
      <form id="f-ck" class="cartao">
        <label for="ck-placa">Placa</label>
        ${placas.length === 1 ? `<p class="placa-fixa" style="margin:4px 0 10px"><b>${h(placas[0])}</b> · caminhão vinculado a você</p>` : ''}
        <select id="ck-placa" required ${placas.length === 1 ? 'hidden' : ''}>${placas.map(p => `<option ${p === placaVinc ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <label>Itens</label>
        <div class="itens">${ITENS.map(i => `<div class="item"><span>${h(i.nome)}</span><div class="seg" role="group" aria-label="${h(i.nome)}">
          <button type="button" class="okb" data-item="${i.id}" data-v="ok" aria-pressed="true">OK</button>
          <button type="button" class="badb" data-item="${i.id}" data-v="defeito" aria-pressed="false">Defeito</button></div></div>
          <div id="desc-${i.id}" hidden><input placeholder="O que está com defeito em ${h(i.nome.toLowerCase())}?" data-desc="${i.id}">
            <label for="fi-${i.id}">Foto do defeito (obrigatória)</label><input id="fi-${i.id}" type="file" accept="image/*" capture="environment" data-fotoitem="${i.id}">
            <div class="fotos" id="fip-${i.id}"></div></div>`).join('')}</div>
        <label for="ck-fotos">Fotos (até 3)</label>
        <input id="ck-fotos" type="file" accept="image/*" capture="environment" multiple>
        <div class="fotos" id="ck-prev"></div>
        <label for="ck-obs">Observação</label><textarea id="ck-obs" placeholder="Opcional"></textarea>
        <div class="acoes"><button class="btn pri" type="submit" id="ck-enviar">Enviar checklist</button></div>
      </form>`;
    ITENS.forEach(i => { marc[i.id] = 'ok'; });
    $$('.seg button', el).forEach(b => {
      b.onclick = () => {
        const it = b.dataset.item; marc[it] = b.dataset.v;
        $$(`.seg button[data-item="${it}"]`, el).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === marc[it]));
        $('#desc-' + it, el).hidden = marc[it] !== 'defeito';
      };
    });
    $$('[data-fotoitem]', el).forEach(inp => {
      inp.onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { const b = await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280); fotoItem[inp.dataset.fotoitem] = b; $('#fip-' + inp.dataset.fotoitem, el).innerHTML = `<img alt="Foto do defeito" src="${URL.createObjectURL(b)}">`; } catch (er) { erro(er); }
      };
    });
    $('#ck-fotos', el).onchange = async e => {
      for (const f of Array.from(e.target.files || [])) {
        if (fotos.length >= 3) break;
        try { fotos.push(await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280)); } catch (er) { erro(er); }
      }
      e.target.value = '';
      $('#ck-prev', el).innerHTML = fotos.map(b => `<img alt="Foto do checklist" src="${URL.createObjectURL(b)}">`).join('');
    };
    $('#f-ck', el).onsubmit = async ev => {
      ev.preventDefault();
      if (!fotos.length) { toast('Tire pelo menos uma foto do caminhão.'); return; }
      const semFoto = ITENS.filter(i => marc[i.id] === 'defeito' && !fotoItem[i.id]);
      if (semFoto.length) { toast('Tire a foto do defeito: ' + semFoto.map(i => i.nome).join(', '), 5000); return; }
      const btn = $('#ck-enviar', el); btn.disabled = true; btn.textContent = 'Enviando...';
      try {
        const paths = []; for (const b of fotos) paths.push(await S.D.enviarFoto(b));
        const pathItem = {}; for (const k of Object.keys(fotoItem)) if (marc[k] === 'defeito') pathItem[k] = await S.D.enviarFoto(fotoItem[k]);
        const placa = $('#ck-placa', el).value;
        const ck = await S.D.inserir('checklists', { motorista_id: mid, placa, data: hojeISO(), itens: marc, observacao: $('#ck-obs', el).value || null, foto_paths: paths });
        const def = ITENS.filter(i => marc[i.id] === 'defeito');
        for (const i of def) {
          const ja = abertos.some(d => d.item === i.id && d.placa === placa);
          if (ja) continue;
          await S.D.inserir('defeitos', { checklist_id: ck.id, motorista_id: mid, placa, item: i.id, seguranca: i.seg,
            descricao: ($(`[data-desc="${i.id}"]`, el).value || '').trim() || null, foto_path: pathItem[i.id] || paths[0] });
        }
        await depoisDeGravar(def.length ? `Checklist enviado. ${def.length} defeito(s) aberto(s) para correção.` : 'Checklist enviado. Obrigado!');
      } catch (e) { erro(e); btn.disabled = false; btn.textContent = 'Enviar checklist'; }
    };
  }

  // ===== Checklists com itens do banco (arquivo 04; desde o 07 só o diário está ativo) =====
  function modelosDoPapel(papel) {
    return (S.dados.checklist_modelos || []).filter(m => m.ativo !== false && (papel === 'todos' || m.publico === papel)).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }
  const itensDoModelo = cod => (S.dados.checklist_itens || []).filter(i => i.modelo === cod).sort((a, b) => a.ordem - b.ordem);
  const nomeModelo = cod => ((S.dados.checklist_modelos || []).find(m => m.codigo === cod) || {}).nome || cod;
  const naoOk = (it, v) => it.tipo === 'escolha' && (it.opcoes_ok || []).length > 0 && !!v && !it.opcoes_ok.includes(v);
  function lembreteDias(mod, ultimo) {
    if (!mod.dias_semana || !mod.dias_semana.length) return '';
    const hoje = new Date(hojeISO() + 'T12:00:00').getDay();
    const dias = mod.dias_semana.map(d => DIAS_SEMANA[d]).join(', ');
    const eHoje = mod.dias_semana.includes(hoje);
    const feitoHoje = ultimo && ultimo.data === hojeISO();
    return `<div class="aviso-box ${eHoje && !feitoHoje ? 'warn' : ''}">Dias: ${dias}. ${feitoHoje ? 'Hoje já foi registrado.' : eHoje ? 'Hoje é dia de fazer.' : 'Hoje não é dia.'}${ultimo ? ' Último: ' + dataBR(ultimo.data) + '.' : ''}</div>`;
  }
  async function telaFormulario(el, cod, topo) {
    const mod = (S.dados.checklist_modelos || []).find(m => m.codigo === cod);
    if (!mod) { el.innerHTML = (topo || '') + '<div class="vazio">Checklist não encontrado.</div>'; return; }
    const itens = itensDoModelo(cod);
    const campos = Array.isArray(mod.campos) ? mod.campos : [];
    const ehMot = S.perfil.papel === 'motorista';
    const placaVinc = ehMot ? placaDoMotorista(S.perfil.motorista_id) : null;
    const placas = ehMot ? minhasPlacas() : S.dados.veiculos.filter(v => v.ativo !== false).map(v => v.placa).sort();
    if (ehMot && mod.pede_placa && !placas.length) { el.innerHTML = `${topo || ''}<h1>${h(mod.nome)}</h1>${SEM_CAMINHAO}`; return; }
    const meus = (S.dados.checklist_registros || []).filter(r => r.modelo === cod && (!ehMot || r.motorista_id === S.perfil.motorista_id))
      .sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1));
    const resp = {}, foto = {}, fotosCam = [];
    // checklist que conta no Zelo (o diário): contagem do mês, defeitos em aberto e foto geral do caminhão
    const zelo = !!mod.pontua_zelo;
    let zeloTopo = '';
    if (zelo) {
      const mid = ehMot ? S.perfil.motorista_id : null;
      const c = mid ? S.dados.competencias.find(x => x.id === window.Motor.competenciaDaData(hojeISO()).id) : null;
      const feitos = c ? new Set((S.dados.checklists || []).filter(k => k.motorista_id === mid && k.data >= c.inicio && k.data <= c.fim).map(k => k.data)).size : null;
      const abertos = mid ? S.dados.defeitos.filter(d => d.motorista_id === mid && !d.corrigido_em) : [];
      zeloTopo = `<p class="mut">${feitos !== null ? `Neste mês: ${feitos} de ${S.dados.regua.min_checklists} feitos (dias diferentes). ` : ''}Conta pontos no Zelo. Responda item por item; o que não estiver conforme pede foto e vai na hora para a oficina e o escritório.</p>
      ${abertos.length ? `<ul class="alertas">${abertos.map(d => `<li class="bad">${h(nomeDefeito(d))} em aberto desde ${dataBR(d.aberto_em)}: continua aberto até a correção ser lançada.</li>`).join('')}</ul>` : ''}`;
    }
    const temOk = itens.some(it => it.tipo === 'escolha' && (it.opcoes_ok || []).length);
    const umaPlaca = ehMot && placas.length === 1;
    el.innerHTML = `${topo || ''}<h1>${h(mod.nome)}</h1>
      ${mod.descricao ? `<p class="mut">${h(mod.descricao)}</p>` : ''}
      ${zeloTopo}
      ${lembreteDias(mod, meus[0])}
      <form id="f-reg" class="cartao" style="margin-top:12px">
        ${mod.pede_placa ? `<label for="rg-placa">Placa</label>
          ${umaPlaca ? `<p class="placa-fixa" style="margin:4px 0 10px"><b>${h(placas[0])}</b> · caminhão vinculado a você</p>` : ''}
          <select id="rg-placa" required ${umaPlaca ? 'hidden' : ''}>${placas.map(p => `<option ${p === placaVinc ? 'selected' : ''}>${p}</option>`).join('')}</select>` : ''}
        ${campos.map(c => `<label for="cp-${h(c.id)}">${h(c.nome)}${c.obrigatorio ? '' : ' (opcional)'}</label>
          <input id="cp-${h(c.id)}" data-campo="${h(c.id)}" type="${c.tipo === 'hora' ? 'time' : c.tipo === 'numero' ? 'number' : 'text'}" ${c.obrigatorio ? 'required' : ''}>`).join('')}
        <label>Itens</label>
        ${temOk ? `<div class="acoes" style="margin:4px 0 8px"><button class="btn peq" type="button" id="rg-tudo-ok">Marcar tudo conforme</button><small class="mut">depois mude só o que não estiver</small></div>` : ''}
        <div class="itens">${itens.map(it => `<div class="item" style="flex-wrap:wrap"><span>${h(it.texto)}${it.obrigatorio ? '' : ' <small class="mut">(opcional)</small>'}${it.ajuda ? `<br><small class="mut">${h(it.ajuda)}</small>` : ''}</span>
          ${it.tipo === 'escolha' ? `<div class="seg" role="group" aria-label="${h(it.texto)}">${(it.opcoes || []).map(o => `<button type="button" data-it="${h(it.codigo)}" data-v="${h(o)}" aria-pressed="false" class="${(it.opcoes_ok || []).length ? ((it.opcoes_ok || []).includes(o) ? 'okb' : 'badb') : 'neu'}">${h(o)}</button>`).join('')}</div>`
            : it.tipo === 'numero' ? `<input type="number" step="any" inputmode="decimal" data-txt="${h(it.codigo)}" style="max-width:140px">`
              : `<textarea data-txt="${h(it.codigo)}" style="width:100%"></textarea>`}</div>
          <div id="nok-${h(it.codigo)}" hidden><input data-obs="${h(it.codigo)}" placeholder="O que está errado?">
            <label for="nf-${h(it.codigo)}">Foto (obrigatória)</label><input id="nf-${h(it.codigo)}" type="file" accept="image/*" capture="environment" data-nf="${h(it.codigo)}">
            <div class="fotos" id="nfp-${h(it.codigo)}"></div></div>`).join('')}</div>
        ${zelo ? `<label for="rg-fotos">Fotos do caminhão (pelo menos 1, até 3)</label>
        <input id="rg-fotos" type="file" accept="image/*" capture="environment" multiple>
        <div class="fotos" id="rg-prev"></div>` : ''}
        <label for="rg-obs">Observação</label><textarea id="rg-obs" placeholder="Opcional"></textarea>
        <div class="acoes"><button class="btn pri" type="submit" id="rg-ok">Enviar</button></div>
      </form>
      ${meus.length ? `<h2 style="margin-top:20px">Últimos enviados</h2><ul class="lista">${meus.slice(0, 8).map(r => linhaRegistro(r)).join('')}</ul>` : ''}
      ${mod.fonte ? `<p class="mut" style="margin-top:14px"><small>Base: ${h(mod.fonte)}</small></p>` : ''}`;
    $$('[data-it]', el).forEach(b => {
      b.onclick = () => {
        const it = itens.find(x => x.codigo === b.dataset.it); resp[it.codigo] = b.dataset.v;
        $$(`[data-it="${it.codigo}"]`, el).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === resp[it.codigo]));
        $('#nok-' + it.codigo, el).hidden = !naoOk(it, resp[it.codigo]);
      };
    });
    $$('[data-nf]', el).forEach(inp => {
      inp.onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { foto[inp.dataset.nf] = await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280); $('#nfp-' + inp.dataset.nf, el).innerHTML = `<img alt="Foto" src="${URL.createObjectURL(foto[inp.dataset.nf])}">`; } catch (er) { erro(er); }
      };
    });
    const tudoOk = $('#rg-tudo-ok', el);
    if (tudoOk) tudoOk.onclick = () => {
      for (const it of itens) {
        if (it.tipo !== 'escolha' || !(it.opcoes_ok || []).length) continue;
        resp[it.codigo] = it.opcoes_ok[0];
        $$(`[data-it="${it.codigo}"]`, el).forEach(x => x.setAttribute('aria-pressed', x.dataset.v === resp[it.codigo]));
        $('#nok-' + it.codigo, el).hidden = true;
      }
    };
    const inFotos = $('#rg-fotos', el);
    if (inFotos) inFotos.onchange = async e => {
      for (const f of Array.from(e.target.files || [])) {
        if (fotosCam.length >= 3) break;
        try { fotosCam.push(await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280)); } catch (er) { erro(er); }
      }
      e.target.value = '';
      $('#rg-prev', el).innerHTML = fotosCam.map(b => `<img alt="Foto do caminhão" src="${URL.createObjectURL(b)}">`).join('');
    };
    ligarFotos(el);
    $$('[data-reg]', el).forEach(b => { b.onclick = () => verRegistro(b.dataset.reg); });
    $('#f-reg', el).onsubmit = async ev => {
      ev.preventDefault();
      if (zelo && !fotosCam.length) { toast('Tire pelo menos uma foto do caminhão.'); return; }
      for (const it of itens) {
        const v = it.tipo === 'escolha' ? resp[it.codigo] : ($(`[data-txt="${it.codigo}"]`, el).value || '').trim();
        if (it.obrigatorio && !v) { toast('Responda: ' + it.texto, 5000); return; }
        if (naoOk(it, v) && !foto[it.codigo]) { toast('Tire a foto do item: ' + it.texto, 5000); return; }
      }
      const b = $('#rg-ok', el); b.disabled = true; b.textContent = 'Enviando...';
      try {
        const respostas = [];
        for (const it of itens) {
          const v = it.tipo === 'escolha' ? resp[it.codigo] : ($(`[data-txt="${it.codigo}"]`, el).value || '').trim();
          if (!v) continue;
          const x = { item: it.codigo, valor: it.tipo === 'numero' ? Number(String(v).replace(',', '.')) : v };
          if (naoOk(it, v)) { x.foto = await S.D.enviarFoto(foto[it.codigo]); x.obs = ($(`[data-obs="${it.codigo}"]`, el).value || '').trim() || null; }
          respostas.push(x);
        }
        const cp = {}; $$('[data-campo]', el).forEach(i => { if (i.value.trim()) cp[i.dataset.campo] = i.value.trim(); });
        const fp = []; for (const bl of fotosCam) fp.push(await S.D.enviarFoto(bl));
        const r = await S.D.inserir('checklist_registros', { modelo: cod, placa: mod.pede_placa ? $('#rg-placa', el).value : null, data: hojeISO(),
          campos: cp, respostas, observacao: $('#rg-obs', el).value.trim() || null, foto_paths: fp });
        await depoisDeGravar(r && r.problemas ? `Checklist enviado. ${r.problemas} item(ns) não conforme(s) avisado(s) à oficina e ao escritório.` : (zelo ? 'Checklist enviado e contado no Zelo de hoje. Obrigado!' : 'Enviado. Obrigado!'));
      } catch (e) { erro(e); b.disabled = false; b.textContent = 'Enviar'; }
    };
  }
  function linhaRegistro(r) {
    const local = r.placa || [r.campos && r.campos.cliente, r.campos && r.campos.patrimonio].filter(Boolean).join(' · ') || '';
    const hora = r.criado_em ? new Date(r.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    return `<li><div><b>${h(nomeModelo(r.modelo))}</b>${local ? ' · ' + h(local) : ''} ${r.problemas ? `<span class="pill bad">${r.problemas} problema(s)</span>` : '<span class="pill ok">Tudo OK</span>'}<br>
      <small>${dataBR(r.data)}${hora ? ' às ' + hora : ''} · ${h(r.autor_nome || (r.motorista_id ? nomeMot(r.motorista_id) : ''))}</small></div>
      <button class="btn peq" type="button" data-reg="${h(r.id)}">Ver</button></li>`;
  }
  function verRegistro(id) {
    const r = (S.dados.checklist_registros || []).find(x => x.id === id); if (!r) return;
    const mod = (S.dados.checklist_modelos || []).find(m => m.codigo === r.modelo) || { campos: [] };
    const itens = itensDoModelo(r.modelo);
    const campos = (Array.isArray(mod.campos) ? mod.campos : []).filter(c => r.campos && r.campos[c.id]);
    abrirDialogo(nomeModelo(r.modelo), `<p class="mut">${dataBR(r.data)} · ${h(r.autor_nome || '')}${r.placa ? ' · ' + h(r.placa) : ''}</p>
      ${campos.length ? `<ul class="lista">${campos.map(c => `<li><span>${h(c.nome)}</span><b>${h(r.campos[c.id])}</b></li>`).join('')}</ul>` : ''}
      <ul class="lista">${itens.map(it => { const x = (r.respostas || []).find(y => y.item === it.codigo); const v = x ? x.valor : null;
        return `<li><div>${h(it.texto)}${x && x.obs ? `<br><small>${h(x.obs)}</small>` : ''}</div><div>${v === null || v === undefined ? '<span class="mut">sem resposta</span>' : `<span class="pill ${naoOk(it, v) ? 'bad' : ''}">${h(v)}</span>`}
        ${x && x.foto ? ` <button class="btn peq" type="button" data-foto="${h(x.foto)}">Foto</button>` : ''}</div></li>`; }).join('')}</ul>
      ${r.observacao ? `<p>${h(r.observacao)}</p>` : ''}`, c => ligarFotos(c));
  }

  // ===== Leitor de QR e código de barras (câmera, foto ou digitação) =====
  // Usa o leitor do próprio celular (Android/Chrome) e, onde não houver, a biblioteca ZXing (vendor/zxing.min.js).
  function cinzaDoQuadro(fonte, larg, alt) {
    const lado = Math.min(1, 1280 / Math.max(larg, alt));
    const w = Math.max(1, Math.round(larg * lado)), hh = Math.max(1, Math.round(alt * lado));
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const ctx = c.getContext('2d'); ctx.drawImage(fonte, 0, 0, w, hh);
    const px = ctx.getImageData(0, 0, w, hh).data, cinza = new Uint8ClampedArray(w * hh);
    for (let i = 0, j = 0; i < cinza.length; i++, j += 4) cinza[i] = (px[j] * 299 + px[j + 1] * 587 + px[j + 2] * 114) / 1000;
    return { cinza, w, hh };
  }
  function lerComZXing(cinza, w, hh, tipo) {
    const Z = window.ZXing; if (!Z) return null;
    const dicas = new Map();
    dicas.set(Z.DecodeHintType.POSSIBLE_FORMATS, tipo === 'qr' ? [Z.BarcodeFormat.QR_CODE] : [Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.ITF, Z.BarcodeFormat.QR_CODE]);
    dicas.set(Z.DecodeHintType.TRY_HARDER, true);
    const leitor = new Z.MultiFormatReader(); leitor.setHints(dicas);
    const tentar = dados => { try { return leitor.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(dados.c, dados.w, dados.h))), dicas).getText(); } catch (e) { return null; } };
    let r = tentar({ c: cinza, w, h: hh });
    if (!r && tipo !== 'qr') { // DANFE fotografado de pé: gira 90 graus e tenta de novo
      const g = new Uint8ClampedArray(w * hh);
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) g[x * hh + (hh - 1 - y)] = cinza[y * w + x];
      r = tentar({ c: g, w: hh, h: w });
    }
    return r;
  }
  async function decodificar(fonte, larg, alt, tipo) {
    if ('BarcodeDetector' in window) {
      try {
        const sup = await window.BarcodeDetector.getSupportedFormats();
        const quero = (tipo === 'qr' ? ['qr_code'] : ['code_128', 'itf', 'qr_code']).filter(f => sup.includes(f));
        if (quero.length) { const r = await new window.BarcodeDetector({ formats: quero }).detect(fonte); if (r.length) return r[0].rawValue; }
      } catch (e) { /* segue para o ZXing */ }
    }
    if (!larg || !alt) return null;
    const q = cinzaDoQuadro(fonte, larg, alt);
    return lerComZXing(q.cinza, q.w, q.hh, tipo);
  }
  // tipo 'qr' (rota do diário) ou 'nf' (código de barras do DANFE). Devolve o texto lido ou null.
  function lerCodigo(tipo, titulo, exemplo) {
    return new Promise(ok => {
      let fim = false, stream = null, timer = null;
      const d = $('#dlg');
      const acabar = v => { if (fim) return; fim = true; parar(); d.removeEventListener('close', aoFechar); ok(v); fecharDialogo(); };
      const aoFechar = () => acabar(null);
      const parar = () => { clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
      d.addEventListener('close', aoFechar);
      const ehQR = tipo === 'qr';
      abrirDialogo(titulo, `
        <video id="lc-video" playsinline muted style="width:100%;max-height:52vh;border-radius:12px;background:#111" hidden></video>
        <p class="lc-msg" id="lc-msg">${ehQR ? 'Aponte a câmera para o QR do alto da página do diário.' : 'Aponte a câmera para o código de barras da nota (DANFE).'}</p>
        ${exemplo ? '<button class="btn pri fase-btn" type="button" id="lc-ex">Usar exemplo (demonstração)</button>' : ''}
        <details class="lc-mais"><summary>Não está lendo?</summary>
          <div class="acoes"><button class="btn" type="button" id="lc-cam">Abrir a câmera de novo</button>
            <label class="btn" for="lc-foto" style="display:inline-flex;align-items:center">Tirar foto do código</label></div>
          <input id="lc-foto" type="file" accept="image/*" capture="environment" hidden>
          <label for="lc-dig">${ehQR ? 'Ou cole o link da rota' : 'Ou digite a chave da nota (44 números)'}</label>
          <input id="lc-dig" ${ehQR ? 'inputmode="url" placeholder="https://www.google.com/maps/dir/..."' : 'inputmode="numeric" placeholder="0000 0000 0000 ..."'} autocomplete="off">
          <div class="acoes"><button class="btn" type="button" id="lc-usar">Usar o que digitei</button></div>
        </details>
        <button class="btn fase-link" type="button" id="lc-sair">Cancelar</button>`, c => {
        const msg = t => { $('#lc-msg', c).textContent = t; };
        $('#lc-sair', c).onclick = () => acabar(null);
        $('#lc-usar', c).onclick = () => { const v = $('#lc-dig', c).value.trim(); if (v) acabar(v); else toast(ehQR ? 'Cole o link da rota.' : 'Digite a chave da nota.'); };
        if (exemplo) $('#lc-ex', c).onclick = () => acabar(exemplo);
        $('#lc-foto', c).onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          msg('Lendo a foto...');
          try {
            const img = new Image(); const url = URL.createObjectURL(f);
            await new Promise((s, n) => { img.onload = s; img.onerror = n; img.src = url; });
            const r = await decodificar(img, img.naturalWidth, img.naturalHeight, tipo);
            URL.revokeObjectURL(url);
            if (r) acabar(r); else msg('Não consegui ler o código nessa foto. Chegue mais perto, com luz, ou digite.');
          } catch (er) { msg('Não consegui abrir a foto.'); }
          e.target.value = '';
        };
        const abrirCamera = async () => {
          if (fim) return;
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('A câmera não abriu aqui. Toque em "Não está lendo?" para tirar foto ou digitar.'); return; }
          parar();
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
            if (fim) { parar(); return; }
            const v = $('#lc-video', c); v.hidden = false; v.srcObject = stream; await v.play();
            msg(ehQR ? 'Procurando o QR...' : 'Procurando o código. Deixe o código deitado na tela.');
            let ocupado = false;
            timer = setInterval(async () => {
              if (ocupado || fim || !v.videoWidth) return; ocupado = true;
              try { const r = await decodificar(v, v.videoWidth, v.videoHeight, tipo); if (r) acabar(r); } finally { ocupado = false; }
            }, 400);
          } catch (er) { msg('A câmera não abriu (permissão negada?). Toque em "Não está lendo?" para tirar foto ou digitar.'); }
        };
        $('#lc-cam', c).onclick = abrirCamera;
        abrirCamera(); // abre a câmera sozinha: um toque a menos para o motorista
      });
    });
  }

  // ===== Motorista: Viagem (diário de viagem + NF de cada entrega) =====
  const nfTxt = n => `NF ${n.numero_nf}${n.serie && n.serie !== 1 ? '-' + n.serie : ''}`;
  const kmTxt = v => (v === null || v === undefined || v === '' ? '-' : n1(v) + ' km');
  const STATUS_DIARIO = { em_rota: ['Em rota', 'ac'], concluida: ['Aguarda conferência', 'warn'], conferida: ['Conferida', 'ok'], divergente: ['Divergente', 'bad'], cancelada: ['Cancelada', ''] };
  const pillDiario = s => { const x = STATUS_DIARIO[s] || [s, '']; return `<span class="pill ${x[1]}">${x[0]}</span>`; };
  const notasDo = id => (S.dados.diario_notas || []).filter(n => n.diario_id === id).sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1));
  // Informação não enviada pelo motorista (arquivo 09): não trava a viagem, vai para a avaliação interna
  const FALTA_TXT = { foto_km_saida: 'foto do km na saída', foto_km_chegada: 'foto do km na chegada', litros: 'litros', foto_canhoto: 'foto do canhoto' };
  function faltasDaViagem(x) {
    const ns = notasDo(x.id), itens = faltasDiario(x).map(k => 'sem ' + FALTA_TXT[k]);
    const sc = ns.filter(n => faltasNota(n).includes('foto_canhoto')).length, sl = ns.filter(n => faltasNota(n).includes('litros')).length;
    const pe = ['em_rota', 'cancelada'].includes(x.status) ? 0 : ns.filter(n => !n.entregue_em).length;
    if (sc) itens.push(`${sc} NF sem foto do canhoto`);
    if (sl) itens.push(`${sl} NF sem litros`);
    if (pe) itens.push(`${pe} NF sem entrega`);
    return itens;
  }
  const descZeloTxt = x => (num(x.zelo_desconto) > 0 ? `−${pts(x.zelo_desconto)} no Zelo` : '');

  async function fotoInput(inp, prev, rotulo) {
    const f = inp.files[0]; if (!f) return null;
    const b = await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280);
    prev.innerHTML = `<img alt="${h(rotulo)}" src="${URL.createObjectURL(b)}">`;
    return b;
  }

  // ----- Viagem do motorista em fases: uma tela por vez, letra grande, um botão principal -----
  // 1 Diário (nº + QR) · 2 Notas da carga · 3 Km de saída · 4 Entregas (cada nota abre a descarga) · 5 Chegada
  // As fases 1 a 3 ficam guardadas no aparelho até "Começar viagem"; só então a viagem e as notas vão ao banco.
  const FASES = ['Diário', 'Notas', 'Saída', 'Entregas', 'Chegada'];
  const rascChave = () => `bonif_viagem_rasc_${S.modo}_${S.perfil.motorista_id || S.perfil.id || 'x'}`;
  const rascLer = () => { try { return JSON.parse(lsGet(rascChave()) || 'null'); } catch (e) { return null; } };
  const rascGravar = r => lsSet(rascChave(), JSON.stringify(r));
  const rascApagar = () => lsDel(rascChave());
  let faseV = null;        // dentro da viagem aberta: null = lista de entregas; {descarga: id|'fora', info}; 'chegada'
  let acabouDeEncerrar = null;
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  function cabFase(n, titulo, sub) {
    return `<div class="fase-topo"><div class="fase-passos" role="img" aria-label="Passo ${n} de 5">${FASES.map((f, i) => `<span class="${i + 1 < n ? 'feito' : i + 1 === n ? 'agora' : ''}"></span>`).join('')}</div>
      <p class="fase-n">Passo ${n} de 5 · ${FASES[n - 1]}</p><h1>${titulo}</h1>${sub ? `<p class="fase-sub">${sub}</p>` : ''}</div>`;
  }
  function historicoV(meus) {
    const lista = meus.filter(x => x.status !== 'em_rota').slice(0, 15);
    if (!lista.length) return '';
    return `<details class="fase-hist"><summary>Minhas últimas viagens</summary><ul class="lista">${lista.map(x => {
      const ns = notasDo(x.id), fl = faltasDaViagem(x), dz = descZeloTxt(x);
      return `<li><b>Diário ${x.numero}</b> · ${dataBR(x.data)} · ${h(x.placa)} ${pillDiario(x.status)}<br><small>${ns.filter(n => n.entregue_em).length} de ${ns.length} NF entregues${x.km_chegada ? ' · ' + n1(x.km_chegada - x.km_saida) + ' km rodados' : ''} (previsto ${kmTxt(x.km_previsto)})</small>${fl.length ? `<br><small>Faltou: ${h(fl.join(', '))}</small>` : ''}${dz ? `<br><small><b>${dz}</b>${x.avaliacao_obs ? ': ' + h(x.avaliacao_obs) : ''}</small>` : ''}</li>`; }).join('')}</ul></details>`;
  }
  async function fotoBotao(inp, prev, rotulo, lab) {
    const b = await fotoInput(inp, prev, rotulo);
    if (b && lab) { lab.textContent = 'Tirar outra foto'; lab.classList.remove('pri'); }
    return b;
  }

  TELAS.viagem = async el => {
    if ((S.dados.faltam || []).includes('diarios_viagem')) { el.innerHTML = '<div class="vazio">O registro de viagem ainda não foi ligado no banco (arquivo 08). Fale com o escritório.</div>'; return; }
    const mid = S.perfil.motorista_id;
    const placas = minhasPlacas();
    const meus = (S.dados.diarios_viagem || []).filter(x => x.motorista_id === mid || placas.includes(x.placa)).sort((a, b) => (a.saida_em < b.saida_em ? 1 : -1));
    const aberta = meus.find(x => x.status === 'em_rota');
    if (aberta) { rascApagar(); return faseViagem(el, aberta); }
    faseV = null;
    if (!placas.length) { el.innerHTML = SEM_CAMINHAO + historicoV(meus); return; }
    const r = rascLer();
    if (r && r.rota && r.dia === hojeISO() && placas.includes(r.placa)) return r.etapa === 'saida' ? faseSaida(el, r) : faseNotas(el, r);
    if (r) rascApagar();
    return faseDiario(el, placas, meus);
  };

  // Passo 1: número do diário e QR do alto da página
  function faseDiario(el, placas, meus) {
    const exemplo = S.modo === 'demo' ? 'https://www.google.com/maps/dir/-5.4200,-49.0800/-5.3000,-49.0700/-5.2500,-49.1500/' : null;
    el.innerHTML = `<div class="fase">
      ${acabouDeEncerrar ? `<div class="aviso-box ok">Viagem do diário ${acabouDeEncerrar} encerrada. Na próxima saída, comece aqui.</div>` : ''}
      ${cabFase(1, 'Diário de viagem', placas.length === 1 ? `Caminhão <b>${h(placas[0])}</b>` : '')}
      ${placas.length > 1 ? `<label for="fd-placa">Caminhão</label><select id="fd-placa" class="grande">${placas.map(p => `<option>${h(p)}</option>`).join('')}</select>` : ''}
      <label for="fd-num">Número do diário</label>
      <input id="fd-num" class="grande" inputmode="numeric" autocomplete="off" placeholder="Nº impresso no diário">
      <button class="btn pri fase-btn" type="button" id="fd-qr">Ler QR do diário</button>
      <p class="fase-dica">É o QR do alto da página.</p></div>${historicoV(meus)}`;
    $('#fd-qr', el).onclick = async () => {
      const numero = Math.trunc(num($('#fd-num', el).value));
      if (!(numero > 0)) { toast('Digite o número do diário.'); $('#fd-num', el).focus(); return; }
      const ja = (S.dados.diarios_viagem || []).find(x => Number(x.numero) === numero && x.status !== 'cancelada');
      if (ja) { toast(`O diário nº ${numero} já foi lançado (${dataBR(ja.data)}).`, 5000); return; }
      const t = await lerCodigo('qr', 'Ler QR do diário', exemplo); if (!t) return;
      let rota; try { rota = Object.assign({ link: t }, lerRota(t)); } catch (er) { toast(er.message, 5000); return; }
      const r = { dia: hojeISO(), placa: placas.length > 1 ? $('#fd-placa', el).value : placas[0], numero, rota, notas: [], etapa: 'notas' };
      acabouDeEncerrar = null; rascGravar(r); faseNotas(el, r);
    };
  }

  // Passo 2: só as notas da carga, em letra grande
  function faseNotas(el, r) {
    const np = (r.rota.paradas || []).length;
    const exemploNF = () => {
      if (S.modo !== 'demo') return null;
      const usadas = new Set((S.dados.diario_notas || []).map(n => n.numero_nf).concat(r.notas.map(n => n.numero_nf)));
      let n = 7001; while (usadas.has(n)) n++; return chaveExemplo(n);
    };
    el.innerHTML = `<div class="fase">${cabFase(2, 'Notas da carga', `Diário <b>${r.numero}</b> · ${plural(np, 'entrega', 'entregas')} na rota`)}
      ${r.notas.length ? `<ul class="fase-notas">${r.notas.map((n, i) => `<li><span class="nf-grande">${nfTxt(n)}</span><button class="btn peq" type="button" data-tirar="${i}" aria-label="Tirar ${nfTxt(n)}">Tirar</button></li>`).join('')}</ul>`
        : '<p class="fase-vazio">Leia o código de barras de cada nota que você vai levar.</p>'}
      ${r.notas.length ? `<p class="fase-conta"><b>${plural(r.notas.length, 'nota lida', 'notas lidas')}</b></p>` : ''}
      <button class="btn ${r.notas.length ? '' : 'pri'} fase-btn" type="button" id="fn-ler">${r.notas.length ? 'Ler mais uma nota' : 'Ler código da nota'}</button>
      ${r.notas.length ? '<button class="btn pri fase-btn" type="button" id="fn-ok">Pronto, são essas</button>' : ''}
      <button class="btn fase-link" type="button" id="fn-volta">Voltar e ler outro diário</button></div>`;
    $('#fn-ler', el).onclick = async () => {
      const t = await lerCodigo('nf', 'Ler a nota da carga', exemploNF()); if (!t) return;
      let info; try { info = lerChaveNFe(t); } catch (er) { toast(er.message, 5000); return; }
      if (r.notas.some(n => n.chave === info.chave)) { toast(`A ${nfTxt(info)} já está na lista.`); return; }
      const outra = (S.dados.diario_notas || []).find(n => n.chave === info.chave);
      if (outra) { const dv = (S.dados.diarios_viagem || []).find(x => x.id === outra.diario_id); toast(`A ${nfTxt(info)} já está no diário nº ${dv ? dv.numero : '?'}.`, 5000); return; }
      r.notas.push({ chave: info.chave, numero_nf: info.numero_nf, serie: info.serie });
      rascGravar(r); faseNotas(el, r); toast(`${nfTxt(info)} lida.`);
    };
    $$('[data-tirar]', el).forEach(b => {
      b.onclick = async () => {
        const n = r.notas[Number(b.dataset.tirar)];
        if (!(await perguntar(`Tirar a ${nfTxt(n)} da lista?`, 'Tirar'))) return;
        r.notas.splice(Number(b.dataset.tirar), 1); rascGravar(r); faseNotas(el, r);
      };
    });
    if ($('#fn-ok', el)) $('#fn-ok', el).onclick = () => { r.etapa = 'saida'; rascGravar(r); faseSaida(el, r); };
    $('#fn-volta', el).onclick = async () => {
      if (r.notas.length && !(await perguntar('Apagar o que foi lido deste diário e começar de novo?', 'Apagar'))) return;
      rascApagar(); await TELAS.viagem(el);
    };
  }

  // Passo 3: km do painel com foto; aqui a viagem vai para o banco
  function faseSaida(el, r) {
    let foto = null;
    el.innerHTML = `<div class="fase">${cabFase(3, 'Km de saída', `Diário <b>${r.numero}</b> · ${plural(r.notas.length, 'nota', 'notas')} na carga`)}
      <label for="fs-km">Km do painel agora</label>
      <input id="fs-km" class="grande" inputmode="numeric" autocomplete="off" placeholder="Ex.: 123456">
      <label class="btn fase-btn" for="fs-foto" id="fs-lab">Tirar foto do painel</label>
      <input id="fs-foto" type="file" accept="image/*" capture="environment" hidden>
      <div class="fotos" id="fs-prev"></div>
      <button class="btn pri fase-btn" type="button" id="fs-ok">Começar viagem</button>
      <button class="btn fase-link" type="button" id="fs-volta">Voltar às notas</button></div>`;
    $('#fs-foto', el).onchange = async e => { try { foto = await fotoBotao(e.target, $('#fs-prev', el), 'Foto do km na saída', $('#fs-lab', el)); } catch (er) { erro(er); } };
    $('#fs-volta', el).onclick = () => { r.etapa = 'notas'; rascGravar(r); faseNotas(el, r); };
    $('#fs-ok', el).onclick = async () => {
      const km = num($('#fs-km', el).value);
      if (!(km > 0)) { toast('Digite o km do painel.'); $('#fs-km', el).focus(); return; }
      if (!foto && !(await perguntar('Seguir sem a foto do km do painel? Fica registrado como informação não enviada, e o escritório avalia no Zelo.', 'Seguir sem foto'))) return;
      const b = $('#fs-ok', el); b.disabled = true; b.textContent = 'Enviando...';
      let dv;
      try {
        const p = foto ? await S.D.enviarFoto(foto) : null;
        dv = await S.D.inserir('diarios_viagem', { numero: r.numero, placa: r.placa, data: hojeISO(), rota_link: r.rota.link, km_saida: km, foto_km_saida: p, status: 'em_rota' });
      } catch (er) { erro(er); b.disabled = false; b.textContent = 'Começar viagem'; return; }
      const falhas = [];
      for (const n of r.notas) { try { await S.D.inserir('diario_notas', { diario_id: dv.id, chave: n.chave }); } catch (er) { falhas.push(`${nfTxt(n)} (${er.message || er})`); } }
      rascApagar(); faseV = null;
      await depoisDeGravar(falhas.length ? null : 'Viagem começou. Boa viagem!');
      if (falhas.length) toast(`A viagem começou, mas ${plural(falhas.length, 'nota não entrou', 'notas não entraram')}: ${falhas.join('; ')}`, 9000);
    };
  }

  function faseViagem(el, v) {
    if (faseV && faseV.descarga) {
      if (faseV.descarga === 'fora') return faseDescarga(el, v, null);
      const n = notasDo(v.id).find(x => x.id === faseV.descarga && !x.entregue_em);
      if (n) return faseDescarga(el, v, n);
      faseV = null;
    }
    if (faseV === 'chegada') return faseChegada(el, v);
    return faseEntregas(el, v);
  }

  // Passo 4: lista das entregas; cada nota abre a sua descarga
  function faseEntregas(el, v) {
    const ns = notasDo(v.id), ent = ns.filter(n => n.entregue_em), falta = ns.filter(n => !n.entregue_em);
    const listaAberta = !ent.length;
    const novaChave = () => {
      if (S.modo !== 'demo') return null;
      const usadas = new Set((S.dados.diario_notas || []).map(n => n.numero_nf));
      let n = 7001; while (usadas.has(n)) n++; return chaveExemplo(n);
    };
    el.innerHTML = `<div class="fase">${cabFase(4, 'Entregas', `Diário <b>${v.numero}</b> · ${h(v.placa)}`)}
      <p class="fase-conta"><b>${ent.length} de ${ns.length}</b> ${ns.length === 1 ? 'entregue' : 'entregues'}</p>
      ${ns.length ? `<ul class="fase-notas">${falta.concat(ent).map(n => n.entregue_em
        ? `<li class="feita"><span class="nf-grande">${nfTxt(n)}</span><span class="fase-ok">Entregue · ${n1(n.litros)} L</span></li>`
        : `<li><span class="nf-grande">${nfTxt(n)}</span><button class="btn pri" type="button" data-entregar="${n.id}">Entregar</button></li>`).join('')}</ul>`
        : '<p class="fase-vazio">Nenhuma nota nesta viagem.</p>'}
      ${falta.length ? '<p class="fase-dica">No cliente, toque em Entregar na nota daquela descarga.</p>' : '<button class="btn pri fase-btn" type="button" id="fe-chegada">Ir para a chegada</button>'}
      <details class="fase-mais"><summary>Outras opções</summary>
        ${listaAberta ? '<button class="btn fase-btn" type="button" id="fe-mais">Ler mais uma nota da carga</button>' : ''}
        ${listaAberta ? falta.map(n => `<button class="btn fase-btn" type="button" data-tirar="${n.id}">Tirar a ${nfTxt(n)} da lista</button>`).join('') : ''}
        <button class="btn fase-btn" type="button" id="fe-fora">Entregar nota que não está na lista</button>
        ${falta.length ? '<button class="btn fase-btn" type="button" id="fe-cheg2">Encerrar a viagem agora</button>' : ''}
      </details></div>`;
    $$('[data-entregar]', el).forEach(b => { b.onclick = () => { faseV = { descarga: b.dataset.entregar }; faseViagem(el, v); }; });
    $$('[data-tirar]', el).forEach(b => {
      b.onclick = async () => {
        const n = ns.find(x => x.id === b.dataset.tirar);
        if (!(await perguntar(`Tirar a ${nfTxt(n)} desta viagem?`, 'Tirar'))) return;
        try { await S.D.excluir('diario_notas', { id: n.id }); await depoisDeGravar('Nota retirada.'); } catch (er) { erro(er); }
      };
    });
    if ($('#fe-mais', el)) $('#fe-mais', el).onclick = async () => {
      const t = await lerCodigo('nf', 'Ler a nota da carga', novaChave()); if (!t) return;
      try { lerChaveNFe(t); await S.D.inserir('diario_notas', { diario_id: v.id, chave: t.replace(/\D/g, '') }); await depoisDeGravar('Nota incluída na viagem.'); } catch (er) { erro(er); }
    };
    $('#fe-fora', el).onclick = async () => {
      const t = await lerCodigo('nf', 'Ler a nota desta entrega', novaChave()); if (!t) return;
      let info; try { info = lerChaveNFe(t); } catch (er) { toast(er.message, 5000); return; }
      const nota = ns.find(n => n.chave === info.chave);
      if (nota && nota.entregue_em) { toast(`A entrega da ${nfTxt(nota)} já foi confirmada.`, 5000); return; }
      faseV = nota ? { descarga: nota.id, lida: true } : { descarga: 'fora', info };
      faseViagem(el, v);
    };
    const irChegada = () => { faseV = 'chegada'; faseViagem(el, v); };
    if ($('#fe-chegada', el)) $('#fe-chegada', el).onclick = irChegada;
    if ($('#fe-cheg2', el)) $('#fe-cheg2', el).onclick = irChegada;
  }

  // Descarga de uma nota: ler o código dela, litros, foto do canhoto, Finalizar
  function faseDescarga(el, v, nota) {
    const fora = !nota;
    const info = fora ? faseV.info : { numero_nf: nota.numero_nf, serie: nota.serie, chave: nota.chave };
    let lida = fora || !!faseV.lida, foto = null;
    const ordem = () => { const np = (v.paradas || []).length; return np ? Math.min(notasDo(v.id).filter(n => n.entregue_em).length + 1, np) : null; };
    const desenhar = () => {
      el.innerHTML = `<div class="fase">${cabFase(4, `Descarga da ${nfTxt(info)}`, `Diário <b>${v.numero}</b>`)}
        ${fora ? '<div class="aviso-box">Essa nota não estava na lista da saída. O escritório vai ser avisado.</div>' : ''}
        ${!lida ? `<p class="fase-dica grande">Leia o código de barras da ${nfTxt(info)} para confirmar que é a nota certa.</p>
          <button class="btn pri fase-btn" type="button" id="dc-ler">Ler código da nota</button>`
        : `<p class="fase-ok fase-certo">${nfTxt(info)} conferida</p>
          <label for="dc-lt">Litros descarregados</label>
          <input id="dc-lt" class="grande" inputmode="decimal" autocomplete="off" placeholder="Ex.: 3000">
          <label class="btn fase-btn" for="dc-foto" id="dc-lab">Tirar foto do canhoto assinado</label>
          <input id="dc-foto" type="file" accept="image/*" capture="environment" hidden>
          <div class="fotos" id="dc-prev"></div>
          <button class="btn pri fase-btn" type="button" id="dc-ok">Finalizar descarga</button>`}
        <button class="btn fase-link" type="button" id="dc-volta">Voltar às entregas</button></div>`;
      $('#dc-volta', el).onclick = () => { faseV = null; faseViagem(el, v); };
      if (!lida) {
        $('#dc-ler', el).onclick = async () => {
          const t = await lerCodigo('nf', `Ler a ${nfTxt(info)}`, S.modo === 'demo' ? nota.chave : null); if (!t) return;
          let lidaInfo; try { lidaInfo = lerChaveNFe(t); } catch (er) { toast(er.message, 5000); return; }
          if (lidaInfo.chave !== nota.chave) {
            const outra = notasDo(v.id).find(n => n.chave === lidaInfo.chave);
            toast(outra ? `Essa é a ${nfTxt(outra)}. Leia a ${nfTxt(info)} ou volte e toque na nota certa.` : `Esse código não é da ${nfTxt(info)}.`, 6000);
            return;
          }
          lida = true; faseV.lida = true; desenhar();
        };
        return;
      }
      $('#dc-foto', el).onchange = async e => { try { foto = await fotoBotao(e.target, $('#dc-prev', el), 'Foto do canhoto', $('#dc-lab', el)); } catch (er) { erro(er); } };
      $('#dc-ok', el).onclick = async () => {
        const txtLt = $('#dc-lt', el).value.trim(), lt = num(txtLt);
        if (txtLt && !(lt > 0)) { toast('Os litros têm que ser maiores que zero.'); $('#dc-lt', el).focus(); return; }
        const sem = [!(lt > 0) ? 'os litros' : '', !foto ? 'a foto do canhoto' : ''].filter(Boolean);
        if (sem.length && !(await perguntar(`Finalizar sem ${sem.join(' e sem ')}? Fica registrado como informação não enviada, e o escritório avalia no Zelo.`, 'Finalizar assim'))) return;
        const b = $('#dc-ok', el); b.disabled = true; b.textContent = 'Enviando...';
        try {
          const p = foto ? await S.D.enviarFoto(foto) : null;
          const ent = { litros: lt > 0 ? lt : null, foto_canhoto: p, ordem_parada: ordem(), entregue_em: new Date().toISOString() };
          if (nota) await S.D.atualizar('diario_notas', { id: nota.id }, ent);
          else await S.D.inserir('diario_notas', Object.assign({ diario_id: v.id, chave: info.chave }, ent));
          faseV = null;
          await depoisDeGravar(`Entrega da ${nfTxt(info)} confirmada.`);
        } catch (er) { erro(er); b.disabled = false; b.textContent = 'Finalizar descarga'; }
      };
    };
    desenhar();
  }

  // Passo 5: chegada na base com km e foto
  function faseChegada(el, v) {
    const falta = notasDo(v.id).filter(n => !n.entregue_em);
    let foto = null;
    el.innerHTML = `<div class="fase">${cabFase(5, 'Chegada na base', `Diário <b>${v.numero}</b> · saída com ${kmTxt(v.km_saida)}`)}
      ${falta.length ? `<div class="aviso-box">${plural(falta.length, 'nota ainda sem entrega', 'notas ainda sem entrega')}: ${falta.map(nfTxt).join(', ')}.</div>` : ''}
      <label for="fc-km">Km do painel agora</label>
      <input id="fc-km" class="grande" inputmode="numeric" autocomplete="off" placeholder="Ex.: 123456">
      <label class="btn fase-btn" for="fc-foto" id="fc-lab">Tirar foto do painel</label>
      <input id="fc-foto" type="file" accept="image/*" capture="environment" hidden>
      <div class="fotos" id="fc-prev"></div>
      <button class="btn pri fase-btn" type="button" id="fc-ok">Encerrar viagem</button>
      <button class="btn fase-link" type="button" id="fc-volta">Voltar às entregas</button></div>`;
    $('#fc-volta', el).onclick = () => { faseV = null; faseViagem(el, v); };
    $('#fc-foto', el).onchange = async e => { try { foto = await fotoBotao(e.target, $('#fc-prev', el), 'Foto do km na chegada', $('#fc-lab', el)); } catch (er) { erro(er); } };
    $('#fc-ok', el).onclick = async () => {
      const km = num($('#fc-km', el).value);
      if (!(km > 0)) { toast('Digite o km do painel.'); $('#fc-km', el).focus(); return; }
      if (km < num(v.km_saida)) { toast(`O km da chegada está menor que o da saída (${n1(v.km_saida)}).`, 5000); return; }
      const avisos = [];
      if (falta.length) avisos.push(`${plural(falta.length, 'nota ficou', 'notas ficaram')} sem entrega confirmada (${falta.map(nfTxt).join(', ')})`);
      if (!foto) avisos.push('sem a foto do km do painel');
      if (avisos.length && !(await perguntar(`Encerrar ${avisos.length > 1 || !foto && !falta.length ? '' : 'assim mesmo '}${avisos.join(' e ')}? Fica registrado para o escritório avaliar.`, 'Encerrar'))) return;
      const b = $('#fc-ok', el); b.disabled = true; b.textContent = 'Enviando...';
      try {
        const p = foto ? await S.D.enviarFoto(foto) : null;
        await S.D.atualizar('diarios_viagem', { id: v.id }, { km_chegada: km, foto_km_chegada: p });
        faseV = null; acabouDeEncerrar = v.numero;
        await depoisDeGravar('Viagem encerrada. O escritório vai conferir.');
      } catch (er) { erro(er); b.disabled = false; b.textContent = 'Encerrar viagem'; }
    };
  }

  // ===== Escritório e Diretoria: Diários de viagem e conferência com o relatório =====
  TELAS.diarios = async el => {
    const c = compAtual();
    if ((S.dados.faltam || []).includes('diarios_viagem')) { el.innerHTML = barraComp(el) + '<div class="vazio">O registro de viagem ainda não foi ligado no banco: rode o arquivo 08 no Supabase.</div>'; ligarBarraComp(el); return; }
    if (!c) { el.innerHTML = barraComp(el) + '<div class="vazio">Nenhum mês aberto ainda.</div>'; ligarBarraComp(el); return; }
    const filtro = S.filtroDiario || 'todos';
    const todos = (S.dados.diarios_viagem || []).filter(x => x.competencia === c.id).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.numero - a.numero));
    const comFalta = x => x.status !== 'cancelada' && faltasDaViagem(x).length > 0;
    const lista = todos.filter(x => filtro === 'todos' || (filtro === 'conferir' ? ['concluida', 'divergente'].includes(x.status)
      : filtro === 'faltas' ? comFalta(x) : filtro === 'avaliar' ? comFalta(x) && !x.avaliado_em && x.status !== 'em_rota' : x.status === filtro));
    const notas = todos.filter(x => x.status !== 'cancelada').flatMap(x => notasDo(x.id));
    const cont = s => todos.filter(x => x.status === s).length;
    const foraLista = notas.filter(n => n.alerta === 'fora_da_lista').length;
    const pendentes = notas.filter(n => n.alerta === 'pendente').length;
    const nFalta = todos.filter(comFalta).length, nAvaliar = todos.filter(x => comFalta(x) && !x.avaliado_em && x.status !== 'em_rota').length;
    const descMes = todos.filter(x => x.status !== 'cancelada').reduce((s, x) => s + Math.max(0, num(x.zelo_desconto)), 0);
    el.innerHTML = `${barraComp(el)}
      <h1>Diários de viagem ${c.id.slice(5)}/${c.id.slice(0, 4)}</h1>
      <p class="mut">O motorista lança a saída, a NF de cada entrega e a chegada. A viagem conta na produtividade como provisória até a conferência com o relatório de viagens.</p>
      <div class="numeros">
        <div><b>${todos.filter(x => x.status !== 'cancelada').length}</b><span>viagens lançadas</span></div>
        <div><b>${cont('concluida') + cont('divergente')}</b><span>a conferir</span></div>
        <div><b>${cont('conferida')}</b><span>conferidas</span></div>
        <div><b>${cont('em_rota')}</b><span>em rota agora</span></div>
        <div><b>${nFalta}</b><span>com informação não enviada</span></div>
      </div>
      ${foraLista || pendentes || nAvaliar || descMes ? `<ul class="alertas">
        ${foraLista ? `<li class="warn">${foraLista} NF entregue(s) fora da lista da saída neste mês.</li>` : ''}
        ${pendentes ? `<li class="warn">${pendentes} NF da saída sem entrega em viagens já conferidas (pendentes).</li>` : ''}
        ${nAvaliar ? `<li class="warn">${nAvaliar} viagem(ns) com informação não enviada ainda sem avaliação. Abra em Ver para descontar ou não no Zelo.</li>` : ''}
        ${descMes ? `<li>Descontos no Zelo neste mês pela avaliação das viagens: ${pts(descMes)} ponto(s).</li>` : ''}</ul>` : ''}
      <section class="cartao" style="margin-top:14px"><h2>Conferir com o relatório de viagens</h2>
        <p class="mut">Cole as NF do relatório (chave de 44 números, série-número ou só o número), uma por linha ou separadas por vírgula.</p>
        <textarea id="cf-txt" placeholder="1-1236&#10;15261211222333000181550010000012371100012374"></textarea>
        <div class="acoes"><button class="btn pri" type="button" id="cf-ok">Conferir</button></div>
        <div id="cf-res"></div>
      </section>
      <div class="acoes" style="margin-top:14px;align-items:center"><label for="dv-f" style="margin:0">Mostrar</label>
        <select id="dv-f" style="width:auto">${[['todos', 'Todas'], ['conferir', 'A conferir'], ['faltas', 'Com informação não enviada'], ['avaliar', 'Faltas sem avaliação'], ['em_rota', 'Em rota'], ['conferida', 'Conferidas'], ['cancelada', 'Canceladas']].map(([k, t]) => `<option value="${k}" ${k === filtro ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${lista.length ? `<div class="scroll"><table><thead><tr><th>Diário</th><th>Data</th><th>Placa</th><th>Motorista</th><th>NF entregues</th><th>Km real x previsto</th><th>Informação não enviada</th><th>Situação</th><th></th></tr></thead><tbody>
        ${lista.map(x => { const ns = notasDo(x.id); const km = x.km_chegada ? x.km_chegada - x.km_saida : null;
          const longe = km !== null && x.km_previsto > 0 && Math.abs(km - x.km_previsto) > x.km_previsto * 0.3;
          return `<tr><td>${x.numero}</td><td>${dataBR(x.data)}</td><td>${h(x.placa)}</td><td>${h(nomeMot(x.motorista_id))}</td>
            <td>${ns.filter(n => n.entregue_em).length} de ${ns.length}${ns.some(n => n.alerta) ? ' ⚠' : ''}</td>
            <td${longe ? ' class="z"' : ''}>${km === null ? '-' : n1(km)} x ${n1(x.km_previsto)}${longe ? ' ⚠' : ''}</td>
            <td>${(fl => fl.length ? `<span class="pill warn">${fl.length}</span> <small>${h(fl.join(', '))}</small>` : '-')(faltasDaViagem(x))}${descZeloTxt(x) ? ` <span class="pill bad">${descZeloTxt(x)}</span>` : x.avaliado_em ? ' <span class="pill ok">avaliada</span>' : ''}</td>
            <td>${pillDiario(x.status)}</td>
            <td><button class="btn peq" type="button" data-ver="${x.id}">Ver</button></td></tr>`; }).join('')}</tbody></table></div>`
        : '<div class="vazio">Nenhum diário neste filtro.</div>'}`;
    ligarBarraComp(el);
    $('#dv-f', el).onchange = e => { S.filtroDiario = e.target.value; abrirTela('diarios'); };
    $('#cf-ok', el).onclick = async () => {
      const itens = $('#cf-txt', el).value.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
      if (!itens.length) { toast('Cole as NF do relatório.'); return; }
      try {
        const r = await S.D.rpc('conferir_notas', { p_itens: itens, p_competencia: c.id });
        await recarregar(); montarAbas();
        await abrirTela('diarios');
        $('#cf-res').innerHTML = `<p><b>${r.notas_conferidas}</b> NF conferida(s) · <b>${r.diarios_conferidos}</b> diário(s) fechado(s) como conferido(s).</p>
          ${r.do_relatorio_sem_app.length ? `<p class="mut">No relatório e não lançadas no app (${r.do_relatorio_sem_app.length}): ${r.do_relatorio_sem_app.map(h).join(', ')}</p>` : ''}
          ${r.do_app_sem_relatorio.length ? `<p class="mut">Entregues no app e ainda sem o relatório (${r.do_app_sem_relatorio.length}): ${r.do_app_sem_relatorio.slice(0, 40).map(x => `NF ${x.nf} (diário ${x.diario}, ${h(x.placa)})`).join(', ')}${r.do_app_sem_relatorio.length > 40 ? '...' : ''}</p>` : ''}
          ${(r.nf_pendentes || []).length ? `<p class="mut">NF da saída sem entrega, em viagens fechadas (pendentes, ${r.nf_pendentes.length}): ${r.nf_pendentes.slice(0, 40).map(x => `NF ${x.nf} (diário ${x.diario}, ${h(x.placa)})`).join(', ')}${r.nf_pendentes.length > 40 ? '...' : ''}</p>` : ''}`;
      } catch (er) { erro(er); }
    };
    $$('[data-ver]', el).forEach(b => { b.onclick = () => verDiario(b.dataset.ver); });
  };

  function verDiario(id) {
    const x = (S.dados.diarios_viagem || []).find(y => y.id === id); if (!x) return;
    const ns = notasDo(x.id);
    const pode = ['escritorio', 'diretoria'].includes(S.perfil.papel);
    const fl = faltasDaViagem(x), pend = ns.filter(n => !n.entregue_em).length;
    const pesoZelo = num((S.dados.regua || {}).peso_zelo) || 10;
    abrirDialogo(`Diário ${x.numero} · ${x.placa}`, `
      <p>${pillDiario(x.status)} ${h(nomeMot(x.motorista_id))} · ${dataBR(x.data)}</p>
      <p>Km ${kmTxt(x.km_saida)} na saída${x.foto_km_saida ? ` <button class="btn peq" type="button" data-foto="${h(x.foto_km_saida)}">Foto</button>` : ''}
        · ${x.km_chegada ? `${kmTxt(x.km_chegada)} na chegada${x.foto_km_chegada ? ` <button class="btn peq" type="button" data-foto="${h(x.foto_km_chegada)}">Foto</button>` : ''} · rodou ${kmTxt(x.km_chegada - x.km_saida)}` : 'ainda sem chegada'}
        · previsto ${kmTxt(x.km_previsto)} em ${(x.paradas || []).length} entrega(s)</p>
      <p><a href="${h(x.rota_link)}" target="_blank" rel="noopener">Abrir a rota no mapa</a></p>
      ${fl.length ? `<div class="aviso-box warn"><b>Informação não enviada:</b> ${h(fl.join(', '))}.</div>` : x.status !== 'em_rota' ? '<p class="mut">O motorista mandou toda a informação desta viagem.</p>' : ''}
      ${ns.length ? `<div class="scroll"><table><thead><tr><th>NF</th><th>Entrega</th><th>Litros</th><th>Situação</th><th></th></tr></thead><tbody>${ns.map(n => `<tr>
        <td>${nfTxt(n)}${n.alerta === 'fora_da_lista' ? ' ⚠' : ''}</td><td>${n.ordem_parada || '-'}</td><td>${n.litros ? n1(n.litros) : n.entregue_em ? '<span class="pill warn">sem litros</span>' : '-'}</td>
        <td>${n.conferida ? '<span class="pill ok">Conferida</span>' : n.entregue_em ? '<span class="pill warn">Entregue</span>' : n.alerta === 'pendente' ? '<span class="pill bad">Pendente</span>' : '<span class="pill">Não entregue</span>'}${n.alerta === 'fora_da_lista' ? ' <span class="pill warn">fora da lista</span>' : ''}${n.entregue_em && !n.foto_canhoto ? ' <span class="pill warn">sem canhoto</span>' : ''}</td>
        <td>${n.foto_canhoto ? `<button class="btn peq" type="button" data-foto="${h(n.foto_canhoto)}">Canhoto</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Sem NF lançada.</p>'}
      ${pode && x.status !== 'em_rota' && x.status !== 'cancelada' ? `<section class="cartao" style="margin:12px 0"><h2>Avaliação interna (Zelo)</h2>
        <p class="mut">Pela informação que o motorista deixou de mandar, o escritório ou a Diretoria pode descontar pontos do Zelo do mês (vale até ${pts(pesoZelo)}). Deixe 0 para não descontar.</p>
        <div class="grade"><div><label for="vd-zelo">Pontos a descontar no Zelo</label><input id="vd-zelo" type="number" inputmode="decimal" min="0" max="${pesoZelo}" step="0.5" value="${x.zelo_desconto === null || x.zelo_desconto === undefined ? '' : h(x.zelo_desconto)}" placeholder="0"></div>
        <div><label for="vd-aobs">Motivo</label><input id="vd-aobs" value="${h(x.avaliacao_obs || '')}" placeholder="Ex.: sem foto do canhoto"></div></div>
        ${x.avaliado_em ? `<p class="mut">Avaliada em ${dataBR(x.avaliado_em)}.</p>` : ''}
        <div class="acoes"><button class="btn" type="button" id="vd-aval">Salvar avaliação</button></div></section>` : ''}
      ${pode && x.status !== 'em_rota' ? `<label for="vd-obs">Observação</label><input id="vd-obs" value="${h(x.obs || '')}">
      <div class="acoes"><button class="btn pri" type="button" data-st="conferida">Marcar conferida</button><button class="btn" type="button" data-st="divergente">Divergente</button>
        ${x.status !== 'cancelada' ? '<button class="btn perigo" type="button" data-st="cancelada">Cancelar diário</button>' : ''}</div>` : ''}`, c => {
      ligarFotos(c);
      if ($('#vd-aval', c)) $('#vd-aval', c).onclick = async () => {
        const t = $('#vd-zelo', c).value.trim(), z = t === '' ? null : num(t.replace(',', '.'));
        if (z !== null && !(z >= 0)) { toast('O desconto não pode ser negativo.'); return; }
        if (z !== null && z > pesoZelo) { toast(`O Zelo vale até ${pts(pesoZelo)} pontos.`); return; }
        try {
          await S.D.atualizar('diarios_viagem', { id: x.id }, { zelo_desconto: z, avaliacao_obs: $('#vd-aobs', c).value.trim() || null });
          fecharDialogo(); await depoisDeGravar(z > 0 ? `Avaliação salva: −${pts(z)} no Zelo do motorista.` : 'Avaliação salva, sem desconto.');
        } catch (er) { erro(er); }
      };
      $$('[data-st]', c).forEach(b => {
        b.onclick = async () => {
          const st = b.dataset.st, obs = ($('#vd-obs', c) || {}).value || null;
          if (st === 'cancelada' && !(await perguntar(`Cancelar o diário ${x.numero}? Ele deixa de contar como viagem.`, 'Cancelar diário'))) return;
          if (st === 'conferida' && pend && !(await perguntar(`${plural(pend, 'NF da saída ficou', 'NF da saída ficaram')} sem entrega. Conferir assim mesmo? ${pend === 1 ? 'Ela fica marcada' : 'Elas ficam marcadas'} como pendente.`, 'Conferir'))) return;
          try {
            await S.D.atualizar('diarios_viagem', { id: x.id }, { status: st, obs });
            if (st === 'conferida') for (const n of ns.filter(y => y.entregue_em && !y.conferida)) await S.D.atualizar('diario_notas', { id: n.id }, { conferida: true });
            fecharDialogo(); await depoisDeGravar('Diário atualizado.');
          } catch (er) { erro(er); }
        };
      });
    });
  }

  // ===== Oficina: checklists dela =====
  TELAS.formularios = async el => {
    const mods = modelosDoPapel(['escritorio', 'diretoria'].includes(S.perfil.papel) ? 'todos' : S.perfil.papel);
    if (!mods.length) { el.innerHTML = '<div class="vazio">Nenhum checklist cadastrado. Rode o arquivo 04_checklists.sql no Supabase.</div>'; return; }
    if (!S.ofModelo || !mods.some(m => m.codigo === S.ofModelo)) S.ofModelo = mods[0].codigo;
    const topo = mods.length > 1 ? `<div class="seg" role="group" aria-label="Qual checklist" style="margin-bottom:12px">${mods.map(m => `<button type="button" class="neu" data-mod="${h(m.codigo)}" aria-pressed="${S.ofModelo === m.codigo}">${h(m.nome)}</button>`).join('')}</div>` : '';
    await telaFormulario(el, S.ofModelo, topo);
    $$('[data-mod]', el).forEach(b => { b.onclick = () => { S.ofModelo = b.dataset.mod; abrirTela(S.tela); }; });
  };

  // ===== Registros (escritório, Diretoria, oficina) =====
  TELAS.registros = async el => {
    const mods = modelosDoPapel('todos');
    const todos = (S.dados.checklist_registros || []).filter(r => mods.some(m => m.codigo === r.modelo)).sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1));
    const f = S.regFiltro || '';
    const lista = todos.filter(r => !f || r.modelo === f);
    const faltam = (S.dados.faltam || []).includes('checklist_registros');
    el.innerHTML = `<h1>Registros dos checklists</h1>
      <p class="mut">Cada envio fica guardado com data, hora, placa e quem preencheu. O checklist diário é o que conta pontos no Zelo; cada envio dele já soma o dia do motorista.</p>
      ${faltam ? '<div class="aviso-box warn">O arquivo 04_checklists.sql ainda não foi rodado neste Supabase.</div>' : ''}
      <div class="acoes" style="align-items:center"><label for="rg-f" style="margin:0">Mostrar</label>
        <select id="rg-f" style="width:auto"><option value="">Todos</option>${mods.map(m => `<option value="${h(m.codigo)}" ${f === m.codigo ? 'selected' : ''}>${h(m.nome)}</option>`).join('')}</select>
        <span class="pill">${lista.length}</span></div>
      ${lista.length ? `<ul class="lista">${lista.slice(0, 100).map(linhaRegistro).join('')}</ul>` : '<div class="vazio">Nenhum registro ainda.</div>'}`;
    $('#rg-f', el).onchange = e => { S.regFiltro = e.target.value; abrirTela('registros'); };
    $$('[data-reg]', el).forEach(b => { b.onclick = () => verRegistro(b.dataset.reg); });
  };

  // ===== Avisos =====
  TELAS.avisos = async el => {
    const pid = S.perfil.id;
    const lista = (S.dados.notificacoes || []).filter(n => n.perfil_id === pid).sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1));
    const podeAvisar = 'Notification' in window && Notification.permission === 'default';
    el.innerHTML = `<h1>Avisos</h1>
      <p class="mut">${S.perfil.papel === 'motorista' ? 'Quando a Diretoria publicar o resultado do mês, o aviso aparece aqui.' : 'Defeitos abertos nos checklists e pneus com problema aparecem aqui.'}${S.modo === 'supa' ? ' Com o app aberto, chega na hora.' : ''}</p>
      ${podeAvisar ? '<div class="acoes"><button class="btn" id="ativar" type="button">Avisar também na tela do celular</button></div>' : ''}
      ${lista.length ? `<ul class="lista">${lista.map(n => `<li><div><b>${h(n.titulo)}</b><br>${h(n.corpo)}<br><small>${dataBR(n.criado_em)}</small></div>${n.lida ? '' : `<button class="btn peq" data-lida="${n.id}" type="button">Marcar como lido</button>`}</li>`).join('')}</ul>`
        : '<div class="vazio">Nenhum aviso por enquanto.</div>'}`;
    const at = $('#ativar', el);
    if (at) at.onclick = async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Pronto: avisos ligados neste aparelho' : 'Avisos não autorizados'); abrirTela('avisos'); } catch (e) { erro(e); } };
    $$('[data-lida]', el).forEach(b => { b.onclick = async () => { try { await S.D.atualizar('notificacoes', { id: b.dataset.lida }, { lida: true }); await depoisDeGravar(); } catch (e) { erro(e); } }; });
  };

  // ===== Borracheiro: Calibragem pneu a pneu (arquivo 05) =====
  TELAS.calibragem = async el => {
    if (!(S.dados.layouts || []).length) return calibragemSimples(el);
    const placas = S.dados.veiculos.filter(v => v.ativo !== false).map(v => v.placa).sort();
    const v = S.calPlaca ? S.dados.veiculos.find(x => x.placa === S.calPlaca) : null;
    const data = S.calData || hojeISO();
    el.innerHTML = `<h1>Calibragem</h1>
      <form id="f-busca" class="cartao">
        <label for="cb-placa">Placa do caminhão</label>
        <div class="acoes" style="margin-top:0;flex-wrap:nowrap"><input id="cb-placa" list="cb-lista" autocomplete="off" placeholder="Ex.: TST7A07" value="${h(S.calPlaca || '')}" style="text-transform:uppercase">
          <button class="btn pri" type="submit">Buscar</button></div>
        <datalist id="cb-lista">${placas.map(p => `<option value="${p}">`).join('')}</datalist>
        <label for="cb-data">Data</label><input id="cb-data" type="date" value="${data}" max="${hojeISO()}">
      </form>
      <div id="cb-cam"></div>
      <h2 style="margin-top:20px">Últimas calibragens</h2><div id="cb-ult"></div>`;
    const buscar = () => {
      const pl = $('#cb-placa', el).value.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      S.calData = $('#cb-data', el).value || hojeISO();
      if (!pl) { S.calPlaca = null; abrirTela('calibragem'); return; }
      if (!S.dados.veiculos.some(x => x.placa === pl)) { toast('Placa ' + pl + ' não está no cadastro'); return; }
      S.calPlaca = pl; abrirTela('calibragem');
    };
    $('#f-busca', el).onsubmit = ev => { ev.preventDefault(); buscar(); };
    $('#cb-data', el).onchange = () => { if (S.calPlaca) buscar(); };
    const ult = S.dados.calibragens.slice().sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 15);
    $('#cb-ult', el).innerHTML = ult.length ? `<div class="scroll"><table><thead><tr><th>Data</th><th>Placa</th><th>Motorista</th><th>Pneus</th></tr></thead><tbody>
      ${ult.map(x => { const n = (S.dados.calibragem_pneus || []).filter(c => c.calibragem_id === x.id).length; return `<tr><td>${dataBR(x.data)}</td><td>${h(x.placa)}</td><td>${h(nomeMot(x.motorista_id))}</td><td>${n ? n + ' conferido(s)' : h(x.observacao || '')}</td></tr>`; }).join('')}</tbody></table></div>`
      : '<div class="vazio">Nenhuma ainda.</div>';
    if (!v) return;
    const lay = layoutDaPlaca(v.placa);
    const box = $('#cb-cam', el);
    if (!lay) { box.innerHTML = `<div class="aviso-box warn">A placa ${h(v.placa)} está sem desenho de pneus. Peça ao escritório para escolher o tipo em Placas e motoristas.</div>`; return; }
    const pos = posicoesDoLayout(lay.codigo);
    const confs = (S.dados.calibragem_pneus || []).filter(c => c.placa === v.placa && c.data === data);
    const ultimaConf = {}; for (const c of confs.slice().sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1))) ultimaConf[c.posicao] = c;
    const rodando = pos.filter(p => p.posicao !== 'estepe');
    const feitas = rodando.filter(p => ultimaConf[p.codigo]).length;
    const problemas = Object.values(ultimaConf).filter(c => !c.confere || c.fora_faixa || c.sulco_baixo).length;
    const vv = vinculoHoje(v.placa, data);
    box.innerHTML = `<section class="cartao" style="margin-top:14px">
      <h2 style="margin:0">${h(v.placa)} · ${h(lay.nome)}</h2>
      <p class="mut" style="margin:4px 0">${vv ? 'Motorista: ' + h(nomeMot(vv.motorista_id)) : 'Placa sem motorista no cadastro'} · ${lay.pneus} pneus rodando + ${lay.estepes} estepe(s)</p>
      <div class="acoes" style="margin-top:6px"><span class="pill ${feitas === rodando.length ? 'ok' : ''}">${feitas} de ${rodando.length} conferidos em ${dataBR(data)}</span>${problemas ? `<span class="pill bad">${problemas} com problema</span>` : ''}</div>
      <p class="mut" style="margin:8px 0 0">Toque no pneu, confira o número de fogo e lance a pressão. A frente do caminhão fica em cima.</p>
      ${desenhoCaminhao(lay.codigo, p => { const c = ultimaConf[p.codigo]; return !c ? 'pend' : (!c.confere || c.fora_faixa || c.sulco_baixo) ? 'bad' : 'ok'; }, { placa: v.placa })}
      <div class="legenda"><span><i style="background:var(--line)"></i>Falta conferir</span><span><i style="background:var(--ok)"></i>Conferido</span><span><i style="background:var(--bad)"></i>Número, pressão ou sulco com problema</span></div>
    </section>
    ${confs.length ? `<h2 style="margin-top:16px">Conferidos em ${dataBR(data)}</h2><div class="scroll"><table><thead><tr><th>Posição</th><th>Nº de fogo</th><th>PSI</th><th>Sulco</th><th></th></tr></thead><tbody>
      ${Object.values(ultimaConf).sort((a, b) => ordemPos(lay.codigo, a.posicao) - ordemPos(lay.codigo, b.posicao)).map(c => `<tr><td>${h(c.posicao)}</td><td>${h(c.numero_encontrado)}${c.confere ? '' : ` <span class="pill bad">cadastro: ${h(c.numero_esperado || 'nenhum')}</span>`}</td>
        <td>${n1(c.psi, 1).replace(/,0$/, '')}${c.fora_faixa ? ' <span class="pill bad">fora</span>' : ''}</td><td>${c.sulco_mm === null || c.sulco_mm === undefined ? '' : n1(c.sulco_mm, 1).replace(/,0$/, '') + ' mm'}${c.sulco_baixo ? ' <span class="pill warn">baixo</span>' : ''}</td>
        <td>${c.foto_path ? `<button class="btn peq" type="button" data-foto="${h(c.foto_path)}">Foto</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    ligarFotos(box);
    $$('[data-pos]', box).forEach(t => {
      const abrir = () => dialogoPneu(v.placa, lay, pos.find(p => p.codigo === t.dataset.pos), data, ultimaConf[t.dataset.pos]);
      t.addEventListener('click', abrir);
      t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
    });
  };
  function layoutDaPlaca(placa) {
    const v = S.dados.veiculos.find(x => x.placa === placa); if (!v) return null;
    const t = S.dados.tipos.find(x => x.codigo === v.tipo) || {};
    const cod = v.layout || t.layout_padrao;
    return (S.dados.layouts || []).find(l => l.codigo === cod) || null;
  }
  const posicoesDoLayout = cod => (S.dados.layout_posicoes || []).filter(p => p.layout === cod).sort((a, b) => a.ordem - b.ordem);
  const ordemPos = (lay, cod) => { const p = (S.dados.layout_posicoes || []).find(x => x.layout === lay && x.codigo === cod); return p ? p.ordem : 999; };
  const pneuEm = (placa, pos) => (S.dados.pneus || []).find(p => p.placa === placa && p.posicao === pos && p.status === 'em_uso');

  // Desenho visto de cima, frente em cima. Cada eixo vira uma linha; rodado duplo = 2 pneus por lado.
  function desenhoCaminhao(lay, classe, opc) {
    const o = opc || {};
    const eixos = (S.dados.layout_eixos || []).filter(e => e.layout === lay).sort((a, b) => a.eixo - b.eixo);
    const pos = posicoesDoLayout(lay);
    if (!eixos.length) return '<div class="vazio">Desenho sem eixos cadastrados.</div>';
    const W = 320, cx = W / 2, PW = 16, PH = 34;
    let y = 58; const yEixo = {}; let ant = null;
    for (const e of eixos) {
      if (ant) y += ant.conjunto !== e.conjunto ? 92 : ant.grupo !== e.grupo ? 70 : 40;
      yEixo[e.eixo] = y; ant = e;
    }
    // conjuntos (caminhão/cavalo, semirreboques, dolly)
    const conj = [];
    for (const e of eixos) { let c = conj.find(x => x.n === e.conjunto); if (!c) { c = { n: e.conjunto, nome: e.conjunto_nome, eixos: [] }; conj.push(c); } c.eixos.push(e); }
    let svg = '';
    for (const c of conj) {
      const y1 = yEixo[c.eixos[0].eixo], y2 = yEixo[c.eixos[c.eixos.length - 1].eixo];
      const temEst = pos.some(p => p.posicao === 'estepe' && p.conjunto === c.n);
      const dolly = c.eixos.every(e => e.funcao === 'dolly');
      const topo = c.n === 1 ? y1 - 44 : y1 - (dolly ? 18 : 30);
      const fim = y2 + (temEst ? 48 : 26);
      svg += `<rect class="corpo" x="${cx - (dolly ? 22 : 42)}" y="${topo}" width="${dolly ? 44 : 84}" height="${fim - topo}" rx="${c.n === 1 ? 14 : 6}"/>`;
      if (c.n === 1) svg += `<rect class="corpo" x="${cx - 46}" y="${topo - 2}" width="92" height="22" rx="10"/><text class="rotulo" x="${cx}" y="${topo + 13}" text-anchor="middle">frente</text>`;
      svg += `<text class="rotulo" x="${cx}" y="${c.n === 1 ? topo + 34 : topo + 14}" text-anchor="middle">${h(c.nome || '')}</text>`;
      if (c.n > 1) svg += `<line class="eixo" x1="${cx}" y1="${topo - 18}" x2="${cx}" y2="${topo}" />`;
    }
    for (const e of eixos) {
      const yy = yEixo[e.eixo];
      svg += `<line class="eixo" x1="${cx - 70}" y1="${yy}" x2="${cx + 70}" y2="${yy}"/><text class="rotulo" x="14" y="${yy + 4}">${e.eixo}</text>`;
    }
    const tit = p => { const pn = o.placa ? pneuEm(o.placa, p.codigo) : null; return h(p.rotulo + (pn ? ' · nº ' + pn.numero_fogo : '')); };
    for (const p of pos) {
      let x, yy, w = PW, hh = PH;
      if (p.posicao === 'estepe') {
        const ult = eixos.filter(e => e.conjunto === p.conjunto).pop();
        const irmaos = pos.filter(q => q.posicao === 'estepe' && q.conjunto === p.conjunto);
        const i = irmaos.indexOf(p);
        w = 36; hh = 14; x = cx - w / 2 + (i - (irmaos.length - 1) / 2) * 40; yy = yEixo[ult.eixo] + 28;
      } else {
        const e = eixos.find(q => q.eixo === p.eixo);
        const lado = p.lado === 'E' ? -1 : 1;
        const desloc = e.rodado === 'duplo' ? (p.posicao === 'externo' ? 68 : 50) : 58;
        x = cx + lado * desloc - PW / 2; yy = yEixo[p.eixo] - PH / 2;
      }
      svg += `<rect class="pn ${classe(p)}" x="${x}" y="${yy}" width="${w}" height="${hh}" rx="4" data-pos="${h(p.codigo)}" tabindex="0" role="button" aria-label="${tit(p)}"><title>${tit(p)}</title></rect>`;
    }
    const H = Math.max(...Object.values(yEixo)) + 70;
    return `<svg class="cam" viewBox="0 0 ${W} ${H}" role="group" aria-label="Pneus do caminhão">${svg}</svg>`;
  }

  function dialogoPneu(placa, lay, p, data, ultima) {
    const pn = pneuEm(placa, p.codigo);
    let foto = null, situ = pn ? null : 'divergente';
    abrirDialogo(p.rotulo, `<form id="f-pn">
      <p class="mut" style="margin-top:0">${h(placa)} · posição ${h(p.codigo)}${ultima ? ` · já conferido hoje (${n1(ultima.psi, 1).replace(/,0$/, '')} PSI)` : ''}</p>
      <div class="cartao tom" style="text-align:center">${pn ? `<small class="mut">Número de fogo no cadastro</small><div class="fogo">${h(pn.numero_fogo)}</div>${pn.medida ? `<small class="mut">${h(pn.medida)}${pn.marca ? ' · ' + h(pn.marca) : ''}</small>` : ''}` : '<b>Nenhum pneu cadastrado nesta posição.</b><br><small class="mut">Informe o número que está no pneu e tire a foto.</small>'}</div>
      ${pn ? `<label>O número do pneu confere?</label><div class="seg" role="group" aria-label="Número confere"><button type="button" class="okb" data-sit="confere" aria-pressed="false">Confere</button><button type="button" class="badb" data-sit="divergente" aria-pressed="false">Está diferente</button></div>` : ''}
      <div id="pn-div" ${pn ? 'hidden' : ''}>
        <label for="pn-num">Número de fogo encontrado</label><input id="pn-num" inputmode="numeric" autocomplete="off" style="text-transform:uppercase">
        <label for="pn-foto">Foto do número de fogo (obrigatória)</label><input id="pn-foto" type="file" accept="image/*" capture="environment"><div class="fotos" id="pn-prev"></div>
      </div>
      <div class="duas" style="gap:10px">
        <div><label for="pn-antes">PSI encontrado (opcional)</label><input id="pn-antes" type="number" step="0.5" inputmode="decimal"></div>
        <div><label for="pn-psi">PSI depois de calibrar</label><input id="pn-psi" type="number" step="0.5" inputmode="decimal" required></div>
      </div>
      <p class="mut" style="margin:4px 0">Faixa deste eixo: ${n1(p.psi_min)} a ${n1(p.psi_max)} PSI (valor de exemplo, ajuste no cadastro).</p>
      <label for="pn-sulco">Sulco em mm (opcional)</label><input id="pn-sulco" type="number" step="0.1" inputmode="decimal" placeholder="Alerta abaixo de ${n1(lay.sulco_alerta_mm || 3, 1)} mm">
      <label for="pn-obs">Observação</label><input id="pn-obs" placeholder="Opcional">
      <div class="acoes"><button class="btn pri" type="submit" id="pn-ok">Lançar</button></div></form>`, c => {
      $$('[data-sit]', c).forEach(b => {
        b.onclick = () => { situ = b.dataset.sit; $$('[data-sit]', c).forEach(x => x.setAttribute('aria-pressed', x.dataset.sit === situ)); $('#pn-div', c).hidden = situ !== 'divergente'; };
      });
      $('#pn-foto', c).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { foto = await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280); $('#pn-prev', c).innerHTML = `<img alt="Foto do número de fogo" src="${URL.createObjectURL(foto)}">`; } catch (er) { erro(er); } };
      $('#f-pn', c).onsubmit = async ev => {
        ev.preventDefault();
        if (!situ) { toast('Diga se o número do pneu confere'); return; }
        const numero = situ === 'confere' ? pn.numero_fogo : $('#pn-num', c).value.trim().toUpperCase();
        if (!numero) { toast('Digite o número de fogo que está no pneu'); return; }
        const divergente = !pn || numero !== pn.numero_fogo;
        if (divergente && !foto) { toast('Número diferente do cadastro: tire a foto do número de fogo', 5000); return; }
        const psi = $('#pn-psi', c).value; if (psi === '') { toast('Informe a pressão'); return; }
        const b = $('#pn-ok', c); b.disabled = true;
        try {
          const fp = foto ? await S.D.enviarFoto(foto) : null;
          const val = id => { const x = $(id, c).value; return x === '' ? null : Number(x); };
          const r = await S.D.inserir('calibragem_pneus', { placa, posicao: p.codigo, data, numero_encontrado: numero, psi_antes: val('#pn-antes'), psi: Number(psi),
            sulco_mm: val('#pn-sulco'), foto_path: fp, observacao: $('#pn-obs', c).value.trim() || null });
          fecharDialogo();
          const alerta = r && (!r.confere || r.fora_faixa || r.sulco_baixo);
          await depoisDeGravar(alerta ? 'Lançado. O escritório e a oficina foram avisados do problema.' : 'Pneu ' + p.codigo + ' conferido');
        } catch (e) { erro(e); b.disabled = false; }
      };
    });
  }

  // Calibragem simples (quando o arquivo 05 ainda não foi rodado)
  async function calibragemSimples(el) {
    const placas = S.dados.veiculos.filter(v => v.ativo !== false).map(v => v.placa).sort();
    const minhas = S.dados.calibragens.slice().sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 30);
    let foto = null;
    el.innerHTML = `<h1>Calibragem</h1>
      <form id="f-cal" class="cartao">
        <label for="cal-placa">Placa</label>
        <select id="cal-placa" required><option value="">Escolha a placa</option>${placas.map(p => `<option>${p}</option>`).join('')}</select>
        <p class="mut" id="cal-mot"></p>
        <label for="cal-data">Data</label><input id="cal-data" type="date" value="${hojeISO()}" max="${hojeISO()}" required>
        <label for="cal-foto">Foto</label><input id="cal-foto" type="file" accept="image/*" capture="environment">
        <div class="fotos" id="cal-prev"></div>
        <label for="cal-obs">Observação</label><input id="cal-obs" placeholder="Ex.: trocou válvula do 3º eixo">
        <div class="acoes"><button class="btn pri" type="submit" id="cal-ok">Lançar calibragem</button></div>
      </form>
      <h2 style="margin-top:20px">Últimas calibragens</h2>
      ${minhas.length ? `<div class="scroll"><table><thead><tr><th>Data</th><th>Placa</th><th>Motorista</th><th>Obs.</th></tr></thead><tbody>
        ${minhas.map(x => `<tr><td>${dataBR(x.data)}</td><td>${h(x.placa)}</td><td>${h(nomeMot(x.motorista_id))}</td><td>${h(x.observacao || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="vazio">Nenhuma ainda.</div>'}`;
    const sel = $('#cal-placa', el);
    const mostrar = () => { const v = sel.value ? vinculoHoje(sel.value, $('#cal-data', el).value) : null; $('#cal-mot', el).textContent = sel.value ? (v ? 'Motorista: ' + nomeMot(v.motorista_id) : 'Placa sem motorista no cadastro: avise o escritório') : ''; };
    sel.onchange = mostrar; $('#cal-data', el).onchange = mostrar;
    $('#cal-foto', el).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { foto = await comprimirFoto(f, S.modo === 'demo' ? 640 : 1280); $('#cal-prev', el).innerHTML = `<img alt="Foto da calibragem" src="${URL.createObjectURL(foto)}">`; } catch (er) { erro(er); } };
    $('#f-cal', el).onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#cal-ok', el); b.disabled = true;
      try {
        const path = foto ? await S.D.enviarFoto(foto) : null;
        await S.D.inserir('calibragens', { placa: sel.value, data: $('#cal-data', el).value, observacao: $('#cal-obs', el).value || null, foto_path: path });
        await depoisDeGravar('Calibragem lançada');
      } catch (e) { erro(e); b.disabled = false; }
    };
  }

  // ===== Defeitos (borracheiro: pneus; equipe: todos) =====
  function telaDefeitos(soPneus) {
    return async el => {
      const abertos = S.dados.defeitos.filter(d => !d.corrigido_em && (!soPneus || d.item === 'pneus')).sort((a, b) => (a.aberto_em > b.aberto_em ? 1 : -1));
      const fechados = S.dados.defeitos.filter(d => d.corrigido_em && (!soPneus || d.item === 'pneus')).sort((a, b) => (a.corrigido_em < b.corrigido_em ? 1 : -1)).slice(0, 15);
      el.innerHTML = `<h1>${soPneus ? 'Pneus com defeito' : 'Defeitos em aberto'}</h1>
        <p class="mut">Defeito de segurança (cinto, extintor, pneu, freio...) fica aberto até alguém lançar a correção.${soPneus ? '' : ' Cada item não conforme do checklist diário abre um defeito aqui, com a foto.'}</p>
        ${abertos.length ? `<ul class="lista">${abertos.map(d => `<li><div><b>${h(d.placa || 'Sem placa')} · ${h(nomeDefeito(d))}</b> ${d.seguranca ? '<span class="pill bad">Segurança</span>' : ''}<br>
          ${h(d.descricao || 'Sem descrição')}<br><small>${d.motorista_id ? h(nomeMot(d.motorista_id)) + ' · ' : ''}aberto em ${dataBR(d.aberto_em)}</small></div>
          <div class="acoes">${d.foto_path ? `<button class="btn peq" type="button" data-foto="${h(d.foto_path)}">Ver foto</button>` : ''}<button class="btn peq pri" type="button" data-corrigir="${d.id}">Lançar correção</button></div></li>`).join('')}</ul>`
        : '<div class="vazio">Nenhum defeito em aberto.</div>'}
        ${fechados.length ? `<h2 style="margin-top:20px">Corrigidos recentemente</h2><ul class="lista">${fechados.map(d => `<li><div>${h(d.placa || 'Sem placa')} · ${h(nomeDefeito(d))}<br><small>Corrigido em ${dataBR(d.corrigido_em)}${d.obs_correcao ? ': ' + h(d.obs_correcao) : ''}</small></div></li>`).join('')}</ul>` : ''}`;
      ligarFotos(el);
      $$('[data-corrigir]', el).forEach(b => {
        b.onclick = () => {
          let foto = null;
          abrirDialogo('Lançar correção', `<form id="f-cor"><label for="cor-obs">O que foi feito</label><input id="cor-obs" required placeholder="Ex.: pneu trocado">
            <label for="cor-foto">Foto (opcional)</label><input id="cor-foto" type="file" accept="image/*" capture="environment">
            <div class="acoes"><button class="btn pri" type="submit">Fechar o defeito</button></div></form>`, c => {
            $('#cor-foto', c).onchange = async e => { if (e.target.files[0]) foto = await comprimirFoto(e.target.files[0], S.modo === 'demo' ? 640 : 1280); };
            $('#f-cor', c).onsubmit = async ev => {
              ev.preventDefault();
              try {
                const p = foto ? await S.D.enviarFoto(foto) : null;
                await S.D.atualizar('defeitos', { id: b.dataset.corrigir }, { corrigido_em: new Date().toISOString(), corrigido_por: S.modo === 'supa' ? Supa.uid : null, obs_correcao: $('#cor-obs', c).value, foto_correcao_path: p });
                fecharDialogo(); await depoisDeGravar('Defeito fechado');
              } catch (e) { erro(e); }
            };
          });
        };
      });
    };
  }
  TELAS.pneus = telaDefeitos(true);
  TELAS.defeitos = telaDefeitos(false);
  function ligarFotos(el) {
    $$('[data-foto]', el).forEach(b => {
      b.onclick = async () => {
        const u = await S.D.urlFoto(b.dataset.foto);
        abrirDialogo('Foto', u ? `<img src="${h(u)}" alt="Foto enviada" style="max-width:100%;border-radius:10px">` : '<p class="mut">Foto não disponível neste aparelho.</p>');
      };
    });
  }

  // ===== Painel (escritório e Diretoria) =====
  TELAS.painel = async el => {
    const c = compAtual();
    if (!c) { el.innerHTML = barraComp(el) + '<div class="vazio">Nenhum mês aberto ainda.</div>'; ligarBarraComp(el); return; }
    const res = resultado(c);
    const resB = S.compararB ? calcular(c, reguaPlanoB()) : null;
    const B = resB ? Object.fromEntries(resB.linhas.map(l => [l.motorista_id, l])) : {};
    const alertasLinhas = res.linhas.filter(l => l.alertas.length);
    const podeEnviar = c.status === 'aberta' && ['escritorio', 'diretoria'].includes(S.perfil.papel);
    el.innerHTML = `${barraComp(el, `<label class="lin" style="margin:0 0 0 8px"><input type="checkbox" id="cmpB" ${S.compararB ? 'checked' : ''}> Comparar com o Plano B</label>`)}
      <h1>Apuração ${c.id.slice(5)}/${c.id.slice(0, 4)}</h1>
      ${res.travado ? '<p class="mut">Valores travados na aprovação. Para mudar, a Diretoria reabre o mês.</p>' : ''}
      <div class="numeros">
        <div><b>${res.totais.aptos} de ${res.totais.motoristas}</b><span>motoristas recebem</span></div>
        <div><b>${reais(res.totais.valor)}</b><span>total a pagar</span></div>
        ${resB ? `<div><b>${resB.totais.aptos} · ${reais(resB.totais.valor)}</b><span>no Plano B</span></div>` : ''}
        <div><b>${res.alertas.length + alertasLinhas.length}</b><span>pontos a conferir</span></div>
      </div>
      ${res.totais.pendente ? `<div class="aviso-box">Faltam relatórios deste mês: ${!S.dados.viagens.some(v => v.competencia === c.id) ? 'viagens' : ''}${!S.dados.viagens.some(v => v.competencia === c.id) && !S.dados.abastecimentos.some(v => v.competencia === c.id) ? ' e ' : ''}${!S.dados.abastecimentos.some(v => v.competencia === c.id) ? 'abastecimento' : ''}. A prévia ainda não vale como resultado.${res.linhas.some(l => l.criterios.produtividade.status === 'provisorio') ? ' As viagens lançadas no app entram como provisórias (prov.).' : ''}</div>` : ''}
      ${(res.alertas.length || alertasLinhas.length) ? `<details ${res.alertas.length + alertasLinhas.length <= 6 ? 'open' : ''}><summary><b>Pontos a conferir</b></summary><ul class="alertas">
        ${res.alertas.map(a => `<li>${h(a.texto)}</li>`).join('')}
        ${alertasLinhas.map(l => l.alertas.map(a => `<li>${h(l.nome)}: ${h(a)}</li>`).join('')).join('')}</ul></details>` : ''}
      <div class="acoes">
        ${podeEnviar ? '<button class="btn pri" id="enviar" type="button">Enviar à Diretoria para aprovar</button>' : ''}
        <button class="btn" id="csv" type="button">Baixar planilha (CSV)</button></div>
      <div class="scroll"><table><thead><tr><th>Motorista</th><th>Placa</th><th>Prod.</th><th>Auton.</th><th>Pneus</th><th>Zelo</th><th>Rotas</th><th>Infr.</th><th>Pontos</th><th>km</th><th>FKM</th><th>Valor</th>${resB ? '<th>Pontos B</th><th>Valor B</th>' : ''}<th></th></tr></thead><tbody>
      ${res.linhas.map(l => { const k = l.criterios; const cel = x => x.status === 'pendente' ? '<td class="z">…</td>' : `<td${x.pontos ? '' : ' class="z"'}>${pts(x.pontos)}${x.status === 'conferir' ? ' ⚠' : ''}${x.status === 'provisorio' ? ' <small title="Lançado no app, falta conferir com o relatório">prov.</small>' : ''}</td>`; const b = B[l.motorista_id];
        return `<tr class="clic ${l.apto ? 'apto' : 'fora'}" data-m="${l.motorista_id}"><td>${h(l.nome)}</td><td>${h(l.placa || '—')} <small>${h(l.tipo || '')}</small></td>
        ${cel(k.produtividade)}${cel(k.autonomia)}${cel(k.pneus)}${cel(k.zelo)}${cel(k.rotas)}<td${l.deducao_aplicada ? '' : ' class="z"'}>${l.deducao_aplicada ? '−' + pts(l.deducao_aplicada) : '0'}</td>
        <td><b>${pts(l.total)}</b></td><td>${n1(l.km)}</td><td>${n1(l.fkm, 2)}</td><td>${l.apto ? reais(l.valor) : '—'}</td>
        ${resB ? `<td>${pts(b.total)}</td><td>${b.apto ? reais(b.valor) : '—'}</td>` : ''}<td>${pillLinha(l, res.totais.pendente)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="mut" style="margin-top:10px">Régua: ${h(res.regua.versao || '')} · corte ${res.regua.corte} · valor = R$ ${n1(res.regua.valor_base)} × pontos/100 × FKM (km/${n1(res.regua.fkm_divisor)}, teto ${n1(res.regua.fkm_teto, 1)}). Toque num motorista para ver o detalhe.</p>`;
    ligarBarraComp(el);
    $('#cmpB', el).onchange = e => { S.compararB = e.target.checked; abrirTela('painel'); };
    $$('tr[data-m]', el).forEach(tr => { tr.onclick = () => detalheMotorista(res.linhas.find(l => l.motorista_id === tr.dataset.m), res); });
    $('#csv', el).onclick = () => baixarCSV(res, c);
    const env = $('#enviar', el);
    if (env) env.onclick = () => enviarDiretoria(c, res);
  };

  function detalheMotorista(l, res) {
    abrirDialogo(l.nome, `
      <p>${h(l.placa || 'Sem placa')} · ${h(l.tipo_nome)} · ${n1(l.km)} km · FKM ${n1(l.fkm, 2)}</p>
      ${window.Motor.CRITERIOS.map(k => { const x = l.criterios[k.id]; return `<div class="crit"><b>${k.nome}</b><span>${x.status === 'pendente' ? 'aguardando' : pts(x.pontos) + ' de ' + x.peso}</span><div class="barra"><i style="width:${x.peso ? Math.round(100 * x.pontos / x.peso) : 0}%"></i></div><small>${h(x.detalhe)}</small></div>`; }).join('')}
      <div class="crit"><b>Infrações</b><span>${l.deducao_aplicada ? '−' + pts(l.deducao_aplicada) : '0'}</span><small>${l.infracoes} no mês · dedução limitada a ${n1(100 * res.regua.deducao_teto)}% dos pontos</small></div>
      <div class="crit"><b>Total</b><span><b>${pts(l.total)}</b></span><small>${l.apto ? 'Recebe ' + reais(l.valor) : (l.zera ? 'Perdeu o prêmio do mês' : 'Faltam ' + pts(l.faltam) + ' pontos')}</small></div>
      ${l.alertas.length ? `<ul class="alertas">${l.alertas.map(a => `<li>${h(a)}</li>`).join('')}</ul>` : ''}`);
  }
  function baixarCSV(res, c) {
    const cab = ['Motorista', 'Placa', 'Tipo', 'Produtividade', 'Autonomia', 'Pneus', 'Zelo', 'Rotas', 'Deducao', 'Pontos', 'km', 'FKM', 'Valor', 'Recebe', 'Alertas'];
    const f = v => String(v).replace('.', ',');
    const linhas = res.linhas.map(l => [l.nome, l.placa || '', l.tipo || '', ...['produtividade', 'autonomia', 'pneus', 'zelo', 'rotas'].map(k => f(l.criterios[k].pontos)),
      f(l.deducao_aplicada), f(l.total), f(l.km), f(l.fkm), f(l.valor.toFixed(2)), l.apto ? 'sim' : 'nao', l.alertas.join(' | ')]);
    const txt = '\ufeff' + [cab, ...linhas].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' }));
    a.download = `apuracao_${c.id}.csv`; document.body.appendChild(a); a.click(); a.remove();
  }
  async function enviarDiretoria(c, res) {
    const faltas = [];
    if (res.totais.pendente) faltas.push('ainda faltam relatórios de viagens ou abastecimento');
    if (res.alertas.length) faltas.push(`${res.alertas.length} alerta(s) de cadastro`);
    if (faltas.length && !(await perguntar(`Atenção: ${faltas.join(' e ')}. Enviar assim mesmo?`, 'Enviar assim mesmo'))) return;
    try {
      await S.D.upsert('apuracoes', res.linhas.map(l => ({
        competencia: c.id, motorista_id: l.motorista_id, pontos: l.total, fkm: l.fkm, valor: l.valor, apto: l.apto, detalhe: l
      })), ['competencia', 'motorista_id']);
      await S.D.atualizar('competencias', { id: c.id }, { status: 'em_aprovacao', regua_usada: res.regua });
      await depoisDeGravar('Enviado à Diretoria');
    } catch (e) { erro(e); }
  }

  // ===== Diretoria: Aprovação =====
  TELAS.aprovar = async el => {
    const c = compAtual();
    if (!c) { el.innerHTML = '<div class="vazio">Nenhum mês ainda.</div>'; return; }
    const res = resultado(c);
    const st = c.status;
    el.innerHTML = `${barraComp(el)}
      <h1>Aprovação ${c.id.slice(5)}/${c.id.slice(0, 4)}</h1>
      <div class="numeros"><div><b>${res.totais.aptos} de ${res.totais.motoristas}</b><span>recebem</span></div><div><b>${reais(res.totais.valor)}</b><span>total a pagar</span></div>
        <div><b>${h(res.regua.versao || '')}</b><span>régua usada</span></div></div>
      ${st === 'aberta' ? '<div class="aviso-box">O escritório ainda não enviou este mês. O painel mostra a prévia.</div>' : ''}
      ${st === 'em_aprovacao' ? `<p>Enviado em ${dataBR(c.enviada_em)}. Confira o painel e escolha:</p>
        <div class="acoes"><button class="btn pri" data-st="aprovada" type="button">Aprovar</button><button class="btn" data-st="aberta" type="button">Devolver ao escritório</button></div>` : ''}
      ${st === 'aprovada' ? `<p>Aprovado em ${dataBR(c.aprovada_em)}. Ao publicar, cada motorista recebe um aviso com o resultado.</p>
        <div class="acoes"><button class="btn pri" data-st="publicada" type="button">Publicar aos motoristas</button><button class="btn" data-st="aberta" type="button">Reabrir para correção</button></div>` : ''}
      ${st === 'publicada' ? `<p>Publicado em ${dataBR(c.publicada_em)}.</p><div class="acoes"><button class="btn perigo" data-st="aberta" type="button">Reabrir (corrigir e publicar de novo)</button></div>` : ''}
      <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Motorista</th><th>Pontos</th><th>Valor</th><th></th></tr></thead><tbody>
        ${res.linhas.map(l => `<tr class="${l.apto ? 'apto' : 'fora'}"><td>${h(l.nome)}</td><td>${pts(l.total)}</td><td>${l.apto ? reais(l.valor) : '—'}</td><td>${pillLinha(l, res.totais.pendente)}</td></tr>`).join('')}</tbody></table></div>`;
    ligarBarraComp(el);
    $$('[data-st]', el).forEach(b => {
      b.onclick = async () => {
        const novo = b.dataset.st;
        const txt = { aprovada: 'Aprovar a apuração deste mês?', publicada: 'Publicar? Cada motorista recebe o aviso com o resultado.', aberta: 'Voltar o mês para lançamentos?' }[novo];
        if (!(await perguntar(txt, { aprovada: 'Aprovar', publicada: 'Publicar', aberta: 'Voltar para lançamentos' }[novo]))) return;
        try { await S.D.atualizar('competencias', { id: c.id }, { status: novo }); await depoisDeGravar({ aprovada: 'Aprovado', publicada: 'Publicado aos motoristas', aberta: 'Mês reaberto' }[novo]); } catch (e) { erro(e); }
      };
    });
  };

  // ===== Escritório: Importar =====
  function lerCSV(txt) {
    txt = txt.replace(/^\ufeff/, '').trim();
    if (!txt) return { cab: [], linhas: [] };
    const prim = txt.split(/\r?\n/)[0];
    const sep = (prim.match(/;/g) || []).length >= (prim.match(/,/g) || []).length ? ';' : (prim.includes('\t') ? '\t' : ',');
    const linhas = []; let cur = [], campo = '', aspas = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (aspas) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += ch; continue; }
      if (ch === '"') aspas = true;
      else if (ch === sep) { cur.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; cur.push(campo); linhas.push(cur); cur = []; campo = ''; }
      else campo += ch;
    }
    cur.push(campo); linhas.push(cur);
    const norm = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    const cab = linhas.shift().map(norm);
    return { cab, linhas: linhas.filter(l => l.some(x => x.trim())).map(l => Object.fromEntries(cab.map((c, i) => [c, (l[i] || '').trim()]))) };
  }
  function numBR(s) {
    s = String(s || '').trim(); if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const v = Number(s); return Number.isFinite(v) ? v : NaN;
  }
  function dataCSV(s) {
    s = String(s || '').trim();
    let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    return null;
  }
  TELAS.importar = async el => {
    const c = compAtual();
    if (!c) { el.innerHTML = barraComp(el) + '<div class="vazio">Abra o mês antes de importar.</div>'; ligarBarraComp(el); return; }
    const bloqueado = c.status !== 'aberta';
    const doMes = arr => (arr || []).filter(v => v.competencia === c.id);
    const nV = doMes(S.dados.viagens).length, nA = doMes(S.dados.abastecimentos).length;
    const fontes = arr => [...new Set(doMes(arr).map(x => x.fonte).filter(Boolean))].join(', ');
    const semRodo = (S.dados.faltam || []).includes('carregamentos_rodotrem');
    el.innerHTML = `${barraComp(el)}<h1>Relatórios do mês</h1>
      <p class="mut">Suba os PDFs do GESCOR do jeito que saem do sistema. O app lê, liga cada nome a um motorista e grava as viagens e os abastecimentos do mês ${dataBR(c.inicio)} a ${dataBR(c.fim)}. Os carregamentos do rodotrem são lançados à mão, logo abaixo.</p>
      ${bloqueado ? '<div class="aviso-box bad">Este mês já foi enviado à Diretoria. Para importar ou lançar de novo, ele precisa voltar para lançamentos.</div>' : ''}
      <section class="cartao"><h2>Relatórios do GESCOR (PDF)</h2>
        <p class="mut">Pode escolher os dois de uma vez: <b>Relatório de Ocupação da Frota</b> (viagens) e <b>Gestão e consumo de veículos</b> (abastecimento), com o período do mês da bonificação.</p>
        <p class="mut">Já gravado neste mês: ${nV} linha(s) de viagens${nV ? ` (${h(fontes(S.dados.viagens))})` : ''} e ${nA} abastecimento(s)${nA ? ` (${h(fontes(S.dados.abastecimentos))})` : ''}.</p>
        <input type="file" id="g-pdf" accept="application/pdf,.pdf" multiple ${bloqueado ? 'disabled' : ''} aria-label="Escolher os PDFs do GESCOR">
        <div id="g-res"></div>
      </section>
      <section class="cartao" id="rodo" style="margin-top:14px"><h2>Carregamentos do rodotrem</h2>
        <p class="mut">O rodotrem não sai no relatório de ocupação. Lance cada carregamento aqui: cada um conta como uma viagem na produtividade do motorista.</p>
        <div id="rodo-box"></div>
      </section>
      <details class="cartao" style="margin-top:14px"><summary><b>Outra forma: planilha CSV</b></summary>
        <p class="mut">Aceita CSV com ponto e vírgula ou vírgula, e número com vírgula decimal. O motorista sai do cadastro placa x motorista, pela placa e pela data.</p>
        <div class="duas">
          <section><h2>Viagens</h2><p class="mut">Colunas: <code>placa;viagens;km;fonte</code>. <a href="modelos/modelo_viagens.csv" download>Modelo</a></p>
            <input type="file" accept=".csv,.txt,text/csv" data-imp="viagens" ${bloqueado ? 'disabled' : ''}><div id="prev-viagens"></div></section>
          <section><h2>Abastecimento</h2><p class="mut">Colunas: <code>placa;data;km;litros</code>. <a href="modelos/modelo_abastecimento.csv" download>Modelo</a></p>
            <input type="file" accept=".csv,.txt,text/csv" data-imp="abastecimentos" ${bloqueado ? 'disabled' : ''}><div id="prev-abastecimentos"></div></section>
        </div>
      </details>`;
    ligarBarraComp(el);
    $$('[data-imp]', el).forEach(inp => {
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        const buf = await lerArquivo(f);
        let txt; try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { txt = new TextDecoder('windows-1252').decode(buf); }
        prepararImportacao(inp.dataset.imp, lerCSV(txt), c, $('#prev-' + inp.dataset.imp, el));
      };
    });
    // ---- PDFs do GESCOR ----
    const G = {};
    const inp = $('#g-pdf', el), alvo = $('#g-res', el);
    inp.onchange = async () => {
      const fs = [...inp.files]; if (!fs.length) return;
      alvo.innerHTML = '<p class="mut">Lendo os relatórios...</p>';
      const erros = [];
      try {
        const pdfjs = await carregarPdfjs();
        for (const f of fs) {
          try {
            const itens = await window.LeitorGescor.itensDoPdf(pdfjs, new Uint8Array(await lerArquivo(f)));
            const r = window.LeitorGescor.ler(itens);
            r.arquivo = f.name;
            if (r.tipo === 'desconhecido') erros.push(`${f.name}: ${r.avisos[0]}`); else G[r.tipo] = r;
          } catch (e) { console.warn(e); erros.push(`${f.name}: não consegui ler este PDF (${e.message || e}).`); }
        }
      } catch (e) {
        console.warn(e);
        alvo.innerHTML = '<div class="aviso-box bad">Não consegui abrir o leitor de PDF neste navegador. Tente pelo Chrome ou pelo Safari atualizado, ou use a planilha CSV.</div>';
        return;
      }
      inp.value = '';
      montarGescor(G, c, alvo, erros);
    };
    montarRodotrem(c, $('#rodo-box', el), bloqueado, semRodo);
  };

  const lerArquivo = f => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => falha(r.error); r.readAsArrayBuffer(f); });
  // pdf.js só é baixado quando alguém sobe um PDF (são 1,8 MB)
  let _pdfjs = null;
  function carregarPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!_pdfjs) {
      const base = new URL('vendor/pdfjs/', location.href).href;
      _pdfjs = import(base + 'pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'; return m; })
        .catch(e => { _pdfjs = null; throw e; });
    }
    return _pdfjs;
  }
  const FONTE_GESCOR = { viagens: 'Ocupação da Frota (GESCOR)', abastecimentos: 'Gestão e consumo de veículos (GESCOR)' };
  const nomeProprio = s => limparNome(s).toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase())
    .replace(/ (Da|De|Do|Das|Dos|E)(?= )/g, m => m.toLowerCase());
  const kmBR = v => Math.round(v).toLocaleString('pt-BR');
  const ltBR = v => (Math.round(v * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function montarGescor(G, c, alvo, errosLeitura) {
    const L = window.LeitorGescor;
    const veic = Object.fromEntries(S.dados.veiculos.map(v => [L.limparPlaca(v.placa), v]));
    const mots = S.dados.motoristas.filter(m => m.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const apelidos = S.dados.motorista_apelidos || [];
    const semApelidos = (S.dados.faltam || []).includes('motorista_apelidos');
    const noMes = d => !!d && d >= c.inicio && d <= c.fim;
    const ocup = G.ocupacao, cons = G.consumo;
    const cards = [], novas = {}, foraData = { viagens: 0, abastecimentos: 0 };
    const tiposOk = (S.dados.tipos || []).map(t => t.codigo);
    // caminhão que ainda não está no cadastro: sugere o tipo pela capacidade do relatório
    const tipoPelaCap = cap => { if (!(cap > 0)) return ''; const t = cap <= 7000 ? '3/4' : cap <= 12000 ? 'toco' : cap <= 17000 ? 'truck' : cap <= 25000 ? 'bitruck' : 'rodotrem'; return tiposOk.includes(t) ? t : ''; };
    const placaDe = p => { const k = L.limparPlaca(p); if (veic[k]) return veic[k].placa; if (!novas[k]) novas[k] = { placa: k, viagens: 0, abast: 0, cap: null, tipo: '' }; return k; };
    const entra = p => !!veic[L.limparPlaca(p)] || !!(novas[p] && novas[p].tipo && novas[p].tipo !== '__fora');
    const periodoTxt = r => r.periodo ? `${dataBR(r.periodo.inicio)} a ${dataBR(r.periodo.fim)}` : 'período não encontrado';
    const avisoPeriodo = r => {
      if (!r.periodo || (r.periodo.inicio === c.inicio && r.periodo.fim === c.fim)) return '';
      if (r.periodo.inicio >= c.inicio && r.periodo.fim <= c.fim)
        return `<li>O relatório cobre só parte do mês (${periodoTxt(r)}; o mês vai até ${dataBR(c.fim)}). Pode gravar agora e subir de novo no fim do mês com o período inteiro, com "Substituir" marcado.</li>`;
      return `<li class="bad">O relatório é de ${periodoTxt(r)} e o mês da bonificação vai de ${dataBR(c.inicio)} a ${dataBR(c.fim)}. Só entra o que cair dentro do mês.</li>`;
    };
    // viagens do relatório que entram (placa no cadastro e data dentro do mês)
    const vOk = [];
    if (ocup) {
      for (const v of ocup.viagens) {
        if (!noMes(v.data)) { foraData.viagens++; continue; }
        const placa = placaDe(v.placa);
        if (novas[placa]) { novas[placa].viagens++; if (v.capacidade > 0) novas[placa].cap = Math.max(novas[placa].cap || 0, v.capacidade); }
        vOk.push(Object.assign({}, v, { placa }));
      }
      const km = ocup.viagens.reduce((s, x) => s + num(x.km), 0);
      cards.push(`<li><b>Ocupação da Frota</b> · ${periodoTxt(ocup)} · ${ocup.viagens.length} viagens${ocup.totalRelatorio !== null && ocup.totalRelatorio !== undefined ? ` (o relatório diz ${ocup.totalRelatorio})` : ''} · ${kmBR(km)} km · ${new Set(ocup.viagens.map(x => x.placa)).size} placas</li>${avisoPeriodo(ocup)}${(ocup.avisos || []).map(a => `<li>${h(a)}</li>`).join('')}`);
    }
    const aOk = [];
    if (cons) {
      for (const a of cons.abastecimentos) {
        if (!noMes(a.data)) { foraData.abastecimentos++; continue; }
        const placa = placaDe(a.placa);
        if (novas[placa]) novas[placa].abast++;
        aOk.push(Object.assign({}, a, { placa }));
      }
      const lt = cons.abastecimentos.reduce((s, x) => s + num(x.litros), 0);
      cards.push(`<li><b>Gestão e consumo de veículos</b> · ${periodoTxt(cons)} · ${cons.abastecimentos.length} abastecimentos · ${ltBR(lt)} L</li>${avisoPeriodo(cons)}${(cons.avisos || []).map(a => `<li>${h(a)}</li>`).join('')}`);
    }
    // nomes do relatório de ocupação
    const nomes = {};
    for (const v of vOk) {
      const n = L.normNome(v.motorista) || '(sem motorista no relatório)';
      const x = nomes[n] || (nomes[n] = { nome: v.motorista || '', n, viagens: 0, km: 0, placas: {} });
      x.viagens++; x.km += num(v.km);
      const p = x.placas[v.placa] || (x.placas[v.placa] = { viagens: 0, km: 0 }); p.viagens++; p.km += num(v.km);
    }
    const lista = Object.values(nomes).sort((a, b) => b.viagens - a.viagens || a.n.localeCompare(b.n));
    const placaPrincipal = x => (Object.entries(x.placas).filter(([p]) => entra(p)).sort((a, b) => b[1].viagens - a[1].viagens || b[1].km - a[1].km)[0] || Object.entries(x.placas)[0])[0];
    for (const x of lista) {
      x.placa = Object.entries(x.placas).sort((a, b) => b[1].viagens - a[1].viagens || b[1].km - a[1].km)[0][0];
      const ach = x.nome ? L.acharMotorista(x.nome, mots, apelidos) : null;
      x.auto = ach; x.escolha = ach ? ach.id : (x.nome ? '__novo' : '__ignorar');
    }
    const listaNovas = Object.values(novas).sort((a, b) => b.viagens - a.viagens || b.abast - a.abast || a.placa.localeCompare(b.placa));
    for (const x of listaNovas) x.tipo = tipoPelaCap(x.cap);
    const erros = errosLeitura || [];
    if (!ocup && !cons) {
      alvo.innerHTML = erros.length ? `<ul class="alertas">${erros.map(e => `<li class="bad">${h(e)}</li>`).join('')}</ul>` : '';
      return;
    }
    const opcoes = x => `<option value="">Escolha</option>${mots.map(m => `<option value="${m.id}" ${x.escolha === m.id ? 'selected' : ''}>${h(m.nome)}</option>`).join('')}
      <option value="__novo" ${x.escolha === '__novo' ? 'selected' : ''} ${x.nome ? '' : 'disabled'}>Cadastrar motorista novo com esse nome</option>
      <option value="__ignorar" ${x.escolha === '__ignorar' ? 'selected' : ''}>Deixar de fora</option>`;
    const como = { apelido: 'ligado antes', igual: 'mesmo nome', parecido: 'nome parecido: confira' };
    alvo.innerHTML = `<ul class="alertas" style="margin-top:12px">${cards.join('')}${erros.map(e => `<li class="bad">${h(e)}</li>`).join('')}
        ${foraData.viagens || foraData.abastecimentos ? `<li>Fora do mês (ficam de fora): ${foraData.viagens} viagem(ns) e ${foraData.abastecimentos} abastecimento(s)</li>` : ''}</ul>
      ${listaNovas.length ? `<h3>Caminhões que não estão no cadastro</h3><p class="mut">O tipo define a meta de viagens e de km/L. Quando o relatório traz a capacidade, o app já sugere o tipo: confira.</p>
        <div class="scroll"><table><thead><tr><th>Placa</th><th>No relatório</th><th>Capacidade</th><th>Cadastrar como</th></tr></thead><tbody>
        ${listaNovas.map((x, i) => `<tr><td>${h(x.placa)}</td><td>${[x.viagens ? x.viagens + ' viagem(ns)' : '', x.abast ? x.abast + ' abastecimento(s)' : ''].filter(Boolean).join(' · ')}</td><td>${x.cap ? kmBR(x.cap) + ' L' : '—'}</td>
          <td><select data-novap="${i}" aria-label="Tipo do caminhão ${h(x.placa)}"><option value="">Escolha</option>${(S.dados.tipos || []).map(t => `<option value="${h(t.codigo)}" ${x.tipo === t.codigo ? 'selected' : ''}>${h(t.nome || t.codigo)}</option>`).join('')}
            <option value="__fora">Deixar de fora</option></select></td></tr>`).join('')}</tbody></table></div>` : ''}
      ${lista.length ? `<h3>Quem é quem</h3><p class="mut">Cada nome do relatório de ocupação precisa estar ligado a um motorista do cadastro. O app guarda a ligação para os próximos meses.</p>
        <div class="scroll"><table><thead><tr><th>Nome no relatório</th><th>Viagens</th><th>Placa principal</th><th>Ligar a</th></tr></thead><tbody>
        ${lista.map((x, i) => `<tr><td>${h(x.nome || '(sem nome)')}${x.auto ? ` <span class="pill ${x.auto.como === 'parecido' ? 'warn' : 'ok'}">${como[x.auto.como]}</span>` : ''}</td><td>${x.viagens}</td><td>${h(x.placa)}</td>
          <td><select data-nome="${i}" aria-label="Motorista para ${h(x.nome || 'sem nome')}" style="min-width:220px">${opcoes(x)}</select></td></tr>`).join('')}</tbody></table></div>
        <label class="lin"><input type="checkbox" id="g-vinc" checked> Ligar cada motorista à placa em que mais rodou, a partir de ${dataBR(c.inicio)}, quando a placa e o motorista estiverem sem vínculo no mês</label>
        <div id="g-vinc-lista" class="mut"></div>` : ''}
      <label class="lin"><input type="checkbox" id="g-subst" checked> Substituir o que já foi importado neste mês (evita contar duas vezes)</label>
      <div id="g-resumo"></div>
      <div class="acoes"><button class="btn pri" type="button" id="g-ok">Gravar</button></div>`;
    const planoVinculos = () => {
      const plano = [], placasUsadas = new Set();
      const vincNoMes = (campo, val) => S.dados.vinculos.some(v => v[campo] === val && (!v.fim || v.fim >= c.inicio));
      for (const x of lista) {
        if (!x.escolha || x.escolha === '__ignorar' || !entra(x.placa)) continue;
        if (placasUsadas.has(x.placa) || vincNoMes('placa', x.placa)) continue;
        if (x.escolha !== '__novo' && vincNoMes('motorista_id', x.escolha)) continue;
        placasUsadas.add(x.placa); plano.push(x);
      }
      return plano;
    };
    const resumo = () => {
      lista.forEach((x, i) => { x.placa = placaPrincipal(x); const sl = alvo.querySelector(`[data-nome="${i}"]`); if (sl) sl.closest('tr').cells[2].textContent = x.placa; });
      const pendP = listaNovas.filter(x => !x.tipo).length;
      const vEntra = vOk.filter(v => entra(v.placa)), aEntra = aOk.filter(a => entra(a.placa));
      const pend = lista.filter(x => !x.escolha).length;
      const novos = lista.filter(x => x.escolha === '__novo').length;
      const fora2 = lista.filter(x => x.escolha === '__ignorar').reduce((s, x) => s + x.viagens, 0);
      const ligados = new Set(lista.filter(x => x.escolha && x.escolha !== '__ignorar').map(x => x.n));
      const nViag = vEntra.filter(v => ligados.has(L.normNome(v.motorista) || '(sem motorista no relatório)')).length;
      const novasP = listaNovas.filter(x => x.tipo && x.tipo !== '__fora').length;
      const foraP = listaNovas.filter(x => x.tipo === '__fora');
      const plano = $('#g-vinc', alvo) && $('#g-vinc', alvo).checked ? planoVinculos() : [];
      const lv = $('#g-vinc-lista', alvo);
      if (lv) lv.innerHTML = plano.length ? 'Vínculos novos: ' + plano.map(x => `${h(x.placa)} → ${h(x.escolha === '__novo' ? nomeProprio(x.nome) : nomeMot(x.escolha))}`).join(' · ') : ($('#g-vinc', alvo) && $('#g-vinc', alvo).checked ? 'Nenhum vínculo novo: as placas e os motoristas já têm vínculo no mês.' : '');
      // abastecimentos sem motorista depois dos vínculos
      const comVinc = new Set(plano.map(x => x.placa));
      const semMot = [...new Set(aEntra.filter(a => !comVinc.has(a.placa) && !vinculoHoje(a.placa, a.data)).map(a => a.placa))];
      $('#g-resumo', alvo).innerHTML = `<p>Vai gravar: <b>${nViag}</b> viagem(ns)${ocup ? '' : ' (sem relatório de ocupação)'} e <b>${aEntra.length}</b> abastecimento(s)${novasP ? ` · <b>${novasP}</b> caminhão(ões) novo(s)` : ''}${novos ? ` · <b>${novos}</b> motorista(s) novo(s)` : ''}${fora2 ? ` · ${fora2} viagem(ns) de nomes deixados de fora` : ''}.</p>
        ${foraP.length ? `<p class="mut">Placas deixadas de fora: ${foraP.map(x => h(x.placa)).join(', ')}.</p>` : ''}
        ${pendP ? `<p class="bad">Falta escolher o tipo de ${pendP} caminhão(ões).</p>` : ''}
        ${pend ? `<p class="bad">Falta escolher o motorista de ${pend} nome(s).</p>` : ''}
        ${semMot.length ? `<p class="mut">Abastecimentos sem motorista no cadastro (entram, mas só contam para alguém depois de ligar a placa em Placas e motoristas): ${semMot.map(h).join(', ')}</p>` : ''}`;
      $('#g-ok', alvo).disabled = !!pend || !!pendP || (!nViag && !aEntra.length) || compAtual().status !== 'aberta';
    };
    $$('[data-novap]', alvo).forEach(s => { s.onchange = () => { listaNovas[+s.dataset.novap].tipo = s.value; resumo(); }; });
    $$('[data-nome]', alvo).forEach(s => { s.onchange = () => { lista[+s.dataset.nome].escolha = s.value; resumo(); }; });
    if ($('#g-vinc', alvo)) $('#g-vinc', alvo).onchange = resumo;
    resumo();
    $('#g-ok', alvo).onclick = async () => {
      const b = $('#g-ok', alvo); b.disabled = true;
      const passo = t => { b.textContent = t; };
      try {
        const plano = $('#g-vinc', alvo) && $('#g-vinc', alvo).checked ? planoVinculos() : [];
        // 0. caminhões novos, com o tipo escolhido
        let nCam = 0;
        for (const x of listaNovas.filter(y => y.tipo && y.tipo !== '__fora')) {
          passo('Cadastrando caminhões...');
          await S.D.inserir('veiculos', { placa: x.placa, tipo: x.tipo, ativo: true });
          nCam++;
        }
        // 1. motoristas novos
        let nNovos = 0;
        for (const x of lista.filter(y => y.escolha === '__novo')) {
          passo('Cadastrando motoristas...');
          const nome = nomeProprio(x.nome);
          const existe = S.dados.motoristas.find(m => L.normNome(m.nome) === L.normNome(nome));
          x.id = existe ? existe.id : (await S.D.inserir('motoristas', { nome, ativo: true })).id;
          if (!existe) nNovos++;
        }
        for (const x of lista) if (x.escolha && !['__novo', '__ignorar'].includes(x.escolha)) x.id = x.escolha;
        // 2. ligação nome do relatório → motorista, para os próximos meses
        if (!semApelidos) {
          const ap = lista.filter(x => x.id && x.nome && x.escolha !== '__novo' && (!x.auto || x.auto.id !== x.id || x.auto.como === 'parecido') && L.normNome(nomeMot(x.id)) !== x.n)
            .map(x => ({ nome: x.n, motorista_id: x.id }));
          if (ap.length) { passo('Guardando os nomes...'); await S.D.upsert('motorista_apelidos', ap, ['nome']); }
        }
        // 3. vínculos placa x motorista
        let nVinc = 0;
        for (const x of plano) {
          if (!x.id) continue;
          passo('Ligando as placas...');
          await gravarVinculo('inserir', { motorista_id: x.id, placa: x.placa, inicio: c.inicio, fim: null, motivo: 'Relatório de Ocupação da Frota (GESCOR)' });
          nVinc++;
        }
        if (nVinc) S.dados = await S.D.carregar();
        const subst = $('#g-subst', alvo).checked;
        // 4. viagens: uma linha por placa e motorista, com o número de diários e o km
        let nV2 = 0;
        if (ocup) {
          const ag = {};
          for (const v of vOk.filter(y => entra(y.placa))) {
            const x = nomes[L.normNome(v.motorista) || '(sem motorista no relatório)'];
            if (!x || !x.id) continue;
            const k = v.placa + '|' + x.id;
            const a = ag[k] || (ag[k] = { competencia: c.id, placa: v.placa, motorista_id: x.id, viagens: 0, km: 0, fonte: FONTE_GESCOR.viagens });
            a.viagens++; a.km += num(v.km); nV2++;
          }
          passo('Gravando as viagens...');
          if (subst) await S.D.excluir('viagens', { competencia: c.id });
          const linhas = Object.values(ag).map(a => Object.assign(a, { km: Math.round(a.km) }));
          if (linhas.length) await S.D.inserirVarios('viagens', linhas);
        }
        // 5. abastecimentos: o motorista sai do vínculo da placa na data
        if (cons) {
          passo('Gravando os abastecimentos...');
          if (subst) await S.D.excluir('abastecimentos', { competencia: c.id });
          const linhas = aOk.filter(a => entra(a.placa)).map(a => ({ competencia: c.id, placa: a.placa, data: a.data, km: a.km, litros: a.litros, fonte: FONTE_GESCOR.abastecimentos }));
          if (linhas.length) await S.D.inserirVarios('abastecimentos', linhas);
        }
        await depoisDeGravar([ocup ? `${nV2} viagens` : null, cons ? `${aOk.filter(a => entra(a.placa)).length} abastecimentos` : null].filter(Boolean).join(' e ') + ' gravados'
          + (nCam ? ` · ${nCam} caminhão(ões) novo(s)` : '') + (nNovos ? ` · ${nNovos} motorista(s) novo(s)` : '') + (nVinc ? ` · ${nVinc} vínculo(s)` : ''));
      } catch (e) { erro(e); b.textContent = 'Gravar'; b.disabled = false; }
    };
  }

  // ---- Carregamentos do rodotrem (arquivo 12), lançados à mão ----
  function montarRodotrem(c, box, bloqueado, semTabela) {
    if (semTabela) { box.innerHTML = '<div class="aviso-box">Falta rodar o arquivo 12 no banco para lançar os carregamentos do rodotrem.</div>'; return; }
    const lista = (S.dados.carregamentos_rodotrem || []).filter(x => x.competencia === c.id).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    const ativos = S.dados.veiculos.filter(v => v.ativo !== false);
    const rodos = ativos.filter(v => v.tipo === 'rodotrem').map(v => v.placa).sort();
    const outras = ativos.filter(v => v.tipo !== 'rodotrem').map(v => v.placa).sort();
    const mots = S.dados.motoristas.filter(m => m.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const hoje = hojeISO(), max = hoje < c.fim ? hoje : c.fim;
    const porMot = {};
    for (const x of lista) porMot[x.motorista_id || ''] = (porMot[x.motorista_id || ''] || 0) + 1;
    box.innerHTML = `<form id="f-rodo" class="duas" style="gap:10px">
        <div><label for="r-data">Data do carregamento</label><input id="r-data" type="date" min="${c.inicio}" max="${max}" value="${max}" required></div>
        <div><label for="r-placa">Placa</label><select id="r-placa" required><option value="">Escolha</option>
          ${rodos.length ? `<optgroup label="Rodotrem">${rodos.map(p => `<option>${h(p)}</option>`).join('')}</optgroup>` : ''}
          ${outras.length ? `<optgroup label="Outras placas">${outras.map(p => `<option>${h(p)}</option>`).join('')}</optgroup>` : ''}</select></div>
        <div><label for="r-mot">Motorista</label><select id="r-mot"><option value="">Pelo cadastro da placa</option>${mots.map(m => `<option value="${m.id}">${h(m.nome)}</option>`).join('')}</select></div>
        <div><label for="r-orig">Origem e destino</label><input id="r-orig" required placeholder="Ex.: Base São Luís → Marabá"></div>
        <div><label for="r-lt">Litros</label><input id="r-lt" type="number" min="1" step="1" inputmode="numeric" required></div>
        <div><label for="r-prod">Produto</label><select id="r-prod"><option value="">—</option><option>S10</option><option>S500</option><option>Gasolina</option><option>Etanol</option><option>Outro</option></select></div>
        <div style="grid-column:1/-1"><label for="r-obs">Observação</label><input id="r-obs" placeholder="Opcional (ex.: nº da NF ou do pedido)"></div>
        <div class="acoes" style="grid-column:1/-1"><button class="btn pri" type="submit" id="r-ok" ${bloqueado ? 'disabled' : ''}>Lançar carregamento</button></div>
      </form>
      <h3>Lançados no mês (${lista.length})</h3>
      ${lista.length ? `<p class="mut">${Object.entries(porMot).map(([mid, n]) => `${h(mid ? nomeMot(mid) : 'Sem motorista')}: ${n}`).join(' · ')}</p>
        <div class="scroll"><table><thead><tr><th>Data</th><th>Placa</th><th>Motorista</th><th>Origem e destino</th><th>Litros</th><th></th></tr></thead><tbody>
        ${lista.map(x => `<tr><td>${dataBR(x.data)}</td><td>${h(x.placa)}</td><td>${h(x.motorista_id ? nomeMot(x.motorista_id) : 'Sem motorista')}</td>
          <td>${h(x.origem)}${x.produto ? ` · ${h(x.produto)}` : ''}${x.obs ? `<br><small class="mut">${h(x.obs)}</small>` : ''}</td><td>${kmBR(num(x.litros))}</td>
          <td>${bloqueado ? '' : `<button class="btn peq" type="button" data-rx="${x.id}">Excluir</button>`}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="vazio">Nenhum carregamento lançado neste mês.</div>'}`;
    const sel = $('#r-placa', box), sm = $('#r-mot', box), dt = $('#r-data', box);
    const sugerir = () => { const v = sel.value ? vinculoHoje(sel.value, dt.value) : null; sm.value = v ? v.motorista_id : ''; };
    sel.onchange = sugerir; dt.onchange = sugerir;
    $('#f-rodo', box).onsubmit = async ev => {
      ev.preventDefault();
      const b = $('#r-ok', box); b.disabled = true;
      try {
        const lt = Number($('#r-lt', box).value);
        if (!(lt > 0)) throw new Error('Informe os litros carregados');
        if (!$('#r-orig', box).value.trim()) throw new Error('Informe a origem e o destino');
        await S.D.inserir('carregamentos_rodotrem', { competencia: c.id, data: dt.value, placa: sel.value, motorista_id: sm.value || null,
          origem: $('#r-orig', box).value.trim(), litros: lt, produto: $('#r-prod', box).value || null, obs: $('#r-obs', box).value.trim() || null });
        await depoisDeGravar('Carregamento lançado');
      } catch (e) { erro(e); b.disabled = false; }
    };
    $$('[data-rx]', box).forEach(b => {
      let armado = null;
      b.onclick = async () => {
        if (!armado) { b.textContent = 'Toque de novo para excluir'; armado = setTimeout(() => { armado = null; b.textContent = 'Excluir'; }, 4000); return; }
        clearTimeout(armado); b.disabled = true;
        try { await S.D.excluir('carregamentos_rodotrem', { id: b.dataset.rx }); await depoisDeGravar('Carregamento excluído'); } catch (e) { erro(e); b.disabled = false; }
      };
    });
  }
  function prepararImportacao(tipo, csv, c, alvo) {
    const placas = Object.fromEntries(S.dados.veiculos.map(v => [v.placa.replace(/[^A-Z0-9]/gi, '').toUpperCase(), v]));
    const tipos = Object.fromEntries(S.dados.tipos.map(t => [t.codigo, t]));
    const R = S.dados.regua;
    const ok = [], erros = [], alertas = [];
    const precisa = tipo === 'viagens' ? ['placa', 'viagens'] : ['placa', 'data', 'km', 'litros'];
    const faltam = precisa.filter(k => !csv.cab.includes(k));
    if (faltam.length) { alvo.innerHTML = `<div class="aviso-box bad">Faltam colunas: ${faltam.join(', ')}. Use o modelo.</div>`; return; }
    csv.linhas.forEach((r, i) => {
      const n = i + 2;
      const v = placas[(r.placa || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()];
      if (!v) { erros.push(`Linha ${n}: placa ${r.placa || '(vazia)'} não está cadastrada`); return; }
      let mid = null;
      if (tipo === 'viagens') {
        const nv = numBR(r.viagens), km = numBR(r.km);
        if (!(nv >= 0)) { erros.push(`Linha ${n}: número de viagens inválido`); return; }
        if (!mid) { const vv = vinculoHoje(v.placa, c.fim); mid = vv ? vv.motorista_id : null; if (!mid) alertas.push(`Linha ${n}: placa ${v.placa} sem motorista no cadastro em ${dataBR(c.fim)}`); }
        ok.push({ competencia: c.id, placa: v.placa, motorista_id: mid, viagens: nv, km: Number.isFinite(km) ? km : null, fonte: r.fonte || 'Importação ' + hojeISO() });
      } else {
        const d = dataCSV(r.data), km = numBR(r.km), lt = numBR(r.litros);
        if (!d) { erros.push(`Linha ${n}: data inválida (use dd/mm/aaaa)`); return; }
        if (d < c.inicio || d > c.fim) { erros.push(`Linha ${n}: ${dataBR(d)} fica fora do mês ${dataBR(c.inicio)} a ${dataBR(c.fim)}`); return; }
        if (!(km >= 0) || !(lt >= 0)) { erros.push(`Linha ${n}: km ou litros inválido`); return; }
        if (!mid) { const vv = vinculoHoje(v.placa, d); mid = vv ? vv.motorista_id : null; if (!mid) alertas.push(`Linha ${n}: placa ${v.placa} sem motorista no cadastro em ${dataBR(d)}`); }
        const t = tipos[v.tipo];
        if (t && lt > 0) {
          const kml = km / lt;
          if (km === 0) alertas.push(`Linha ${n}: ${v.placa} em ${dataBR(d)} com km zerado`);
          else if (kml > t.meta_kml * R.alerta_kml_max_fator || kml < t.meta_kml * R.alerta_kml_min_fator)
            alertas.push(`Linha ${n}: ${v.placa} em ${dataBR(d)} fez ${kml.toFixed(2).replace('.', ',')} km/L, fora do normal para ${t.nome}: conferir o km`);
        }
        ok.push({ competencia: c.id, placa: v.placa, motorista_id: mid, data: d, km, litros: lt, fonte: r.fonte || 'Importação ' + hojeISO() });
      }
    });
    alvo.innerHTML = `<p><b>${ok.length}</b> linha(s) prontas${erros.length ? `, <b>${erros.length}</b> com erro (ficam de fora)` : ''}.</p>
      ${erros.length ? `<ul class="alertas">${erros.slice(0, 20).map(e => `<li class="bad">${h(e)}</li>`).join('')}${erros.length > 20 ? `<li class="bad">e mais ${erros.length - 20}</li>` : ''}</ul>` : ''}
      ${alertas.length ? `<ul class="alertas">${alertas.slice(0, 20).map(e => `<li>${h(e)}</li>`).join('')}${alertas.length > 20 ? `<li>e mais ${alertas.length - 20}</li>` : ''}</ul>` : ''}
      ${ok.length ? `<label class="lin"><input type="checkbox" checked id="subst-${tipo}"> Substituir o que já foi importado neste mês (evita contar duas vezes)</label>
        <div class="acoes"><button class="btn pri" type="button" id="go-${tipo}">Importar ${ok.length} linha(s)</button></div>` : ''}`;
    const go = $('#go-' + tipo, alvo);
    if (go) go.onclick = async () => {
      go.disabled = true;
      try {
        if ($('#subst-' + tipo, alvo).checked) await S.D.excluir(tipo, { competencia: c.id });
        await S.D.inserirVarios(tipo, ok);
        await depoisDeGravar(`${ok.length} linha(s) importadas`);
      } catch (e) { erro(e); go.disabled = false; }
    };
  }

  // ===== Infrações =====
  TELAS.infracoes = async el => {
    const c = compAtual();
    if (!c) { el.innerHTML = barraComp(el) + '<div class="vazio">Abra o mês primeiro.</div>'; ligarBarraComp(el); return; }
    const lista = S.dados.infracoes.filter(x => x.competencia === c.id).sort((a, b) => (a.data < b.data ? 1 : -1));
    const mots = S.dados.motoristas.filter(m => m.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const NP = window.Motor.NIVEL_PONTOS;
    let prova = null;
    el.innerHTML = `${barraComp(el)}<h1>Infrações</h1>
      <div class="duas">
      <form id="f-inf" class="cartao"><h2>Lançar infração</h2>
        <label for="i-mot">Motorista</label><select id="i-mot" required><option value="">Escolha</option>${mots.map(m => `<option value="${m.id}">${h(m.nome)}</option>`).join('')}</select>
        <label for="i-data">Data</label><input id="i-data" type="date" min="${c.inicio}" max="${c.fim}" value="${hojeISO() <= c.fim && hojeISO() >= c.inicio ? hojeISO() : c.fim}" required>
        <label for="i-tipo">Tipo</label><select id="i-tipo" required>${TIPOS_INFRACAO.map(t => `<option>${h(t)}</option>`).join('')}</select>
        <label for="i-niv">Nível</label><select id="i-niv">${Object.keys(NP).map(k => `<option value="${k}">${k} (−${NP[k]} pontos)</option>`).join('')}</select>
        <label for="i-desc">Descrição</label><textarea id="i-desc" placeholder="O que aconteceu, onde, quem viu"></textarea>
        <label for="i-prova">Prova (foto ou print)</label><input id="i-prova" type="file" accept="image/*">
        <label class="lin"><input type="checkbox" id="i-zera"> Esta infração tira o prêmio do mês</label>
        <div class="acoes"><button class="btn pri" type="submit" ${c.status !== 'aberta' ? 'disabled' : ''}>Lançar</button></div>
        ${c.status !== 'aberta' ? '<p class="mut">Mês já enviado à Diretoria: lançamentos fechados.</p>' : ''}
      </form>
      <section><h2>Lançadas no mês</h2>
        ${lista.length ? `<ul class="lista">${lista.map(x => `<li><div><b>${h(nomeMot(x.motorista_id))}</b> · ${x.nivel} · ${h(x.tipo)}<br><small>${dataBR(x.data)} · ${h(x.descricao || '')}${x.zera_premio ? ' · tira o prêmio' : ''}</small></div>
          <div class="acoes">${x.prova_path ? `<button class="btn peq" type="button" data-foto="${h(x.prova_path)}">Prova</button>` : ''}
          <select data-inf="${x.id}" style="width:auto;min-height:36px" aria-label="Situação" ${c.status !== 'aberta' ? 'disabled' : ''}>${Object.keys(STATUS_INFR).map(s => `<option value="${s}" ${x.status === s ? 'selected' : ''}>${STATUS_INFR[s]}</option>`).join('')}</select></div></li>`).join('')}</ul>`
        : '<div class="vazio">Nenhuma infração neste mês.</div>'}
        <p class="mut">Improcedente não desconta. Desconto limitado a ${n1(100 * S.dados.regua.deducao_teto)}% dos pontos do mês.</p></section></div>`;
    ligarBarraComp(el); ligarFotos(el);
    $('#i-prova', el).onchange = async e => { if (e.target.files[0]) prova = await comprimirFoto(e.target.files[0], S.modo === 'demo' ? 900 : 1600, 0.8); };
    $('#f-inf', el).onsubmit = async ev => {
      ev.preventDefault();
      try {
        const p = prova ? await S.D.enviarFoto(prova) : null;
        const mid = $('#i-mot', el).value, data = $('#i-data', el).value;
        await S.D.inserir('infracoes', { competencia: c.id, motorista_id: mid, placa: placaDoMotorista(mid, data), data, nivel: $('#i-niv', el).value,
          tipo: $('#i-tipo', el).value, descricao: $('#i-desc', el).value || null, prova_path: p, zera_premio: $('#i-zera', el).checked, status: 'registrada' });
        await depoisDeGravar('Infração lançada');
      } catch (e) { erro(e); }
    };
    $$('[data-inf]', el).forEach(s => { s.onchange = async () => { try { await S.D.atualizar('infracoes', { id: s.dataset.inf }, { status: s.value }); await depoisDeGravar('Situação atualizada'); } catch (e) { erro(e); } }; });
  };

  // ===== Cadastro placa x motorista =====
  // grava o vínculo com o motivo; sem o 06 no banco a coluna motivo não existe, então grava sem ela
  async function gravarVinculo(acao, linha, id) {
    const ir = l => (acao === 'inserir' ? S.D.inserir('vinculos', l) : S.D.atualizar('vinculos', { id }, l));
    try { return await ir(linha); } catch (e) {
      if (!/motivo/i.test(String(e && e.message || e))) throw e;
      const sem = Object.assign({}, linha); delete sem.motivo; return ir(sem);
    }
  }
  const ACAO_VINC = { inicio: 'Começou', troca: 'Alterado', encerrado: 'Encerrado', apagado: 'Apagado' };
  function dialogoHistoricoPlaca(placa) {
    const periodos = S.dados.vinculos.filter(v => v.placa === placa).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
    const hist = (S.dados.vinculos_historico || []).filter(x => x.placa === placa).sort((a, b) => (a.feito_em < b.feito_em ? 1 : -1));
    const semHist = S.modo === 'supa' && (S.dados.faltam || []).includes('vinculos_historico');
    abrirDialogo('Histórico da ' + placa, `
      <h2>Motoristas da placa</h2>
      ${periodos.length ? `<div class="scroll"><table><thead><tr><th>Motorista</th><th>De</th><th>Até</th><th>Motivo</th></tr></thead><tbody>
        ${periodos.map(v => `<tr><td>${h(nomeMot(v.motorista_id))}</td><td>${dataBR(v.inicio)}</td><td>${v.fim ? dataBR(v.fim) : '<span class="pill">atual</span>'}</td><td>${h(v.motivo || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Nenhum motorista cadastrado nesta placa.</p>'}
      <h2 style="margin-top:14px">Alterações registradas</h2>
      ${semHist ? '<div class="aviso-box warn">O arquivo 06_vinculo_motorista_caminhao.sql ainda não foi rodado neste Supabase.</div>' :
        hist.length ? `<div class="scroll"><table><thead><tr><th>Quando</th><th>O que</th><th>Motorista</th><th>Período</th><th>Motivo</th></tr></thead><tbody>
        ${hist.map(x => `<tr><td>${dataBR(x.feito_em)}</td><td>${ACAO_VINC[x.acao] || h(x.acao)}</td><td>${h(nomeMot(x.motorista_id))}</td><td>${dataBR(x.inicio)} a ${x.fim ? dataBR(x.fim) : 'hoje'}</td><td>${h(x.motivo || '')}</td></tr>`).join('')}</tbody></table></div>` :
        '<p class="mut">Nenhuma alteração registrada ainda.</p>'}
      <div class="acoes"><button class="btn" type="button" data-fechar>Fechar</button></div>`, cx => { const f = $('[data-fechar]', cx); if (f) f.onclick = () => fecharDialogo(); });
  }
  TELAS.cadastro = async el => {
    const c = compAtual();
    const res = c ? calcular(c) : { alertas: [] };
    const cad = res.alertas.filter(a => a.tipo === 'cadastro');
    const veics = S.dados.veiculos.slice().sort((a, b) => a.placa.localeCompare(b.placa));
    const mots = S.dados.motoristas.filter(m => m.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const tiposNome = Object.fromEntries(S.dados.tipos.map(t => [t.codigo, t.nome]));
    const temPneus = (S.dados.layouts || []).length > 0;
    const temCad = !(S.dados.faltam || []).includes('cadastros_motorista');
    const cads = (S.dados.cadastros_motorista || []).slice().sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1));
    const pend = cads.filter(x => x.status === 'aguardando'), recus = cads.filter(x => x.status === 'recusado');
    const blocoCad = !temCad ? '' : `<section class="cartao" style="margin:14px 0"><h2>Cadastros aguardando aprovação</h2>
      ${pend.length ? `<div class="scroll"><table><thead><tr><th>Nome completo</th><th>Celular</th><th>E-mail</th><th>Pediu em</th><th></th></tr></thead><tbody>${pend.map(x => `<tr><td>${h(x.nome)}</td><td>${h(fmtCel(x.celular))}</td><td>${h(x.email)}</td><td>${dataBR(dataSP(x.criado_em))}</td>
        <td><button class="btn pri peq" type="button" data-aprovar="${x.id}">Aprovar</button> <button class="btn peq" type="button" data-recusar="${x.id}">Recusar</button></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="mut">Nenhum cadastro esperando. O motorista se cadastra pelo app, em "Criar meu cadastro".</p>'}
      ${recus.length ? `<details><summary>Recusados (${recus.length})</summary><ul>${recus.map(x => `<li>${h(x.nome)} · ${h(x.email)}: ${h(x.motivo || '')}</li>`).join('')}</ul></details>` : ''}</section>`;
    const hj = hojeISO();
    const blocoMot = `<h2 style="margin-top:18px">Motoristas</h2><div class="scroll"><table><thead><tr><th>Nome completo</th><th>Celular</th><th>E-mail (usuário do app)</th><th>Caminhão hoje</th><th></th></tr></thead><tbody>
      ${mots.map(m => { const vv = S.dados.vinculos.find(x => x.motorista_id === m.id && x.inicio <= hj && (!x.fim || x.fim >= hj)); return `<tr><td>${h(m.nome)}</td><td>${m.celular ? h(fmtCel(m.celular)) : '<span class="pill warn">Falta</span>'}</td><td>${m.email ? h(m.email) : '<span class="pill warn">Falta</span>'}</td><td>${vv ? h(vv.placa) : '<span class="mut">sem caminhão</span>'}</td><td><button class="btn peq" type="button" data-edmot="${m.id}">Editar</button></td></tr>`; }).join('')}</tbody></table></div>`;
    el.innerHTML = `${c ? barraComp(el) : ''}<h1>Placas e motoristas</h1>
      <p class="mut">É este cadastro que liga viagens, abastecimentos e calibragens ao motorista certo. Mantenha a data da troca.</p>
      ${cad.length ? `<ul class="alertas">${cad.map(a => `<li>${h(a.texto)}</li>`).join('')}</ul>` : '<div class="aviso-box">Cadastro sem pendências neste mês.</div>'}
      ${blocoCad}
      <div class="scroll"><table><thead><tr><th>Placa</th><th>Tipo</th><th>Motorista hoje</th><th>Desde</th><th></th>${temPneus ? '<th>Desenho dos pneus</th>' : ''}</tr></thead><tbody>
        ${veics.map(v => { const vv = vinculoHoje(v.placa); const lay = temPneus ? layoutDaPlaca(v.placa) : null; return `<tr><td>${h(v.placa)}</td><td>${h(tiposNome[v.tipo] || v.tipo)}</td><td>${vv ? h(nomeMot(vv.motorista_id)) : '<span class="pill warn">Sem motorista</span>'}</td><td>${vv ? dataBR(vv.inicio) : ''}</td>
        <td><button class="btn peq" type="button" data-trocar="${h(v.placa)}">Trocar</button> <button class="btn peq" type="button" data-hist="${h(v.placa)}">Histórico</button></td>
        ${temPneus ? `<td>${lay ? h(lay.nome) : '<span class="pill warn">Sem desenho</span>'} <button class="btn peq" type="button" data-pneus="${h(v.placa)}">Pneus</button></td>` : ''}</tr>`; }).join('')}</tbody></table></div>
      ${blocoMot}
      ${temPneus ? '<p class="mut"><small>Desenho dos pneus: o tipo de caminhão define o desenho (eixos e posições). Em Pneus dá para trocar o desenho da placa e cadastrar o número de fogo de cada posição.</small></p>' : ''}
      <div class="duas" style="margin-top:18px">
        <form id="f-mot" class="cartao"><h2>Novo motorista</h2><label for="n-nome">Nome completo</label><input id="n-nome" required><label for="n-cel">Celular com DDD</label><input id="n-cel" type="tel" inputmode="tel" placeholder="(94) 99123-4567" required><label for="n-email">E-mail</label><input id="n-email" type="email" required>
          <p class="mut"><small>O motorista também pode se cadastrar sozinho pelo app; aí é só aprovar.</small></p>
          <div class="acoes"><button class="btn" type="submit">Cadastrar motorista</button></div></form>
        <form id="f-vei" class="cartao"><h2>Nova placa</h2><label for="n-placa">Placa</label><input id="n-placa" required style="text-transform:uppercase">
          <label for="n-tipo">Tipo</label><select id="n-tipo">${S.dados.tipos.map(t => `<option value="${h(t.codigo)}">${h(t.nome)}</option>`).join('')}</select>
          <div class="acoes"><button class="btn" type="submit">Cadastrar placa</button></div></form></div>`;
    if (c) ligarBarraComp(el);
    $$('[data-trocar]', el).forEach(b => {
      b.onclick = () => {
        const placa = b.dataset.trocar, atual = vinculoHoje(placa);
        abrirDialogo('Trocar motorista da ' + placa, `<form id="f-tr">
          <p>Hoje: ${atual ? h(nomeMot(atual.motorista_id)) + ' desde ' + dataBR(atual.inicio) : 'sem motorista'}</p>
          <label for="tr-mot">Novo motorista</label><select id="tr-mot"><option value="">Nenhum (placa parada)</option>${mots.map(m => `<option value="${m.id}">${h(m.nome)}</option>`).join('')}</select>
          <label for="tr-data">A partir de</label><input id="tr-data" type="date" value="${hojeISO()}" required>
          <label for="tr-motivo">Motivo</label><input id="tr-motivo" placeholder="Ex.: férias, troca de rota, caminhão na oficina" required>
          <label class="lin"><input type="checkbox" id="tr-solta" checked> Tirar o motorista da placa em que ele estava</label>
          <p class="mut"><small>O motorista só vê e só faz checklist da placa vinculada a ele. A troca fica guardada no histórico.</small></p>
          <div class="acoes"><button class="btn pri" type="submit">Salvar troca</button></div></form>`, cx => {
          $('#f-tr', cx).onsubmit = async ev => {
            ev.preventDefault();
            const mid = $('#tr-mot', cx).value, de = $('#tr-data', cx).value, ontem = somaDias(de, -1);
            const motivo = $('#tr-motivo', cx).value.trim() || null;
            try {
              const fechar = async v => { if (v.inicio > ontem) await S.D.excluir('vinculos', { id: v.id }); else await gravarVinculo('atualizar', { fim: ontem, motivo }, v.id); };
              for (const v of S.dados.vinculos.filter(x => x.placa === placa && (!x.fim || x.fim >= de))) await fechar(v);
              if (mid && $('#tr-solta', cx).checked) for (const v of S.dados.vinculos.filter(x => x.motorista_id === mid && x.placa !== placa && (!x.fim || x.fim >= de))) await fechar(v);
              if (mid) await gravarVinculo('inserir', { motorista_id: mid, placa, inicio: de, fim: null, motivo });
              fecharDialogo(); await depoisDeGravar('Cadastro atualizado');
            } catch (e) { erro(e); }
          };
        });
      };
    });
    $$('[data-hist]', el).forEach(b => { b.onclick = () => dialogoHistoricoPlaca(b.dataset.hist); });
    $$('[data-pneus]', el).forEach(b => { b.onclick = () => dialogoPneusDaPlaca(b.dataset.pneus); });
    // ---- cadastros feitos pelo motorista no app e lista de motoristas (arquivo 10) ----
    $$('[data-aprovar]', el).forEach(b => {
      b.onclick = () => {
        const cd = cads.find(x => x.id === b.dataset.aprovar);
        const igual = mots.find(m => (m.email || '').toLowerCase() === cd.email) || mots.find(m => limparNome(m.nome).toLowerCase() === limparNome(cd.nome).toLowerCase());
        const livres = veics.filter(v => !vinculoHoje(v.placa));
        abrirDialogo('Aprovar ' + cd.nome, `<form id="f-ap">
          <p>${h(fmtCel(cd.celular))} · ${h(cd.email)}</p>
          <label for="ap-mot">Ligar ao cadastro</label><select id="ap-mot"><option value="">Motorista novo no cadastro</option>${mots.map(m => `<option value="${m.id}" ${igual && igual.id === m.id ? 'selected' : ''}>${h(m.nome)}${m.email ? ' · ' + h(m.email) : ''}</option>`).join('')}</select>
          <p class="mut"><small>Se ele já estava no cadastro, escolha o nome dele: os pontos do mês continuam juntos.</small></p>
          <label for="ap-placa">Caminhão a partir de hoje</label><select id="ap-placa"><option value="">Sem caminhão por enquanto</option>${livres.map(v => `<option value="${h(v.placa)}">${h(v.placa)} · ${h(tiposNome[v.tipo] || v.tipo)}</option>`).join('')}</select>
          <p class="mut"><small>Só aparecem as placas sem motorista hoje. Para tirar um caminhão de outro motorista, use Trocar na lista de placas.</small></p>
          <div class="acoes"><button class="btn pri" type="submit">Aprovar e liberar o acesso</button></div></form>`, cx => {
          $('#f-ap', cx).onsubmit = async ev => {
            ev.preventDefault();
            try {
              await S.D.rpc('aprovar_cadastro', { p_id: cd.id, p_motorista: $('#ap-mot', cx).value || null, p_placa: $('#ap-placa', cx).value || null });
              fecharDialogo(); await depoisDeGravar(`Cadastro aprovado: ${cd.nome.split(' ')[0]} já pode entrar no app`);
            } catch (e) { erro(e); }
          };
        });
      };
    });
    $$('[data-recusar]', el).forEach(b => {
      b.onclick = () => {
        const cd = cads.find(x => x.id === b.dataset.recusar);
        abrirDialogo('Recusar ' + cd.nome, `<form id="f-rc"><label for="rc-mot">Motivo</label><input id="rc-mot" required placeholder="Ex.: não trabalha na Petrolivi, cadastro repetido">
          <p class="mut"><small>O motorista vê o motivo quando tentar entrar.</small></p><div class="acoes"><button class="btn" type="submit">Recusar cadastro</button></div></form>`, cx => {
          $('#f-rc', cx).onsubmit = async ev => {
            ev.preventDefault();
            try { await S.D.rpc('recusar_cadastro', { p_id: cd.id, p_motivo: $('#rc-mot', cx).value }); fecharDialogo(); await depoisDeGravar('Cadastro recusado'); } catch (e) { erro(e); }
          };
        });
      };
    });
    $$('[data-edmot]', el).forEach(b => {
      b.onclick = () => {
        const m = S.dados.motoristas.find(x => x.id === b.dataset.edmot);
        abrirDialogo('Editar ' + m.nome, `<form id="f-em"><label for="em-nome">Nome completo</label><input id="em-nome" value="${h(m.nome)}" required>
          <label for="em-cel">Celular com DDD</label><input id="em-cel" type="tel" inputmode="tel" value="${h(fmtCel(m.celular))}" required>
          <label for="em-email">E-mail</label><input id="em-email" type="email" value="${h(m.email || '')}" required>
          <p class="mut"><small>Mudar o e-mail aqui não muda o login: o motorista continua entrando com o e-mail que ele usou no cadastro.</small></p>
          <div class="acoes"><button class="btn pri" type="submit">Salvar</button></div></form>`, cx => {
          $('#f-em', cx).onsubmit = async ev => {
            ev.preventDefault();
            try {
              const p = validarPessoa({ nome: $('#em-nome', cx).value, celular: $('#em-cel', cx).value, email: $('#em-email', cx).value });
              await S.D.atualizar('motoristas', { id: m.id }, p); fecharDialogo(); await depoisDeGravar('Motorista atualizado');
            } catch (e) { erro(new Error(traduzirAuth(e.message || String(e)))); }
          };
        });
      };
    });
    $('#f-mot', el).onsubmit = async ev => { ev.preventDefault(); try { const p = validarPessoa({ nome: $('#n-nome', el).value, celular: $('#n-cel', el).value, email: $('#n-email', el).value }); await S.D.inserir('motoristas', Object.assign(p, { ativo: true })); await depoisDeGravar('Motorista cadastrado'); } catch (e) { erro(new Error(traduzirAuth(e.message || String(e)))); } };
    $('#f-vei', el).onsubmit = async ev => { ev.preventDefault(); try { await S.D.inserir('veiculos', { placa: $('#n-placa', el).value.replace(/[^A-Z0-9]/gi, '').toUpperCase(), tipo: $('#n-tipo', el).value, ativo: true }); await depoisDeGravar('Placa cadastrada'); } catch (e) { erro(e); } };
  };

  // Cadastro dos pneus de uma placa: desenho (tipo de caminhão) e número de fogo por posição
  function dialogoPneusDaPlaca(placa) {
    const v = S.dados.veiculos.find(x => x.placa === placa);
    const atual = layoutDaPlaca(placa);
    const lays = (S.dados.layouts || []).slice().sort((a, b) => a.ordem - b.ordem);
    const corpo = cod => {
      const pos = posicoesDoLayout(cod);
      return `${desenhoCaminhao(cod, p => (pneuEm(placa, p.codigo) ? 'ok' : 'pend'), { placa })}
        <div class="scroll"><table><thead><tr><th>Posição</th><th>Nº de fogo</th></tr></thead><tbody>
        ${pos.map(p => { const pn = pneuEm(placa, p.codigo); return `<tr><td>${h(p.codigo)}<br><small class="mut">${h(p.rotulo)}</small></td>
          <td><input data-nf="${h(p.codigo)}" value="${h(pn ? pn.numero_fogo : '')}" data-antes="${h(pn ? pn.numero_fogo : '')}" inputmode="numeric" autocomplete="off" style="max-width:140px;text-transform:uppercase"></td></tr>`; }).join('')}</tbody></table></div>`;
    };
    const fonte = l => (l && l.fonte ? `<p class="mut"><small>${h(l.classe_dnit ? 'Classe DNIT ' + l.classe_dnit + '. ' : '')}${h(l.composicao || '')}</small></p>` : '');
    abrirDialogo('Pneus da ' + placa, `<form id="f-pnc">
      <label for="pc-lay">Desenho (tipo de caminhão)</label>
      <select id="pc-lay">${lays.map(l => `<option value="${h(l.codigo)}" ${atual && atual.codigo === l.codigo ? 'selected' : ''}>${h(l.nome)} · ${l.pneus}+${l.estepes} pneus</option>`).join('')}</select>
      <div id="pc-fonte">${fonte(atual)}</div>
      <div id="pc-corpo">${atual ? corpo(atual.codigo) : ''}</div>
      <div class="acoes"><button class="btn pri" type="submit">Salvar</button></div></form>`, c => {
      const sel = $('#pc-lay', c);
      sel.onchange = () => { const l = lays.find(x => x.codigo === sel.value); $('#pc-fonte', c).innerHTML = fonte(l); $('#pc-corpo', c).innerHTML = corpo(sel.value); };
      $('#f-pnc', c).onsubmit = async ev => {
        ev.preventDefault();
        try {
          if (!atual || sel.value !== atual.codigo) await S.D.atualizar('veiculos', { placa }, { layout: sel.value });
          const mud = $$('[data-nf]', c).map(i => ({ pos: i.dataset.nf, antes: i.dataset.antes, novo: i.value.replace(/\s+/g, '').toUpperCase() })).filter(x => x.antes !== x.novo);
          const vistos = new Set();
          for (const x of mud) if (x.novo) { if (vistos.has(x.novo)) throw new Error('Número ' + x.novo + ' repetido em duas posições'); vistos.add(x.novo); }
          // primeiro libera as posições, depois grava os números novos
          for (const x of mud) if (x.antes) await S.D.atualizar('pneus', { numero_fogo: x.antes }, { placa: null, posicao: null, status: 'estoque' });
          for (const x of mud) if (x.novo) await S.D.upsert('pneus', [{ numero_fogo: x.novo, placa, posicao: x.pos, status: 'em_uso', medida: null }].map(l => { const ja = (S.dados.pneus || []).find(p => p.numero_fogo === x.novo); if (ja && ja.medida) l.medida = ja.medida; return l; }), ['numero_fogo']);
          fecharDialogo(); await depoisDeGravar(mud.length ? `Pneus da ${placa} atualizados` : 'Desenho salvo');
        } catch (e) { erro(e); }
      };
    });
    if (!v) toast('Placa não encontrada');
  }

  // ===== Rotas =====
  TELAS.rotas = async el => {
    const c = compAtual();
    if (!c) { el.innerHTML = barraComp(el) + '<div class="vazio">Abra o mês primeiro.</div>'; ligarBarraComp(el); return; }
    const R = S.dados.regua;
    const mots = S.dados.motoristas.filter(m => m.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const porMot = Object.fromEntries(S.dados.rotas.filter(r => r.competencia === c.id).map(r => [r.motorista_id, r]));
    el.innerHTML = `${barraComp(el)}<h1>Rotas e horários</h1>
      <div class="aviso-box">Hoje não há relatório do rastreador. Sem lançamento, a régua ${R.rotas_sem_relatorio === 'cheio' ? `dá os ${R.peso_rotas} pontos a todos (premissa da prática atual)` : 'dá zero'}. Lance aqui só quando tiver a fonte.</div>
      <label for="r-fonte">Fonte</label><input id="r-fonte" placeholder="Ex.: relatório do rastreador de ${c.id.slice(5)}/${c.id.slice(0, 4)}" value="${h((Object.values(porMot)[0] || {}).fonte || '')}">
      <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Motorista</th><th>Situação</th></tr></thead><tbody>
        ${mots.map(m => { const r = porMot[m.id]; const v = r ? (r.cumprido ? 'sim' : 'nao') : ''; return `<tr><td>${h(m.nome)}</td><td><select data-rota="${m.id}" style="width:auto;min-height:36px" aria-label="Rotas de ${h(m.nome)}">
          <option value="" ${v === '' ? 'selected' : ''}>Sem relatório</option><option value="sim" ${v === 'sim' ? 'selected' : ''}>Cumpriu</option><option value="nao" ${v === 'nao' ? 'selected' : ''}>Não cumpriu</option></select></td></tr>`; }).join('')}</tbody></table></div>
      <div class="acoes"><button class="btn pri" type="button" id="r-salvar" ${c.status !== 'aberta' ? 'disabled' : ''}>Salvar rotas</button></div>`;
    ligarBarraComp(el);
    $('#r-salvar', el).onclick = async () => {
      const fonte = $('#r-fonte', el).value || null;
      try {
        const up = [];
        for (const s of $$('[data-rota]', el)) {
          const mid = s.dataset.rota;
          if (!s.value) { if (porMot[mid]) await S.D.excluir('rotas', { competencia: c.id, motorista_id: mid }); }
          else up.push({ competencia: c.id, motorista_id: mid, cumprido: s.value === 'sim', fonte });
        }
        if (up.length) await S.D.upsert('rotas', up, ['competencia', 'motorista_id']);
        await depoisDeGravar('Rotas salvas');
      } catch (e) { erro(e); }
    };
  };

  // ===== Diretoria: Régua =====
  TELAS.regua = async el => {
    const R = S.dados.regua;
    const campo = (k, rot, tipo, extra) => `<div><label for="g-${k}">${rot}</label><input id="g-${k}" data-g="${k}" type="${tipo || 'number'}" step="any" value="${h(R[k])}" ${extra || ''}></div>`;
    el.innerHTML = `<h1>Régua da bonificação</h1>
      <p class="mut">Vale para os meses ainda abertos. Mês enviado à Diretoria guarda a régua que usou.</p>
      <form id="f-regua">
        <section class="cartao"><h2>Pesos e corte</h2><div class="grade">
          ${campo('peso_produtividade', 'Produtividade')}${campo('peso_autonomia', 'Autonomia')}${campo('peso_pneus', 'Pneus')}${campo('peso_zelo', 'Zelo')}${campo('peso_rotas', 'Rotas')}${campo('corte', 'Corte (pontos)')}</div>
          <p class="mut" id="soma-pesos"></p></section>
        <section class="cartao" style="margin-top:14px"><h2>Valor</h2><div class="grade">
          ${campo('valor_base', 'Valor base (R$)')}${campo('fkm_divisor', 'FKM: km do fator 1,0')}${campo('fkm_teto', 'FKM: teto')}${campo('deducao_teto', 'Teto de dedução (0,40 = 40%)')}</div></section>
        <section class="cartao" style="margin-top:14px"><h2>Regras</h2><div class="grade">
          ${campo('min_calibragens', 'Calibragens mínimas no mês')}${campo('min_checklists', 'Checklists mínimos no mês')}
          <div><label for="g-modo">Autonomia</label><select id="g-modo" data-g="modo_autonomia"><option value="tudo_ou_nada" ${R.modo_autonomia === 'tudo_ou_nada' ? 'selected' : ''}>Tudo ou nada (prática)</option><option value="degraus" ${R.modo_autonomia === 'degraus' ? 'selected' : ''}>Degraus: 97% e 94% da meta</option></select></div>
          <div><label for="g-rotas">Rotas sem relatório</label><select id="g-rotas" data-g="rotas_sem_relatorio"><option value="cheio" ${R.rotas_sem_relatorio === 'cheio' ? 'selected' : ''}>Dá os pontos (prática)</option><option value="zero" ${R.rotas_sem_relatorio === 'zero' ? 'selected' : ''}>Vale zero</option></select></div>
          <div><label class="lin" style="margin-top:36px"><input type="checkbox" data-g="defeito_aberto_zera_zelo" ${R.defeito_aberto_zera_zelo ? 'checked' : ''}> Defeito de segurança aberto zera o zelo</label></div></div></section>
        <section class="cartao" style="margin-top:14px"><h2>Jornada</h2><div class="grade">
          ${campo('jornada_base_horas', 'Jornada da meta original (h)')}
          <div><label for="g-jor">Jornada atual</label><select id="g-jor" data-g="jornada_horas">${[44, 42, 40].map(x => `<option value="${x}" ${num(R.jornada_horas) === x ? 'selected' : ''}>${x} h${x === 40 ? ' (cenário EC 141)' : ''}</option>`).join('')}</select></div>
          <div><label class="lin" style="margin-top:36px"><input type="checkbox" data-g="ajustar_meta_jornada" ${R.ajustar_meta_jornada ? 'checked' : ''}> Ajustar a meta de viagens à jornada</label></div></div>
          <p class="mut">Com o ajuste ligado, a meta de viagens cai na mesma proporção das horas (ex.: 3/4 com 40 viagens em 44 h vira ${n1(40 * num(R.jornada_horas) / num(R.jornada_base_horas || 44), 1)} em ${num(R.jornada_horas)} h).</p></section>
        <section class="cartao" style="margin-top:14px"><h2>Metas por tipo de caminhão</h2><div class="scroll"><table><thead><tr><th>Tipo</th><th>Viagens no mês</th><th>km/L</th></tr></thead><tbody>
          ${S.dados.tipos.map(t => `<tr><td>${h(t.nome)}</td><td><input type="number" step="any" data-tv="${h(t.codigo)}" value="${t.meta_viagens}" style="width:100px" aria-label="Meta de viagens ${h(t.nome)}"></td><td><input type="number" step="any" data-tk="${h(t.codigo)}" value="${t.meta_kml}" style="width:100px" aria-label="Meta de km/L ${h(t.nome)}"></td></tr>`).join('')}</tbody></table></div></section>
        <div class="acoes"><button class="btn pri" type="submit">Salvar régua</button><button class="btn" type="button" id="planoB">Preencher com o Plano B</button><button class="btn" type="button" id="pratica">Voltar à prática atual</button></div>
      </form>`;
    const soma = () => { const s = ['peso_produtividade', 'peso_autonomia', 'peso_pneus', 'peso_zelo', 'peso_rotas'].reduce((a, k) => a + num($(`[data-g="${k}"]`, el).value), 0); $('#soma-pesos', el).textContent = `Soma dos pesos: ${s} ${s === 100 ? '' : '(o plano prevê 100)'}`; };
    soma(); $$('[data-g^="peso_"]', el).forEach(i => { i.oninput = soma; });
    const preencher = o => { for (const k of Object.keys(o)) { const i = $(`[data-g="${k}"]`, el); if (!i) continue; if (i.type === 'checkbox') i.checked = !!o[k]; else i.value = o[k]; } soma(); toast('Preenchido. Confira e salve.'); };
    $('#planoB', el).onclick = () => preencher({ modo_autonomia: 'degraus', rotas_sem_relatorio: 'zero', defeito_aberto_zera_zelo: true, fkm_teto: 1.5 });
    $('#pratica', el).onclick = () => preencher(window.Motor.REGUA_PADRAO);
    $('#f-regua', el).onsubmit = async ev => {
      ev.preventDefault();
      const mud = {};
      $$('[data-g]', el).forEach(i => { const k = i.dataset.g; mud[k] = i.type === 'checkbox' ? i.checked : (i.tagName === 'SELECT' && isNaN(Number(i.value)) ? i.value : num(i.value)); });
      mud.versao = mud.modo_autonomia === 'degraus' || mud.rotas_sem_relatorio === 'zero' || mud.defeito_aberto_zera_zelo || mud.ajustar_meta_jornada ? 'Régua ajustada em ' + dataBR(hojeISO()) : 'Prática desde 07/2026';
      mud.atualizado_em = new Date().toISOString();
      try {
        await S.D.atualizar('regua', { id: 1 }, mud);
        for (const t of S.dados.tipos) {
          const v = num($(`[data-tv="${t.codigo}"]`, el).value), k = num($(`[data-tk="${t.codigo}"]`, el).value);
          if (v > 0 && k > 0 && (v !== num(t.meta_viagens) || k !== num(t.meta_kml))) await S.D.atualizar('tipos', { codigo: t.codigo }, { meta_viagens: v, meta_kml: k });
        }
        await depoisDeGravar('Régua salva');
      } catch (e) { erro(e); }
    };
  };

  try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => ({ tela: S.tela, comp: S.comp })); } catch (e) { /* fora do Claude */ }
  window.AppBonif = { S, Demo, lerCSV, numBR, dataCSV, calcular, resultado, desenhoCaminhao };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
