// =====================================================
//  cv-analysis.js — Municipalidad de Yau
// =====================================================

let keywordsPuesto      = [];
let candidatosAnalizados = [];

// ── TOAST ─────────────────────────────────────────────
function toast(msg, tipo = 'default') {
    const prev = document.querySelector('.toast');
    if (prev) prev.remove();

    const colores = { success: 'var(--green)', error: 'var(--red)', default: 'var(--accent)' };
    const el = document.createElement('div');
    el.className = 'toast';
    el.style.borderLeftColor = colores[tipo] || colores.default;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3500);
}

// ── ESTADO DE BOTÓN ────────────────────────────────────
function setBtnLoading(id, loading, label) {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (loading) {
        btn.dataset.orig = btn.innerHTML;
        btn.innerHTML    = `<span class="spinner"></span> ${label}`;
        btn.disabled     = true;
    } else {
        btn.innerHTML = btn.dataset.orig || btn.innerHTML;
        btn.disabled  = false;
    }
}

// ── ESTADÍSTICAS ───────────────────────────────────────
function actualizarEstadisticas() {
    const total = candidatosAnalizados.length;
    const recs  = candidatosAnalizados.filter(c => c.recomendado).length;
    const prom  = total > 0
        ? Math.round(candidatosAnalizados.reduce((s, c) => s + c.puntaje, 0) / total)
        : null;

    document.getElementById('statTotal').textContent = total;
    document.getElementById('statRec').textContent   = recs;
    document.getElementById('statAvg').textContent   = prom !== null ? `${prom}%` : '—';

    try {
        localStorage.setItem('cvAnalizados', JSON.stringify(candidatosAnalizados));
        localStorage.setItem('totalCVs', total);
    } catch (_) {}
}

// ── ANALIZAR PUESTO ────────────────────────────────────
async function analizarPuesto() {
    const titulo      = document.getElementById('puestoTitulo').value.trim();
    const descripcion = document.getElementById('descripcionPuesto').value.trim();

    if (!descripcion) { toast('Ingrese la descripción del puesto.', 'error'); return; }

    setBtnLoading('btnAnalizar', true, 'Extrayendo keywords…');

    try {
        const res = await fetch('/api/extract-keywords', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ texto: `${titulo} ${descripcion}`, tipo: 'puesto' })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data     = await res.json();
        keywordsPuesto = data.keywords;
        renderKeywords();
        toast(`✅ ${keywordsPuesto.length} keywords extraídas del puesto.`, 'success');

    } catch (e) {
        console.error(e);
        toast('Error al conectar con el servidor.', 'error');
    } finally {
        setBtnLoading('btnAnalizar', false);
    }
}

function renderKeywords() {
    const c = document.getElementById('keywordsPuestoContainer');
    if (!keywordsPuesto.length) { c.innerHTML = ''; return; }
    c.innerHTML = `
        <div class="keywords-wrap">
            <div class="kw-section-label">Keywords extraídas (${keywordsPuesto.length})</div>
            ${keywordsPuesto.map(k => `<span class="kw-badge">${k}</span>`).join('')}
        </div>`;
}

// ── ANALIZAR CVs ───────────────────────────────────────
async function analizarCVs() {
    const files = document.getElementById('cvs').files;
    if (!files.length)          { toast('Seleccione al menos un currículo.', 'error'); return; }
    if (!keywordsPuesto.length) { toast('Primero extraiga las keywords del puesto.', 'error'); return; }

    setBtnLoading('btnCVs', true, `Analizando ${files.length} archivo(s)…`);
    candidatosAnalizados = [];

    for (const file of Array.from(files)) {
        const texto     = await extraerTextoDeArchivo(file);
        const resultado = calcularPuntajeML(texto, keywordsPuesto);
        candidatosAnalizados.push({
            nombre:              file.name.replace(/\.[^/.]+$/, ''),
            puntaje:             resultado.puntaje,
            keywordsEncontradas: resultado.keywordsEncontradas,
            recomendado:         resultado.puntaje >= 60,
            experiencia:         resultado.experiencia,
            habilidades:         resultado.habilidades
        });
    }

    candidatosAnalizados.sort((a, b) => b.puntaje - a.puntaje);
    actualizarEstadisticas();
    mostrarResultados();
    setBtnLoading('btnCVs', false);
    toast(`✅ ${candidatosAnalizados.length} currículos analizados.`, 'success');
}

// ── EXTRAER TEXTO ──────────────────────────────────────
function extraerTextoDeArchivo(file) {
    return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = async e => {
            try {
                const res    = await fetch('/api/extract-text', {
                    method:  'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body:    JSON.stringify({ file: e.target.result, filename: file.name, tipo: file.type })
                });
                const result = await res.json();
                resolve(result.texto || '');
            } catch { resolve(''); }
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
    });
}

