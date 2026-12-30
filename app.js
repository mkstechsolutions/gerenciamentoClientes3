// ==========================================
// CONFIGURAÇÕES E VARIÁVEIS GLOBAIS
// ==========================================
window.WEB_APP_URL = window.WEB_APP_URL || "https://script.google.com/macros/s/AKfycbxP2dRQxCCUM1esMb7kloJhQBowdI6BJ4B6c5wNELu6kDizuJ9oaOKBg2aJCBdvdzAj/exec";

const TEXTO_PIX_PADRAO = `*PIX 🔑*
*CNPJ: 64953802000107*
*NOME: MICKAEL SILVA*
*BANK: NUBANK*`;

let SENHA_USUARIO = "";
let DADOS_BRUTOS = [];
let indexPlanilhaGlobal = -1;
let saldoDevedorGlobal = "0,00";
let meuGraficoMensal = null;
let meuGraficoFiltro = null;
let clienteEditandoIndex = -1;
let bloqueado = false;
let tempoInatividade = null;
let CLIENTES_UNICOS = [];
let FILTRO_RAPIDO_ATUAL = "ativos";
let acaoConfirmacaoPendente = null;

// ==========================================
// INICIALIZAÇÃO E EVENT LISTENERS
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById('n_parc');
    if (sel) {
        sel.innerHTML = '';
        for (let i = 1; i <= 36; i++) {
            sel.innerHTML += `<option value="${i}">${i}x</option>`;
        }
    }

    const inputSenha = document.getElementById('input-senha');
    if (inputSenha) {
        inputSenha.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') fazerLogin();
        });
    }

    ['n_tel', 'edit_tel'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', (e) => aplicarMascaraTelefone(e.target));
    });

    ['n_valor', 'n_entrada', 'n_lucro', 'edit_valor', 'edit_lucro'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', (e) => formatarInputMoeda(e.target));
    });

    ['n_valor', 'n_entrada', 'n_parc'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', calcularValorParcelaAutomatico);
            el.addEventListener('change', calcularValorParcelaAutomatico);
        }
    });

    const inputBusca = document.getElementById('busca');
    if (inputBusca) inputBusca.addEventListener('input', filtrarTudo);

    const filtroAno = document.getElementById('filtroAnoGrafico');
    if (filtroAno) filtroAno.addEventListener('change', atualizarGraficoFiltro);

    const filtroMes = document.getElementById('filtroMesGrafico');
    if (filtroMes) filtroMes.addEventListener('change', atualizarGraficoFiltro);

    const inputNomeNovo = document.getElementById('n_nome');
    if (inputNomeNovo) inputNomeNovo.addEventListener('input', preencherTelefonePorNome);

    ['click', 'mousemove', 'keypress', 'scroll', 'touchstart'].forEach(evento => {
        document.addEventListener(evento, resetarTimerInatividade, true);
    });
});

// ==========================================
// CONTROLE DE INATIVIDADE
// ==========================================
function resetarTimerInatividade() {
    clearTimeout(tempoInatividade);
    if (SENHA_USUARIO) {
        tempoInatividade = setTimeout(() => {
            if (SENHA_USUARIO) {
                fazerLogout();
                showToast("Sessão expirada por inatividade", true);
            }
        }, 600000);
    }
}

