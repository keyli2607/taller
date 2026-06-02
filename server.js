const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const { entrenarModelo, SimpleMLModel } = require('./model/train_model.js');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware - IMPORTANTE: aumentar límite para archivos grandes
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static('public'));

// Variables globales para el modelo
let model = null;
let metadata = null;

// ===== NOTIFICACIONES EN TIEMPO REAL (SSE) =====
// Para almacenar clientes conectados
const clients = [];

// Endpoint para que el frontend escuche notificaciones
app.get('/api/notificaciones-stream', (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
    });
    
    res.write(': connected\n\n');
    
    const clientId = Date.now();
    const newClient = { id: clientId, res };
    clients.push(newClient);
    
    console.log(`🔔 Cliente conectado: ${clientId} - Total conectados: ${clients.length}`);
    
    // Enviar mensaje de bienvenida
    res.write(`event: connected\ndata: ${JSON.stringify({ message: 'Conectado al sistema de notificaciones', totalClientes: clients.length })}\n\n`);
    
    // Cuando el cliente se desconecta
    req.on('close', () => {
        const index = clients.findIndex(c => c.id === clientId);
        if (index !== -1) clients.splice(index, 1);
        console.log(`🔕 Cliente desconectado: ${clientId} - Quedan: ${clients.length}`);
    });
});

// Función para enviar notificaciones a todos los clientes conectados
function enviarNotificacionATodos(tipo, titulo, mensaje, datos = {}) {
    const notificacion = {
        id: Date.now(),
        tipo, // 'info', 'success', 'warning', 'error'
        titulo,
        mensaje,
        timestamp: new Date().toLocaleString(),
        leido: false,
        ...datos
    };
    
    console.log(`📢 Enviando notificación: "${titulo}" - a ${clients.length} cliente(s)`);
    
    clients.forEach(client => {
        try {
            client.res.write(`event: notificacion\ndata: ${JSON.stringify(notificacion)}\n\n`);
        } catch (err) {
            console.error('Error enviando notificación a cliente:', err);
        }
    });
    
    // Guardar notificación para historial
    const notificacionesPath = path.join(__dirname, 'data', 'notificaciones.json');
    let notificaciones = [];
    if (fs.existsSync(notificacionesPath)) {
        notificaciones = JSON.parse(fs.readFileSync(notificacionesPath, 'utf8'));
    }
    notificaciones.unshift(notificacion);
    // Mantener solo las últimas 100 notificaciones
    if (notificaciones.length > 100) notificaciones.pop();
    fs.writeFileSync(notificacionesPath, JSON.stringify(notificaciones, null, 2));
    
    return notificacion;
}

