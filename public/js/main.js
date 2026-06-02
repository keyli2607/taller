// ===== ESTADO GLOBAL =====
let tramites = [];
let nextId = 1;
let documentosSubidos = [];

// ===== NOTIFICACIONES EN TIEMPO REAL (SSE) =====
let eventSource = null;
let notificacionesNoLeidas = 0;
let notificacionesPanel = [];

// ===== INICIALIZAR =====
document.addEventListener('DOMContentLoaded', () => {
    cargarEstadisticas();
    cargarTramitesDelStorage();
    setupEventListeners();
    setupDocumentosListener();
    conectarNotificaciones();
    cargarHistorialNotificaciones();
    
    // Agregar click al icono de notificaciones
    const notifIcon = document.getElementById('notificacionesIcon');
    if (notifIcon) {
        notifIcon.addEventListener('click', abrirPanelNotificaciones);
    }
});

// ===== EVENT LISTENERS =====
function setupEventListeners() {
    const form = document.getElementById('predictionForm');
    if (form) form.addEventListener('submit', manejarEnvioFormulario);

    const btn = document.getElementById('agregarEjemploBtn');
    if (btn) btn.addEventListener('click', agregarEjemploAutomatico);
}

function setupDocumentosListener() {
    const inputDocs = document.getElementById('documentos');
    if (inputDocs) {
        inputDocs.addEventListener('change', async (e) => {
            const files = e.target.files;
            const lista = document.getElementById('listaDocumentos');
            lista.innerHTML = '';
            documentosSubidos = [];
            
            for (const file of files) {
                const textoExtraido = await extraerTextoConOCR(file);
                documentosSubidos.push({
                    nombre: file.name,
                    tamaño: file.size,
                    texto: textoExtraido,
                    tipo: file.type
                });
                
                lista.innerHTML += `
                    <div style="background: var(--surface); padding: 8px 12px; border-radius: 8px; margin-bottom: 5px; font-size: 0.8rem;">
                        📄 ${file.name} (${(file.size / 1024).toFixed(1)} KB)
                        ${textoExtraido ? '<span style="color: var(--green); margin-left: 10px;">✅ OCR completado</span>' : ''}
                    </div>
                `;
            }
            
            // Actualizar contador de documentos
            const numDocsInput = document.getElementById('num_documentos');
            if (numDocsInput) numDocsInput.value = documentosSubidos.length;
        });
    }
}

// ===== NOTIFICACIONES EN TIEMPO REAL =====
function conectarNotificaciones() {
    if (eventSource) eventSource.close();
    
    eventSource = new EventSource('/api/notificaciones-stream');
    
    eventSource.addEventListener('connected', (event) => {
        const data = JSON.parse(event.data);
        console.log('✅ Conectado al sistema de notificaciones:', data);
    });
    
    eventSource.addEventListener('notificacion', (event) => {
        const notif = JSON.parse(event.data);
        console.log('🔔 Notificación recibida:', notif);
        mostrarNotificacionFlotante(notif);
        notificacionesNoLeidas++;
        actualizarBadgeNotificaciones();
        notificacionesPanel.unshift(notif);
    });
    
    eventSource.onerror = (error) => {
        console.error('Error en conexión de notificaciones:', error);
        eventSource.close();
        // Reconectar en 3 segundos
        setTimeout(conectarNotificaciones, 3000);
    };
}

function mostrarNotificacionFlotante(notif) {
    const container = document.getElementById('notificacionesContainer');
    if (!container) return;
    
    const elemento = document.createElement('div');
    elemento.style.cssText = `
        background: white;
        border-left: 4px solid ${getColorPorTipo(notif.tipo)};
        padding: 16px;
        margin-bottom: 10px;
        border-radius: 8px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        animation: slideIn 0.3s ease;
    `;
    
    const icono = {
        'success': '✅',
        'error': '❌',
        'warning': '⚠️',
        'info': 'ℹ️'
    }[notif.tipo] || '🔔';
    
    elemento.innerHTML = `
        <div style="display: flex; gap: 12px;">
            <div style="font-size: 1.5rem;">${icono}</div>
            <div style="flex: 1;">
                <div style="font-weight: 600; color: #333;">${notif.titulo}</div>
                <div style="font-size: 0.9rem; color: #666; margin-top: 4px;">${notif.mensaje}</div>
                <div style="font-size: 0.75rem; color: #999; margin-top: 8px;">${notif.timestamp}</div>
            </div>
            <button onclick="this.parentElement.parentElement.remove()" style="background: none; border: none; cursor: pointer; font-size: 1.2rem; color: #999;">×</button>
        </div>
    `;
    
    container.appendChild(elemento);
    
    // Auto remover después de 6 segundos
    setTimeout(() => {
        if (elemento.parentElement) {
            elemento.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => elemento.remove(), 300);
        }
    }, 6000);
}

