const fs = require('fs');
const path = require('path');

// Configuración del modelo simplificado
class SimpleMLModel {
    constructor() {
        this.tiposUnicos = [];
        this.funcionariosUnicos = [];
        this.prioridadesUnicas = ['Media', 'Alta', 'Crítica'];
        this.reglas = null;
    }
    
    // Generar datos simulados
    generarDatosSimulados() {
        const tiposTramite = [
            'Licencia de Construcción',
            'Registro de Nacimiento',
            'Queja Vecinal',
            'Certificado de posesión',
            'Licencia de Funcionamiento',
            'Solicitud de Terreno',
            'Registro de Defunción'
        ];
        
        const funcionarios = ['Ana Gómez', 'Carlos Ruiz', 'María López', 'José Pérez', 'Laura Torres'];
        const datos = [];
        
        for (let i = 0; i < 5000; i++) {
            const tipoTramite = tiposTramite[Math.floor(Math.random() * tiposTramite.length)];
            const diasEspera = Math.floor(Math.random() * 60) + 1;
            const numDocumentos = Math.floor(Math.random() * 15) + 1;
            const adultoMayor = Math.random() < 0.15 ? 1 : 0;
            const discapacidad = Math.random() < 0.08 ? 1 : 0;
            const cumplePlazo = Math.random() < 0.30 ? 0 : 1;
            const funcionario = funcionarios[Math.floor(Math.random() * funcionarios.length)];
            
            // Calcular prioridad basada en reglas lógicas
            let prioridadScore = 0;
            if (tiposTramite.indexOf(tipoTramite) <= 2) prioridadScore += 1.5;
            if (diasEspera > 30) prioridadScore += 1.5;
            if (adultoMayor === 1 || discapacidad === 1) prioridadScore += 2;
            if (cumplePlazo === 0) prioridadScore += 1;
            if (numDocumentos > 10) prioridadScore += 0.5;
            
            let prioridad;
            if (prioridadScore >= 3.5) prioridad = 'Crítica';
            else if (prioridadScore >= 2) prioridad = 'Alta';
            else prioridad = 'Media';
            
            datos.push({
                tipo_tramite: tipoTramite,
                dias_espera: diasEspera,
                num_documentos: numDocumentos,
                adulto_mayor: adultoMayor,
                discapacidad: discapacidad,
                cumple_plazo: cumplePlazo,
                funcionario: funcionario,
                prioridad: prioridad
            });
        }
        
        return datos;
    }
    
    // Entrenar el modelo (basado en reglas ponderadas)
    entrenar() {
        console.log('🔄 Generando datos de entrenamiento...');
        const datos = this.generarDatosSimulados();
        
        this.tiposUnicos = [...new Set(datos.map(d => d.tipo_tramite))];
        this.funcionariosUnicos = [...new Set(datos.map(d => d.funcionario))];
        
        // Crear reglas ponderadas
        this.reglas = {
            tiposPrioritarios: ['Licencia de Construcción', 'Queja Vecinal', 'Licencia de Funcionamiento'],
            umbralDiasCritico: 40,
            umbralDiasAlto: 25,
            pesoAdultoMayor: 2,
            pesoDiscapacidad: 2,
            pesoSinPlazoLegal: 1.5,
            pesoMuchosDocumentos: 10,
            pesosTipo: {
                'Licencia de Construcción': 2,
                'Queja Vecinal': 2,
                'Licencia de Funcionamiento': 1.5,
                'Solicitud de Terreno': 1,
                'Registro de Nacimiento': 0.5,
                'Registro de Defunción': 0.5,
                'Certificado de posesión': 0.5
            }
        };
        
        // Calcular precisión
        let aciertos = 0;
        for (const item of datos) {
            const prediccion = this.predecirInterno(item);
            if (prediccion === item.prioridad) {
                aciertos++;
            }
        }
        
        const precision = (aciertos / datos.length) * 100;
        
        console.log(`✅ Modelo entrenado con precisión: ${precision.toFixed(2)}%`);
        
        return { precision, datosEntrenados: datos.length };
    }
    
    // Predicción interna
    predecirInterno(item) {
        let score = 0;
        
        // Peso por tipo de trámite
        score += this.reglas.pesosTipo[item.tipo_tramite] || 0;
        
        // Peso por días de espera
        if (item.dias_espera >= this.reglas.umbralDiasCritico) score += 2;
        else if (item.dias_espera >= this.reglas.umbralDiasAlto) score += 1;
        
        // Peso por condiciones especiales
        if (item.adulto_mayor === 1) score += this.reglas.pesoAdultoMayor;
        if (item.discapacidad === 1) score += this.reglas.pesoDiscapacidad;
        if (item.cumple_plazo === 0) score += this.reglas.pesoSinPlazoLegal;
        if (item.num_documentos > this.reglas.pesoMuchosDocumentos) score += 1;
        
        // Determinar prioridad
        if (score >= 4) return 'Crítica';
        if (score >= 2.5) return 'Alta';
        return 'Media';
    }
    