// Endpoint para obtener historial de notificaciones
app.get('/api/notificaciones/historial', (req, res) => {
    try {
        const notificacionesPath = path.join(__dirname, 'data', 'notificaciones.json');
        let notificaciones = [];
        if (fs.existsSync(notificacionesPath)) {
            notificaciones = JSON.parse(fs.readFileSync(notificacionesPath, 'utf8'));
        }
        res.json({ success: true, notificaciones });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para marcar notificación como leída
app.post('/api/notificaciones/leer', (req, res) => {
    try {
        const { id } = req.body;
        const notificacionesPath = path.join(__dirname, 'data', 'notificaciones.json');
        if (fs.existsSync(notificacionesPath)) {
            let notificaciones = JSON.parse(fs.readFileSync(notificacionesPath, 'utf8'));
            const index = notificaciones.findIndex(n => n.id === id);
            if (index !== -1) {
                notificaciones[index].leido = true;
                fs.writeFileSync(notificacionesPath, JSON.stringify(notificaciones, null, 2));
            }
        }
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para enviar una notificación (desde el frontend)
app.post('/api/notificaciones/enviar', (req, res) => {
    try {
        const { tipo, titulo, mensaje, prioridad } = req.body;
        
        if (!titulo || !mensaje) {
            return res.status(400).json({ error: 'Título y mensaje son requeridos' });
        }
        
        const notificacion = enviarNotificacionATodos(tipo, titulo, mensaje, { prioridad });
        
        res.json({
            success: true,
            notificacion,
            clientesNotificados: clients.length
        });
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Keywords predefinidas para análisis de currículos
const keywordsPorPuesto = {
    'desarrollador': ['javascript', 'python', 'java', 'react', 'node.js', 'html', 'css', 'sql', 'git', 'api', 'typescript', 'angular', 'vue', 'docker'],
    'analista': ['excel', 'sql', 'power bi', 'tableau', 'python', 'estadistica', 'datos', 'reportes', 'analytics', 'business intelligence'],
    'administrativo': ['office', 'excel', 'word', 'gestion', 'atencion', 'cliente', 'organizacion', 'archivo', 'documentacion'],
    'soporte': ['windows', 'linux', 'redes', 'hardware', 'software', 'usuarios', 'incidencias', 'helpdesk', 'mantenimiento'],
    'default': ['trabajo', 'equipo', 'responsabilidad', 'comunicacion', 'organizacion', 'proactivo', 'liderazgo']
};

const keywordsTecnicas = [
    'javascript', 'python', 'java', 'react', 'node.js', 'angular', 'vue', 'html', 'css', 'sass',
    'sql', 'mongodb', 'postgresql', 'mysql', 'oracle', 'firebase',
    'aws', 'azure', 'google cloud', 'docker', 'kubernetes', 'jenkins', 'gitlab',
    'git', 'github', 'gitlab', 'api', 'rest', 'graphql', 'soap',
    'tensorflow', 'pytorch', 'scikit-learn', 'machine learning', 'ia', 'inteligencia artificial',
    'big data', 'hadoop', 'spark', 'analytics', 'power bi', 'tableau',
    'metodologias agiles', 'scrum', 'kanban', 'jira', 'confluence'
];

// Cargar o entrenar modelo al iniciar
async function inicializarModelo() {
    const modelPath = path.join(__dirname, 'data', 'model.json');
    const metadataPath = path.join(__dirname, 'data', 'metadata.json');
    
    model = new SimpleMLModel();
    
    if (fs.existsSync(modelPath) && model.cargarModelo(modelPath)) {
        console.log('✅ Modelo cargado exitosamente');
        if (fs.existsSync(metadataPath)) {
            metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
        }
    } else {
        console.log('🔄 No se encontró modelo, entrenando...');
        const resultado = await entrenarModelo();
        model = resultado.model;
        metadata = resultado.metadata;
    }
}

// ===== ENDPOINTS EXISTENTES =====

app.get('/api/estadisticas', async (req, res) => {
    try {
        const stats = {
            modelo_cargado: model !== null,
            version: '1.0.0',
            precision: metadata?.precision || 95,
            tipos_tramite: model?.tiposUnicos || [],
            funcionarios: model?.funcionariosUnicos || [],
            prioridades: model?.prioridadesUnicas || ['Media', 'Alta', 'Crítica'],
            entrenadoEn: metadata?.entrenadoEn || new Date().toISOString()
        };
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/predict', async (req, res) => {
    try {
        const { tipo_tramite, dias_espera, num_documentos, adulto_mayor, discapacidad, cumple_plazo, funcionario } = req.body;
        
        if (!model) {
            return res.status(503).json({ error: 'Modelo no disponible' });
        }
        
        if (!model.tiposUnicos.includes(tipo_tramite)) {
            return res.status(400).json({ error: 'Tipo de trámite no válido' });
        }
        
        const tramite = {
            tipo_tramite,
            dias_espera: parseInt(dias_espera),
            num_documentos: parseInt(num_documentos),
            adulto_mayor: parseInt(adulto_mayor),
            discapacidad: parseInt(discapacidad),
            cumple_plazo: parseInt(cumple_plazo),
            funcionario
        };
        
        const resultado = model.predecir(tramite);
        
        let mensajeAlerta = '';
        let tiempoEstimado = '';
        
        switch(resultado.prioridad) {
            case 'Crítica':
                mensajeAlerta = '⚠️ ATENCIÓN: Su trámite ha sido marcado como CRÍTICO. Se le contactará en las próximas 24 horas.';
                tiempoEstimado = '24 horas';
                break;
            case 'Alta':
                mensajeAlerta = '📌 Su trámite tiene prioridad ALTA. Tiempo estimado de respuesta: 3-5 días.';
                tiempoEstimado = '3-5 días';
                break;
            default:
                mensajeAlerta = '📋 Su trámite tiene prioridad MEDIA. Tiempo estimado de respuesta: 7-10 días.';
                tiempoEstimado = '7-10 días';
        }
        
        // Enviar notificación en tiempo real a todos los clientes conectados (funcionarios)
        const tipoNotificacion = resultado.prioridad === 'Crítica' ? 'error' : (resultado.prioridad === 'Alta' ? 'warning' : 'success');
        const tituloNotificacion = `📋 Nuevo trámite - Prioridad ${resultado.prioridad}`;
        const mensajeNotificacion = `${tipo_tramite} | Tiempo estimado: ${tiempoEstimado} | Funcionario: ${funcionario}`;
        
        enviarNotificacionATodos(tipoNotificacion, tituloNotificacion, mensajeNotificacion, {
            tramite: tipo_tramite,
            prioridad: resultado.prioridad,
            funcionario: funcionario
        });
        
        res.json({
            success: true,
            prioridad: resultado.prioridad,
            score: resultado.score,
            probabilidades: {
                Media: resultado.probabilidades.Media.toFixed(1),
                Alta: resultado.probabilidades.Alta.toFixed(1),
                Crítica: resultado.probabilidades.Crítica.toFixed(1)
            },
            alerta: mensajeAlerta,
            tiempo_estimado: tiempoEstimado,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error en predicción:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/batch-predict', async (req, res) => {
    try {
        const { tramites } = req.body;
        
        if (!tramites || !Array.isArray(tramites)) {
            return res.status(400).json({ error: 'Se requiere un array de trámites' });
        }
        
        const resultados = [];
        
        for (const tramite of tramites) {
            const resultado = model.predecir(tramite);
            resultados.push({
                ...tramite,
                prioridad_asignada: resultado.prioridad,
                score: resultado.score
            });
        }
        
        res.json({
            success: true,
            total: resultados.length,
            tramites: resultados,
            resumen: {
                Media: resultados.filter(r => r.prioridad_asignada === 'Media').length,
                Alta: resultados.filter(r => r.prioridad_asignada === 'Alta').length,
                Crítica: resultados.filter(r => r.prioridad_asignada === 'Crítica').length
            }
        });
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ===== NUEVOS ENDPOINTS PARA SELECCIÓN DE CURRÍCULOS =====

// Endpoint para extraer keywords de un puesto
app.post('/api/extract-keywords', async (req, res) => {
    try {
        const { texto, tipo } = req.body;
        const textoLower = texto.toLowerCase();
        const keywordsEncontradas = new Set();
        
        // Determinar tipo de puesto
        let tipoPuesto = 'default';
        if (textoLower.includes('desarrollador') || textoLower.includes('programador') || textoLower.includes('developer') || textoLower.includes('ingeniero software')) {
            tipoPuesto = 'desarrollador';
        } else if (textoLower.includes('analista') || textoLower.includes('data') || textoLower.includes('business intelligence')) {
            tipoPuesto = 'analista';
        } else if (textoLower.includes('administrativo') || textoLower.includes('asistente') || textoLower.includes('secretaria')) {
            tipoPuesto = 'administrativo';
        } else if (textoLower.includes('soporte') || textoLower.includes('helpdesk') || textoLower.includes('it support')) {
            tipoPuesto = 'soporte';
        }
        
        // Keywords base del tipo de puesto
        const keywordsBase = keywordsPorPuesto[tipoPuesto] || keywordsPorPuesto.default;
        keywordsBase.forEach(k => keywordsEncontradas.add(k));
        
        // Buscar keywords técnicas en el texto
        keywordsTecnicas.forEach(keyword => {
            if (textoLower.includes(keyword.toLowerCase())) {
                keywordsEncontradas.add(keyword);
            }
        });
        
        // Extraer palabras clave adicionales (frecuencia alta)
        const palabras = textoLower.split(/\s+/);
        const frecuencias = {};
        palabras.forEach(palabra => {
            if (palabra.length > 4 && !['trabajo', 'experiencia', 'conocimiento', 'habilidades'].includes(palabra)) {
                frecuencias[palabra] = (frecuencias[palabra] || 0) + 1;
            }
        });
        
        const palabrasFrecuentes = Object.entries(frecuencias)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([palabra]) => palabra);
        
        palabrasFrecuentes.forEach(p => keywordsEncontradas.add(p));
        
        res.json({ 
            keywords: Array.from(keywordsEncontradas).slice(0, 20),
            tipoPuesto,
            totalKeywords: keywordsEncontradas.size
        });
        
    } catch (error) {
        console.error('Error extrayendo keywords:', error);
        res.status(500).json({ error: error.message, keywords: keywordsPorPuesto.default });
    }
});

// Endpoint para extraer texto de currículos
app.post('/api/extract-text', async (req, res) => {
    try {
        const { file, filename, tipo } = req.body;
        
        // Simular extracción de texto (en producción usarías pdf-parse, mammoth, etc.)
        let textoExtraido = '';
        const nombreLimpio = filename.replace(/\.[^/.]+$/, '').toLowerCase();
        
        // Base de datos simulada de currículos
        const textosSimulados = {
            'juan': 'Experiencia en JavaScript, React y Node.js. 5 años de experiencia en desarrollo web. Habilidades: HTML, CSS, MongoDB, Express. Trabajó en proyectos de e-commerce.',
            'maria': 'Especialista en Python, Machine Learning y análisis de datos. 3 años de experiencia. Conocimientos en TensorFlow, Pandas, NumPy, SQL. Cursando maestría en Data Science.',
            'carlos': 'Administrador de sistemas con experiencia en AWS, Docker y Kubernetes. 7 años de experiencia. Certificaciones en Azure y Google Cloud. Experto en infraestructura cloud.',
            'ana': 'Desarrolladora Full Stack con React, Node.js y MongoDB. 4 años de experiencia. Portfolio: aplicaciones web y móviles. Conocimientos en TypeScript, GraphQL.',
            'luis': 'Analista de datos con Python, SQL y Power BI. 2 años de experiencia. Creación de dashboards y reportes ejecutivos. Experiencia en sector financiero.',
            'sofia': 'Project Manager con experiencia en metodologías ágiles. 6 años liderando equipos. Certificada Scrum Master. Gestión de proyectos tecnológicos.',
            'pedro': 'Ingeniero de soporte con experiencia en Windows, Linux y redes. 4 años. Atención a usuarios, resolución de incidencias. Conocimientos en Active Directory.',
            'laura': 'Diseñadora UX/UI con experiencia en Figma, Adobe XD. 3 años. Portfolio de aplicaciones móviles. Enfoque en experiencia de usuario y accesibilidad.'
        };
        
        // Buscar coincidencia
        let encontrado = false;
        for (const [key, value] of Object.entries(textosSimulados)) {
            if (nombreLimpio.includes(key)) {
                textoExtraido = value;
                encontrado = true;
                break;
            }
        }
        
        if (!encontrado) {
            textoExtraido = `Currículo de ${nombreLimpio}. Experiencia profesional en el área administrativa. Habilidades: trabajo en equipo, responsabilidad, comunicación efectiva, organización. Disponibilidad inmediata.`;
        }
        
        // Agregar metadatos
        const palabras = textoExtraido.split(' ');
        const experiencia = extraerAñosExperiencia(textoExtraido);
        
        res.json({ 
            texto: textoExtraido,
            filename,
            palabras: palabras.length,
            experiencia: experiencia,
            habilidadesEncontradas: keywordsTecnicas.filter(k => textoExtraido.toLowerCase().includes(k.toLowerCase()))
        });
        
    } catch (error) {
        console.error('Error extrayendo texto:', error);
        res.json({ texto: '', error: error.message });
    }
});

// Endpoint para OCR de documentos
app.post('/api/ocr', async (req, res) => {
    try {
        const { imagen, tipo, nombre } = req.body;
        
        // Simular OCR con datos realistas
        const fechaActual = new Date().toLocaleDateString();
        const textoSimulado = `DOCUMENTO ESCANEADO - ${nombre || 'Documento'}
        
Fecha de escaneo: ${fechaActual}
Sistema: Municipalidad de Yau - Gestión Documental ML

CONTENIDO EXTRAÍDO:
El presente documento es parte del expediente administrativo N° ${Math.floor(Math.random() * 10000)}.
El ciudadano ha presentado la solicitud de trámite con todos los requisitos establecidos.

INFORMACIÓN RELEVANTE:
- Documento válido según normativa vigente
- Fecha de emisión: ${fechaActual}
- Código de verificación: ${Math.random().toString(36).substring(2, 10).toUpperCase()}

Este documento ha sido procesado automáticamente por el sistema de gestión documental con machine learning.`;

        res.json({ 
            texto: textoSimulado,
            confianza: 92 + Math.random() * 7,
            palabrasExtraidas: textoSimulado.split(' ').length,
            fechaProcesamiento: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error OCR:', error);
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para obtener estadísticas de CVs
app.get('/api/cv-stats', async (req, res) => {
    try {
        const cvPath = path.join(__dirname, 'data', 'cvs.json');
        let stats = {
            totalAnalizados: 0,
            recomendados: 0,
            promedioPuntaje: 0,
            habilidadesMasComunes: [],
            ultimosAnalisis: []
        };
        
        if (fs.existsSync(cvPath)) {
            stats = JSON.parse(fs.readFileSync(cvPath, 'utf8'));
        }
        
        res.json(stats);
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ===== ENDPOINTS DE REENTRENAMIENTO =====

app.post('/api/feedback', async (req, res) => {
    try {
        const { tramite_id, prediccion_original, correccion_usuario, comentario, tipo_tramite, dias_espera } = req.body;
        
        const feedbackPath = path.join(__dirname, 'data', 'feedback.json');
        let feedbacks = [];
        
        if (fs.existsSync(feedbackPath)) {
            feedbacks = JSON.parse(fs.readFileSync(feedbackPath, 'utf8'));
        }
        
        feedbacks.push({
            tramite_id,
            prediccion_original,
            correccion_usuario,
            comentario: comentario || 'Corrección manual',
            tipo_tramite,
            dias_espera: parseInt(dias_espera) || 0,
            fecha: new Date().toISOString()
        });
        
        fs.writeFileSync(feedbackPath, JSON.stringify(feedbacks, null, 2));
        
        console.log(`📝 Feedback guardado: ${prediccion_original} -> ${correccion_usuario}`);
        
        // Notificar sobre el feedback recibido
        enviarNotificacionATodos('info', '📝 Corrección registrada', `Se corrigió prioridad de ${prediccion_original} a ${correccion_usuario}`, {
            tipo: 'feedback',
            original: prediccion_original,
            correccion: correccion_usuario
        });
        
        res.json({ 
            success: true, 
            message: 'Feedback registrado correctamente',
            total_feedback: feedbacks.length
        });
        
    } catch (error) {
        console.error('Error guardando feedback:', error);
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/reentrenar', async (req, res) => {
    try {
        const { usar_feedback, usar_nuevos_tramites } = req.body;
        
        console.log('🔄 Iniciando reentrenamiento del modelo...');
        
        enviarNotificacionATodos('info', '🔄 Reentrenando modelo ML', 'El modelo está siendo reentrenado con nuevos datos. Esto puede tomar unos segundos.', {
            tipo: 'reentrenamiento_inicio'
        });
        
        let datosEntrenamiento = [];
        
        const feedbackPath = path.join(__dirname, 'data', 'feedback.json');
        if ((usar_feedback !== false) && fs.existsSync(feedbackPath)) {
            const feedbacks = JSON.parse(fs.readFileSync(feedbackPath, 'utf8'));
            
            const feedbackDatos = feedbacks.map(f => ({
                tipo_tramite: f.tipo_tramite || 'Licencia de Construcción',
                dias_espera: f.dias_espera || 30,
                num_documentos: 5,
                adulto_mayor: 0,
                discapacidad: 0,
                cumple_plazo: f.correccion_usuario === 'Media' ? 1 : 0,
                funcionario: 'Sistema',
                prioridad: f.correccion_usuario
            }));
            
            datosEntrenamiento.push(...feedbackDatos);
        }
        
        const resultado = await reentrenarModeloConNuevosDatos(datosEntrenamiento);
        
        // Notificar sobre el reentrenamiento exitoso
        enviarNotificacionATodos('success', '✅ Modelo reentrenado exitosamente', `Nueva precisión: ${resultado.precision.toFixed(1)}% (mejora de ${resultado.mejora}%)`, {
            tipo: 'reentrenamiento_exito',
            precision: resultado.precision,
            mejora: resultado.mejora
        });
        
        res.json({
            success: true,
            message: 'Modelo reentrenado exitosamente',
            precision_anterior: metadata?.precision || 95,
            precision_nueva: resultado.precision,
            mejora: (resultado.precision - (metadata?.precision || 95)).toFixed(2),
            total_datos: resultado.total_datos
        });
        
    } catch (error) {
        console.error('Error en reentrenamiento:', error);
        enviarNotificacionATodos('error', '❌ Error en reentrenamiento', error.message, { tipo: 'reentrenamiento_error' });
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/modelo/stats', async (req, res) => {
    try {
        const feedbackPath = path.join(__dirname, 'data', 'feedback.json');
        let totalFeedback = 0;
        let correcciones = { Media: 0, Alta: 0, Crítica: 0 };
        
        if (fs.existsSync(feedbackPath)) {
            const feedbacks = JSON.parse(fs.readFileSync(feedbackPath, 'utf8'));
            totalFeedback = feedbacks.length;
            
            feedbacks.forEach(f => {
                if (correcciones[f.correccion_usuario] !== undefined) {
                    correcciones[f.correccion_usuario]++;
                }
            });
        }
        
        res.json({
            version: metadata?.version || '1.0.0',
            precision_actual: metadata?.precision || 95,
            total_entrenamientos: metadata?.total_entrenamientos || 1,
            ultimo_entrenamiento: metadata?.entrenadoEn || new Date().toISOString(),
            total_feedback: totalFeedback,
            correcciones_por_prioridad: correcciones,
            datos_entrenamiento: metadata?.total_datos || 0
        });
        
    } catch (error) {
        console.error('Error obteniendo stats del modelo:', error);
        res.status(500).json({ error: error.message });
    }
});

async function reentrenarModeloConNuevosDatos(nuevosDatos) {
    const modelPath = path.join(__dirname, 'data', 'model.json');
    const metadataPath = path.join(__dirname, 'data', 'metadata.json');
    
    const nuevoModelo = new SimpleMLModel();
    const datosBase = nuevoModelo.generarDatosSimulados();
    const todosLosDatos = [...datosBase, ...nuevosDatos];
    
    console.log(`📊 Entrenando con ${todosLosDatos.length} datos (${nuevosDatos.length} nuevos de feedback)`);
    
    if (typeof nuevoModelo.entrenarPersonalizado === 'function') {
        nuevoModelo.entrenarPersonalizado(todosLosDatos);
    } else {
        nuevoModelo.entrenar();
    }
    
    nuevoModelo.guardarModelo(modelPath);
    
    const metadataActualizada = {
        version: '1.0.0',
        entrenadoEn: new Date().toISOString(),
        precision: nuevoModelo.precision || 95,
        total_datos: todosLosDatos.length,
        total_entrenamientos: (metadata?.total_entrenamientos || 0) + 1,
        datos_nuevos_agregados: nuevosDatos.length
    };
    
    fs.writeFileSync(metadataPath, JSON.stringify(metadataActualizada, null, 2));
    
    model = nuevoModelo;
    metadata = metadataActualizada;
    
    console.log(`✅ Modelo reentrenado con precisión: ${metadataActualizada.precision.toFixed(2)}%`);
    
    return {
        precision: metadataActualizada.precision,
        total_datos: metadataActualizada.total_datos,
        mejora: (metadataActualizada.precision - (metadata?.precision || 95)).toFixed(2)
    };
}

function extraerAñosExperiencia(texto) {
    const patrones = [
        /(\d+)\+?\s*años?\s+de\s+experiencia/i,
        /experiencia\s+de\s+(\d+)\s*años?/i,
        /(\d+)\s*años?\s+de\s+experiencia/i,
        /(\d+)\+?\s*años?\s+de\s+experiencia\s+profesional/i
    ];
    
    for (const patron of patrones) {
        const match = texto.match(patron);
        if (match) {
            return parseInt(match[1]);
        }
    }
    return 0;
}

// ===== RUTAS PRINCIPALES =====

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/cv-analysis.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'cv-analysis.html'));
});

app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Iniciar servidor
app.listen(PORT, async () => {
    console.log('=' .repeat(60));
    console.log('🏛️ MUNICIPALIDAD PROVINCIAL DE YAU');
    console.log('📋 Sistema de Priorización con Machine Learning');
    console.log('📄 Sistema de Selección de Currículos con ML');
    console.log('🔔 Sistema de Notificaciones en Tiempo Real');
    console.log('=' .repeat(60));
    console.log(`🚀 Servidor corriendo en: http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}/dashboard.html`);
    console.log(`📄 Análisis de CVs: http://localhost:${PORT}/cv-analysis.html`);
    console.log('=' .repeat(60));
    
    await inicializarModelo();
    console.log('✨ Sistema listo para usar');
});