function actualizarBadgeNotificaciones() {
    const badge = document.getElementById('notificacionesBadge');
    if (badge) {
        if (notificacionesNoLeidas > 0) {
            badge.textContent = notificacionesNoLeidas > 99 ? '99+' : notificacionesNoLeidas;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}

function getColorPorTipo(tipo) {
    const colores = {
        'success': '#22863A',
        'error': '#D94040',
        'warning': '#E5A600',
        'info': '#3182CE'
    };
    return colores[tipo] || '#666';
}

function abrirPanelNotificaciones() {
    const panel = document.getElementById('panelNotificaciones');
    if (!panel) {
        crearPanelNotificaciones();
        return;
    }
    
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    
    if (panel.style.display === 'block') {
        notificacionesNoLeidas = 0;
        actualizarBadgeNotificaciones();
    }
}

function crearPanelNotificaciones() {
    const panel = document.createElement('div');
    panel.id = 'panelNotificaciones';
    panel.style.cssText = `
        position: fixed;
        top: 60px;
        right: 20px;
        width: 400px;
        max-height: 600px;
        background: white;
        border-radius: 12px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.15);
        z-index: 999;
        display: block;
        overflow-y: auto;
    `;
    
    panel.innerHTML = `
        <div style="padding: 16px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; background: white;">
            <h3 style="margin: 0; color: #333;">🔔 Notificaciones</h3>
            <button onclick="document.getElementById('panelNotificaciones').style.display='none'" style="background: none; border: none; cursor: pointer; font-size: 1.2rem;">×</button>
        </div>
        <div id="panelNotificacionesContenido" style="padding: 16px;">
            ${notificacionesPanel.length === 0 ? '<div style="color: #999; text-align: center;">Sin notificaciones</div>' : ''}
        </div>
    `;
    
    document.body.appendChild(panel);
    renderizarPanelNotificaciones();
}

function renderizarPanelNotificaciones() {
    const contenido = document.getElementById('panelNotificacionesContenido');
    if (!contenido) return;
    
    if (notificacionesPanel.length === 0) {
        contenido.innerHTML = '<div style="color: #999; text-align: center; padding: 20px;">Sin notificaciones</div>';
        return;
    }
    
    contenido.innerHTML = notificacionesPanel.map((notif, idx) => `
        <div style="
            padding: 12px;
            border-left: 3px solid ${getColorPorTipo(notif.tipo)};
            margin-bottom: 8px;
            background: #f9f9f9;
            border-radius: 4px;
            cursor: pointer;
            transition: all 0.2s;
        " onmouseover="this.style.background='#f0f0f0'" onmouseout="this.style.background='#f9f9f9'">
            <div style="font-weight: 600; font-size: 0.9rem; color: #333;">${notif.titulo}</div>
            <div style="font-size: 0.85rem; color: #666; margin-top: 4px;">${notif.mensaje}</div>
            <div style="font-size: 0.75rem; color: #999; margin-top: 4px;">${notif.timestamp}</div>
        </div>
    `).join('');
}

async function cargarHistorialNotificaciones() {
    try {
        const response = await fetch('/api/notificaciones/historial');
        const data = await response.json();
        if (data.success) {
            notificacionesPanel = data.notificaciones || [];
        }
    } catch (error) {
        console.error('Error cargando historial:', error);
    }
}

async function enviarNotificacion(tipo, titulo, mensaje, datos = {}) {
    try {
        const response = await fetch('/api/notificaciones/enviar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tipo,
                titulo,
                mensaje,
                ...datos
            })
        });
        const result = await response.json();
        return result;
    } catch (error) {
        console.error('Error enviando notificación:', error);
    }
}

// ===== CSS PARA ANIMACIONES =====
const estilosNotificaciones = `
    @keyframes slideIn {
        from {
            opacity: 0;
            transform: translateX(400px);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }
    
    @keyframes slideOut {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(400px);
        }
    }
`;

const styleSheet = document.createElement('style');
styleSheet.textContent = estilosNotificaciones;
document.head.appendChild(styleSheet);

async function extraerTextoConOCR(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                const response = await fetch('/api/ocr', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        imagen: e.target.result,
                        tipo: file.type,
                        nombre: file.name
                    })
                });
                const result = await response.json();
                resolve(result.texto || '');
            } catch (error) {
                console.error('Error OCR:', error);
                resolve('');
            }
        };
        reader.readAsDataURL(file);
    });
}

