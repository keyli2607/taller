// ===== SISTEMA DE NOTIFICACIONES EN TIEMPO REAL =====

let eventSource = null;
let notificacionesNoLeidas = 0;
let todasLasNotificaciones = [];

// Inicializar conexión SSE
function iniciarConexionNotificaciones() {
    if (eventSource) {
        eventSource.close();
    }
    
    eventSource = new EventSource('/api/notificaciones-stream');
    
    eventSource.addEventListener('connected', (e) => {
        const data = JSON.parse(e.data);
        console.log('🔔 Conectado al sistema de notificaciones', data);
        mostrarToast('Conectado', 'Sistema de notificaciones activo', 'success');
    });
    
    eventSource.addEventListener('notificacion', (e) => {
        const notificacion = JSON.parse(e.data);
        console.log('📢 Nueva notificación:', notificacion);
        
        // Mostrar notificación tipo toast
        mostrarToast(notificacion.titulo, notificacion.mensaje, notificacion.tipo);
        
        // Actualizar contador
        notificacionesNoLeidas++;
        actualizarIconoNotificaciones();
        
        // Guardar en array
        todasLasNotificaciones.unshift(notificacion);
        if (todasLasNotificaciones.length > 50) todasLasNotificaciones.pop();
        localStorage.setItem('notificaciones_usuario', JSON.stringify(todasLasNotificaciones));
    });
    
    eventSource.onerror = (error) => {
        console.error('Error en conexión SSE:', error);
        setTimeout(() => iniciarConexionNotificaciones(), 5000);
    };
}

// Mostrar toast en la interfaz
function mostrarToast(titulo, mensaje, tipo) {
    const toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) return;
    
    // Colores según tipo
    let color = '#1DB87F'; // success - verde
    let icono = '🟢';
    if (tipo === 'error') {
        color = '#D94040';
        icono = '🔴';
    } else if (tipo === 'warning') {
        color = '#E07B39';
        icono = '🟠';
    } else if (tipo === 'info') {
        color = '#1A4BA0';
        icono = '🔵';
    }
    
    const toast = document.createElement('div');
    toast.className = `toast-notificacion ${tipo}`;
    toast.style.cssText = `
        background: white;
        border-radius: 12px;
        padding: 14px 16px;
        min-width: 280px;
        max-width: 350px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.15);
        border-left: 4px solid ${color};
        animation: slideInRight 0.3s ease;
        margin-bottom: 8px;
        font-family: 'Sora', sans-serif;
    `;
    
    toast.innerHTML = `
        <div style="display: flex; align-items: start; gap: 12px;">
            <div style="font-size: 1.1rem;">${icono}</div>
            <div style="flex: 1;">
                <div style="font-weight: 700; margin-bottom: 4px; font-size: 0.85rem; color: #1A2340;">${titulo}</div>
                <div style="font-size: 0.75rem; color: #5E6F8A;">${mensaje}</div>
                <div style="font-size: 0.65rem; color: #A0AEC0; margin-top: 6px;">${new Date().toLocaleTimeString()}</div>
            </div>
            <button onclick="this.parentElement.parentElement.remove()" style="background: none; border: none; cursor: pointer; font-size: 0.8rem; color: #A0AEC0;">✖️</button>
        </div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto desaparecer después de 8 segundos
    setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 8000);
}

// Actualizar ícono de notificaciones
function actualizarIconoNotificaciones() {
    const badge = document.getElementById('notificacionesBadge');
    if (badge) {
        if (notificacionesNoLeidas > 0) {
            badge.style.display = 'flex';
            badge.textContent = notificacionesNoLeidas > 9 ? '9+' : notificacionesNoLeidas;
        } else {
            badge.style.display = 'none';
        }
    }
}

// Cargar historial de notificaciones guardadas
function cargarHistorialNotificaciones() {
    const guardadas = localStorage.getItem('notificaciones_usuario');
    if (guardadas) {
        todasLasNotificaciones = JSON.parse(guardadas);
        const noLeidas = todasLasNotificaciones.filter(n => !n.leido).length;
        notificacionesNoLeidas = noLeidas;
        actualizarIconoNotificaciones();
    }
}

// Mostrar panel de notificaciones
function mostrarPanelNotificaciones() {
    let panel = document.getElementById('notificacionesPanel');
    
    if (panel) {
        if (panel.style.display === 'block') {
            panel.style.display = 'none';
            return;
        }
        panel.style.display = 'block';
    } else {
        // Crear panel si no existe
        panel = document.createElement('div');
        panel.id = 'notificacionesPanel';
        panel.style.cssText = `
            position: fixed;
            top: 70px;
            right: 80px;
            width: 350px;
            max-height: 450px;
            background: white;
            border-radius: 16px;
            box-shadow: 0 8px 32px rgba(0,0,0,0.15);
            z-index: 1000;
            overflow-y: auto;
            display: block;
            font-family: 'Sora', sans-serif;
        `;
        
        panel.innerHTML = `
            <div style="padding: 14px 16px; border-bottom: 1px solid #E2E8F0; font-weight: 700; display: flex; justify-content: space-between;">
                <span>🔔 Notificaciones</span>
                <button onclick="document.getElementById('notificacionesPanel').style.display='none'" style="background: none; border: none; cursor: pointer; font-size: 1rem;">✖️</button>
            </div>
            <div id="listaNotificacionesPanel" style="padding: 0;">
                <div style="padding: 20px; text-align: center; color: #A0AEC0;">Cargando...</div>
            </div>
        `;
        
        document.body.appendChild(panel);
    }
    
    // Actualizar lista
    const listaDiv = document.getElementById('listaNotificacionesPanel');
    if (listaDiv && todasLasNotificaciones.length > 0) {
        listaDiv.innerHTML = todasLasNotificaciones.slice(0, 20).map(n => `
            <div style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; ${n.leido ? 'opacity: 0.6;' : 'background: #F4F6FB;'}" onclick="marcarComoLeida(${n.id})">
                <div style="font-weight: 600; font-size: 0.8rem; margin-bottom: 4px;">${n.titulo}</div>
                <div style="font-size: 0.7rem; color: #5E6F8A;">${n.mensaje}</div>
                <div style="font-size: 0.65rem; color: #A0AEC0; margin-top: 6px;">${n.timestamp}</div>
            </div>
        `).join('');
    } else if (listaDiv) {
        listaDiv.innerHTML = '<div style="padding: 20px; text-align: center; color: #A0AEC0;">No hay notificaciones</div>';
    }
}

// Marcar notificación como leída
async function marcarComoLeida(id) {
    try {
        await fetch('/api/notificaciones/leer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
        });
        
        const notif = todasLasNotificaciones.find(n => n.id === id);
        if (notif) notif.leido = true;
        
        notificacionesNoLeidas = todasLasNotificaciones.filter(n => !n.leido).length;
        actualizarIconoNotificaciones();
        
        mostrarPanelNotificaciones();
    } catch (error) {
        console.error('Error marcando como leída:', error);
    }
}

// Solicitar permiso para notificaciones del navegador
function solicitarPermisoNotificaciones() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

// Inicializar todo
document.addEventListener('DOMContentLoaded', () => {
    cargarHistorialNotificaciones();
    iniciarConexionNotificaciones();
    solicitarPermisoNotificaciones();
    
    // Evento para abrir panel al hacer clic en ícono
    const icono = document.getElementById('notificacionesIcon');
    if (icono) {
        icono.addEventListener('click', mostrarPanelNotificaciones);
    }
});

// Animaciones CSS
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);