// ==========================================
// CONFIRMAÇÃO NO TEMA ESCURO
// ==========================================
function garantirModalConfirmacao() {
    let modal = document.getElementById('modalConfirmacaoDark');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modalConfirmacaoDark';
    modal.className = 'hidden fixed inset-0 bg-black/90 flex items-center justify-center p-4 z-[400] backdrop-blur-sm';
    modal.innerHTML = `
        <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl text-center">
            <h3 id="conf-titulo" class="text-base font-black uppercase text-white mb-2">Confirmar ação</h3>
            <p id="conf-msg" class="text-xs text-slate-300 mb-6"></p>
            <div class="flex gap-3">
                <button id="conf-cancelar" class="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-3 rounded-2xl text-xs font-bold uppercase">Cancelar</button>
                <button id="conf-ok" class="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-2xl text-xs font-black uppercase">Confirmar</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('conf-cancelar').addEventListener('click', () => {
        modal.classList.add('hidden');
        if (acaoConfirmacaoPendente) {
            acaoConfirmacaoPendente(false);
            acaoConfirmacaoPendente = null;
        }
    });

    document.getElementById('conf-ok').addEventListener('click', () => {
        modal.classList.add('hidden');
        if (acaoConfirmacaoPendente) {
            acaoConfirmacaoPendente(true);
            acaoConfirmacaoPendente = null;
        }
    });

    return modal;
}

function confirmarAcaoDark(mensagem, titulo = "Confirmar ação") {
    return new Promise(resolve => {
        const modal = garantirModalConfirmacao();
        document.getElementById('conf-titulo').innerText = titulo;
        document.getElementById('conf-msg').innerText = mensagem;
        acaoConfirmacaoPendente = resolve;
        modal.classList.remove('hidden');
    });
}

// ==========================================
// FUNÇÕES UTILITÁRIAS & PIX
// ==========================================
function escapeHtml(texto) {
    if (texto === null || texto === undefined) return '';
    return texto
        .toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatBRL(valor) {
    const n = Number(valor) || 0;
    return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function copiarTexto(texto, msgSucesso = "Copiado!") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto)
            .then(() => showToast(msgSucesso))
            .catch(() => copiarTextoFallback(texto, msgSucesso));
    } else {
        copiarTextoFallback(texto, msgSucesso);
    }
}

function copiarTextoFallback(texto, msgSucesso) {
    const aux = document.createElement('textarea');
    aux.value = texto;
    document.body.appendChild(aux);
    aux.select();
    document.execCommand('copy');
    document.body.removeChild(aux);
    showToast(msgSucesso);
}

function copiarChavePix() {
    copiarTexto(TEXTO_PIX_PADRAO, "PIX copiado!");
}

function showToast(msg, error = false) {
    const t = document.getElementById('toast');
    const msgEl = document.getElementById('toast-msg');
    if (!t) return;
    if (msgEl) msgEl.innerText = msg;

    t.className = error
        ? "bg-red-600/90 text-white px-6 py-3.5 rounded-2xl font-black uppercase text-xs shadow-2xl flex items-center gap-3 border border-red-400/30 backdrop-blur-md show"
        : "bg-emerald-600/90 text-white px-6 py-3.5 rounded-2xl font-black uppercase text-xs shadow-2xl flex items-center gap-3 border border-emerald-400/30 backdrop-blur-md show";

    setTimeout(() => t.classList.remove('show'), 3500);
}

function aplicarMascaraTelefone(input) {
    let v = input.value.replace(/\D/g, '');
    if (v.length > 11) v = v.slice(0, 11);
    if (v.length > 10) input.value = v.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
    else if (v.length > 6) input.value = v.replace(/^(\d{2})(\d{4})(\d{0,4})$/, "($1) $2-$3");
    else if (v.length > 2) input.value = v.replace(/^(\d{2})(\d{0,5})$/, "($1) $2");
    else input.value = v;
}

function formatarInputMoeda(i) {
    if (!i || typeof i.value === 'undefined') return;
    let v = i.value.replace(/\D/g, '');
    if (v === "") {
        i.value = "";
        calcularValorParcelaAutomatico();
        return;
    }
    v = (parseFloat(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    i.value = v;
    calcularValorParcelaAutomatico();
}

function limparValorParaEnvio(texto) {
    if (texto === null || texto === undefined || texto === "") return 0;
    const str = texto.toString().replace("R$", "").replace(/\s/g, "").trim();
    const limpo = str.replace(/\./g, '').replace(',', '.');
    return parseFloat(limpo) || 0;
}

function converterData(str) {
    if (!str) return new Date(2099, 0, 1);
    const s = str.toString().trim();

    if (s.includes('/')) {
        const p = s.split('/');
        if (p.length === 3) return new Date(parseInt(p[2], 10), parseInt(p[1], 10) - 1, parseInt(p[0], 10));
    } else if (s.includes('-')) {
        const p = s.split('-');
        if (p.length === 3) return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    }
    const parsed = Date.parse(s);
    return isNaN(parsed) ? new Date(2099, 0, 1) : new Date(parsed);
}

function travarInterface(status) {
    bloqueado = status;
    const bts = ['btnSair', 'btnReload', 'btnHist', 'btnNovo', 'btnConfirmar', 'btnSairModalPag', 'btnSalvar', 'btnCancelaNovo', 'btnQuitarTudo', 'btnSalvarEdit'];
    bts.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.disabled = status;
            el.classList.toggle('loading-state', status);
        }
    });
}

function calcularValorParcelaAutomatico() {
    const valorTotal = limparValorParaEnvio(document.getElementById('n_valor')?.value || '0');
    const entrada = limparValorParaEnvio(document.getElementById('n_entrada')?.value || '0');
    const numParcelas = parseInt(document.getElementById('n_parc')?.value || '1', 10);
    const saldoAReparar = Math.max(0, valorTotal - entrada);
    const valorParcela = numParcelas > 0 ? (saldoAReparar / numParcelas) : 0;

    const campoValParc = document.getElementById('n_val_parc');
    if (campoValParc) {
        campoValParc.value = valorParcela.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
}

// ==========================================
// CLIENTES ÚNICOS
// ==========================================
function montarClientesUnicos(rows) {
    const mapa = new Map();
    rows.forEach(r => {
        const nome = (r[0] || "").trim();
        const tel = (r[3] || "").trim();
        if (!nome) return;
        const chave = tel.replace(/\D/g, '') || nome.toLowerCase();
        mapa.set(chave, { nome, tel });
    });

    CLIENTES_UNICOS = Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome));
    const datalist = document.getElementById('clientesDatalist');
    if (datalist) {
        datalist.innerHTML = CLIENTES_UNICOS.map(c => `<option value="${escapeHtml(c.nome)}">`).join('');
    }
}

function preencherTelefonePorNome() {
    const nomeEl = document.getElementById('n_nome');
    const telEl = document.getElementById('n_tel');
    if (!nomeEl || !telEl) return;
    const encontrado = CLIENTES_UNICOS.find(c => c.nome.toLowerCase() === nomeEl.value.trim().toLowerCase());
    if (encontrado) telEl.value = encontrado.tel;
}

// ==========================================
// EXTRATOR CENTRAL DE PAGAMENTOS DO LOG
// ==========================================
function extrairValorDoTrechoLog(txt) {
    const priorMatch = txt.match(/(?:pago|recebido|entrada|baixado|valor)[^0-9R$]*R\$\s?([\d,.]+)/i);
    const alvo = priorMatch ? priorMatch[1] : (txt.match(/R\$\s?([\d,.]+)/i)?.[1] || "0");
    return parseFloat(alvo.replace(/\./g, '').replace(',', '.')) || 0;
}

function extrairPagamentosDoLog(rows) {
    const eventos = [];
    rows.forEach(row => {
        const nome = row[0] || "Cliente";
        const item = row[2] || "Item";
        const log = row[17] || "";

        log.split('|').forEach(p => {
            const txt = p.trim();
            if (!txt) return;
            const matchData = txt.match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
            if (matchData && /R\$/i.test(txt)) {
                const valor = extrairValorDoTrechoLog(txt);
                const dia = parseInt(matchData[1], 10);
                const mes = parseInt(matchData[2], 10) - 1;
                let ano = parseInt(matchData[3], 10);
                if (ano < 100) ano += 2000;
                eventos.push({ nome, item, valor, dia, mes, ano, raw: txt });
            }
        });
    });
    return eventos;
}

function sincronizarFiltroAnos(eventos) {
    const selectAno = document.getElementById('filtroAnoGrafico');
    if (!selectAno) return;

    const anoAtual = new Date().getFullYear();
    const anosSet = new Set([anoAtual - 1, anoAtual, anoAtual + 1]);
    eventos.forEach(e => {
        if (e.ano >= 2000 && e.ano <= 2100) anosSet.add(e.ano);
    });

    const valorAnterior = selectAno.value || String(anoAtual);
    const anosOrdenados = Array.from(anosSet).sort((a, b) => b - a);
    selectAno.innerHTML = anosOrdenados.map(a => `<option value="${a}">Ano: ${a}</option>`).join('');
    selectAno.value = anosSet.has(Number(valorAnterior)) ? valorAnterior : String(anoAtual);
}

// ==========================================
// REQUISIÇÕES DA API
// ==========================================
async function api(dados) {
    dados.senha = SENHA_USUARIO;
    const res = await fetch(WEB_APP_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(dados)
    });
    if (!res.ok) throw new Error(`Erro HTTP: ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
}