// ===== ESTADÍSTICAS =====
async function cargarEstadisticas() {
    try {
        await fetch('/api/estadisticas');
    } catch (e) {}
    const total = localStorage.getItem('totalTramites') || '0';
    const totalElem = document.getElementById('totalTramites');
    if (totalElem) totalElem.textContent = total;
}

// ===== ENVÍO DEL FORMULARIO =====
async function manejarEnvioFormulario(e) {
    e.preventDefault();

    const tipo_tramite   = document.getElementById('tipo_tramite').value;
    const dias_espera    = parseInt(document.getElementById('dias_espera').value);
    const num_documentos = parseInt(document.getElementById('num_documentos').value);
    const adulto_mayor   = document.getElementById('adulto_mayor').checked ? 1 : 0;
    const discapacidad   = document.getElementById('discapacidad').checked ? 1 : 0;
    const cumple_plazo   = document.getElementById('cumple_plazo').checked ? 1 : 0;
    const funcionario    = document.getElementById('funcionario').value;

    if (!tipo_tramite) {
        mostrarAlerta('Por favor seleccione un tipo de trámite');
        return;
    }

    mostrarLoading();

    try {
        const response = await fetch('/api/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tipo_tramite, dias_espera, num_documentos,
                adulto_mayor, discapacidad, cumple_plazo, funcionario
            })
        });

        const result = await response.json();

        if (result.success) {
            mostrarResultado(result);
            
            // ===== ENVIAR NOTIFICACIÓN AL SERVIDOR =====
            const tipoNotif = result.prioridad === 'Crítica' ? 'error' : result.prioridad === 'Alta' ? 'warning' : 'info';
            enviarNotificacion(
                tipoNotif,
                `Trámite de ${tipo_tramite} Registrado`,
                `Prioridad: ${result.prioridad} | Tiempo estimado: ${result.tiempo_estimado}`,
                { prioridad: result.prioridad }
            );
            
            const nuevoTramite = {
                id: nextId++,
                tipo: tipo_tramite,
                dias_espera,
                num_documentos,
                prioridad: result.prioridad,
                alerta: result.alerta,
                timestamp: new Date().toLocaleString(),
                funcionario_asignado: funcionario,
                documentos: documentosSubidos.map(d => d.nombre),
                textosExtraidos: documentosSubidos.map(d => d.texto ? d.texto.substring(0, 200) : '')
            };
            
            agregarTramiteATabla(nuevoTramite);

            let total = parseInt(localStorage.getItem('totalTramites') || '0') + 1;
            localStorage.setItem('totalTramites', total);
            const totalElem = document.getElementById('totalTramites');
            if (totalElem) totalElem.textContent = total;
            
            // Limpiar documentos después de enviar
            documentosSubidos = [];
            const inputDocs = document.getElementById('documentos');
            if (inputDocs) inputDocs.value = '';
            const listaDocs = document.getElementById('listaDocumentos');
            if (listaDocs) listaDocs.innerHTML = '';

        } else {
            mostrarAlerta(result.error || 'Error al procesar el trámite');
        }
    } catch (err) {
        console.error('Error:', err);
        mostrarAlerta('Error de conexión con el servidor');
    }
}

// ===== MOSTRAR RESULTADO =====
function mostrarResultado(result) {
    const card = document.getElementById('resultadosCard');
    const cont = document.getElementById('resultadoContenido');

    let bandClass = 'band-media', icon = '🟢', nivel = 'MEDIA';
    if (result.prioridad === 'Crítica') { bandClass = 'band-critica'; icon = '🔴'; nivel = 'CRÍTICA'; }
    else if (result.prioridad === 'Alta') { bandClass = 'band-alta'; icon = '🟠'; nivel = 'ALTA'; }

    cont.innerHTML = `
        <div class="result-band ${bandClass}">
            <div class="result-accent-bar"></div>
            <div class="result-main">
                <div class="result-eyebrow">Prioridad Asignada</div>
                <div class="result-level">${icon} ${nivel}</div>
                <div class="result-eta">⏱ ${result.tiempo_estimado}</div>
            </div>
        </div>
        <div class="confidence-block">
            <div class="confidence-title">Confianza del Modelo</div>
            <div class="prob-row">
                <span class="prob-label">Media</span>
                <div class="prob-track"><div class="prob-fill fill-media" style="width:${result.probabilidades.Media}%"></div></div>
                <span class="prob-pct">${result.probabilidades.Media}%</span>
            </div>
            <div class="prob-row">
                <span class="prob-label">Alta</span>
                <div class="prob-track"><div class="prob-fill fill-alta" style="width:${result.probabilidades.Alta}%"></div></div>
                <span class="prob-pct">${result.probabilidades.Alta}%</span>
            </div>
            <div class="prob-row">
                <span class="prob-label">Crítica</span>
                <div class="prob-track"><div class="prob-fill fill-critica" style="width:${result.probabilidades['Crítica']}%"></div></div>
                <span class="prob-pct">${result.probabilidades['Crítica']}%</span>
            </div>
        </div>
        <div class="notif-block">
            <div class="notif-icon">🔔</div>
            <div class="notif-text"><strong>Notificación al Ciudadano:</strong><br>${result.alerta}</div>
        </div>
        <div style="margin-top: 16px; display: flex; gap: 10px; justify-content: flex-end;">
            <button onclick="mostrarOpcionesCorreccion(${nextId - 1}, '${result.prioridad}')" style="background: none; border: 1px solid var(--border); padding: 6px 12px; border-radius: 8px; cursor: pointer; font-size: 0.75rem;">
                ✏️ Corregir prioridad
            </button>
        </div>
    `;

    card.style.display = 'block';
    card.scrollIntoView({ behavior: 'smooth' });
}