// ── SCORING ────────────────────────────────────────────
function calcularPuntajeML(texto, keywords) {
    const txt   = texto.toLowerCase();
    const found = [];
    let puntaje = 0;

    for (const kw of keywords) {
        const matches = txt.match(new RegExp(kw.toLowerCase(), 'gi'));
        if (matches) {
            found.push(kw);
            puntaje += 15 + Math.min(matches.length - 1, 3) * 5;
        }
    }

    const exp = extraerAñosExperiencia(txt);
    puntaje  += exp * 5;

    const skills       = ['javascript','python','java','react','node','sql','aws','docker','excel','autocad'];
    const foundSkills  = skills.filter(s => txt.includes(s));
    puntaje           += foundSkills.length * 3;

    return {
        puntaje:             Math.min(100, Math.round(puntaje)),
        keywordsEncontradas: found,
        experiencia:         exp,
        habilidades:         foundSkills
    };
}

function extraerAñosExperiencia(txt) {
    const patrones = [
        /(\d+)\+?\s*años?\s+de\s+experiencia/i,
        /experiencia\s+de\s+(\d+)\s*años?/i,
        /(\d+)\s*años?\s+de\s+experiencia/i
    ];
    for (const p of patrones) {
        const m = txt.match(p);
        if (m) return parseInt(m[1], 10);
    }
    return 0;
}

// ── MOSTRAR RESULTADOS ─────────────────────────────────
function mostrarResultados() {
    const container = document.getElementById('listaCandidatos');
    if (!candidatosAnalizados.length) {
        container.innerHTML = `<div class="empty-state"><div class="illo">📋</div><p>No hay candidatos para mostrar.</p></div>`;
        return;
    }

    container.innerHTML = candidatosAnalizados.map((c, i) => `
        <div class="candidate-card ${c.recomendado ? 'recomendado' : 'no-recomendado'}">
            <div class="rank-num">${i + 1}</div>
            <div>
                <div class="c-name">${c.nombre}</div>
                <div class="c-meta">
                    ${c.keywordsEncontradas.slice(0, 5).map(k => `<span class="meta-tag found">${k}</span>`).join('')}
                    ${c.keywordsEncontradas.length > 5 ? `<span class="meta-tag">+${c.keywordsEncontradas.length - 5} más</span>` : ''}
                    ${!c.keywordsEncontradas.length ? '<span class="meta-tag">Sin keywords</span>' : ''}
                    ${c.experiencia > 0 ? `<span class="meta-tag exp">${c.experiencia} años exp.</span>` : ''}
                </div>
            </div>
            <div class="score-col">
                <div class="score-val">${c.puntaje}<small>%</small></div>
                <div class="score-bar"><div class="score-fill" style="width:${c.puntaje}%"></div></div>
                ${c.recomendado ? '<span class="badge-rec">Recomendado</span>' : ''}
            </div>
        </div>
    `).join('');

    document.getElementById('resultadosCV').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── EXPORTAR ───────────────────────────────────────────
function exportarResultados() {
    if (!candidatosAnalizados.length) { toast('No hay resultados para exportar.', 'error'); return; }

    const fecha = new Date().toLocaleString('es-PE');
    const total = candidatosAnalizados.length;
    const recs  = candidatosAnalizados.filter(c => c.recomendado).length;
    const prom  = Math.round(candidatosAnalizados.reduce((s, c) => s + c.puntaje, 0) / total);

    let txt  = `REPORTE DE SELECCIÓN DE CURRÍCULOS\nMunicipalidad de Yau\n${'─'.repeat(50)}\n`;
    txt += `Fecha:             ${fecha}\nTotal analizados:  ${total}\nRecomendados:      ${recs}\nPuntaje promedio:  ${prom}%\n\n`;
    txt += `DETALLE DE CANDIDATOS\n${'─'.repeat(50)}\n`;

    candidatosAnalizados.forEach((c, i) => {
        txt += `\n${i + 1}. ${c.nombre}\n`;
        txt += `   Puntaje:     ${c.puntaje}%  ${c.recomendado ? '[RECOMENDADO]' : ''}\n`;
        txt += `   Experiencia: ${c.experiencia} año(s)\n`;
        txt += `   Keywords:    ${c.keywordsEncontradas.join(', ') || 'Ninguna'}\n`;
        txt += `   Habilidades: ${c.habilidades.join(', ')        || 'No detectadas'}\n`;
    });

    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), {
        href: url,
        download: `reporte_cv_${new Date().toISOString().slice(0, 10)}.txt`
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('✅ Reporte exportado correctamente.', 'success');
}

// ── INIT ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

    // Restaurar sesión guardada
    try {
        const saved = localStorage.getItem('cvAnalizados');
        if (saved) {
            candidatosAnalizados = JSON.parse(saved);
            if (candidatosAnalizados.length) {
                actualizarEstadisticas();
                mostrarResultados();
            }
        }
    } catch (_) {}

    // Preview de archivos seleccionados
    document.getElementById('cvs')?.addEventListener('change', e => {
        document.getElementById('listaCVs').innerHTML = Array.from(e.target.files).map(f => `
            <div class="file-item">
                <span>📄</span>
                <span>${f.name}</span>
                <span class="file-size">${(f.size / 1024).toFixed(1)} KB</span>
            </div>
        `).join('');
    });
});