async function fazerLogin() {
    const btn = document.getElementById('btnLogin');
    const inputSenhaEl = document.getElementById('input-senha');
    if (!inputSenhaEl || !inputSenhaEl.value) return;

    if (btn) {
        btn.innerHTML = `<span>VALIDANDO...</span><span class="animate-spin text-lg">⏳</span>`;
        btn.disabled = true;
    }
    SENHA_USUARIO = inputSenhaEl.value;

    try {
        const sucesso = await carregar();
        if (sucesso) {
            document.getElementById('login-screen')?.classList.add('hidden');
            document.getElementById('main-app')?.classList.remove('hidden');
            resetarTimerInatividade();
        } else {
            alert("Senha incorreta ou erro de conexão.");
            SENHA_USUARIO = "";
        }
    } catch (err) {
        alert("Falha na conexão com o servidor.");
        SENHA_USUARIO = "";
    } finally {
        if (btn) {
            btn.innerHTML = `<span>ENTRAR</span><span class="text-lg">→</span>`;
            btn.disabled = false;
        }
    }
}

async function carregar() {
    travarInterface(true);
    const btnReload = document.getElementById('btnReload');
    if (btnReload) btnReload.innerText = "⌛";

    try {
        const res = await api({ action: "buscar" });
        if (!res || !res.rows) return false;

        DADOS_BRUTOS = res.rows;
        montarClientesUnicos(DADOS_BRUTOS);

        const brutoCalc = DADOS_BRUTOS.reduce((acc, r) => acc + limparValorParaEnvio(r[4]), 0);
        const recCalc = DADOS_BRUTOS.reduce((acc, r) => acc + limparValorParaEnvio(r[5]), 0);
        const restCalc = DADOS_BRUTOS.reduce((acc, r) => acc + limparValorParaEnvio(r[6]), 0);

        const bruto = res.stats && typeof res.stats.bruto === 'number' ? res.stats.bruto : brutoCalc;
        const recebido = res.stats && typeof res.stats.recebido === 'number' ? res.stats.recebido : recCalc;
        const restante = res.stats && typeof res.stats.restante === 'number' ? res.stats.restante : restCalc;

        document.getElementById('st-bruto').innerText = formatBRL(bruto);
        document.getElementById('st-rec').innerText = formatBRL(recebido);
        document.getElementById('st-rest').innerText = formatBRL(restante);

        const totalLucro = DADOS_BRUTOS.reduce((acc, row) => acc + limparValorParaEnvio(row[15]), 0);
        document.getElementById('st-lucro').innerText = formatBRL(totalLucro);

        sincronizarFiltroAnos(extrairPagamentosDoLog(DADOS_BRUTOS));
        atualizarAlertasEProximoMes(DADOS_BRUTOS);
        renderGraficoMensal(DADOS_BRUTOS);
        atualizarGraficoFiltro();
        renderTabela(DADOS_BRUTOS);
        renderLogs(DADOS_BRUTOS);
        renderRelatoriosInternos(DADOS_BRUTOS);
        return true;
    } catch (e) {
        console.error("Erro no carregamento:", e);
        return false;
    } finally {
        if (btnReload) btnReload.innerText = "🔄";
        travarInterface(false);
    }
}

// ==========================================
// MÊS SEGUINTE & ALERTAS
// ==========================================
function atualizarAlertasEProximoMes(rows) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const proxDataRef = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
    const proxMes = proxDataRef.getMonth();
    const proxAno = proxDataRef.getFullYear();

    const nomesMesesLongos = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

    let atrasadosQtd = 0;
    let atrasadosTotal = 0;
    const itensProxMes = [];

    rows.forEach(row => {
        const saldo = limparValorParaEnvio(row[6]);
        const concluido = row[12] === "Concluído" || saldo <= 0;
        if (concluido) return;

        const venc = converterData(row[7]);
        venc.setHours(0, 0, 0, 0);

        if (venc < hoje) {
            atrasadosQtd++;
            atrasadosTotal += saldo;
        }

        if (venc.getMonth() === proxMes && venc.getFullYear() === proxAno) {
            const parcela = limparValorParaEnvio(row[8]) || saldo;
            const prevista = Math.min(parcela, saldo);
            itensProxMes.push({
                idx: row[row.length - 1],
                nome: row[0] || "",
                item: row[2] || "",
                vencStr: row[7] || "",
                saldoStr: row[6] || formatBRL(saldo),
                prevista
            });
        }
    });

    const alertaEl = document.getElementById('alerta-atraso');
    const alertaTxt = document.getElementById('alerta-atraso-txt');
    if (alertaEl && alertaTxt) {
        if (atrasadosQtd > 0) {
            alertaTxt.innerText = `⚠️ ${atrasadosQtd} cliente(s) em atraso — Saldo vencido: ${formatBRL(atrasadosTotal)}`;
            alertaEl.classList.remove('hidden');
        } else {
            alertaEl.classList.add('hidden');
        }
    }

    const totalProx = itensProxMes.reduce((acc, i) => acc + i.prevista, 0);
    document.getElementById('st-prox-mes').innerText = formatBRL(totalProx);
    document.getElementById('st-prox-qtd').innerText = `${itensProxMes.length} vencimento(s)`;

    document.getElementById('prox-mes-titulo').innerText = `Pagamentos — ${nomesMesesLongos[proxMes]}/${proxAno}`;
    document.getElementById('prox-mes-total').innerText = formatBRL(totalProx);

    const tbodyProx = document.getElementById('lista-prox-mes');
    if (tbodyProx) {
        if (itensProxMes.length === 0) {
            tbodyProx.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-500">Nenhum vencimento previsto para ${nomesMesesLongos[proxMes]}.</td></tr>`;
        } else {
            tbodyProx.innerHTML = itensProxMes.map(i => `
                <tr class="hover:bg-slate-800/40">
                    <td class="p-4 font-bold text-blue-400 cursor-pointer" onclick="abrirModalEditar(${i.idx})">${escapeHtml(i.nome)}</td>
                    <td class="p-4 text-slate-300">${escapeHtml(i.item)}</td>
                    <td class="p-4 font-bold text-amber-300">${escapeHtml(i.vencStr)}</td>
                    <td class="p-4 font-black text-emerald-400">${formatBRL(i.prevista)}</td>
                    <td class="p-4 text-red-400 font-bold">${escapeHtml(i.saldoStr)}</td>
                    <td class="p-4 text-center">
                        <button onclick="abrirPag(${i.idx})" class="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl text-[10px] font-black uppercase">Receber</button>
                    </td>
                </tr>
            `).join('');
        }
    }
}