// ===== FUNCIÓN PARA CORREGIR PRIORIDAD (FEEDBACK) =====
window.mostrarOpcionesCorreccion = function(tramiteId, prioridadActual) {
    const nuevaPrioridad = prompt(`Prioridad actual: ${prioridadActual}\nSeleccione la prioridad correcta:\n1 - Media\n2 - Alta\n3 - Crítica`, '1');
    if (nuevaPrioridad) {
        let correccion = '';
        if (nuevaPrioridad === '1') correccion = 'Media';
        else if (nuevaPrioridad === '2') correccion = 'Alta';
        else if (nuevaPrioridad === '3') correccion = 'Crítica';
        else return;
        
        if (correccion !== prioridadActual) {
            enviarFeedback(tramiteId, prioridadActual, correccion);
        }
    }
};

// ===== ENVIAR FEEDBACK =====
window.enviarFeedback = async function(tramiteId, prediccionOriginal, correccion) {
    try {
        const response = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tramite_id: tramiteId,
                prediccion_original: prediccionOriginal,
                correccion_usuario: correccion,
                comentario: 'Corrección manual del usuario',
                tipo_tramite: document.getElementById('tipo_tramite').value,
                dias_espera: parseInt(document.getElementById('dias_espera').value)
            })
        });
        
        const result = await response.json();
        mostrarAlerta(`✅ Feedback enviado. ${result.total_feedback} correcciones registradas.`);
        
        if (result.total_feedback > 5 && result.total_feedback % 5 === 0) {
            mostrarSugerenciaReentrenamiento();
        }
        
    } catch (error) {
        console.error('Error enviando feedback:', error);
        mostrarAlerta('Error al enviar feedback');
    }
};

