// --- CONFIGURACIÓN DOM SEGUIMIENTO ---
const formCRM = document.getElementById('crm-form-element');
const listaCRM = document.getElementById('crm-lista');

// --- LÓGICA DE CÁLCULO ---
const calcularSeguimiento = (fechaServicio) => {
    // Forzamos la hora para evitar desfases por zona horaria
    const inicio = new Date(fechaServicio + "T00:00:00");
    const hoy = new Date();
    
    // Diferencia en días
    const diffTiempo = hoy - inicio;
    const diasTranscurridos = Math.floor(diffTiempo / (1000 * 60 * 60 * 24));
    
    // Fecha retorno (30 días después)
    const fechaRetorno = new Date(inicio);
    fechaRetorno.setDate(inicio.getDate() + 30);
    
    let categoria = "verde";
    let mensaje = "Cliente al día";
    
    if (diasTranscurridos >= 30) {
        categoria = "rojo";
        mensaje = "URGENTE: Toca mantenimiento";
    } else if (diasTranscurridos >= 25) {
        categoria = "naranja";
        mensaje = "AVISO: Ya puedes escribirle";
    }
    
    return {
        dias: diasTranscurridos,
        retornoFormato: fechaRetorno.toLocaleDateString('es-ES'),
        retornoISO: fechaRetorno.toISOString().split('T')[0], // Formato YYYY-MM-DD para Supabase
        categoria: categoria,
        mensaje: mensaje
    };
};