// ==========================================
// TABELA, FILTROS & ORDENAÇÃO
// ==========================================
function aplicarFiltroRapido(filtro) {
    FILTRO_RAPIDO_ATUAL = filtro;
    document.querySelectorAll('.chip-filtro').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filtro === filtro);
    });
    switchTab('dash');
    renderTabela(DADOS_BRUTOS);
}

function renderTabela(rows) {
    const busca = (document.getElementById('busca')?.value || "").toLowerCase().trim();
    const ordenacao = document.getElementById('ordenacaoTabela')?.value || "vencimento";
    const lista = document.getElementById('lista');
    if (!lista) return;

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const proxRef = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);

    const filtrados = rows.filter(r => {
        const saldo = limparValorParaEnvio(r[6]);
        const bruto = limparValorParaEnvio(r[4]);
        const concluido = r[12] === "Concluído" || (bruto > 0 && saldo <= 0);
        const nome = (r[0] || "").toLowerCase();
        const item = (r[2] || "").toLowerCase();
        const venc = converterData(r[7]);
        venc.setHours(0, 0, 0, 0);

        if (busca && !nome.includes(busca) && !item.includes(busca)) return false;

        switch (FILTRO_RAPIDO_ATUAL) {
            case 'atrasados': return !concluido && venc < hoje;
            case 'mes_atual': return !concluido && venc.getMonth() === hoje.getMonth() && venc.getFullYear() === hoje.getFullYear();
            case 'prox_mes': return !concluido && venc.getMonth() === proxRef.getMonth() && venc.getFullYear() === proxRef.getFullYear();
            case 'quitados': return concluido;
            case 'todos': return true;
            case 'ativos':
            default: return !concluido;
        }
    });

    filtrados.sort((a, b) => {
        if (ordenacao === 'saldo_desc') return limparValorParaEnvio(b[6]) - limparValorParaEnvio(a[6]);
        if (ordenacao === 'lucro_desc') return limparValorParaEnvio(b[15]) - limparValorParaEnvio(a[15]);
        return converterData(a[7]) - converterData(b[7]);
    });

    if (filtrados.length === 0) {
        lista.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-500 text-xs">Nenhum registro encontrado para este filtro.</td></tr>`;
        return;
    }

    lista.innerHTML = filtrados.map(row => {
        const idxReal = row[row.length - 1];
        const dataVenc = converterData(row[7]);
        dataVenc.setHours(0, 0, 0, 0);

        const saldoNum = limparValorParaEnvio(row[6]);
        const brutoNum = limparValorParaEnvio(row[4]);
        const concluido = row[12] === "Concluído" || (brutoNum > 0 && saldoNum <= 0);
        const pctPago = brutoNum > 0 ? Math.max(0, Math.min(100, Math.round(((brutoNum - saldoNum) / brutoNum) * 100))) : 0;

        const diffDias = Math.floor((dataVenc.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
        let corData = "text-blue-400";
        let statusIcon = "";
        let rowClass = "";
        let badgeAtraso = "";

        if (!concluido) {
            if (diffDias < 0) {
                corData = "text-red-500 font-extrabold";
                statusIcon = "⚠️ ";
                rowClass = "bg-red-950/20 border-l-4 border-l-red-500 atrasado-row";
                badgeAtraso = `<span class="text-[9px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded-md font-bold uppercase ml-2">Atrasado (${Math.abs(diffDias)}d)</span>`;
            } else if (diffDias <= 3) {
                corData = "text-orange-500 font-extrabold";
                statusIcon = "🕒 ";
            }
        } else {
            corData = "text-emerald-400";
            badgeAtraso = `<span class="text-[9px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-md font-bold uppercase ml-2">Quitado</span>`;
        }

        const telefone = (row[3] || "").toString().replace(/\D/g, '');
        const lucroVal = formatBRL(limparValorParaEnvio(row[15]));

        return `<tr class="${rowClass} border-b border-slate-800/50 hover:bg-slate-900/60 transition-colors">
            <td class="p-5 font-bold text-sm client-click cursor-pointer" onclick="abrirModalEditar(${idxReal})">
                <div class="text-blue-400 hover:underline flex flex-col items-start">
                    <div class="flex items-center flex-wrap">
                        <span class="font-extrabold text-base">${escapeHtml(row[0])}</span>
                        ${badgeAtraso}
                    </div>
                    <span class="text-[10px] text-slate-500 font-normal">${escapeHtml(row[3] || '')}</span>
                </div>
            </td>
            <td class="p-5 text-xs text-slate-400">${escapeHtml(row[2] || '')}</td>
            <td class="p-5 text-xs">
                <div class="font-bold ${concluido ? 'text-emerald-400' : 'text-red-400'}">${escapeHtml(row[6] || formatBRL(saldoNum))}</div>
                <div class="w-24 h-1.5 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                    <div class="h-full bg-emerald-500" style="width:${pctPago}%"></div>
                </div>
                <span class="text-[9px] text-slate-500">${pctPago}% pago</span>
            </td>
            <td class="p-5 text-xs font-black ${corData}">${statusIcon}${escapeHtml(row[7] || '')}</td>
            <td class="p-5 text-xs font-black text-emerald-400">${escapeHtml(lucroVal)}</td>
            <td class="p-5 text-center">
                <div class="flex items-center justify-center gap-1.5">
                    <button onclick="abrirPag(${idxReal})" class="bg-blue-600 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase text-white hover:bg-blue-500 shadow-md transition-all active:scale-95">Receber</button>
                    <button onclick="copiarResumoCliente(${idxReal})" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 p-2 rounded-xl text-xs transition-all active:scale-95" title="Copiar resumo + PIX">📋</button>
                    ${telefone ? `<button onclick="enviarWhatsAppPorIdx(${idxReal})" class="bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-400 border border-emerald-500/30 p-2 rounded-xl text-xs transition-all active:scale-95" title="Enviar Lembrete WhatsApp">💬</button>` : ''}
                </div>
            </td>
        </tr>`;
    }).join('');
}

function copiarResumoCliente(idx) {
    const row = DADOS_BRUTOS.find(r => r[r.length - 1] === idx);
    if (!row) return;
    const resumo = `Cliente: ${row[0] || ''}\nItem: ${row[2] || ''}\nSaldo: ${row[6] || ''}\nVencimento: ${row[7] || ''}\n\n${TEXTO_PIX_PADRAO}`;
    copiarTexto(resumo, "Resumo + PIX copiados!");
}

function enviarWhatsAppPorIdx(idx) {
    const row = DADOS_BRUTOS.find(r => r[r.length - 1] === idx);
    if (!row) return;
    let numLimpo = (row[3] || "").toString().replace(/\D/g, '');
    if (!numLimpo) return;
    if (!numLimpo.startsWith('55')) numLimpo = '55' + numLimpo;

    const msg = `Olá, *${row[0]}*! Tudo bem?\n\nPassando para lembrar sobre o pendente do *${row[2] || 'serviço'}* no valor de *${row[6] || ''}* com vencimento em *${row[7] || ''}*.\n\n${TEXTO_PIX_PADRAO}\n\nCaso já tenha efetuado o pagamento, desconsidere. Obrigado!`;
    window.open(`https://api.whatsapp.com/send?phone=${numLimpo}&text=${encodeURIComponent(msg)}`, '_blank');
}

function renderLogs(rows) {
    const busca = (document.getElementById('busca')?.value || "").toLowerCase();
    const container = document.getElementById('logList');
    if (!container) return;

    const clientesComLogs = rows.filter(r => (r[17] && r[17].toString().trim() !== "") || r[12] === "Concluído");

    container.innerHTML = clientesComLogs.slice().reverse().map(r => {
        const saldoNum = limparValorParaEnvio(r[6]);
        const isConcluido = r[12] === "Concluído" || saldoNum <= 0;
        const itensLog = (r[17] || "").split('|').map(p => p.trim()).filter(Boolean).reverse();
        if (busca && !(r[0] || "").toLowerCase().includes(busca)) return "";
        const idxReal = r[r.length - 1];

        return `<div class="bg-slate-900 p-5 rounded-3xl border border-slate-800 border-l-4 ${isConcluido ? 'border-l-emerald-500' : 'border-l-blue-600'}">
            <div class="flex justify-between items-start mb-4">
                <div class="truncate">
                    <h4 class="text-white font-black uppercase text-xs italic">${escapeHtml(r[0])}</h4>
                    <p class="text-[9px] text-slate-500 font-bold uppercase">${escapeHtml(r[2])}</p>
                </div>
                <div class="flex items-center gap-2">
                    ${isConcluido ? '<span class="text-[8px] bg-emerald-500/10 text-emerald-500 px-2 py-1 rounded-lg font-black">QUITADO</span>' : ''}
                    <button onclick="gerarComprovante(${idxReal})" class="text-[9px] bg-slate-800 px-3 py-1 rounded-full font-bold hover:bg-slate-700">📄 Recibo</button>
                </div>
            </div>
            <div class="text-[11px] text-slate-400 font-mono bg-slate-950 p-4 rounded-2xl border border-slate-800/50 space-y-2 max-h-40 overflow-y-auto">
                ${itensLog.length ? itensLog.map((p, i) => `<div class="${i === 0 ? 'text-emerald-400 font-bold' : ''} py-1 border-b border-slate-800 last:border-0">${escapeHtml(p)}</div>`).join('') : '<div class="text-slate-600 italic">Sem registros</div>'}
            </div>
        </div>`;
    }).join('');
}

// ==========================================
// GRÁFICOS + CLIQUE SINCRONIZADO + EXTRATO
// ==========================================
function renderGraficoMensal(rows) {
    const ctx = document.getElementById('graficoMensal');
    if (!ctx) return;

    const nomesMeses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const hoje = new Date();
    const mesesArray = [];

    for (let i = 5; i >= 0; i--) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        mesesArray.push({
            mes: d.getMonth(),
            ano: d.getFullYear(),
            label: `${nomesMeses[d.getMonth()]}/${d.getFullYear().toString().slice(-2)}`,
            faturamento: 0,
            qtd: 0
        });
    }

    const eventos = extrairPagamentosDoLog(rows);
    eventos.forEach(ev => {
        const alvo = mesesArray.find(m => m.mes === ev.mes && m.ano === ev.ano);
        if (alvo) {
            alvo.faturamento += ev.valor;
            alvo.qtd++;
        }
    });

    const total6m = mesesArray.reduce((acc, m) => acc + m.faturamento, 0);
    const badge = document.getElementById('total-6m-badge');
    if (badge) badge.innerText = formatBRL(total6m);

    const gridResumo = document.getElementById('resumo-6-meses');
    if (gridResumo) {
        gridResumo.innerHTML = mesesArray.map(m => `
            <div onclick="selecionarMesNoFiltro(${m.ano}, ${m.mes})" class="cursor-pointer bg-slate-950/80 hover:border-blue-500/50 border border-slate-800/80 px-3 py-2 rounded-xl flex justify-between items-center transition-colors">
                <span class="text-slate-400 font-bold">${m.label}</span>
                <span class="text-blue-300 font-black">${formatBRL(m.faturamento)}</span>
            </div>
        `).join('');
    }

    if (meuGraficoMensal) meuGraficoMensal.destroy();
    meuGraficoMensal = new Chart(ctx.getContext('2d'), {
        type: 'bar',
        data: {
            labels: mesesArray.map(m => m.label),
            datasets: [{
                label: 'Recebido',
                data: mesesArray.map(m => m.faturamento),
                backgroundColor: '#3b82f6',
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            onClick: (_event, elements) => {
                if (elements && elements.length > 0) {
                    const escolhido = mesesArray[elements[0].index];
                    if (escolhido) selecionarMesNoFiltro(escolhido.ano, escolhido.mes);
                }
            },
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
                x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } }
            }
        }
    });
}

