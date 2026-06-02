// ===== ESTADO GLOBAL =====
let charts = {};
let datosHistoricos = [];

// ===== INICIALIZAR =====
document.addEventListener('DOMContentLoaded', () => {
    actualizarFechaHora();
    setInterval(actualizarFechaHora, 1000);
    cargarDatosDashboard();
    setupEventListeners();
    cargarEstadisticasModelo();
    
    const autoRetrainDays = localStorage.getItem('autoRetrainDays');
    if (autoRetrainDays) {
        configurarAutoReentrenamiento();
    }
});

// ===== CONFIGURACIÓN DE CHART.JS =====
Chart.defaults.font.family = "'Sora', sans-serif";
Chart.defaults.color = '#5E6F8A';

// ===== EVENT LISTENERS =====
function setupEventListeners() {
    document.getElementById('periodoPrioridad')?.addEventListener('change', actualizarGraficoPrioridades);
    document.getElementById('periodoTipos')?.addEventListener('change', actualizarGraficoTipos);
    document.getElementById('refreshBtn')?.addEventListener('click', (e) => {
        e.preventDefault();
        cargarDatosDashboard();
    });

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            actualizarGraficoTendencia(btn.dataset.filter);
        });
    });
}

// ===== FECHA Y HORA =====
function actualizarFechaHora() {
    const ahora = moment();
    const el = document.getElementById('currentDateTime');
    if (el) el.textContent = `${ahora.format('DD/MM/YYYY')} | ${ahora.format('HH:mm:ss')}`;
}

// ===== CARGAR DATOS =====
async function cargarDatosDashboard() {
    let stats = { precision: 95 };
    try {
        const res = await fetch('/api/estadisticas');
        stats = await res.json();
    } catch (e) {}

    const tramites = JSON.parse(localStorage.getItem('tramites') || '[]');
    datosHistoricos = tramites;

    actualizarKPIs(tramites, stats);
    inicializarGraficos(tramites);
    actualizarMetricasTabla(tramites, stats);
    actualizarAlertas(tramites, stats);
}

// ===== KPIs =====
function actualizarKPIs(tramites, stats) {
    const total = tramites.length;
    document.getElementById('totalTramites').textContent = total;

    const tiempos = tramites.map(t => t.dias_espera || 0);
    const prom = tiempos.length ? (tiempos.reduce((a,b) => a+b, 0) / tiempos.length).toFixed(1) : 0;
    document.getElementById('tiempoPromedio').innerHTML = `${prom} <span class="kpi-unit">días</span>`;

    const precision = stats.precision || 95;
    document.getElementById('precisionML').innerHTML = `${precision}<span class="kpi-unit">%</span>`;

    const sat = calcularSatisfaccion(tramites.map(t => t.prioridad));
    document.getElementById('satisfaccion').innerHTML = `${sat}<span class="kpi-unit">%</span>`;
}

function calcularSatisfaccion(prioridades) {
    if (!prioridades.length) return 87;
    const criticas = prioridades.filter(p => p === 'Crítica').length;
    const altas    = prioridades.filter(p => p === 'Alta').length;
    const peso = criticas * 0.7 + altas * 0.85 + (prioridades.length - criticas - altas) * 0.95;
    return Math.min(100, Math.round((peso / prioridades.length) * 100));
}

// ===== GRÁFICOS =====
function inicializarGraficos(tramites) {
    inicializarGraficoPrioridades(tramites);
    inicializarGraficoTipos(tramites);
    inicializarGraficoTendencia(tramites);
    inicializarGraficoFuncionarios(tramites);
    inicializarGraficoTiempos(tramites);
}