// --- RENDERIZADO DEL HISTORIAL CRM (DISEÑO MEJORADO) ---
const renderCRM = () => {
    if (!listaCRM) return;
    const historialCRM = JSON.parse(localStorage.getItem('seguimiento_prisma')) || [];
    
    if (historialCRM.length === 0) {
        listaCRM.innerHTML = `<p style="text-align:center; opacity:0.4; font-size:0.8rem; margin-top:20px;">Sin clientas en seguimiento.</p>`;
        return;
    }

    // Ordenar por fecha y generar el contenido
    listaCRM.innerHTML = historialCRM.sort((a, b) => new Date(a.fecha) - new Date(b.fecha)).map(reg => {
        const seg = calcularSeguimiento(reg.fecha);
        
        // Determinamos el color de estado según la categoría
        const colorEstado = seg.categoria === 'rojo' ? '#ef4444' : (seg.categoria === 'naranja' ? '#f59e0b' : '#10b981');
        const colorBorde = reg.sincronizado ? 'var(--gold)' : '#ff8a80';

        return `
        <div class="card" style="border-left: 6px solid ${colorBorde}; padding: 20px; position: relative; background: #ffffff; border-radius: 16px; margin-bottom: 16px; box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
            
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                <div style="flex: 1;">
<strong style="font-family: 'Poppins', sans-serif; font-size: 1.1rem; font-weight: 600; color: var(--dark-text); display: block;">${reg.nombre}</strong>                    <div style="font-size: 0.85rem; color: #666; margin-top: 2px;">
                         ${reg.servicio}
                        ${!reg.sincronizado ? '<span style="color:#ff8a80; font-size:0.65rem; font-weight:700; margin-left:5px;">(Pendiente ☁️)</span>' : ''}
                    </div>
                </div>
                <div style="text-align: right;">
                    <small style="color: #94a3b8; font-weight: 700; font-size: 0.6rem; text-transform: uppercase; letter-spacing: 1px;">Próximo Retorno</small>
                    <div style="color: var(--gold); font-weight: 700; font-size: 1.1rem; font-family: 'Poppins';">${seg.retornoFormato}</div>
                </div>
            </div>

            <div style="background: ${seg.categoria === 'rojo' ? '#fef2f2' : seg.categoria === 'naranja' ? '#fffbeb' : '#f0fdf4'}; 
                        padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(0,0,0,0.03); 
                        display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; margin-bottom: 15px;">
                <span style="font-weight: 600; color: ${seg.categoria === 'rojo' ? '#991b1b' : '#475569'};">${seg.mensaje}</span>
                <span style="font-weight: 700; color: ${colorEstado};">Día ${seg.dias}</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid #f1f5f9;">
                <div class="metodo-badge" style="margin:0; opacity:0.8;">📅 Servicio Realizado: ${reg.fecha.split('-').reverse().join('/')}</div>
                
                <div style="display: flex; gap: 8px;">
                    <button onclick="editarSeguimiento(${reg.id})" 
                        style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; width: 38px; height: 38px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s; margin:0;">
                        ✏️
                    </button>
                    <button onclick="borrarSeguimiento(${reg.id})" 
                        style="background: #fffafa; border: 1px solid #fee2e2; border-radius: 10px; width: 38px; height: 38px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s; margin:0;">
                        🗑️
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');
};

// --- FUNCIÓN EDITAR ---
window.editarSeguimiento = (id) => {
    let h = JSON.parse(localStorage.getItem('seguimiento_prisma')) || [];
    const reg = h.find(r => r.id === id);
    if (!reg) return;

    // Poblar el formulario
    document.getElementById('crm-nombre').value = reg.nombre;
    document.getElementById('crm-servicio').value = reg.servicio;
    document.getElementById('crm-fecha').value = reg.fecha;

    // Eliminar el registro viejo para que al guardar el "nuevo" no se duplique
    // Se pasa false para que borrarSeguimiento no pida confirmación si ya la tienes programada
    borrarSeguimiento(id, false); 
    
    // Subir suavemente al formulario
    window.scrollTo({ top: 0, behavior: 'smooth' });
};
// --- GUARDAR REGISTRO CRM ---
if (formCRM) {
    formCRM.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = formCRM.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.innerText = "Guardando...";

        const fechaIngresada = document.getElementById('crm-fecha').value;
        const infoSeg = calcularSeguimiento(fechaIngresada);
        
        const datos = {
            nombre: document.getElementById('crm-nombre').value || 'Clienta',
            servicio: document.getElementById('crm-servicio').value,
            fecha: fechaIngresada,
            fecha_retorno: infoSeg.retornoISO 
        };

        let idTemporal = Date.now();
        let sincronizado = false;

        try {
            if (typeof supabaseClient !== 'undefined' && supabaseClient && navigator.onLine) {
                const { data, error } = await supabaseClient.from('seguimiento').insert([datos]).select();
                if (!error && data && data[0]) {
                    idTemporal = data[0].id;
                    sincronizado = true;
                }
            }
        } catch (err) { 
            console.log("Offline: Guardando en memoria local"); 
        }

        const paraLocal = { ...datos, id: idTemporal, sincronizado: sincronizado };
        let h = JSON.parse(localStorage.getItem('seguimiento_prisma')) || [];
        h.push(paraLocal);
        localStorage.setItem('seguimiento_prisma', JSON.stringify(h));
        
        formCRM.reset();
        renderCRM();
        btn.disabled = false;
        btn.innerText = "Guardar para Recordatorio";
    });
}

// --- ELIMINAR ---
// El parámetro 'confirmar' por defecto es true, pero en 'editar' lo pasamos como false
window.borrarSeguimiento = async (id, confirmar = true) => {
    if (confirmar && !confirm("¿Eliminar este recordatorio?")) return;
    
    let h = JSON.parse(localStorage.getItem('seguimiento_prisma')) || [];
    const regABorrar = h.find(r => r.id === id);
    
    if (regABorrar && regABorrar.sincronizado && typeof supabaseClient !== 'undefined' && supabaseClient && navigator.onLine) {
        await supabaseClient.from('seguimiento').delete().eq('id', id);
    }
    
    localStorage.setItem('seguimiento_prisma', JSON.stringify(h.filter(r => r.id !== id)));
    renderCRM();
};

// --- SINCRONIZACIÓN ---
const subirSeguimientosPendientes = async () => {
    if (!navigator.onLine || typeof supabaseClient === 'undefined' || !supabaseClient) return; 
    
    let h = JSON.parse(localStorage.getItem('seguimiento_prisma')) || [];
    let huboCambios = false;
    
    for (let reg of h) {
        if (!reg.sincronizado) {
            try {
                const { id, sincronizado, ...paraNube } = reg;
                const { data, error } = await supabaseClient.from('seguimiento').insert([paraNube]).select();
                
                if (!error) {
                    reg.sincronizado = true;
                    if (data && data[0]) reg.id = data[0].id;
                    huboCambios = true;
                }
            } catch (e) { }
        }
    }
    
    if (huboCambios) {
        localStorage.setItem('seguimiento_prisma', JSON.stringify(h));
        renderCRM();
    }
};

window.addEventListener('online', subirSeguimientosPendientes);
document.addEventListener('DOMContentLoaded', () => { 
    renderCRM(); 
    subirSeguimientosPendientes(); 
});