/* Leitor dos relatórios do GESCOR em PDF (Petrolivi TRR · bonificação dos motoristas).
   Lê o texto do PDF com o pdf.js (vendor/pdfjs, carregado só quando precisa) e entende dois relatórios:
   - "Relatório de Ocupação da Frota" (Comercial26): uma linha por diário de viagem → viagens por motorista e placa;
   - "Gestão e consumo de veículos" (Suprimentos08): uma linha por abastecimento → litros e km por placa.
   As colunas são achadas pela posição do cabeçalho de cada página, então o leitor aguenta pequenas mudanças. */
(function (g) {
  'use strict';
  const RE_PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;
  const limparPlaca = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ehPlaca = s => RE_PLACA.test(limparPlaca(s));
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const normNome = s => semAcento(s).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  // número no formato do GESCOR: 1.148,00 · 15.000 · 48,08 · 705799
  function numero(s) {
    s = String(s || '').replace(/[^\d.,-]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'));
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
    return Number(s);
  }
  function dataISO(s) {
    const m = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(String(s || '').trim());
    if (!m) return null;
    const ano = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${ano}-${m[2]}-${m[1]}`;
  }
  function periodo(itens) {
    for (const i of itens) {
      const m = /(\d{2}\/\d{2}\/\d{2,4})\s*at[ée]\s*(\d{2}\/\d{2}\/\d{2,4})/i.exec(i.s);
      if (m) return { inicio: dataISO(m[1]), fim: dataISO(m[2]) };
    }
    return null;
  }
  const porPagina = itens => { const p = {}; for (const i of itens) (p[i.p] = p[i.p] || []).push(i); return p; };
  const dir = i => i.x + i.w;
  // cabeçalho da página: um item para cada título de coluna, na mesma linha
  function cabecalho(pg, nomes, chave) {
    const ref = pg.find(i => i.s.trim() === chave);
    if (!ref) return null;
    const linha = pg.filter(i => Math.abs(i.y - ref.y) <= 2);
    const h = {};
    for (const [k, rot] of Object.entries(nomes)) { const it = linha.find(i => i.s.trim() === rot); if (it) h[k] = it; }
    h._y = ref.y;
    return h;
  }
  // item cujo fim (alinhado à direita) fica mais perto do fim do título da coluna
  function naDireita(linha, hdr, tol) {
    if (!hdr) return null;
    let melhor = null, d0 = tol || 8;
    for (const i of linha) { const d = Math.abs(dir(i) - dir(hdr)); if (d <= d0 && /\d/.test(i.s)) { melhor = i; d0 = d; } }
    return melhor;
  }
  const entre = (i, x0, x1) => i.x >= x0 - 1 && i.x < x1 - 1;

  // ---------- Relatório de Ocupação da Frota ----------
  function lerOcupacao(itens) {
    const per = periodo(itens);
    const viagens = [], avisos = [];
    let totalRelatorio = null;
    const paginas = porPagina(itens);
    for (const p of Object.keys(paginas).map(Number).sort((a, b) => a - b)) {
      const pg = paginas[p];
      const tv = pg.find(i => /^Viagens:?$/.test(i.s.trim()));
      if (tv) { const n = pg.find(i => Math.abs(i.y - tv.y) <= 2 && i.x > tv.x && /^\d+$/.test(i.s.trim())); if (n) totalRelatorio = Number(n.s); }
      const h = cabecalho(pg, { emissao: 'Emissão', diario: 'Diário', veiculo: 'Veículo', motorista: 'Motorista', rota: 'Rota', km: 'KM', cap: 'Cap.', ocup: 'Ocup.', pct: '%' }, 'Diário');
      if (!h || !h.veiculo || !h.motorista || !h.rota) continue;
      const fimTabela = Math.min(...pg.filter(i => /^(Capacidade total|Total Geral|Desenvolvido por)/.test(i.s.trim()) || /^Desenvolvido por/.test(i.s)).map(i => i.y).concat([1e9]));
      const ancoras = pg.filter(i => i.y > h._y + 2 && i.y < fimTabela && i.x < h.diario.x && /^\d{2}\/\d{2}\/\d{4}$/.test(i.s.trim())).sort((a, b) => a.y - b.y);
      ancoras.forEach((a, k) => {
        const y1 = k + 1 < ancoras.length ? ancoras[k + 1].y - 1 : fimTabela - 1;
        const bloco = pg.filter(i => i.y >= a.y - 1 && i.y < y1);
        const linha = bloco.filter(i => Math.abs(i.y - a.y) <= 2);
        const col = (x0, x1) => bloco.filter(i => entre(i, x0, x1)).sort((u, v) => u.y - v.y || u.x - v.x).map(i => i.s.trim()).join(' ').replace(/\s+/g, ' ').trim();
        const diario = linha.find(i => entre(i, h.diario.x, h.veiculo.x));
        const placaTxt = col(h.veiculo.x, h.motorista.x);
        const km = naDireita(linha, h.km, 10), oc = naDireita(linha, h.ocup, 10);
        // a capacidade às vezes quebra em duas linhas no PDF ("15.00" e "0" embaixo)
        const capTxt = h.cap && h.km && h.ocup ? bloco.filter(i => entre(i, dir(h.km) + 4, h.ocup.x) && /^[\d.,]+$/.test(i.s.trim())).sort((u, v) => u.y - v.y).map(i => i.s.trim()).join('') : '';
        const v = {
          data: dataISO(a.s), diario: diario ? diario.s.trim() : '', placa: limparPlaca(placaTxt),
          motorista: col(h.motorista.x, h.rota.x), rota: col(h.rota.x, h.km ? h.km.x - 30 : h.rota.x + 70),
          km: km ? numero(km.s) : 0, ocupacao: oc ? numero(oc.s) : null, capacidade: capTxt ? numero(capTxt) : null
        };
        if (!ehPlaca(v.placa)) { avisos.push(`Diário ${v.diario || '?'} de ${a.s}: não achei a placa`); return; }
        viagens.push(v);
      });
    }
    if (totalRelatorio !== null && totalRelatorio !== viagens.length) avisos.push(`O relatório diz ${totalRelatorio} viagens e eu li ${viagens.length}: confira antes de gravar`);
    return { tipo: 'ocupacao', nome: 'Relatório de Ocupação da Frota', periodo: per, viagens, totalRelatorio, avisos };
  }

  // ---------- Gestão e consumo de veículos ----------
  function lerConsumo(itens) {
    const per = periodo(itens);
    const abastecimentos = [], ignorados = {}, avisos = [];
    let totalLitros = null;
    const paginas = porPagina(itens);
    for (const p of Object.keys(paginas).map(Number).sort((a, b) => a - b)) {
      const pg = paginas[p];
      const h = cabecalho(pg, { data: 'Data', placa: 'Placa', fornecedor: 'Fornecedor', produto: 'Produto', litros: 'Lts/Pçs', kmIni: 'KM INI', kmFim: 'KM FIM', kmTotal: 'KM Total', media: 'Média', total: 'Total' }, 'KM INI');
      if (!h || !h.placa || !h.litros) continue;
      const tg = pg.find(i => /^Total Geral/.test(i.s.trim()));
      if (tg) { const t = naDireita(pg.filter(i => Math.abs(i.y - tg.y) <= 2), h.litros, 10); if (t) totalLitros = numero(t.s); }
      const ancoras = pg.filter(i => i.y > h._y + 2 && i.x < h.placa.x && /^\d{2}\/\d{2}\/\d{2,4}$/.test(i.s.trim()));
      for (const a of ancoras) {
        const linha = pg.filter(i => Math.abs(i.y - a.y) <= 2);
        const placaIt = linha.find(i => entre(i, h.placa.x, (h.fornecedor || h.produto).x));
        const placa = limparPlaca(placaIt && placaIt.s);
        const lt = naDireita(linha, h.litros), ki = naDireita(linha, h.kmIni), kf = naDireita(linha, h.kmFim), kt = naDireita(linha, h.kmTotal);
        const prod = linha.find(i => h.produto && entre(i, h.produto.x, h.litros.x - 40));
        const litros = lt ? numero(lt.s) : NaN;
        if (!ehPlaca(placa)) { const k = (placaIt && placaIt.s.trim()) || '?'; ignorados[k] = (ignorados[k] || 0) + (litros || 0); continue; }
        const kmIni = ki ? numero(ki.s) : 0, kmFim = kf ? numero(kf.s) : 0;
        let km = kt ? numero(kt.s) : NaN;
        if (!(km >= 0)) km = kmFim > kmIni ? kmFim - kmIni : 0;
        abastecimentos.push({ data: dataISO(a.s), placa, litros: litros || 0, kmIni, kmFim, km, produto: prod ? prod.s.trim() : '' });
      }
    }
    for (const [k, l] of Object.entries(ignorados)) avisos.push(`${k}: ${String(Math.round(l * 100) / 100).replace('.', ',')} L sem placa de caminhão (fica de fora)`);
    if (totalLitros !== null) {
      const soma = abastecimentos.reduce((s, x) => s + x.litros, 0) + Object.values(ignorados).reduce((s, x) => s + x, 0);
      if (Math.abs(soma - totalLitros) > 0.5) avisos.push(`O total do relatório é ${totalLitros} L e eu li ${Math.round(soma * 100) / 100} L: confira antes de gravar`);
    }
    return { tipo: 'consumo', nome: 'Gestão e consumo de veículos', periodo: per, abastecimentos, totalLitros, avisos };
  }

  function ler(itens) {
    const todo = itens.map(i => i.s).join(' ');
    if (/Ocupa[çc][ãa]o da Frota/i.test(todo)) return lerOcupacao(itens);
    if (/consumo de ve[íi]culos/i.test(todo)) return lerConsumo(itens);
    return { tipo: 'desconhecido', nome: 'Relatório não reconhecido', periodo: periodo(itens), avisos: ['Não reconheci este PDF. O app lê o "Relatório de Ocupação da Frota" e o "Gestão e consumo de veículos" do GESCOR.'] };
  }

  // Extrai o texto do PDF com o pdf.js: um item por pedaço de texto, com página, x, y (de cima para baixo) e largura
  async function itensDoPdf(pdfjs, dados) {
    const doc = await pdfjs.getDocument({ data: dados, useSystemFonts: true, isEvalSupported: false }).promise;
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p);
      const vp = pg.getViewport({ scale: 1 });
      const tc = await pg.getTextContent();
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        out.push({ p, x: Math.round(it.transform[4]), y: Math.round(vp.height - it.transform[5]), w: Math.round(it.width), s: it.str });
      }
    }
    try { await doc.destroy(); } catch (e) { /* já fechado */ }
    return out;
  }

  // Liga um nome do relatório a um motorista do cadastro: apelido salvo, nome igual ou nomes que se contêm
  function acharMotorista(nome, motoristas, apelidos) {
    const n = normNome(nome);
    if (!n) return null;
    const ap = (apelidos || []).find(a => normNome(a.nome) === n);
    if (ap) return { id: ap.motorista_id, como: 'apelido' };
    const tok = n.split(' ').filter(t => t.length > 2);
    let melhor = null;
    for (const m of motoristas || []) {
      const mn = normNome(m.nome);
      if (mn === n) return { id: m.id, como: 'igual' };
      const mt = mn.split(' ').filter(t => t.length > 2);
      if (!tok.length || !mt.length || tok[0] !== mt[0]) continue;
      const [menor, maior] = tok.length <= mt.length ? [tok, mt] : [mt, tok];
      const comuns = menor.filter(t => maior.includes(t)).length;
      if (comuns === menor.length && menor.length >= 2) { if (!melhor || comuns > melhor.c) melhor = { id: m.id, como: 'parecido', c: comuns }; }
    }
    return melhor ? { id: melhor.id, como: melhor.como } : null;
  }

  g.LeitorGescor = { ler, lerOcupacao, lerConsumo, itensDoPdf, acharMotorista, normNome, numero, dataISO, limparPlaca, ehPlaca };
})(typeof window !== 'undefined' ? window : globalThis);