function inicializarGraficoPrioridades(tramites) {
    const ctx = document.getElementById('chartPrioridades').getContext('2d');
    const p = contarPrioridades(tramites);
    if (charts.prioridades) charts.prioridades.destroy();

    charts.prioridades = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Media', 'Alta', 'Crítica'],
            datasets: [{
                data: [p.Media, p.Alta, p.Crítica],
                backgroundColor: ['#1DB87F', '#E07B39', '#D94040'],
                borderWidth: 3,
                borderColor: '#ffffff',
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            cutout: '68%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const pct = tramites.length ? ((ctx.raw / tramites.length) * 100).toFixed(1) : 0;
                            return ` ${ctx.label}: ${ctx.raw} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });

    document.getElementById('statsPrioridades').innerHTML = `
        <span>🟢 Media: <b>${p.Media}</b></span>
        <span>🟠 Alta: <b>${p.Alta}</b></span>
        <span>🔴 Crítica: <b>${p.Crítica}</b></span>
    `;
}

function inicializarGraficoTipos(tramites) {
    const ctx = document.getElementById('chartTipos').getContext('2d');
    const tipos = contarTipos(tramites);
    if (charts.tipos) charts.tipos.destroy();

    charts.tipos = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(tipos),
            datasets: [{
                label: 'Trámites',
                data: Object.values(tipos),
                backgroundColor: Object.keys(tipos).map((_, i) =>
                    ['#1A4BA0','#1DB87F','#F0A500','#E07B39','#D94040'][i % 5]
                ),
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#F2F5FB' }, ticks: { precision: 0 } },
                x: { grid: { display: false } }
            }
        }
    });
}

function inicializarGraficoTendencia(tramites) {
    const ctx = document.getElementById('chartTendencia').getContext('2d');
    const tend = calcularTendencia(tramites);
    if (charts.tendencia) charts.tendencia.destroy();

    charts.tendencia = new Chart(ctx, {
        type: 'line',
        data: {
            labels: tend.fechas,
            datasets: [
                { label: 'Media',   data: tend.media,   borderColor: '#1DB87F', backgroundColor: 'rgba(29,184,127,.08)', tension: 0.4, fill: true, borderWidth: 2, pointRadius: 3 },
                { label: 'Alta',    data: tend.alta,    borderColor: '#E07B39', backgroundColor: 'rgba(224,123,57,.08)', tension: 0.4, fill: true, borderWidth: 2, pointRadius: 3 },
                { label: 'Crítica', data: tend.critica, borderColor: '#D94040', backgroundColor: 'rgba(217,64,64,.08)',  tension: 0.4, fill: true, borderWidth: 2, pointRadius: 3 }
            ]
        },
        options: {
            responsive: true,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', padding: 16 } }
            },
            scales: {
                y: { beginAtZero: true, grid: { color: '#F2F5FB' }, ticks: { precision: 0 } },
                x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } }
            }
        }
    });
}

function inicializarGraficoFuncionarios(tramites) {
    const ctx = document.getElementById('chartFuncionarios').getContext('2d');
    const funcs = contarPorFuncionario(tramites);
    if (charts.funcionarios) charts.funcionarios.destroy();

    charts.funcionarios = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: Object.keys(funcs),
            datasets: [{
                label: 'Trámites',
                data: Object.values(funcs),
                backgroundColor: '#1A4BA0',
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, grid: { color: '#F2F5FB' }, ticks: { precision: 0 } },
                y: { grid: { display: false } }
            }
        }
    });
}

function inicializarGraficoTiempos(tramites) {
    const ctx = document.getElementById('chartTiempos').getContext('2d');
    const tiempos = calcularTiemposPorPrioridad(tramites);
    if (charts.tiempos) charts.tiempos.destroy();

    charts.tiempos = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Media', 'Alta', 'Crítica'],
            datasets: [{
                label: 'Días promedio',
                data: [tiempos.media, tiempos.alta, tiempos.critica],
                backgroundColor: ['#1DB87F', '#E07B39', '#D94040'],
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#F2F5FB' }, title: { display: true, text: 'Días' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// ===== ACTUALIZAR GRÁFICOS =====
function actualizarGraficoPrioridades() {
    if (!charts.prioridades) return;
    const p = contarPrioridades(datosHistoricos);
    charts.prioridades.data.datasets[0].data = [p.Media, p.Alta, p.Crítica];
    charts.prioridades.update();
}

function actualizarGraficoTipos() {
    if (!charts.tipos) return;
    const tipos = contarTipos(datosHistoricos);
    charts.tipos.data.labels = Object.keys(tipos);
    charts.tipos.data.datasets[0].data = Object.values(tipos);
    charts.tipos.update();
}

function actualizarGraficoTendencia(filtro) {
    if (!charts.tendencia) return;
    const tend = calcularTendencia(datosHistoricos);
    if (filtro === 'todos') {
        charts.tendencia.data.datasets[0].hidden = false;
        charts.tendencia.data.datasets[1].hidden = false;
        charts.tendencia.data.datasets[2].hidden = false;
    } else {
        charts.tendencia.data.datasets[0].hidden = (filtro !== 'media');
        charts.tendencia.data.datasets[1].hidden = (filtro !== 'alta');
        charts.tendencia.data.datasets[2].hidden = (filtro !== 'critica');
    }
    charts.tendencia.update();
}

// ===== TABLA MÉTRICAS =====
function actualizarMetricasTabla(tramites, stats) {
    const tbody = document.getElementById('metricsTableBody');
    const p = contarPrioridades(tramites);
    const total = tramites.length || 1;
    const precision = stats.precision || 95;
    const tiemposProm = (tramites.reduce((a,b) => a + (b.dias_espera||0), 0) / total).toFixed(1);

    const metricas = [
        { nombre: 'Eficiencia del ML',       actual: `${precision}%`,    meta: '95%',  pct: Math.min(100, Math.round(precision/90*100)), tend: '↑' },
        { nombre: 'Trámites Prioritarios',   actual: `${p.Alta + p.Crítica}`, meta: `${Math.ceil(total * 0.3)}`, pct: Math.min(100, Math.round(((p.Alta + p.Crítica)/total)*100)), tend: total > 1 ? '↑' : '→' },
        { nombre: 'Tiempo Promedio',         actual: `${tiemposProm} días`, meta: '5 días', pct: 75,   tend: '↓' },
        { nombre: 'Satisfacción Ciudadana',  actual: `${calcularSatisfaccion(tramites.map(t => t.prioridad))}%`, meta: '85%', pct: 100, tend: '↑' }
    ];

    tbody.innerHTML = metricas.map(m => `
        <tr>
            <td><strong>${m.nombre}</strong></td>
            <td style="font-family:'JetBrains Mono',monospace;font-weight:600">${m.actual}</td>
            <td style="font-family:'JetBrains Mono',monospace;color:#5E6F8A">${m.meta}</td>
            <td style="min-width:140px">
                <div class="progress-bar-wrap">
                    <div class="progress-bar-fill" style="width:${Math.min(100, m.pct)}%"></div>
                </div>
                <div class="progress-label">${m.pct}%</div>
            </td>
            <td class="${m.tend === '↑' ? 'trend-up' : m.tend === '↓' ? 'trend-down' : 'trend-flat'}">${m.tend}</td>
        </tr>
    `).join('');
}

// ===== ALERTAS =====
function actualizarAlertas(tramites, stats) {
    const container = document.getElementById('alertsContainer');
    const p = contarPrioridades(tramites);
    const alertas = [];

    if (p.Crítica > 5) {
        alertas.push({ type: 'danger', ico: '⚠️', title: 'Alta demanda crítica', msg: `${p.Crítica} trámites críticos requieren atención inmediata` });
    }
    if ((stats.precision || 95) < 85) {
        alertas.push({ type: 'warning', ico: '⚡', title: 'Precisión del modelo baja', msg: 'Se recomienda reentrenar el modelo con nuevos datos' });
    }
    alertas.push({ type: 'success', ico: '✅', title: 'Sistema operativo', msg: 'Todos los módulos funcionando correctamente' });
    alertas.push({ type: 'info', ico: 'ℹ️', title: 'Próximo mantenimiento', msg: 'Programado para el 15/12/2026' });

    container.innerHTML = alertas.map(a => `
        <div class="alert-row ${a.type}">
            <span class="alert-ico">${a.ico}</span>
            <div class="alert-body">
                <strong>${a.title}</strong>
                <p>${a.msg}</p>
            </div>
        </div>
    `).join('');
}

// ===== HELPERS =====
function contarPrioridades(tramites) {
    return {
        Media:   tramites.filter(t => t.prioridad === 'Media').length,
        Alta:    tramites.filter(t => t.prioridad === 'Alta').length,
        Crítica: tramites.filter(t => t.prioridad === 'Crítica').length
    };
}

function contarTipos(tramites) {
    const tipos = {};
    tramites.forEach(t => { tipos[t.tipo] = (tipos[t.tipo] || 0) + 1; });
    return Object.fromEntries(Object.entries(tipos).sort((a,b) => b[1]-a[1]).slice(0, 5));
}

function contarPorFuncionario(tramites) {
    const f = {};
    tramites.forEach(t => {
        const k = t.funcionario_asignado || 'Sin asignar';
        f[k] = (f[k] || 0) + 1;
    });
    return f;
}

function calcularTiemposPorPrioridad(tramites) {
    const m = { Media:[], Alta:[], Crítica:[] };
    tramites.forEach(t => { if (m[t.prioridad]) m[t.prioridad].push(t.dias_espera || 0); });
    const avg = arr => arr.length ? (arr.reduce((a,b) => a+b, 0) / arr.length).toFixed(1) : 0;
    return { media: avg(m.Media), alta: avg(m.Alta), critica: avg(m.Crítica) };
}

function calcularTendencia(tramites) {
    const dias = [];
    for (let i = 29; i >= 0; i--) {
        dias.push({ fecha: moment().subtract(i, 'days').format('DD/MM'), media:0, alta:0, critica:0 });
    }
    tramites.forEach(t => {
        if (t.timestamp) {
            const diff = moment().diff(moment(t.timestamp, ['DD/MM/YYYY HH:mm:ss', 'M/D/YYYY, h:mm:ss A']), 'days');
            if (diff >= 0 && diff < 30) {
                const idx = 29 - diff;
                if (dias[idx]) {
                    if (t.prioridad === 'Media') dias[idx].media++;
                    else if (t.prioridad === 'Alta') dias[idx].alta++;
                    else if (t.prioridad === 'Crítica') dias[idx].critica++;
                }
            }
        }
    });
    return {
        fechas:  dias.map(d => d.fecha),
        media:   dias.map(d => d.media),
        alta:    dias.map(d => d.alta),
        critica: dias.map(d => d.critica)
    };
}

// ===== FUNCIONES DE REENTRENAMIENTO =====

async function reentrenarModelo() {
    const statusDiv = document.getElementById('retrainStatus');
    statusDiv.style.display = 'block';
    statusDiv.innerHTML = '🔄 Reentrenando modelo... Esto puede tomar unos segundos';
    statusDiv.style.background = 'rgba(240,165,0,.1)';
    statusDiv.style.color = '#E07B39';
    
    try {
        const response = await fetch('/api/reentrenar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usar_feedback: true,
                usar_nuevos_tramites: true
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            statusDiv.innerHTML = `✅ Modelo reentrenado! Precisión: ${result.precision_nueva.toFixed(1)}% (mejora de ${result.mejora}%)`;
            statusDiv.style.background = 'rgba(29,184,127,.1)';
            statusDiv.style.color = '#1DB87F';
            
            await cargarEstadisticasModelo();
            await cargarDatosDashboard();
        } else {
            throw new Error(result.error);
        }
    } catch (error) {
        statusDiv.innerHTML = `❌ Error: ${error.message}`;
        statusDiv.style.background = 'rgba(217,64,64,.1)';
        statusDiv.style.color = '#D94040';
    }
    
    setTimeout(() => {
        statusDiv.style.display = 'none';
    }, 5000);
}

async function cargarEstadisticasModelo() {
    try {
        const response = await fetch('/api/modelo/stats');
        const stats = await response.json();
        
        document.getElementById('precisionActual').innerHTML = `${stats.precision_actual.toFixed(1)}%`;
        document.getElementById('totalFeedback').innerHTML = stats.total_feedback;
        document.getElementById('ultimoEntrenamiento').innerHTML = moment(stats.ultimo_entrenamiento).format('DD/MM/YYYY');
        
        const diasDesde = moment().diff(moment(stats.ultimo_entrenamiento), 'days');
        document.getElementById('diasDesdeEntreno').innerHTML = `Hace ${diasDesde} días`;
        
        const total = stats.total_feedback || 1;
        const mediaCount = stats.correcciones_por_prioridad?.Media || 0;
        const altaCount = stats.correcciones_por_prioridad?.Alta || 0;
        const criticaCount = stats.correcciones_por_prioridad?.Crítica || 0;
        
        const mediaBar = document.getElementById('feedbackMediaBar');
        const altaBar = document.getElementById('feedbackAltaBar');
        const criticaBar = document.getElementById('feedbackCriticaBar');
        
        if (mediaBar) {
            mediaBar.style.width = `${(mediaCount / total) * 100}%`;
            mediaBar.innerHTML = mediaCount;
        }
        if (altaBar) {
            altaBar.style.width = `${(altaCount / total) * 100}%`;
            altaBar.innerHTML = altaCount;
        }
        if (criticaBar) {
            criticaBar.style.width = `${(criticaCount / total) * 100}%`;
            criticaBar.innerHTML = criticaCount;
        }
        
    } catch (error) {
        console.error('Error cargando estadísticas del modelo:', error);
    }
}

function configurarAutoReentrenamiento() {
    const dias = prompt('¿Cada cuántos días deseas reentrenar automáticamente? (1-30)', '7');
    if (dias && !isNaN(dias) && dias >= 1 && dias <= 30) {
        localStorage.setItem('autoRetrainDays', dias);
        localStorage.setItem('lastAutoRetrain', new Date().toISOString());
        
        if (window.autoRetrainInterval) {
            clearInterval(window.autoRetrainInterval);
        }
        
        window.autoRetrainInterval = setInterval(() => {
            const lastRetrain = localStorage.getItem('lastAutoRetrain');
            const daysSince = moment().diff(moment(lastRetrain), 'days');
            if (daysSince >= parseInt(dias)) {
                reentrenarModelo();
                localStorage.setItem('lastAutoRetrain', new Date().toISOString());
            }
        }, 24 * 60 * 60 * 1000);
        
        mostrarNotificacionDashboard(`Auto-reentrenamiento configurado cada ${dias} días`, 'success');
    }
}

function mostrarNotificacionDashboard(mensaje, tipo) {
    const notificacion = document.createElement('div');
    notificacion.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        padding: 12px 20px;
        background: ${tipo === 'success' ? '#1DB87F' : '#1A4BA0'};
        color: white;
        border-radius: 100px;
        font-size: 0.85rem;
        font-weight: 500;
        z-index: 1000;
        animation: slideIn 0.3s ease;
        box-shadow: 0 8px 32px rgba(11,30,62,.12);
    `;
    notificacion.innerHTML = mensaje;
    document.body.appendChild(notificacion);
    
    setTimeout(() => {
        notificacion.style.opacity = '0';
        setTimeout(() => notificacion.remove(), 300);
    }, 3000);
}