function selecionarMesNoFiltro(ano, mesIdx) {
    const selAno = document.getElementById('filtroAnoGrafico');
    const selMes = document.getElementById('filtroMesGrafico');
    if (selAno) selAno.value = String(ano);
    if (selMes) selMes.value = String(mesIdx);
    atualizarGraficoFiltro();
    showToast(`Extrato atualizado: ${String(mesIdx + 1).padStart(2, '0')}/${ano}`);
}

function atualizarGraficoFiltro() {
    const ctx = document.getElementById('graficoFiltro');
    if (!ctx) return;

    const anoSelecionado = parseInt(document.getElementById('filtroAnoGrafico')?.value || new Date().getFullYear(), 10);
    const mesSelecionado = document.getElementById('filtroMesGrafico')?.value || "TODOS";
    const nomesMeses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

    const eventos = extrairPagamentosDoLog(DADOS_BRUTOS);
    let labels = [];
    let valores = [];
    let eventosFiltrados = [];

    if (mesSelecionado === "TODOS") {
        labels = nomesMeses;
        valores = new Array(12).fill(0);
        eventosFiltrados = eventos.filter(e => e.ano === anoSelecionado);
        eventosFiltrados.forEach(e => {
            if (e.mes >= 0 && e.mes < 12) valores[e.mes] += e.valor;
        });
    } else {
        const mesIdx = parseInt(mesSelecionado, 10);
        const diasNoMes = new Date(anoSelecionado, mesIdx + 1, 0).getDate();
        labels = Array.from({ length: diasNoMes }, (_, i) => `${i + 1}`);
        valores = new Array(diasNoMes).fill(0);
        eventosFiltrados = eventos.filter(e => e.ano === anoSelecionado && e.mes === mesIdx);
        eventosFiltrados.forEach(e => {
            if (e.dia >= 1 && e.dia <= diasNoMes) valores[e.dia - 1] += e.valor;
        });
    }

    const totalPeriodo = eventosFiltrados.reduce((acc, e) => acc + e.valor, 0);
    const badge = document.getElementById('total-filtro-badge');
    if (badge) badge.innerText = formatBRL(totalPeriodo);

    const extratoEl = document.getElementById('extrato-periodo');
    if (extratoEl) {
        if (eventosFiltrados.length === 0) {
            extratoEl.innerHTML = `<p class="text-slate-500 italic">Nenhuma entrada registrada neste período.</p>`;
        } else {
            extratoEl.innerHTML = eventosFiltrados.map(e => `
                <div class="flex justify-between items-center bg-slate-950/70 px-3 py-2 rounded-xl border border-slate-800/60">
                    <div class="truncate pr-2">
                        <span class="font-bold text-slate-200">${escapeHtml(e.nome)}</span>
                        <span class="text-[10px] text-slate-500 ml-1">${String(e.dia).padStart(2, '0')}/${String(e.mes + 1).padStart(2, '0')}/${e.ano}</span>
                    </div>
                    <span class="font-black text-emerald-400 shrink-0">${formatBRL(e.valor)}</span>
                </div>
            `).join('');
        }
    }

    if (meuGraficoFiltro) meuGraficoFiltro.destroy();
    meuGraficoFiltro = new Chart(ctx.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Faturamento',
                data: valores,
                backgroundColor: '#a855f7',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
                x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 9 } } }
            }
        }
    });
}