    // Predecir para un nuevo trámite
    predecir(tramite) {
        if (!this.reglas) {
            throw new Error('Modelo no entrenado');
        }
        
        const score = this.calcularScore(tramite);
        const prioridad = this.scoreToPrioridad(score);
        const probabilidades = this.calcularProbabilidades(score);
        
        return { prioridad, probabilidades, score };
    }
    
    calcularScore(tramite) {
        let score = 0;
        
        // Peso por tipo de trámite
        score += this.reglas.pesosTipo[tramite.tipo_tramite] || 0;
        
        // Peso por días de espera
        if (tramite.dias_espera >= this.reglas.umbralDiasCritico) score += 2;
        else if (tramite.dias_espera >= this.reglas.umbralDiasAlto) score += 1;
        else if (tramite.dias_espera >= 15) score += 0.5;
        
        // Peso por condiciones especiales
        if (tramite.adulto_mayor === 1) score += this.reglas.pesoAdultoMayor;
        if (tramite.discapacidad === 1) score += this.reglas.pesoDiscapacidad;
        if (tramite.cumple_plazo === 0) score += this.reglas.pesoSinPlazoLegal;
        if (tramite.num_documentos > this.reglas.pesoMuchosDocumentos) score += 1;
        
        return score;
    }
    
    scoreToPrioridad(score) {
        if (score >= 4) return 'Crítica';
        if (score >= 2.5) return 'Alta';
        return 'Media';
    }
    
    calcularProbabilidades(score) {
        // Convertir score a probabilidades simuladas
        let media = 0, alta = 0, critica = 0;
        
        if (score >= 4) {
            critica = Math.min(95, 60 + (score - 4) * 10);
            alta = 30 - (score - 4) * 5;
            media = 5;
        } else if (score >= 2.5) {
            alta = Math.min(90, 50 + (score - 2.5) * 20);
            critica = (score - 2.5) * 15;
            media = 100 - alta - critica;
        } else {
            media = Math.min(95, 70 + (2.5 - score) * 15);
            alta = 25 - (2.5 - score) * 8;
            critica = 5;
        }
        
        // Normalizar
        const total = media + alta + critica;
        return {
            Media: (media / total) * 100,
            Alta: (alta / total) * 100,
            Crítica: (critica / total) * 100
        };
    }
    
    guardarModelo(ruta) {
        const modelState = {
            tiposUnicos: this.tiposUnicos,
            funcionariosUnicos: this.funcionariosUnicos,
            prioridadesUnicas: this.prioridadesUnicas,
            reglas: this.reglas,
            version: '1.0.0'
        };
        
        fs.writeFileSync(ruta, JSON.stringify(modelState, null, 2));
    }
    
    cargarModelo(ruta) {
        if (fs.existsSync(ruta)) {
            const modelState = JSON.parse(fs.readFileSync(ruta, 'utf8'));
            this.tiposUnicos = modelState.tiposUnicos;
            this.funcionariosUnicos = modelState.funcionariosUnicos;
            this.prioridadesUnicas = modelState.prioridadesUnicas;
            this.reglas = modelState.reglas;
            return true;
        }
        return false;
    }
}

// Función principal de entrenamiento
async function entrenarModelo() {
    const model = new SimpleMLModel();
    const modelPath = path.join(__dirname, '..', 'data', 'model.json');
    const metadataPath = path.join(__dirname, '..', 'data', 'metadata.json');
    
    // Crear directorio si no existe
    if (!fs.existsSync(path.join(__dirname, '..', 'data'))) {
        fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
    }
    
    // Entrenar modelo
    const resultado = model.entrenar();
    
    // Guardar modelo
    model.guardarModelo(modelPath);
    
    // Guardar metadata
    const metadata = {
        version: '1.0.0',
        entrenadoEn: new Date().toISOString(),
        precision: resultado.precision,
        totalDatos: resultado.datosEntrenados
    };
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
    
    console.log(`✅ Modelo guardado en: ${modelPath}`);
    
    return { model, metadata: { ...metadata, ...model } };
}

module.exports = { entrenarModelo, SimpleMLModel };