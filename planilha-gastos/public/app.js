/* Meus Gastos — planilha de gastos mensal (dados salvos no navegador) */
(() => {
  'use strict';

  const CHAVE = 'meus-gastos-v1';
  const CHAVE_TEMA = 'meus-gastos-tema';
  const CATEGORIAS_PADRAO = [
    { nome: 'Salário', cor: '#16a34a', icone: 'briefcase' },
    { nome: 'Casa', cor: '#0ea5e9', icone: 'home' },
    { nome: 'Mercado', cor: '#f59e0b', icone: 'cart' },
    { nome: 'Escola', cor: '#8b5cf6', icone: 'graduation' },
    { nome: 'Van', cor: '#eab308', icone: 'bus' },
    { nome: 'Lazer', cor: '#ec4899', icone: 'ticket' },
    { nome: 'Roupa', cor: '#14b8a6', icone: 'shirt' },
    { nome: 'Saúde', cor: '#ef4444', icone: 'heart' },
    { nome: 'Transporte', cor: '#6366f1', icone: 'car' },
    { nome: 'Contas', cor: '#64748b', icone: 'receipt' },
    { nome: 'Outros', cor: '#a3a3a3', icone: 'package' },
  ];
  const ICONE_PADRAO = Object.fromEntries(CATEGORIAS_PADRAO.map((c) => [c.nome, c.icone]));
  const ic = (n, c) => Icones.ic(n, c);
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const MESES_LONGO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  // ---------- Utilidades ----------
  const $ = (id) => document.getElementById(id);
  function pad(n) { return String(n).padStart(2, '0'); }
  function mesDe(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
  const fmt = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  function agoraLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function paraNumero(txt) {
    let s = String(txt).trim().replace(/[R$\s]/g, '');
    if (!s) return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return isNaN(n) ? NaN : Math.round(n * 100) / 100;
  }
  const paraTexto = (n) => (n ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function rotuloMes(m) {
    const [a, mm] = m.split('-').map(Number);
    return capitalizar(new Date(a, mm - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
  }
  function rotuloDia(dataIso) {
    const [a, m, d] = dataIso.split('-').map(Number);
    const dt = new Date(a, m - 1, d);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const dif = Math.round((hoje - dt) / 86400000);
    if (dif === 0) return 'Hoje';
    if (dif === 1) return 'Ontem';
    return capitalizar(dt.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''));
  }
  function mesmoMesDelta(m, delta) {
    const [a, mm] = m.split('-').map(Number);
    return mesDe(new Date(a, mm - 1 + delta, 1));
  }
  function tingir(hex, alfa) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
  }

  // ---------- Estado ----------
  function carregar() {
    try {
      const d = JSON.parse(localStorage.getItem(CHAVE));
      if (d && Array.isArray(d.lancamentos)) {
        d.categorias = d.categorias?.length ? d.categorias : [...CATEGORIAS_PADRAO];
        d.categorias.forEach((c) => { if (!c.icone || !Icones.existe(c.icone)) c.icone = ICONE_PADRAO[c.nome] || 'tag'; delete c.emoji; });
        d.saldosIniciais = d.saldosIniciais || {};
        return d;
      }
    } catch (e) { /* ignora */ }
    return { categorias: CATEGORIAS_PADRAO.map((c) => ({ ...c })), saldosIniciais: {}, lancamentos: [] };
  }
  function salvar(sincronizar = true) {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
    catch (e) { toast('Não foi possível salvar neste navegador.'); }
    if (sincronizar) marcarAlterado();
  }

  let dados = carregar();
  let mes = mesDe(new Date());
  let editandoId = null;
  let tipoForm = 'out';
  let catForm = null;
  let filtroTipo = '';
  let filtroCat = '';
  let aba = 'cat';

  const cat = (nome) => dados.categorias.find((c) => c.nome === nome) || { nome, cor: '#a3a3a3', icone: 'tag' };
  const doMes = (m = mes) =>
    dados.lancamentos.filter((l) => l.dataHora.startsWith(m)).sort((a, b) => a.dataHora.localeCompare(b.dataHora));

  function totais(m = mes) {
    const lista = doMes(m);
    const entradas = lista.filter((l) => l.tipo === 'in').reduce((s, l) => s + l.valor, 0);
    const saidas = lista.filter((l) => l.tipo === 'out').reduce((s, l) => s + l.valor, 0);
    const inicial = dados.saldosIniciais[m] || 0;
    return { inicial, entradas, saidas, saldo: inicial + entradas - saidas };
  }

  // ---------- Toast ----------
  let tempoToast;
  function toast(msg, acao) {
    const t = $('toast');
    t.innerHTML = `<span>${escapar(msg)}</span>`;
    if (acao) {
      const b = document.createElement('button');
      b.textContent = acao.texto;
      b.onclick = () => { acao.fn(); t.classList.remove('visivel'); };
      t.appendChild(b);
    }
    t.classList.add('visivel');
    clearTimeout(tempoToast);
    tempoToast = setTimeout(() => t.classList.remove('visivel'), acao ? 5000 : 2500);
  }

  // ---------- Render ----------
  // ---------- Avisos inteligentes ----------
  // Critérios: saldo negativo, saldo abaixo de 15%, projeção pelo ritmo diário, limite por categoria (80% e 100%),
  // categoria acima da média dos 3 meses anteriores, concentração em uma categoria e avisos positivos.
  const ORDEM_NIVEL = { perigo: 0, atencao: 1, info: 2, bom: 3 };
  function gastoPorCategoria(m) {
    const r = {};
    doMes(m).filter((l) => l.tipo === 'out').forEach((l) => { r[l.categoria] = (r[l.categoria] || 0) + l.valor; });
    return r;
  }
  function gerarAlertas(m = mes) {
    const avisos = [];
    const t = totais(m);
    const disponivel = t.inicial + t.entradas;
    const hoje = new Date();
    const mesHoje = mesDe(hoje);
    const [a, mm] = m.split('-').map(Number);
    const diasMes = new Date(a, mm, 0).getDate();
    const ehAtual = m === mesHoje;
    const passado = m < mesHoje;
    const diaHoje = hoje.getDate();
    const faltam = diasMes - diaHoje;
    const porCat = gastoPorCategoria(m);
    const jaAvisadas = new Set();

    if (!t.saidas && !t.entradas) return avisos;

    // 1. saldo negativo / dinheiro acabando
    let alertaSaldo = false;
    if (t.saldo < 0 && t.saidas > 0) {
      alertaSaldo = true;
      avisos.push({ nivel: 'perigo', icone: 'alert-circle', titulo: 'Saldo negativo',
        texto: `Você gastou ${fmt(-t.saldo)} a mais do que tinha neste mês.` });
    } else if (disponivel > 0 && t.saidas > 0 && t.saldo / disponivel < 0.15) {
      alertaSaldo = true;
      avisos.push({ nivel: 'perigo', icone: 'alert-triangle', titulo: 'Dinheiro acabando',
        texto: `Restam ${fmt(t.saldo)}, só ${Math.round((t.saldo / disponivel) * 100)}% do que você tinha` +
          (ehAtual && faltam > 0 ? `, e ainda faltam ${faltam} dia${faltam > 1 ? 's' : ''} para o mês acabar.` : '.') });
    }

    // 2. projeção pelo ritmo de gastos (só no mês atual, a partir do 5º dia)
    if (ehAtual && !alertaSaldo && diaHoje >= 5 && t.saidas > 0 && t.saldo > 0 && faltam > 0) {
      const gastoAteHoje = doMes(m).filter((l) => l.tipo === 'out' && +l.dataHora.slice(8, 10) <= diaHoje).reduce((s, l) => s + l.valor, 0);
      const mediaDia = gastoAteHoje / diaHoje;
      if (mediaDia > 0) {
        const diaFim = diaHoje + Math.floor(t.saldo / mediaDia);
        if (diaFim < diasMes) {
          avisos.push({ nivel: 'atencao', icone: 'hourglass', titulo: `No ritmo atual, o dinheiro acaba por volta do dia ${diaFim}`,
            texto: `Você está gastando em média ${fmt(mediaDia)} por dia. Para chegar ao fim do mês, o ideal é gastar até ${fmt(t.saldo / faltam)} por dia.` });
        }
      }
    }

    // 3. limites por categoria
    dados.categorias.filter((c) => c.limite > 0).forEach((c) => {
      const g = porCat[c.nome] || 0;
      if (g >= c.limite) {
        jaAvisadas.add(c.nome);
        avisos.push({ nivel: 'perigo', icone: 'target', cat: c.nome, titulo: `Limite de ${c.nome} estourado`,
          texto: `Gastou ${fmt(g)} de um limite de ${fmt(c.limite)}, ou seja, ${fmt(g - c.limite)} acima.` });
      } else if (g >= c.limite * 0.8) {
        jaAvisadas.add(c.nome);
        avisos.push({ nivel: 'atencao', icone: 'target', cat: c.nome, titulo: `${c.nome} perto do limite`,
          texto: `Já usou ${Math.round((g / c.limite) * 100)}% do limite (${fmt(g)} de ${fmt(c.limite)}). Restam ${fmt(c.limite - g)}.` });
      }
    });

    // 4. categoria acima da média dos 3 meses anteriores (precisa de pelo menos 2 meses de histórico)
    const anteriores = [1, 2, 3].map((k) => mesmoMesDelta(m, -k)).filter((x) => doMes(x).some((l) => l.tipo === 'out'));
    let mediaTotalAnt = 0;
    if (anteriores.length >= 2) {
      const hist = anteriores.map(gastoPorCategoria);
      mediaTotalAnt = anteriores.reduce((s, x) => s + totais(x).saidas, 0) / anteriores.length;
      Object.entries(porCat).sort((x, y) => y[1] - x[1]).forEach(([nome, g]) => {
        if (jaAvisadas.has(nome)) return;
        const media = hist.reduce((s, h) => s + (h[nome] || 0), 0) / anteriores.length;
        if (media > 0 && g > media * 1.3 && g - media >= 50) {
          jaAvisadas.add(nome);
          avisos.push({ nivel: 'atencao', icone: 'trending-up', cat: nome, titulo: `Gasto alto com ${nome}`,
            texto: `${fmt(g)} neste mês, ${Math.round((g / media - 1) * 100)}% acima da sua média de ${fmt(media)} nos últimos meses.` });
        } else if (media === 0 && g >= 200) {
          jaAvisadas.add(nome);
          avisos.push({ nivel: 'info', icone: 'alert-circle', cat: nome, titulo: `Gasto novo com ${nome}`,
            texto: `Você não costumava gastar com ${nome}, e neste mês já foram ${fmt(g)}.` });
        }
      });
    }

    // 5. concentração em uma categoria
    const ranking = Object.entries(porCat).sort((x, y) => y[1] - x[1]);
    if (t.saidas >= 300 && ranking.length > 1) {
      const [nome, g] = ranking[0];
      const parte = g / t.saidas;
      if (parte >= 0.45 && !jaAvisadas.has(nome)) {
        avisos.push({ nivel: 'info', icone: 'pie', cat: nome, titulo: `${nome} concentra ${Math.round(parte * 100)}% dos gastos`,
          texto: `De cada R$ 10 que você gastou neste mês, cerca de R$ ${Math.round(parte * 10)} foram com ${nome}.` });
      }
    }

    // 6. avisos positivos
    const temProblema = avisos.some((x) => x.nivel === 'perigo' || x.nivel === 'atencao');
    if (passado && mediaTotalAnt > 0 && t.saidas < mediaTotalAnt * 0.9) {
      avisos.push({ nivel: 'bom', icone: 'check-circle', titulo: 'Mês econômico',
        texto: `Você gastou ${Math.round((1 - t.saidas / mediaTotalAnt) * 100)}% menos que a média dos meses anteriores.` });
    } else if (!temProblema && t.saidas > 0 && (ehAtual || passado)) {
      avisos.push({ nivel: 'bom', icone: 'check-circle', titulo: 'Tudo sob controle',
        texto: passado ? 'Este mês fechou sem nenhum alerta.' : 'Seus gastos estão dentro do esperado para este mês.' });
    }
    return avisos.sort((x, y) => ORDEM_NIVEL[x.nivel] - ORDEM_NIVEL[y.nivel]);
  }

  let verTodosAvisos = false;
  function renderAlertas() {
    const avisos = gerarAlertas();
    const box = $('alertas');
    box.classList.toggle('oculto', !avisos.length);
    if (!avisos.length) return;
    const qtdProblemas = avisos.filter((x) => x.nivel === 'perigo' || x.nivel === 'atencao').length;
    const visiveis = verTodosAvisos ? avisos : avisos.slice(0, 3);
    $('alertasTitulo').textContent = qtdProblemas ? `Avisos (${qtdProblemas})` : 'Avisos';
    $('listaAlertas').innerHTML = visiveis.map((x) => `
      <li class="aviso ${x.nivel}">
        <span class="aviso-ic">${ic(x.icone)}</span>
        <div><b>${escapar(x.titulo)}</b><span>${escapar(x.texto)}</span></div>
      </li>`).join('');
    const extra = avisos.length - 3;
    $('btnMaisAvisos').classList.toggle('oculto', extra <= 0);
    $('btnMaisAvisos').textContent = verTodosAvisos ? 'Mostrar menos' : `Ver mais ${extra} aviso${extra > 1 ? 's' : ''}`;
  }

  function renderTudo() {
    $('mesTexto').textContent = rotuloMes(mes);
    renderResumo();
    renderFiltroCats();
    renderLista();
    renderGraficos();
    renderAlertas();
  }

  function renderResumo() {
    const t = totais();
    $('saldoAtual').textContent = fmt(t.saldo);
    $('saldoAtual').classList.toggle('negativo', t.saldo < 0);
    $('saldoInicial').textContent = fmt(t.inicial);
    $('totalEntradas').textContent = fmt(t.entradas);
    $('totalSaidas').textContent = fmt(t.saidas);

    const disponivel = t.inicial + t.entradas;
    const barra = $('barraGasto');
    let pct = 0, texto;
    if (!t.saidas) texto = disponivel ? 'Nenhum gasto ainda neste mês' : 'Toque em "Início do mês" para informar seu saldo';
    else if (disponivel <= 0) { pct = 100; texto = `Gastos de ${fmt(t.saidas)} sem entradas registradas`; }
    else {
      pct = (t.saidas / disponivel) * 100;
      texto = pct > 100
        ? `Gastou ${fmt(t.saidas - disponivel)} a mais do que tinha`
        : `Você já gastou ${pct.toFixed(0)}% do que tinha disponível`;
    }
    barra.style.width = Math.min(pct, 100) + '%';
    barra.className = pct > 100 ? 'estourou' : pct > 80 ? 'alerta' : '';
    $('textoGasto').textContent = texto;
  }

  function renderFiltroCats() {
    const usadas = [...new Set(doMes().map((l) => l.categoria))];
    if (filtroCat && !usadas.includes(filtroCat)) filtroCat = '';
    const el = $('filtroCategoria');
    el.innerHTML = usadas.length < 2 ? '' :
      `<button class="chip ${!filtroCat ? 'ativo' : ''}" data-cat="">Todas</button>` +
      usadas.map((n) => `<button class="chip ${filtroCat === n ? 'ativo' : ''}" data-cat="${escapar(n)}"><span class="chip-ic" style="color:${cat(n).cor}">${ic(cat(n).icone)}</span>${escapar(n)}</button>`).join('');
    el.classList.toggle('oculto', usadas.length < 2);
  }

  function renderLista() {
    document.querySelectorAll('#filtroTipo .chip').forEach((c) => c.classList.toggle('ativo', c.dataset.tipo === filtroTipo));
    const busca = $('busca').value.trim().toLowerCase();
    const todos = doMes();
    const lista = todos
      .filter((l) => (!filtroTipo || l.tipo === filtroTipo) && (!filtroCat || l.categoria === filtroCat))
      .filter((l) => !busca || (l.descricao || '').toLowerCase().includes(busca) || l.categoria.toLowerCase().includes(busca))
      .reverse();

    // agrupa por dia
    const grupos = new Map();
    lista.forEach((l) => {
      const d = l.dataHora.slice(0, 10);
      if (!grupos.has(d)) grupos.set(d, []);
      grupos.get(d).push(l);
    });

    let html = '';
    grupos.forEach((itens, dia) => {
      const saldoDia = itens.reduce((s, l) => s + (l.tipo === 'in' ? l.valor : -l.valor), 0);
      html += `<div class="dia-topo"><span>${rotuloDia(dia)}</span><span class="${saldoDia >= 0 ? 'c-in' : 'c-out'}">${saldoDia >= 0 ? '+' : '−'} ${fmt(Math.abs(saldoDia))}</span></div>`;
      itens.forEach((l) => {
        const c = cat(l.categoria);
        html += `
          <button class="item" data-id="${l.id}">
            <span class="ico" style="background:${tingir(c.cor, .14)};color:${c.cor}">${ic(c.icone)}</span>
            <span class="info">
              <div class="titulo">${escapar(l.descricao || l.categoria)}</div>
              <div class="sub">${escapar(l.categoria)} · ${l.dataHora.slice(11, 16)}</div>
            </span>
            <span class="valor ${l.tipo === 'in' ? 'c-in' : 'c-out'}">${l.tipo === 'in' ? '+' : '−'} ${fmt(l.valor)}</span>
          </button>`;
      });
    });
    $('lista').innerHTML = html;
    $('vazio').classList.toggle('oculto', lista.length > 0);
    $('vazio').querySelector('p').textContent = todos.length ? 'Nada encontrado com esses filtros.' : 'Nenhum lançamento neste mês.';
    $('vazio').querySelector('button').classList.toggle('oculto', todos.length > 0);
    $('contagem').textContent = todos.length ? `${lista.length} de ${todos.length}` : '';

    const filtrando = filtroTipo || filtroCat || busca;
    if (filtrando && lista.length) {
      const total = lista.reduce((s, l) => s + (l.tipo === 'in' ? l.valor : -l.valor), 0);
      $('rodapeFiltro').innerHTML = `<span>Total filtrado</span><span class="${total >= 0 ? 'c-in' : 'c-out'}">${total >= 0 ? '+' : '−'} ${fmt(Math.abs(total))}</span>`;
    } else $('rodapeFiltro').innerHTML = '';
  }

  // ---------- Gráficos (canvas puro, funciona offline) ----------
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function prepararCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    if (!canvas.dataset.alt) canvas.dataset.alt = canvas.getAttribute('height');
    const alt = parseInt(canvas.dataset.alt, 10);
    const larg = canvas.clientWidth || 300;
    canvas.width = larg * dpr;
    canvas.height = alt * dpr;
    canvas.style.height = alt + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, larg, alt);
    return { ctx, larg, alt };
  }

  function renderGraficos() {
    $('abaCat').classList.toggle('oculto', aba !== 'cat');
    $('abaDia').classList.toggle('oculto', aba !== 'dia');
    document.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === aba));
    if (aba === 'cat') desenharPizza(); else desenharBarras();
    renderInsights();
  }

  function gastosPorCategoria() {
    const porCat = {};
    doMes().filter((l) => l.tipo === 'out').forEach((l) => { porCat[l.categoria] = (porCat[l.categoria] || 0) + l.valor; });
    return Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  }

  function desenharPizza() {
    const canvas = $('graficoPizza');
    const itens = gastosPorCategoria();
    const total = itens.reduce((s, [, v]) => s + v, 0);
    canvas.classList.toggle('oculto', !total);
    if (!total) {
      $('legendaPizza').innerHTML = '<li class="sem-dados" style="display:block">Nenhum gasto registrado neste mês</li>';
      return;
    }
    const { ctx, larg, alt } = prepararCanvas(canvas);
    const cx = larg / 2, cy = alt / 2, r = Math.min(larg, alt) / 2 - 4, ri = r * 0.66;
    let ang = -Math.PI / 2;
    const folga = itens.length > 1 ? 0.025 : 0;
    itens.forEach(([nome, v]) => {
      const fatia = (v / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, ang + folga / 2, ang + fatia - folga / 2);
      ctx.arc(cx, cy, ri, ang + fatia - folga / 2, ang + folga / 2, true);
      ctx.closePath();
      ctx.fillStyle = cat(nome).cor;
      ctx.fill();
      ang += fatia;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = css('--suave');
    ctx.font = '500 12px system-ui';
    ctx.fillText('Gastos', cx, cy - 10);
    ctx.fillStyle = css('--texto');
    ctx.font = '800 17px system-ui';
    ctx.fillText(fmt(total), cx, cy + 12);

    const max = itens[0][1];
    $('legendaPizza').innerHTML = itens.map(([nome, v]) => {
      const c = cat(nome);
      return `<li>
        <span class="ico" style="background:${tingir(c.cor, .14)};color:${c.cor}">${ic(c.icone)}</span>
        <span class="nome">${escapar(nome)}</span>
        <span class="val">${fmt(v)}<small>${c.limite > 0 ? 'de ' + fmt(c.limite) : ((v / total) * 100).toFixed(0) + '%'}</small></span>
        <span class="barra ${c.limite > 0 && v >= c.limite ? 'estourada' : ''}"><div style="width:${Math.min(100, c.limite > 0 ? (v / c.limite) * 100 : (v / max) * 100)}%;background:${c.limite > 0 && v >= c.limite ? 'var(--saida)' : c.cor}"></div></span>
      </li>`;
    }).join('');
  }

  function desenharBarras() {
    const { ctx, larg, alt } = prepararCanvas($('graficoBarras'));
    const [a, m] = mes.split('-').map(Number);
    const dias = new Date(a, m, 0).getDate();
    const ent = Array(dias).fill(0), sai = Array(dias).fill(0);
    doMes().forEach((l) => {
      const d = parseInt(l.dataHora.slice(8, 10), 10) - 1;
      (l.tipo === 'in' ? ent : sai)[d] += l.valor;
    });
    // linha de saldo só até hoje (se for o mês atual)
    const hoje = new Date();
    const ultimoDia = mes === mesDe(hoje) ? hoje.getDate() : mes < mesDe(hoje) ? dias : 0;
    const saldo = [];
    let acum = dados.saldosIniciais[mes] || 0;
    for (let i = 0; i < dias; i++) { acum += ent[i] - sai[i]; saldo.push(acum); }
    const saldoVisivel = saldo.slice(0, Math.max(ultimoDia, ...ent.map((v, i) => (v || sai[i] ? i + 1 : 0))));

    const mE = 44, mD = 6, mT = 10, mB = 22;
    const w = larg - mE - mD, h = alt - mT - mB;
    let maxV = Math.max(100, ...ent, ...sai, ...saldoVisivel); // mínimo de R$ 100 para a escala não repetir números
    let minV = Math.min(0, ...saldoVisivel);
    const passoGrade = Math.max(1, escalaBonita((maxV - minV) / 4));
    maxV = Math.ceil(maxV / passoGrade) * passoGrade;
    minV = Math.floor(minV / passoGrade) * passoGrade;
    const y = (v) => mT + h - ((v - minV) / (maxV - minV)) * h;

    ctx.font = '11px system-ui';
    ctx.textAlign = 'right';
    for (let v = minV; v <= maxV + 1e-9; v += passoGrade) {
      const yy = Math.round(y(v)) + 0.5;
      ctx.strokeStyle = v === 0 ? css('--suave') : css('--borda');
      ctx.setLineDash(v === 0 ? [] : [3, 4]);
      ctx.beginPath(); ctx.moveTo(mE, yy); ctx.lineTo(larg - mD, yy); ctx.stroke();
      ctx.fillStyle = css('--suave');
      ctx.fillText(abreviar(v), mE - 6, yy + 4);
    }
    ctx.setLineDash([]);

    const passo = w / dias;
    const bw = Math.max(1.5, Math.min(10, passo * 0.36));
    const barra = (x, v, cor) => {
      if (!v) return;
      const topo = y(v), base = y(0), rr = Math.min(3, bw / 2, base - topo);
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.moveTo(x, base); ctx.lineTo(x, topo + rr);
      ctx.quadraticCurveTo(x, topo, x + rr, topo);
      ctx.lineTo(x + bw - rr, topo);
      ctx.quadraticCurveTo(x + bw, topo, x + bw, topo + rr);
      ctx.lineTo(x + bw, base); ctx.closePath(); ctx.fill();
    };
    for (let i = 0; i < dias; i++) {
      const cxDia = mE + i * passo + passo / 2;
      barra(cxDia - bw - 0.5, ent[i], css('--entrada'));
      barra(cxDia + 0.5, sai[i], css('--saida'));
    }
    if (saldoVisivel.length) {
      ctx.strokeStyle = css('--saldo');
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      saldoVisivel.forEach((v, i) => {
        const x = mE + i * passo + passo / 2;
        i ? ctx.lineTo(x, y(v)) : ctx.moveTo(x, y(v));
      });
      ctx.stroke();
      const ult = saldoVisivel.length - 1;
      ctx.fillStyle = css('--saldo');
      ctx.beginPath(); ctx.arc(mE + ult * passo + passo / 2, y(saldoVisivel[ult]), 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1;
    }
    ctx.fillStyle = css('--suave');
    ctx.textAlign = 'center';
    const salto = larg < 420 ? 5 : larg < 700 ? 3 : 2;
    for (let i = 0; i < dias; i++) {
      if (i === 0 || (i + 1) % salto === 0) ctx.fillText(String(i + 1), mE + i * passo + passo / 2, alt - 5);
    }
  }
  function escalaBonita(bruto) {
    const p = Math.pow(10, Math.floor(Math.log10(bruto || 1)));
    const f = bruto / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  function abreviar(v) {
    const abs = Math.abs(v);
    if (abs >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'M';
    if (abs >= 1e3) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k';
    return Math.round(v).toString();
  }

  function renderInsights() {
    const itens = gastosPorCategoria();
    const t = totais();
    const [a, m] = mes.split('-').map(Number);
    const hoje = new Date();
    const diasCorridos = mes === mesDe(hoje) ? hoje.getDate() : new Date(a, m, 0).getDate();
    const maior = doMes().filter((l) => l.tipo === 'out').sort((x, y) => y.valor - x.valor)[0];
    $('insights').innerHTML = `
      <div><span>Mais gasto em</span><b>${itens.length ? escapar(itens[0][0]) : '—'}</b></div>
      <div><span>Média por dia</span><b>${fmt(t.saidas / diasCorridos)}</b></div>
      <div><span>Maior gasto</span><b>${maior ? fmt(maior.valor) : '—'}</b></div>`;
  }

  // ---------- Formulário de lançamento ----------
  function renderGradeCats() {
    if (!dados.categorias.some((c) => c.nome === catForm)) {
      catForm = (tipoForm === 'in' ? dados.categorias.find((c) => c.nome === 'Salário') : null)?.nome
        || dados.categorias.find((c) => c.nome !== 'Salário')?.nome || dados.categorias[0].nome;
    }
    $('gradeCats').innerHTML = dados.categorias.map((c) => `
      <button type="button" class="cat-op ${c.nome === catForm ? 'ativo' : ''}" data-cat="${escapar(c.nome)}" style="--cor:${c.cor}">
        <span class="ico" style="background:${tingir(c.cor, .14)};color:${c.cor}">${ic(c.icone)}</span>
        <span>${escapar(c.nome)}</span>
      </button>`).join('');
  }
  function definirTipo(t) {
    tipoForm = t;
    document.querySelectorAll('[data-tipo-form]').forEach((b) => b.classList.toggle('ativo', b.dataset.tipoForm === t));
  }
  function abrirForm(tipo, l) {
    editandoId = l ? l.id : null;
    definirTipo(l ? l.tipo : tipo);
    if (l) {
      catForm = l.categoria;
      if (!dados.categorias.some((c) => c.nome === l.categoria)) dados.categorias.push({ nome: l.categoria, cor: '#a3a3a3', icone: 'tag' });
    } else {
      catForm = tipo === 'in' ? 'Salário' : (catForm === 'Salário' ? null : catForm);
    }
    renderGradeCats();
    $('valor').value = l ? paraTexto(l.valor) : '';
    $('descricao').value = l ? l.descricao : '';
    const agora = agoraLocal();
    $('dataHora').value = l ? l.dataHora : (agora.startsWith(mes) ? agora : `${mes}-01T${agora.slice(11)}`);
    $('tituloForm').textContent = l ? 'Editar lançamento' : tipo === 'in' ? 'Nova entrada' : 'Novo gasto';
    $('btnSalvar').textContent = l ? 'Salvar alterações' : 'Adicionar';
    $('btnExcluir').classList.toggle('oculto', !l);
    $('sheetLanc').showModal();
    if (!l) setTimeout(() => $('valor').focus(), 60);
  }

  document.addEventListener('click', (e) => {
    const novo = e.target.closest('[data-novo]');
    if (novo) abrirForm(novo.dataset.novo);
    const fechar = e.target.closest('[data-fechar]');
    if (fechar) fechar.closest('dialog').close();
  });
  // fecha ao tocar fora do diálogo
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  document.querySelectorAll('[data-tipo-form]').forEach((b) => b.addEventListener('click', () => {
    definirTipo(b.dataset.tipoForm);
    if (!editandoId) $('tituloForm').textContent = tipoForm === 'in' ? 'Nova entrada' : 'Novo gasto';
  }));
  $('gradeCats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    catForm = b.dataset.cat;
    renderGradeCats();
  });
  $('valor').addEventListener('blur', () => {
    const v = paraNumero($('valor').value);
    if (v > 0) $('valor').value = paraTexto(v);
  });

  $('formLanc').addEventListener('submit', (e) => {
    e.preventDefault();
    const valor = paraNumero($('valor').value);
    if (!(valor > 0)) { toast('Informe um valor maior que zero'); $('valor').focus(); return; }
    if (!$('dataHora').value) { toast('Informe a data e a hora'); return; }
    const reg = { tipo: tipoForm, valor, categoria: catForm, descricao: $('descricao').value.trim(), dataHora: $('dataHora').value };
    const chaveAviso = (x) => x.titulo.replace(/\d+/g, '#');
    const avisosAntes = new Set(gerarAlertas(reg.dataHora.slice(0, 7)).filter((x) => x.nivel === 'perigo' || x.nivel === 'atencao').map(chaveAviso));
    if (editandoId) Object.assign(dados.lancamentos.find((l) => l.id === editandoId), reg);
    else dados.lancamentos.push({ id: novoId(), ...reg });
    salvar();
    $('sheetLanc').close();
    const mesLanc = reg.dataHora.slice(0, 7);
    if (mesLanc !== mes) mes = mesLanc;
    renderTudo();
    const novo = gerarAlertas(mesLanc).find((x) => (x.nivel === 'perigo' || x.nivel === 'atencao') && !avisosAntes.has(chaveAviso(x)));
    if (novo) toast(`Atenção: ${novo.titulo}`, { texto: 'Ver', fn: () => $('alertas').scrollIntoView({ behavior: 'smooth', block: 'center' }) });
    else toast(editandoId ? 'Lançamento atualizado' : reg.tipo === 'in' ? `Entrada de ${fmt(valor)} registrada` : `Gasto de ${fmt(valor)} registrado`);
  });

  $('btnExcluir').addEventListener('click', () => {
    const idx = dados.lancamentos.findIndex((l) => l.id === editandoId);
    if (idx < 0) return;
    const [removido] = dados.lancamentos.splice(idx, 1);
    salvar();
    $('sheetLanc').close();
    renderTudo();
    toast('Lançamento excluído', { texto: 'Desfazer', fn: () => { dados.lancamentos.push(removido); salvar(); renderTudo(); } });
  });

  $('lista').addEventListener('click', (e) => {
    const item = e.target.closest('.item');
    if (item) abrirForm(null, dados.lancamentos.find((l) => l.id === item.dataset.id));
  });

  // ---------- Saldo inicial ----------
  $('btnSaldoInicial').addEventListener('click', () => {
    $('valorInicial').value = paraTexto(dados.saldosIniciais[mes] || 0);
    const anterior = mesmoMesDelta(mes, -1);
    const temAnterior = doMes(anterior).length || dados.saldosIniciais[anterior];
    $('btnUsarAnterior').classList.toggle('oculto', !temAnterior);
    $('sheetInicial').showModal();
    setTimeout(() => $('valorInicial').select(), 60);
  });
  $('btnUsarAnterior').addEventListener('click', () => {
    $('valorInicial').value = paraTexto(totais(mesmoMesDelta(mes, -1)).saldo);
  });
  $('formInicial').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = paraNumero($('valorInicial').value);
    if (isNaN(v)) { toast('Valor inválido'); return; }
    dados.saldosIniciais[mes] = v;
    salvar();
    $('sheetInicial').close();
    renderTudo();
  });

  // ---------- Mês ----------
  function irParaMes(m) { mes = m; filtroCat = ''; renderTudo(); }
  $('mesAnterior').addEventListener('click', () => irParaMes(mesmoMesDelta(mes, -1)));
  $('mesSeguinte').addEventListener('click', () => irParaMes(mesmoMesDelta(mes, 1)));

  // seletor de mês em grade
  let anoPicker = +mes.slice(0, 4);
  function abreviarReais(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (a >= 1e4) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return fmt(v);
  }
  function renderSeletorMes() {
    $('anoPickerTexto').textContent = anoPicker;
    const atual = mesDe(new Date());
    $('gradeMeses').innerHTML = MESES.map((n, i) => {
      const m = `${anoPicker}-${pad(i + 1)}`;
      const t = totais(m);
      const tem = doMes(m).length > 0;
      return `<button type="button" class="mes-op ${m === mes ? 'ativo' : ''} ${m === atual ? 'hoje' : ''}" data-mes="${m}">
        <b>${n}</b>
        <small>${tem ? abreviarReais(t.saidas) : '—'}</small>
      </button>`;
    }).join('');
  }
  $('mesRotulo').addEventListener('click', () => { anoPicker = +mes.slice(0, 4); renderSeletorMes(); $('sheetMes').showModal(); });
  $('anoPickerMenos').addEventListener('click', () => { anoPicker--; renderSeletorMes(); });
  $('anoPickerMais').addEventListener('click', () => { anoPicker++; renderSeletorMes(); });
  $('gradeMeses').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mes]');
    if (!b) return;
    irParaMes(b.dataset.mes);
    $('sheetMes').close();
  });
  $('btnMesHoje').addEventListener('click', () => { irParaMes(mesDe(new Date())); $('sheetMes').close(); });
  $('btnVerAno').addEventListener('click', () => { $('sheetMes').close(); abrirAno(anoPicker); });

  // resumo do ano
  let anoResumo = +mes.slice(0, 4);
  function dadosDoAno(ano) {
    const meses = MESES.map((_, i) => {
      const m = `${ano}-${pad(i + 1)}`;
      return { m, tem: doMes(m).length > 0 || dados.saldosIniciais[m] !== undefined, ...totais(m) };
    });
    const porCat = {};
    dados.lancamentos.filter((l) => l.tipo === 'out' && l.dataHora.startsWith(ano + '-'))
      .forEach((l) => { porCat[l.categoria] = (porCat[l.categoria] || 0) + l.valor; });
    return { meses, porCat: Object.entries(porCat).sort((a, b) => b[1] - a[1]) };
  }
  function abrirAno(ano) {
    anoResumo = ano;
    renderAno();
    if (!$('sheetAno').open) $('sheetAno').showModal();
    requestAnimationFrame(desenharAno);
  }
  function renderAno() {
    const { meses, porCat } = dadosDoAno(anoResumo);
    const ent = meses.reduce((s, x) => s + x.entradas, 0);
    const sai = meses.reduce((s, x) => s + x.saidas, 0);
    const comGasto = meses.filter((x) => x.saidas > 0).length;
    $('tituloAno').textContent = `Resumo de ${anoResumo}`;
    $('anoEntradas').textContent = fmt(ent);
    $('anoSaidas').textContent = fmt(sai);
    $('anoResultado').textContent = (ent - sai >= 0 ? '' : '− ') + fmt(Math.abs(ent - sai));
    $('anoResultado').className = ent - sai >= 0 ? 'c-in' : 'c-out';
    $('anoMedia').textContent = fmt(comGasto ? sai / comGasto : 0);

    const max = porCat.length ? porCat[0][1] : 0;
    $('rankingAno').innerHTML = porCat.length ? porCat.map(([nome, v]) => {
      const c = cat(nome);
      return `<li>
        <span class="ico" style="background:${tingir(c.cor, .14)};color:${c.cor}">${ic(c.icone)}</span>
        <span class="nome">${escapar(nome)}</span>
        <span class="val">${fmt(v)}<small>${((v / sai) * 100).toFixed(0)}%</small></span>
        <span class="barra"><div style="width:${(v / max) * 100}%;background:${c.cor}"></div></span>
      </li>`;
    }).join('') : '<li class="sem-dados" style="display:block">Nenhum gasto registrado neste ano</li>';

    $('corpoAno').innerHTML = meses.map((x, i) => {
      const r = x.entradas - x.saidas;
      return `<tr data-mes="${x.m}" class="${x.tem ? '' : 'vazio-linha'} ${x.m === mes ? 'atual' : ''}">
        <td>${MESES_LONGO[i]}</td>
        <td class="c-in">${x.entradas ? fmt(x.entradas) : '—'}</td>
        <td class="c-out">${x.saidas ? fmt(x.saidas) : '—'}</td>
        <td class="${r >= 0 ? 'c-in' : 'c-out'}">${x.entradas || x.saidas ? (r < 0 ? '− ' : '') + fmt(Math.abs(r)) : '—'}</td>
      </tr>`;
    }).join('') + `<tr class="total"><td>Total</td><td class="c-in">${fmt(ent)}</td><td class="c-out">${fmt(sai)}</td>
      <td class="${ent - sai >= 0 ? 'c-in' : 'c-out'}">${(ent - sai < 0 ? '− ' : '') + fmt(Math.abs(ent - sai))}</td></tr>`;
  }
  function desenharAno() {
    if (!$('sheetAno').open) return;
    const { meses } = dadosDoAno(anoResumo);
    const { ctx, larg, alt } = prepararCanvas($('graficoAno'));
    const mE = 48, mD = 6, mT = 10, mB = 22;
    const w = larg - mE - mD, h = alt - mT - mB;
    let maxV = Math.max(100, ...meses.map((x) => Math.max(x.entradas, x.saidas)));
    const passo = Math.max(1, escalaBonita(maxV / 4));
    maxV = Math.ceil(maxV / passo) * passo;
    const y = (v) => mT + h - (v / maxV) * h;
    ctx.font = '11px system-ui';
    ctx.textAlign = 'right';
    for (let v = 0; v <= maxV + 1e-9; v += passo) {
      const yy = Math.round(y(v)) + 0.5;
      ctx.strokeStyle = v === 0 ? css('--suave') : css('--borda');
      ctx.setLineDash(v === 0 ? [] : [3, 4]);
      ctx.beginPath(); ctx.moveTo(mE, yy); ctx.lineTo(larg - mD, yy); ctx.stroke();
      ctx.fillStyle = css('--suave');
      ctx.fillText(abreviar(v), mE - 6, yy + 4);
    }
    ctx.setLineDash([]);
    const col = w / 12;
    const bw = Math.min(14, col * 0.32);
    const barra = (x, v, cor) => {
      if (!v) return;
      const topo = y(v), base = y(0), rr = Math.min(3, bw / 2, base - topo);
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.moveTo(x, base); ctx.lineTo(x, topo + rr);
      ctx.quadraticCurveTo(x, topo, x + rr, topo);
      ctx.lineTo(x + bw - rr, topo);
      ctx.quadraticCurveTo(x + bw, topo, x + bw, topo + rr);
      ctx.lineTo(x + bw, base); ctx.closePath(); ctx.fill();
    };
    meses.forEach((x, i) => {
      const cx = mE + i * col + col / 2;
      if (x.m === mes) { ctx.fillStyle = css('--painel-2'); ctx.fillRect(mE + i * col + 1, mT, col - 2, h); }
      barra(cx - bw - 1, x.entradas, css('--entrada'));
      barra(cx + 1, x.saidas, css('--saida'));
      ctx.fillStyle = css('--suave');
      ctx.textAlign = 'center';
      ctx.fillText(larg < 420 ? MESES[i].charAt(0) : MESES[i], cx, alt - 5);
    });
  }
  $('btnAno').addEventListener('click', () => abrirAno(+mes.slice(0, 4)));
  $('anoMenos').addEventListener('click', () => abrirAno(anoResumo - 1));
  $('anoMais').addEventListener('click', () => abrirAno(anoResumo + 1));
  $('corpoAno').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-mes]');
    if (!tr) return;
    irParaMes(tr.dataset.mes);
    $('sheetAno').close();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('graficoAno').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) - 48) / ((r.width - 54) / 12));
    if (i >= 0 && i < 12) { irParaMes(`${anoResumo}-${pad(i + 1)}`); $('sheetAno').close(); }
  });
  $('btnCsvAno').addEventListener('click', () => {
    const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
    const num = (v) => v.toFixed(2).replace('.', ',');
    const { meses, porCat } = dadosDoAno(anoResumo);
    const linhas = [['Mês', 'Saldo inicial', 'Entradas', 'Saídas', 'Resultado', 'Saldo final'].map(q).join(';'),
      ...meses.map((x, i) => [q(MESES_LONGO[i]), num(x.inicial), num(x.entradas), num(x.saidas), num(x.entradas - x.saidas), num(x.saldo)].join(';')),
      '', [q('Categoria'), q('Gasto no ano')].join(';'),
      ...porCat.map(([n, v]) => [q(n), num(v)].join(';')),
      '', [q('Data'), q('Hora'), q('Tipo'), q('Categoria'), q('Descrição'), q('Valor')].join(';'),
      ...dados.lancamentos.filter((l) => l.dataHora.startsWith(anoResumo + '-')).sort((a, b) => a.dataHora.localeCompare(b.dataHora)).map((l) => {
        const [d, h] = l.dataHora.split('T');
        return [d.split('-').reverse().join('/'), h, l.tipo === 'in' ? 'Entrada' : 'Saída', l.categoria, l.descricao,
          num(l.tipo === 'in' ? l.valor : -l.valor)].map(q).join(';');
      })];
    baixar(`gastos-${anoResumo}.csv`, '\uFEFF' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
    toast(`Resumo de ${anoResumo} exportado`);
  });
  // deslizar para trocar de mês no topo
  let toqueX = null;
  document.querySelector('.topo').addEventListener('touchstart', (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
  document.querySelector('.topo').addEventListener('touchend', (e) => {
    if (toqueX === null) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 60) irParaMes(mesmoMesDelta(mes, dx > 0 ? -1 : 1));
    toqueX = null;
  });

  $('btnMaisAvisos').addEventListener('click', () => { verTodosAvisos = !verTodosAvisos; renderAlertas(); });

  // ---------- Filtros / abas ----------
  $('filtroTipo').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tipo]');
    if (b) { filtroTipo = b.dataset.tipo; renderLista(); }
  });
  $('filtroCategoria').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (b) { filtroCat = b.dataset.cat; renderFiltroCats(); renderLista(); }
  });
  $('busca').addEventListener('input', renderLista);
  document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; renderGraficos(); }));

  // ---------- Categorias ----------
  function renderListaCats() {
    $('listaCats').innerHTML = dados.categorias.map((c, i) => `
      <li>
        <button type="button" class="icone-cat-btn" data-escolher="${i}" style="color:${c.cor};background:${tingir(c.cor, .14)}" aria-label="Trocar ícone">${ic(c.icone)}</button>
        <div class="cat-info">
          <span>${escapar(c.nome)}</span>
          <label class="limite-cat"><span>Limite/mês R$</span><input type="text" inputmode="decimal" data-limite="${i}" value="${c.limite > 0 ? paraTexto(c.limite) : ''}" placeholder="sem limite" /></label>
        </div>
        <input type="color" value="${c.cor}" data-cor="${i}" aria-label="Cor" />
        <button class="remover" data-remover="${i}" title="Remover" aria-label="Remover">${ic('trash')}</button>
      </li>`).join('');
  }
  let alvoIcone = null;
  function renderIconeNovaCat() {
    const b = $('iconeNovaCat');
    b.innerHTML = ic(b.dataset.icone);
    b.style.color = $('corCat').value;
    b.style.background = tingir($('corCat').value, .14);
  }
  function abrirSeletorIcone(alvo) {
    alvoIcone = alvo;
    const atual = alvo === 'novo' ? $('iconeNovaCat').dataset.icone : dados.categorias[+alvo].icone;
    $('gradeIcones').innerHTML = Icones.CATEGORIA.map((n) =>
      `<button type="button" class="${n === atual ? 'ativo' : ''}" data-icone-op="${n}" aria-label="${n}">${ic(n)}</button>`).join('');
    $('seletorIcone').classList.remove('oculto');
    $('seletorIcone').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  $('sheetCats').addEventListener('click', (e) => {
    const esc = e.target.closest('[data-escolher]');
    if (esc) { abrirSeletorIcone(esc.dataset.escolher); return; }
    const op = e.target.closest('[data-icone-op]');
    if (op && alvoIcone !== null) {
      if (alvoIcone === 'novo') { $('iconeNovaCat').dataset.icone = op.dataset.iconeOp; renderIconeNovaCat(); }
      else { dados.categorias[+alvoIcone].icone = op.dataset.iconeOp; salvar(); renderListaCats(); renderTudo(); }
      $('seletorIcone').classList.add('oculto');
      alvoIcone = null;
    }
  });
  $('corCat').addEventListener('input', renderIconeNovaCat);
  $('btnGerenciarCats').addEventListener('click', () => {
    renderListaCats(); renderIconeNovaCat(); $('seletorIcone').classList.add('oculto'); $('sheetCats').showModal();
  });
  $('sheetCats').addEventListener('close', () => { if ($('sheetLanc').open) renderGradeCats(); });
  $('formCat').addEventListener('submit', (e) => {
    e.preventDefault();
    const nome = $('nomeCat').value.trim();
    if (!nome) return;
    if (dados.categorias.some((c) => c.nome.toLowerCase() === nome.toLowerCase())) { toast('Essa categoria já existe'); return; }
    dados.categorias.push({ nome, cor: $('corCat').value, icone: $('iconeNovaCat').dataset.icone || 'tag' });
    catForm = nome;
    salvar();
    $('nomeCat').value = '';
    renderListaCats(); renderTudo();
    toast(`Categoria "${nome}" criada`);
  });
  $('listaCats').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.limite === undefined) return;
    const c = dados.categorias[+t.dataset.limite];
    const v = paraNumero(t.value);
    if (isNaN(v) || v < 0) { toast('Limite inválido'); t.value = c.limite > 0 ? paraTexto(c.limite) : ''; return; }
    if (v > 0) { c.limite = v; t.value = paraTexto(v); toast(`Limite de ${c.nome}: ${fmt(v)} por mês`); }
    else { delete c.limite; t.value = ''; }
    salvar(); renderTudo();
  });
  $('listaCats').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.cor === undefined) return;
    const c = dados.categorias[+t.dataset.cor];
    c.cor = t.value;
    const b = t.closest('li').querySelector('.icone-cat-btn');
    b.style.color = c.cor; b.style.background = tingir(c.cor, .14);
    salvar(); renderTudo();
  });
  $('listaCats').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remover]');
    if (!btn) return;
    const c = dados.categorias[+btn.dataset.remover];
    const usados = dados.lancamentos.filter((l) => l.categoria === c.nome).length;
    if (usados && !confirm(`"${c.nome}" tem ${usados} lançamento(s). Eles irão para "Outros". Continuar?`)) return;
    if (usados) {
      if (!dados.categorias.some((x) => x.nome === 'Outros')) dados.categorias.push({ nome: 'Outros', cor: '#a3a3a3', icone: 'package' });
      dados.lancamentos.forEach((l) => { if (l.categoria === c.nome) l.categoria = 'Outros'; });
    }
    dados.categorias = dados.categorias.filter((x) => x !== c);
    if (!dados.categorias.length) dados.categorias.push({ nome: 'Outros', cor: '#a3a3a3', icone: 'package' });
    salvar(); renderListaCats(); renderTudo();
  });

  // ---------- Exportar / backup ----------
  function baixar(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('btnCsv').addEventListener('click', () => {
    const t = totais();
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const num = (v) => v.toFixed(2).replace('.', ',');
    const linhas = [
      ['Data', 'Hora', 'Tipo', 'Categoria', 'Descrição', 'Valor'].map(q).join(';'),
      ...doMes().map((l) => {
        const [d, h] = l.dataHora.split('T');
        return [d.split('-').reverse().join('/'), h, l.tipo === 'in' ? 'Entrada' : 'Saída', l.categoria, l.descricao,
          num(l.tipo === 'in' ? l.valor : -l.valor)].map(q).join(';');
      }),
      '',
      [q('Saldo inicial'), num(t.inicial)].join(';'),
      [q('Entradas'), num(t.entradas)].join(';'),
      [q('Saídas'), num(t.saidas)].join(';'),
      [q('Saldo final'), num(t.saldo)].join(';'),
    ];
    baixar(`gastos-${mes}.csv`, '﻿' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
    toast('Planilha do mês exportada');
  });
  $('btnBackup').addEventListener('click', () => {
    baixar(`backup-gastos-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dados, null, 2), 'application/json');
    toast('Backup salvo');
  });
  $('inputRestaurar').addEventListener('change', async (e) => {
    const arq = e.target.files[0];
    if (!arq) return;
    try {
      const d = JSON.parse(await arq.text());
      if (!Array.isArray(d.lancamentos)) throw new Error();
      if (!confirm('Isso vai substituir todos os dados atuais pelos do backup. Continuar?')) return;
      localStorage.setItem(CHAVE, JSON.stringify(d));
      dados = carregar();
      salvar();
      renderTudo();
      toast('Backup restaurado!');
    } catch { toast('Arquivo de backup inválido'); }
    finally { e.target.value = ''; }
  });


  // ---------- Conta e sincronização (MongoDB via servidor) ----------
  const API = (window.MEUS_GASTOS_API || '').replace(/\/$/, '');
  const CHAVE_SESSAO = 'meus-gastos-sessao';
  const CHAVE_PENDENTE = 'meus-gastos-pendente';
  let sessao = null;
  try { sessao = JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch (e) {}
  let tempoEnvio = null, enviando = false, ultimaSync = null, estadoSync = '';
  let modoConta = 'login';

  const pendente = () => localStorage.getItem(CHAVE_PENDENTE) === '1';
  const setPendente = (v) => { try { v ? localStorage.setItem(CHAVE_PENDENTE, '1') : localStorage.removeItem(CHAVE_PENDENTE); } catch (e) {} };

  async function api(metodo, rota, corpo) {
    const r = await fetch(API + rota, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(sessao ? { Authorization: 'Bearer ' + sessao.token } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let json = {};
    try { json = await r.json(); } catch (e) {}
    if (!r.ok) { const err = new Error(json.erro || 'Erro ' + r.status); err.status = r.status; throw err; }
    return json;
  }

  function setEstado(e) {
    estadoSync = e;
    $('pontoSync').className = sessao ? e : '';
    const textos = {
      ok: ultimaSync ? `Sincronizado às ${ultimaSync.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Sincronizado',
      pendente: 'Enviando alterações…',
      offline: 'Sem conexão — os dados serão enviados quando a internet voltar',
      erro: 'Não foi possível sincronizar',
    };
    $('contaStatus').textContent = textos[e] || '';
  }

  function marcarAlterado() {
    if (!sessao) return;
    setPendente(true);
    setEstado('pendente');
    clearTimeout(tempoEnvio);
    tempoEnvio = setTimeout(enviar, 1200);
  }

  async function enviar() {
    if (!sessao || enviando) return;
    enviando = true;
    try {
      await api('PUT', '/api/dados', { dados });
      setPendente(false);
      ultimaSync = new Date();
      setEstado('ok');
    } catch (e) {
      tratarErroSync(e);
    } finally { enviando = false; }
  }

  async function baixarDoServidor() {
    if (!sessao) return;
    if (pendente()) return enviar(); // alterações locais ainda não enviadas têm prioridade
    try {
      const r = await api('GET', '/api/dados');
      if (r.dados && !pendente()) {
        localStorage.setItem(CHAVE, JSON.stringify(r.dados));
        dados = carregar();
        renderTudo();
      }
      ultimaSync = new Date();
      setEstado('ok');
    } catch (e) { tratarErroSync(e); }
  }

  function tratarErroSync(e) {
    if (e.status === 401) {
      encerrarSessao(false);
      toast('Sua sessão expirou. Entre novamente para sincronizar.');
    } else if (!e.status || !navigator.onLine) setEstado('offline');
    else setEstado('erro');
  }

  // junta os dados do aparelho com os da conta (usado só no primeiro login do aparelho)
  function juntar(servidor, local) {
    const ids = new Set(servidor.lancamentos.map((l) => l.id));
    const nomes = new Set(servidor.categorias.map((c) => c.nome));
    return {
      categorias: [...servidor.categorias, ...local.categorias.filter((c) => !nomes.has(c.nome))],
      saldosIniciais: { ...local.saldosIniciais, ...servidor.saldosIniciais },
      lancamentos: [...servidor.lancamentos, ...local.lancamentos.filter((l) => !ids.has(l.id))],
    };
  }

  async function aposEntrar(r) {
    sessao = { token: r.token, email: r.email };
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
    const doServidor = (await api('GET', '/api/dados')).dados;
    const temLocal = dados.lancamentos.length > 0 || Object.keys(dados.saldosIniciais).length > 0;
    if (doServidor && temLocal) {
      dados = juntar(doServidor, dados);
      toast('Seus dados foram recuperados e unidos aos deste aparelho');
    } else if (doServidor) {
      localStorage.setItem(CHAVE, JSON.stringify(doServidor));
      dados = carregar();
      toast(`Dados recuperados: ${dados.lancamentos.length} lançamento(s)`);
    } else {
      toast('Conta pronta! Seus dados agora ficam salvos na nuvem');
    }
    salvar(false);
    await enviar();
    renderTudo();
    renderConta();
  }

  function encerrarSessao(perguntar = true) {
    if (perguntar && pendente() && !confirm('Há alterações que ainda não foram enviadas e serão perdidas na conta. Sair mesmo assim?')) return false;
    sessao = null;
    localStorage.removeItem(CHAVE_SESSAO);
    setPendente(false);
    setEstado('');
    renderConta();
    return true;
  }

  function renderConta() {
    $('contaDeslogado').classList.toggle('oculto', !!sessao);
    $('contaLogado').classList.toggle('oculto', !sessao);
    $('tituloConta').textContent = sessao ? 'Minha conta' : modoConta === 'login' ? 'Entrar na conta' : 'Criar conta';
    $('pontoSync').className = sessao ? estadoSync : '';
    if (sessao) {
      $('contaEmailTexto').textContent = sessao.email;
      $('contaAvatar').textContent = sessao.email.charAt(0);
    }
    document.querySelectorAll('[data-modo]').forEach((b) => b.classList.toggle('ativo', b.dataset.modo === modoConta));
    $('btnContaEnviar').textContent = modoConta === 'login' ? 'Entrar' : 'Criar conta';
    $('contaSenha').autocomplete = modoConta === 'login' ? 'current-password' : 'new-password';
  }

  $('btnConta').addEventListener('click', () => {
    renderConta();
    $('contaErro').classList.add('oculto');
    $('formSenha').classList.add('oculto');
    $('sheetConta').showModal();
  });
  document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
    modoConta = b.dataset.modo; $('contaErro').classList.add('oculto'); renderConta();
  }));
  $('formConta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btnContaEnviar');
    const texto = btn.textContent;
    btn.disabled = true; btn.textContent = 'Aguarde…';
    $('contaErro').classList.add('oculto');
    try {
      const r = await api('POST', modoConta === 'login' ? '/api/login' : '/api/cadastro',
        { email: $('contaEmail').value, senha: $('contaSenha').value });
      $('contaSenha').value = '';
      await aposEntrar(r);
    } catch (err) {
      $('contaErro').textContent = err.status ? err.message : 'Não foi possível conectar ao servidor. Verifique a internet.';
      $('contaErro').classList.remove('oculto');
    } finally { btn.disabled = false; btn.textContent = texto; }
  });
  $('btnSincronizar').addEventListener('click', async () => { await baixarDoServidor(); if (estadoSync === 'ok') toast('Tudo sincronizado'); });
  $('btnSair').addEventListener('click', () => {
    if (!encerrarSessao(true)) return;
    if (confirm('Apagar também os dados deste aparelho? (Eles continuam guardados na sua conta)')) {
      localStorage.removeItem(CHAVE);
      dados = carregar();
      renderTudo();
    }
    toast('Você saiu da conta');
  });
  $('btnTrocarSenha').addEventListener('click', () => $('formSenha').classList.toggle('oculto'));
  $('formSenha').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('POST', '/api/senha', { atual: $('senhaAtual').value, nova: $('senhaNova').value });
      $('formSenha').reset(); $('formSenha').classList.add('oculto');
      toast('Senha alterada');
    } catch (err) { toast(err.message); }
  });
  window.addEventListener('online', () => { if (sessao) baixarDoServidor(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sessao) baixarDoServidor(); });

  // ---------- Tema ----------
  function temaEscuroAtivo() {
    const t = document.documentElement.dataset.theme;
    return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function atualizarIconeTema() { $('iconeTema').innerHTML = ic(temaEscuroAtivo() ? 'sun' : 'moon'); }
  $('btnTema').addEventListener('click', () => {
    const novo = temaEscuroAtivo() ? 'light' : 'dark';
    document.documentElement.dataset.theme = novo;
    try { localStorage.setItem(CHAVE_TEMA, novo); } catch (e) {}
    atualizarIconeTema();
    renderGraficos();
    if ($('sheetAno').open) desenharAno();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', renderGraficos);

  // ---------- PWA ----------
  let eventoInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); eventoInstalar = e;
    $('btnInstalar').classList.remove('oculto');
  });
  $('btnInstalar').addEventListener('click', async () => {
    if (!eventoInstalar) { $('sheetIOS').showModal(); return; }
    eventoInstalar.prompt();
    await eventoInstalar.userChoice;
    eventoInstalar = null;
    $('btnInstalar').classList.add('oculto');
  });
  // iPhone/iPad: não existe botão automático de instalar, então mostramos um guia
  const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const jaInstalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (ehIOS && !jaInstalado) $('btnInstalar').classList.remove('oculto');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  let tempoResize;
  window.addEventListener('resize', () => { clearTimeout(tempoResize); tempoResize = setTimeout(() => { renderGraficos(); desenharAno(); }, 150); });

  Icones.preencher();
  atualizarIconeTema();
  renderTudo();
  renderConta();
  if (sessao) baixarDoServidor();
})();