// ==========================================
// RELATÓRIOS INTERNOS & FILTRO POR CLIENTE
// ==========================================
function popularFiltroClienteRelatorio(rows) {
    const sel = document.getElementById('rel-filtro-cliente');
    if (!sel) return;
    const valorAtual = sel.value || "TODOS";
    const nomes = Array.from(new Set(rows.map(r => (r[0] || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    sel.innerHTML = `<option value="TODOS">Todos os clientes</option>` + nomes.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    sel.value = nomes.includes(valorAtual) ? valorAtual : "TODOS";
    renderResumoClienteRelatorio();
}

function renderResumoClienteRelatorio() {
    const sel = document.getElementById('rel-filtro-cliente');
    const card = document.getElementById('rel-card-cliente');
    if (!sel || !card) return;

    const escolhido = sel.value;
    const base = escolhido === "TODOS" ? DADOS_BRUTOS : DADOS_BRUTOS.filter(r => (r[0] || "").trim() === escolhido);

    const bruto = base.reduce((acc, r) => acc + limparValorParaEnvio(r[4]), 0);
    const recebido = base.reduce((acc, r) => acc + limparValorParaEnvio(r[5]), 0);
    const saldo = base.reduce((acc, r) => acc + limparValorParaEnvio(r[6]), 0);
    const lucro = base.reduce((acc, r) => acc + limparValorParaEnvio(r[15]), 0);

    card.innerHTML = `
        <div class="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl">
            <p class="text-[10px] uppercase text-slate-400 font-bold">Bruto (${base.length} reg.)</p>
            <p class="text-base font-black text-blue-400 mt-1">${formatBRL(bruto)}</p>
        </div>
        <div class="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl">
            <p class="text-[10px] uppercase text-slate-400 font-bold">Total Pago</p>
            <p class="text-base font-black text-emerald-400 mt-1">${formatBRL(recebido)}</p>
        </div>
        <div class="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl">
            <p class="text-[10px] uppercase text-slate-400 font-bold">Saldo Pendente</p>
            <p class="text-base font-black text-red-400 mt-1">${formatBRL(saldo)}</p>
        </div>
        <div class="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl">
            <p class="text-[10px] uppercase text-slate-400 font-bold">Lucro Estimado</p>
            <p class="text-base font-black text-purple-400 mt-1">${formatBRL(lucro)}</p>
        </div>
    `;
}

function renderRelatoriosInternos(rows) {
    popularFiltroClienteRelatorio(rows);

    let lucroRealizado = 0;
    let lucroPendente = 0;
    let totalBruto = 0;
    let totalSaldoAberto = 0;
    let vencidosQtd = 0;

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    rows.forEach(r => {
        const bruto = limparValorParaEnvio(r[4]);
        const saldo = limparValorParaEnvio(r[6]);
        const lucro = limparValorParaEnvio(r[15]);
        const concluido = r[12] === "Concluído" || (bruto > 0 && saldo <= 0);
        const venc = converterData(r[7]);
        venc.setHours(0, 0, 0, 0);

        totalBruto += bruto;
        if (!concluido) {
            totalSaldoAberto += saldo;
            if (venc < hoje) vencidosQtd++;
        }

        const pctPago = bruto > 0 ? Math.max(0, Math.min(1, (bruto - saldo) / bruto)) : (concluido ? 1 : 0);
        lucroRealizado += lucro * pctPago;
        lucroPendente += lucro * (1 - pctPago);
    });

    const inadPct = totalBruto > 0 ? ((totalSaldoAberto / totalBruto) * 100).toFixed(1) : "0.0";

    document.getElementById('rel-lucro-realizado').innerText = formatBRL(lucroRealizado);
    document.getElementById('rel-lucro-pendente').innerText = formatBRL(lucroPendente);
    document.getElementById('rel-inadimplencia').innerText = `${inadPct}%`;
    document.getElementById('rel-inadimplencia-sub').innerText = `${vencidosQtd} cliente(s) vencido(s)`;

    const nomesMeses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const eventos = extrairPagamentosDoLog(rows);
    const meses6 = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        const mes = d.getMonth();
        const ano = d.getFullYear();
        const evs = eventos.filter(e => e.mes === mes && e.ano === ano);
        meses6.push({
            label: `${nomesMeses[mes]}/${ano}`,
            qtd: evs.length,
            total: evs.reduce((acc, x) => acc + x.valor, 0)
        });
    }

    const tbody6m = document.getElementById('rel-tabela-6m');
    if (tbody6m) {
        tbody6m.innerHTML = meses6.map(m => `
            <tr>
                <td class="py-2.5 font-bold text-slate-200">${m.label}</td>
                <td class="py-2.5 text-center text-slate-400">${m.qtd}</td>
                <td class="py-2.5 text-right font-black text-emerald-400">${formatBRL(m.total)}</td>
            </tr>
        `).join('');
    }

    const rankingEl = document.getElementById('rel-ranking-clientes');
    if (rankingEl) {
        const top = rows
            .map(r => ({ nome: r[0] || "", item: r[2] || "", saldo: limparValorParaEnvio(r[6]) }))
            .filter(x => x.saldo > 0)
            .sort((a, b) => b.saldo - a.saldo)
            .slice(0, 8);

        rankingEl.innerHTML = top.length ? top.map((c, idx) => `
            <div class="flex justify-between items-center bg-slate-950/70 px-4 py-2.5 rounded-2xl border border-slate-800/70">
                <div>
                    <span class="text-slate-500 font-black mr-2">#${idx + 1}</span>
                    <span class="font-bold text-white">${escapeHtml(c.nome)}</span>
                    <span class="text-[10px] text-slate-500 ml-2">${escapeHtml(c.item)}</span>
                </div>
                <span class="font-black text-red-400">${formatBRL(c.saldo)}</span>
            </div>
        `).join('') : `<p class="text-slate-500 italic">Nenhum saldo pendente.</p>`;
    }
}

// ==========================================
// MODAIS: EDITAR, PAGAR, NOVO, RECIBO
// ==========================================
function abrirModalEditar(idx) {
    if (bloqueado) return;
    const cliente = DADOS_BRUTOS.find(r => r[r.length - 1] === idx);
    if (!cliente) return;

    clienteEditandoIndex = idx;
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };

    setVal('edit_nome', cliente[0] || '');
    setVal('edit_tel', cliente[3] || '');
    setVal('edit_item', cliente[2] || '');
    setVal('edit_valor', cliente[4] || '');

    const numLucro = limparValorParaEnvio(cliente[15]);
    setVal('edit_lucro', numLucro ? numLucro.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
    setVal('edit_obs', cliente[11] || '');

    if (cliente[7]) {
        const d = converterData(cliente[7]);
        setVal('edit_data_pag', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    } else {
        setVal('edit_data_pag', '');
    }

    const histEl = document.getElementById('edit_historico_logs');
    if (histEl) {
        const itens = (cliente[17] || "").split('|').map(p => p.trim()).filter(Boolean).reverse();
        histEl.innerHTML = itens.length
            ? itens.map(p => `<div class="py-1 border-b border-slate-800/80 last:border-0">${escapeHtml(p)}</div>`).join('')
            : `<div class="text-slate-600 italic">Sem registros anteriores.</div>`;
    }

    document.getElementById('modalEditar')?.classList.remove('hidden');
}

function fecharEditar() {
    if (!bloqueado) document.getElementById('modalEditar')?.classList.add('hidden');
}

async function salvarEdicaoCliente() {
    if (bloqueado) return;
    const nomeVal = document.getElementById('edit_nome')?.value;
    if (!nomeVal) return alert("Preencha o Nome.");

    document.getElementById('modalEditar')?.classList.add('hidden');
    travarInterface(true);

    try {
        await api({
            action: "editar",
            indexPlanilha: Number(clienteEditandoIndex),
            nome: nomeVal,
            tel: document.getElementById('edit_tel')?.value || '',
            item: document.getElementById('edit_item')?.value || '',
            valor: limparValorParaEnvio(document.getElementById('edit_valor')?.value),
            lucro: limparValorParaEnvio(document.getElementById('edit_lucro')?.value),
            proximoVencimento: document.getElementById('edit_data_pag')?.value || '',
            obs: document.getElementById('edit_obs')?.value || ''
        });
        showToast("Cliente Atualizado!");
        await carregar();
    } catch (e) {
        showToast("Erro ao atualizar", true);
        await carregar();
    } finally {
        travarInterface(false);
    }
}

function abrirPag(idx) {
    if (bloqueado) return;
    indexPlanilhaGlobal = idx;
    const item = DADOS_BRUTOS.find(r => r[r.length - 1] === idx);
    if (!item) return;

    document.getElementById('pagNome').innerText = item[0];
    document.getElementById('pagInfoParcela').innerText = `VALOR DA PARCELA: ${item[8]}`;
    document.getElementById('pagRestante').innerText = `SALDO TOTAL: ${item[6]}`;
    saldoDevedorGlobal = (item[6] || "0,00").toString().replace("R$", "").replace(/\s/g, "").trim();

    const vPagoEl = document.getElementById('vPago');
    if (vPagoEl) vPagoEl.value = (item[8] || saldoDevedorGlobal).toString().replace("R$", "").replace(/\s/g, "").trim();
    document.getElementById('modalPag')?.classList.remove('hidden');
}

function preencherValorTotal() {
    if (bloqueado) return;
    const vPagoEl = document.getElementById('vPago');
    if (vPagoEl) vPagoEl.value = saldoDevedorGlobal;
}

function fecharModalPag() {
    if (!bloqueado) document.getElementById('modalPag')?.classList.add('hidden');
}

async function confirmarPagamento() {
    const valorInputEl = document.getElementById('vPago');
    if (!valorInputEl || bloqueado || !valorInputEl.value) return;

    const ok = await confirmarAcaoDark(`Confirmar o recebimento de R$ ${valorInputEl.value}?`, "Baixa de pagamento");
    if (!ok) return;

    const valorParaAPI = limparValorParaEnvio(valorInputEl.value);
    document.getElementById('modalPag')?.classList.add('hidden');
    travarInterface(true);

    try {
        await api({ action: "pagar", indexPlanilha: indexPlanilhaGlobal, valorPago: valorParaAPI });
        showToast("Pagamento registrado!");
        await carregar();
    } catch (e) {
        showToast("Erro ao processar", true);
        await carregar();
    } finally {
        travarInterface(false);
    }
}

function limparFormularioNovo() {
    ['n_nome', 'n_tel', 'n_item', 'n_valor', 'n_lucro', 'n_entrada', 'n_val_parc', 'n_obs'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const selParc = document.getElementById('n_parc');
    if (selParc) selParc.value = '1';
}

function abrirNovo() {
    if (bloqueado) return;
    limparFormularioNovo();
    const dataPagEl = document.getElementById('n_data_pag');
    if (dataPagEl) dataPagEl.valueAsDate = new Date();
    document.getElementById('modalNovo')?.classList.remove('hidden');
}

function fecharNovo() {
    if (!bloqueado) document.getElementById('modalNovo')?.classList.add('hidden');
}

async function salvarNovoCliente() {
    if (bloqueado) return;
    const nomeVal = document.getElementById('n_nome')?.value;
    const valorVal = document.getElementById('n_valor')?.value;
    if (!nomeVal || !valorVal) return alert("Preencha Nome e Valor.");

    const ok = await confirmarAcaoDark("Confirmar cadastro do novo cliente?", "Novo cadastro");
    if (!ok) return;

    document.getElementById('modalNovo')?.classList.add('hidden');
    travarInterface(true);

    try {
        await api({
            action: "adicionar",
            nome: nomeVal,
            tel: document.getElementById('n_tel')?.value || '',
            item: document.getElementById('n_item')?.value || '',
            valor: limparValorParaEnvio(valorVal),
            lucro: limparValorParaEnvio(document.getElementById('n_lucro')?.value),
            entrada: limparValorParaEnvio(document.getElementById('n_entrada')?.value) || 0,
            valorParcela: limparValorParaEnvio(document.getElementById('n_val_parc')?.value) || 0,
            parcelas: document.getElementById('n_parc')?.value || '1',
            dataPrimeiroPag: document.getElementById('n_data_pag')?.value || '',
            obs: document.getElementById('n_obs')?.value || ''
        });
        showToast("Cliente Cadastrado!");
        limparFormularioNovo();
        await carregar();
    } catch (e) {
        showToast("Erro ao cadastrar", true);
        await carregar();
    } finally {
        travarInterface(false);
    }
}

function gerarComprovante(idx) {
    if (bloqueado) return;
    const d = DADOS_BRUTOS.find(r => r[r.length - 1] === idx);
    if (!d) return;

    document.getElementById('compNome').innerText = d[0];
    document.getElementById('compItem').innerText = d[2];
    document.getElementById('compRecebido').innerText = d[5];
    document.getElementById('compRestante').innerText = d[6];

    const listEl = document.getElementById('compListaLogs');
    if (listEl) {
        listEl.innerHTML = (d[17] || "").split('|').reverse()
            .map(l => l.trim() ? `<div class="border-b border-slate-100 py-1 last:border-0">${escapeHtml(l.trim())}</div>` : '')
            .join('');
    }
    document.getElementById('modalComprovante')?.classList.remove('hidden');
}

function fecharComprovante() {
    document.getElementById('modalComprovante')?.classList.add('hidden');
}

// ==========================================
// NAVEGAÇÃO E SESSÃO
// ==========================================
function switchTab(t) {
    if (bloqueado) return;
    ['dash', 'prox', 'rel', 'logs'].forEach(tab => {
        const el = document.getElementById(`tab-${tab}`);
        if (el) el.classList.toggle('hidden', tab !== t);
    });

    const mapNav = { dash: 'nav-dash', prox: 'nav-prox', rel: 'nav-rel', logs: 'btnHist' };
    Object.entries(mapNav).forEach(([key, id]) => {
        const btn = document.getElementById(id);
        if (btn) btn.classList.toggle('active', key === t);
    });
}

function filtrarTudo() {
    renderTabela(DADOS_BRUTOS);
    renderLogs(DADOS_BRUTOS);
}

function fazerLogout() {
    if (bloqueado) return;
    SENHA_USUARIO = "";
    clearTimeout(tempoInatividade);
    const campoSenha = document.getElementById('input-senha');
    if (campoSenha) campoSenha.value = "";
    document.getElementById('login-screen')?.classList.remove('hidden');
    document.getElementById('main-app')?.classList.add('hidden');
}