function mostrarSugerenciaReentrenamiento() {
    const sugerencia = document.createElement('div');
    sugerencia.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 20px;
        background: #0B1E3E;
        color: white;
        padding: 16px 20px;
        border-radius: 14px;
        z-index: 1000;
        animation: slideIn 0.3s ease;
        box-shadow: 0 8px 32px rgba(11,30,62,.2);
        max-width: 320px;
    `;
    sugerencia.innerHTML = `
        <div style="font-weight: 600; margin-bottom: 8px;">💡 Mejora el modelo ML</div>
        <div style="font-size: 0.8rem; margin-bottom: 12px;">Se han acumulado varios feedbacks. ¿Deseas reentrenar el modelo?</div>
        <button onclick="window.location.href='/dashboard.html'" style="background: #F0A500; border: none; padding: 6px 16px; border-radius: 100px; color: #0B1E3E; font-weight: 600; cursor: pointer;">
            Ir al Dashboard
        </button>
    `;
    document.body.appendChild(sugerencia);
    setTimeout(() => sugerencia.remove(), 10000);
}

// ===== TABLA =====
function agregarTramiteATabla(tramite) {
    tramites.unshift(tramite);
    guardarTramitesEnStorage();
    renderizarTabla();
}

function renderizarTabla() {
    const tbody = document.getElementById('tablaTramitesBody');

    if (!tramites.length) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No hay trámites registrados aún</td></tr>';
        return;
    }

    tbody.innerHTML = tramites.map(t => {
        let badge = 'badge-media', estado = '📋 En Cola';
        if (t.prioridad === 'Crítica') { badge = 'badge-critica'; estado = '📞 Atención Prioritaria'; }
        else if (t.prioridad === 'Alta') { badge = 'badge-alta'; estado = '⚡ En Revisión'; }

        const docsInfo = t.documentos && t.documentos.length > 0 ? `${t.documentos.length} 📎` : '0 📎';
        
        return `
            <tr>
                <td style="font-family: monospace; font-size:0.8rem;">#${t.id}</td>
                <td style="font-weight:500">${t.tipo}</td>
                <td style="font-family: monospace">${t.dias_espera}d</td>
                <td style="font-family: monospace">${docsInfo}</td>
                <td><span class="badge ${badge}">${t.prioridad}</span></td>
                <td style="font-size:.82rem">${estado}</td>
                <td>
                    <button class="btn-icon" onclick="verDetalle(${t.id})" title="Ver detalles">👁️</button>
                    <button class="btn-icon" onclick="eliminarTramite(${t.id})" title="Eliminar">🗑️</button>
                    <button class="btn-icon" onclick="mostrarOpcionesCorreccion(${t.id}, '${t.prioridad}')" title="Corregir">✏️</button>
                </td>
            </tr>
        `;
    }).join('');
}

// ===== DETALLE / ELIMINAR =====
window.verDetalle = function(id) {
    const t = tramites.find(x => x.id === id);
    if (t) {
        let docsInfo = '';
        if (t.documentos && t.documentos.length > 0) {
            docsInfo = `\n\n📎 Documentos adjuntos:\n${t.documentos.map(d => `  - ${d}`).join('\n')}`;
        }
        alert(`📋 TRÁMITE #${t.id}\n\nTipo: ${t.tipo}\nDías en espera: ${t.dias_espera}\nPrioridad: ${t.prioridad}\nFecha: ${t.timestamp}\n${docsInfo}\n\n${t.alerta || 'Trámite en proceso de evaluación'}`);
    }
};

window.eliminarTramite = function(id) {
    if (confirm('¿Está seguro de eliminar este trámite?')) {
        tramites = tramites.filter(t => t.id !== id);
        guardarTramitesEnStorage();
        renderizarTabla();
    }
};

// ===== EJEMPLO AUTOMÁTICO =====
async function agregarEjemploAutomatico() {
    const ejemplos = [
        { tipo: 'Licencia de Construcción',  dias: 45, docs: 12, adulto: true,  discap: false, plazo: false, func: 'Ana Gómez' },
        { tipo: 'Queja Vecinal',             dias: 35, docs: 3,  adulto: false, discap: true,  plazo: false, func: 'Carlos Ruiz' },
        { tipo: 'Registro de Nacimiento',    dias: 5,  docs: 2,  adulto: false, discap: false, plazo: true,  func: 'María López' },
        { tipo: 'Licencia de Funcionamiento',dias: 50, docs: 8,  adulto: true,  discap: false, plazo: false, func: 'José Pérez' }
    ];

    const ej = ejemplos[Math.floor(Math.random() * ejemplos.length)];

    document.getElementById('tipo_tramite').value    = ej.tipo;
    document.getElementById('dias_espera').value     = ej.dias;
    document.getElementById('num_documentos').value  = ej.docs;
    document.getElementById('adulto_mayor').checked  = ej.adulto;
    document.getElementById('discapacidad').checked  = ej.discap;
    document.getElementById('cumple_plazo').checked  = ej.plazo;
    document.getElementById('funcionario').value     = ej.func;

    document.getElementById('predictionForm').dispatchEvent(new Event('submit'));
}

// ===== STORAGE =====
function guardarTramitesEnStorage() {
    localStorage.setItem('tramites', JSON.stringify(tramites));
    localStorage.setItem('nextId', nextId.toString());
}

function cargarTramitesDelStorage() {
    const stored = localStorage.getItem('tramites');
    if (stored) {
        tramites = JSON.parse(stored);
        const sid = localStorage.getItem('nextId');
        if (sid) nextId = parseInt(sid);
        renderizarTabla();
    }
}

// ===== HELPERS =====
function mostrarLoading() {
    const btn = document.querySelector('.btn-primary');
    if (btn) {
        const originalText = btn.innerHTML;
        btn.innerHTML = '<span>⏳</span> Procesando...';
        btn.disabled = true;
        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }, 1500);
    }
}

function mostrarAlerta(msg) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    div.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #0B1E3E;
        color: white;
        padding: 12px 20px;
        border-radius: 100px;
        font-size: 0.85rem;
        z-index: 1000;
        animation: slideIn 0.3s ease;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    `;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 3000);
}