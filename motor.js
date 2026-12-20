/* Motor de cálculo do Plano de Bonificação dos Motoristas (Petrolivi TRR).
   Usado pelo app (navegador) e pelos testes (Node). Não acessa rede nem banco:
   recebe os dados do mês e a régua, devolve a apuração. */
(function (g) {
  'use strict';

  const NIVEL_PONTOS = { P1: 5, P2: 10, P3: 30, P4: 50, P5: 100 };
  const CRITERIOS = [
    { id: 'produtividade', nome: 'Produtividade', peso: 'peso_produtividade' },
    { id: 'autonomia', nome: 'Autonomia (km/L)', peso: 'peso_autonomia' },
    { id: 'pneus', nome: 'Pneus', peso: 'peso_pneus' },
    { id: 'zelo', nome: 'Zelo (checklist)', peso: 'peso_zelo' },
    { id: 'rotas', nome: 'Rotas e horários', peso: 'peso_rotas' }
  ];

  const REGUA_PADRAO = {
    versao: 'Prática desde 07/2026',
    peso_produtividade: 20, peso_autonomia: 30, peso_pneus: 20, peso_zelo: 10, peso_rotas: 20,
    corte: 80, valor_base: 1000, fkm_divisor: 5000, fkm_teto: 2.0, deducao_teto: 0.40,
    min_calibragens: 2, min_checklists: 2,
    modo_autonomia: 'tudo_ou_nada', rotas_sem_relatorio: 'cheio',
    defeito_aberto_zera_zelo: false,
    jornada_base_horas: 44, jornada_horas: 42, ajustar_meta_jornada: false,
    alerta_kml_max_fator: 1.6, alerta_kml_min_fator: 0.5
  };

  // Régua alternativa para comparar (Plano B da análise de 17/12/2026)
  const REGUA_PLANO_B = Object.assign({}, REGUA_PADRAO, {
    versao: 'Plano B (comparação)',
    modo_autonomia: 'degraus', rotas_sem_relatorio: 'zero',
    defeito_aberto_zera_zelo: true, fkm_teto: 1.5
  });

  const num = v => (v === null || v === undefined || v === '' ? 0 : Number(v)) || 0;
  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const dentro = (d, c) => !!d && d >= c.inicio && d <= c.fim;

  function regua(r) { return Object.assign({}, REGUA_PADRAO, r || {}); }

  function metaViagens(tipo, R) {
    let m = num(tipo.meta_viagens);
    if (R.ajustar_meta_jornada && num(R.jornada_base_horas) > 0) {
      m = m * num(R.jornada_horas) / num(R.jornada_base_horas);
    }
    return m;
  }

  function pontosAutonomia(kml, meta, peso, modo) {
    if (!(kml > 0) || !(meta > 0)) return 0;
    const p = kml / meta;
    if (p >= 1) return peso;
    if (modo === 'degraus') {
      if (p >= 0.97) return r2(peso * 2 / 3);
      if (p >= 0.94) return r2(peso / 3);
    }
    return 0;
  }

  // Motorista da placa numa data, pelo cadastro placa x motorista
  function motoristaDaPlaca(vinculos, placa, data) {
    const v = vinculos
      .filter(x => x.placa === placa && x.inicio <= data && (!x.fim || x.fim >= data))
      .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
    return v ? v.motorista_id : null;
  }

  function calcular(d, reguaUsada) {
    const R = regua(reguaUsada || d.regua);
    const c = d.competencia;
    const tipos = Object.fromEntries((d.tipos || []).map(t => [t.codigo, t]));
    const veic = Object.fromEntries((d.veiculos || []).map(v => [v.placa, v]));
    const vinc = d.vinculos || [];
    const doMes = arr => (arr || []).filter(x => x.competencia === c.id);
    const viagens = doMes(d.viagens);
    const abast = doMes(d.abastecimentos);
    // Carregamentos do rodotrem lançados à mão pelo escritório (arquivo 12): cada um conta como 1 viagem
    const carreg = doMes(d.carregamentos);
    const infr = doMes(d.infracoes);
    const rotas = doMes(d.rotas);
    const calib = (d.calibragens || []).filter(x => dentro(x.data, c));
    const check = (d.checklists || []).filter(x => dentro(x.data, c));
    const defeitos = d.defeitos || [];
    // Diários de viagem lançados pelo motorista no app (arquivo 08): valem como provisórios
    const diarios = (d.diarios || []).filter(x => x.competencia === c.id && ['concluida', 'conferida'].includes(x.status));
    const temViagens = viagens.length > 0;
    const temCarreg = carreg.length > 0;
    const temAbast = abast.length > 0;
    const alertasGerais = [];

    // Lançamentos sem motorista: placa sem vínculo no cadastro
    const semMot = new Set();
    for (const x of viagens.concat(abast, carreg)) {
      if (!x.motorista_id) {
        const m = motoristaDaPlaca(vinc, x.placa, x.data || c.fim);
        if (m) x.motorista_id = m; else semMot.add(x.placa || '(sem placa)');
      }
    }
    for (const p of semMot) alertasGerais.push({ tipo: 'cadastro', texto: `Placa ${p} tem lançamento no mês e nenhum motorista vinculado` });
    for (const x of calib) if (!x.motorista_id) x.motorista_id = motoristaDaPlaca(vinc, x.placa, x.data);

    // Cadastro placa x motorista no fim do período
    const ativos = (d.motoristas || []).filter(m => m.ativo !== false);
    for (const m of ativos) {
      if (!vinc.some(v => v.motorista_id === m.id && v.inicio <= c.fim && (!v.fim || v.fim >= c.inicio))) {
        alertasGerais.push({ tipo: 'cadastro', texto: `${m.nome} não tem placa vinculada no período` });
      }
    }
    for (const v of (d.veiculos || []).filter(v => v.ativo !== false)) {
      if (!vinc.some(x => x.placa === v.placa && x.inicio <= c.fim && (!x.fim || x.fim >= c.inicio))) {
        alertasGerais.push({ tipo: 'cadastro', texto: `Placa ${v.placa} não tem motorista vinculado no período` });
      }
    }
    for (let i = 0; i < vinc.length; i++) for (let j = i + 1; j < vinc.length; j++) {
      const a = vinc[i], b = vinc[j];
      if (a.placa === b.placa && a.motorista_id !== b.motorista_id &&
          a.inicio <= (b.fim || '9999-12-31') && b.inicio <= (a.fim || '9999-12-31')) {
        alertasGerais.push({ tipo: 'cadastro', texto: `Placa ${a.placa} está com dois motoristas no mesmo período` });
      }
    }

    const linhas = ativos.map(m => {
      const alertas = [];
      const minhas = arr => arr.filter(x => x.motorista_id === m.id);
      const mv = minhas(viagens), ma = minhas(abast), mc = minhas(calib), mk = minhas(check), mi = minhas(infr), mcar = minhas(carreg);
      const mr = rotas.find(x => x.motorista_id === m.id);

      // Tipo do caminhão: placa com mais km no mês; senão a placa vinculada
      const kmPorPlaca = {};
      for (const a of ma) kmPorPlaca[a.placa] = (kmPorPlaca[a.placa] || 0) + num(a.km);
      for (const v of mv.concat(mcar)) if (!(v.placa in kmPorPlaca)) kmPorPlaca[v.placa] = 0;
      let placa = Object.keys(kmPorPlaca).sort((a, b) => kmPorPlaca[b] - kmPorPlaca[a])[0];
      if (!placa) {
        const v = vinc.filter(x => x.motorista_id === m.id && x.inicio <= c.fim && (!x.fim || x.fim >= c.inicio))
          .sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
        placa = v ? v.placa : null;
      }
      const tipo = placa && veic[placa] ? tipos[veic[placa].tipo] : null;
      const tiposUsados = new Set(Object.keys(kmPorPlaca).map(p => veic[p] && veic[p].tipo).filter(Boolean));
      if (tiposUsados.size > 1) alertas.push('Rodou em mais de um tipo de caminhão no mês: meta pelo de mais km');
      if (!tipo) alertas.push('Sem placa ou tipo de caminhão: produtividade e autonomia ficam zeradas');

      const crit = {};
      // Produtividade
      const nRel = mv.reduce((s, x) => s + num(x.viagens), 0);
      const nViagens = nRel + mcar.length;
      const ehRodo = mcar.length > 0 || !!(tipo && tipo.codigo === 'rodotrem');
      const txtViagens = nRel ? `${nRel} viagens + ${mcar.length} carregamento(s) de rodotrem` : `${mcar.length} carregamento(s) de rodotrem`;
      const meta = tipo ? metaViagens(tipo, R) : 0;
      const pProd = meta > 0 ? r2(Math.min(nViagens / meta, 1) * R.peso_produtividade) : 0;
      const md = diarios.filter(x => x.motorista_id === m.id);
      const nConf = md.filter(x => x.status === 'conferida').length;
      if (mv.length || mcar.length || (temViagens && !ehRodo)) {
        crit.produtividade = {
          pontos: pProd, peso: R.peso_produtividade, status: (mv.length || mcar.length) ? 'ok' : 'sem_dado',
          detalhe: mcar.length ? `${txtViagens} (meta ${r2(meta)})` : `${nViagens} de ${r2(meta)} viagens`, no_app: md.length, carregamentos: mcar.length, feitas: nViagens, meta: r2(meta)
        };
        if (md.length && md.length !== nViagens) alertas.push(`App tem ${md.length} viagem(ns) lançada(s) e o relatório tem ${nViagens}: conferir os diários`);
      } else if (md.length) {
        const pApp = meta > 0 ? r2(Math.min(md.length / meta, 1) * R.peso_produtividade) : 0;
        crit.produtividade = {
          pontos: pApp, peso: R.peso_produtividade, status: 'provisorio', no_app: md.length,
          detalhe: `${md.length} de ${r2(meta)} viagens lançadas no app (${nConf} conferida(s)): provisório até importar o relatório`
        };
      } else {
        crit.produtividade = {
          pontos: 0, peso: R.peso_produtividade, status: 'pendente', no_app: 0,
          detalhe: ehRodo ? 'Aguardando o lançamento dos carregamentos do rodotrem' : 'Aguardando a importação do relatório de viagens'
        };
      }
      // Autonomia
      const km = ma.reduce((s, x) => s + num(x.km), 0);
      const litros = ma.reduce((s, x) => s + num(x.litros), 0);
      const kml = litros > 0 ? km / litros : 0;
      let stAut = !temAbast ? 'pendente' : (ma.length ? 'ok' : 'sem_dado');
      if (tipo && kml > 0) {
        if (kml > num(tipo.meta_kml) * R.alerta_kml_max_fator || kml < num(tipo.meta_kml) * R.alerta_kml_min_fator) {
          stAut = 'conferir';
          alertas.push(`Média de ${r2(kml).toFixed(2)} km/L fora do normal para ${tipo.nome}: conferir o km lançado no abastecimento`);
        }
      }
      if (temAbast && ma.some(x => num(x.km) === 0 && num(x.litros) > 0)) {
        stAut = 'conferir';
        alertas.push('Abastecimento com km zerado');
      }
      crit.autonomia = {
        pontos: temAbast && tipo ? pontosAutonomia(kml, num(tipo.meta_kml), R.peso_autonomia, R.modo_autonomia) : 0,
        peso: R.peso_autonomia, status: stAut,
        detalhe: temAbast ? (kml > 0 ? `${kml.toFixed(2)} km/L (meta ${tipo ? num(tipo.meta_kml).toFixed(2) : '?'})` : 'Sem abastecimento no mês')
                          : 'Aguardando a importação do relatório de abastecimento',
        kml: r2(kml), km, litros: r2(litros)
      };
      // Pneus
      const nCal = mc.length;
      crit.pneus = {
        pontos: nCal >= R.min_calibragens ? R.peso_pneus : 0, peso: R.peso_pneus,
        status: 'ok', detalhe: `${nCal} de ${R.min_calibragens} calibragens`
      };
      // Zelo
      const dias = new Set(mk.map(x => x.data)).size;
      // só defeitos vindos do checklist de zelo; os outros checklists são só registro
      const abertos = defeitos.filter(x => x.checklist_id && x.motorista_id === m.id && !x.corrigido_em && x.seguranca !== false);
      let pZelo = dias >= R.min_checklists ? R.peso_zelo : 0;
      let detZelo = `${dias} de ${R.min_checklists} checklists`;
      if (abertos.length) {
        alertas.push(`${abertos.length} defeito(s) de segurança em aberto: ${abertos.map(x => x.item).join(', ')}`);
        if (R.defeito_aberto_zera_zelo) { pZelo = 0; detZelo += ' · defeito aberto zera o zelo'; }
      }
      // Avaliação das viagens (arquivo 09): escritório/Diretoria descontam pontos pela informação não enviada
      const descZelo = (d.diarios || []).filter(x => x.competencia === c.id && x.motorista_id === m.id && x.status !== 'cancelada')
        .reduce((a, x) => a + Math.max(0, num(x.zelo_desconto)), 0);
      if (descZelo > 0) {
        pZelo = Math.max(0, pZelo - descZelo);
        detZelo += ` · −${String(Math.round(descZelo * 10) / 10).replace('.', ',')} pela avaliação das viagens`;
      }
      crit.zelo = { pontos: pZelo, peso: R.peso_zelo, status: 'ok', detalhe: detZelo, defeitos_abertos: abertos.length, desconto_viagens: descZelo };
      // Rotas
      let pRot, detRot, stRot = 'ok';
      if (mr) {
        pRot = mr.pontos !== null && mr.pontos !== undefined ? Math.min(num(mr.pontos), R.peso_rotas) : (mr.cumprido ? R.peso_rotas : 0);
        detRot = mr.cumprido ? 'Cumprido' : 'Não cumprido';
        if (mr.fonte) detRot += ` (${mr.fonte})`;
      } else if (R.rotas_sem_relatorio === 'cheio') {
        pRot = R.peso_rotas; detRot = 'Sem relatório do rastreador: lançado como cumprido'; stRot = 'premissa';
      } else {
        pRot = 0; detRot = 'Sem relatório do rastreador: vale zero'; stRot = 'premissa';
      }
      crit.rotas = { pontos: pRot, peso: R.peso_rotas, status: stRot, detalhe: detRot };

      const bruto = r2(CRITERIOS.reduce((s, k) => s + crit[k.id].pontos, 0));
      const validas = mi.filter(x => x.status !== 'improcedente');
      const deducoes = validas.reduce((s, x) => s + (NIVEL_PONTOS[x.nivel] || 0), 0);
      const aplicada = r2(Math.min(deducoes, bruto * R.deducao_teto));
      const total = r2(Math.max(0, bruto - aplicada));
      const zera = validas.some(x => x.zera_premio);
      if (zera) alertas.push('Infração que tira o prêmio do mês');
      const fkm = r2(Math.min(km / R.fkm_divisor, R.fkm_teto));
      const preliminar = r2(R.valor_base * (total / 100) * fkm);
      const apto = total >= R.corte && !zera;
      // Quanto ainda dá para ganhar com os critérios que esperam relatório
      const pendente = CRITERIOS.filter(k => crit[k.id].status === 'pendente').reduce((s, k) => s + crit[k.id].peso, 0);

      return {
        motorista_id: m.id, nome: m.nome, placa, tipo: tipo ? tipo.codigo : null,
        tipo_nome: tipo ? tipo.nome : '—', criterios: crit, bruto, deducoes, deducao_aplicada: aplicada,
        infracoes: validas.length, total, km, fkm, preliminar, valor: apto ? preliminar : 0, apto, zera,
        faltam: r2(Math.max(0, R.corte - total)), pendente, alertas
      };
    });

    linhas.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
    const aptos = linhas.filter(l => l.apto);
    return {
      competencia: c, regua: R, linhas, alertas: alertasGerais,
      totais: {
        motoristas: linhas.length, aptos: aptos.length,
        valor: r2(aptos.reduce((s, l) => s + l.valor, 0)),
        preliminar: r2(linhas.reduce((s, l) => s + l.preliminar, 0)),
        pendente: !temViagens || !temAbast
      }
    };
  }

  // Competência a partir de uma data: período do dia 26 ao dia 25
  function competenciaDaData(iso) {
    const [y, m, dd] = iso.split('-').map(Number);
    let ano = y, mes = m;
    if (dd >= 26) { mes += 1; if (mes === 13) { mes = 1; ano += 1; } }
    const pm = mes === 1 ? 12 : mes - 1, pa = mes === 1 ? ano - 1 : ano;
    const p2 = n => String(n).padStart(2, '0');
    return { id: `${ano}-${p2(mes)}`, inicio: `${pa}-${p2(pm)}-26`, fim: `${ano}-${p2(mes)}-25` };
  }

  const api = { calcular, competenciaDaData, motoristaDaPlaca, pontosAutonomia, metaViagens,
    NIVEL_PONTOS, CRITERIOS, REGUA_PADRAO, REGUA_PLANO_B };
  g.Motor = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
