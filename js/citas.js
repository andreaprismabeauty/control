// --- LÓGICA AGENDADOR DE CITAS CON SINCRONIZACIÓN ---
const formCitas = document.getElementById('citas-form-element');
const listaCitas = document.getElementById('citas-lista');

const format12h = (hora24) => {
    if (!hora24) return "";
    let [horas, minutos] = hora24.split(':');
    horas = parseInt(horas);
    const ampm = horas >= 12 ? 'p. m.' : 'a. m.';
    horas = horas % 12 || 12;
    return `${horas}:${minutos} ${ampm}`;
};

const renderCitas = () => {
    if (!listaCitas) return;
    const historial = JSON.parse(localStorage.getItem('citas_prisma')) || [];
    
    if (historial.length === 0) {
        listaCitas.innerHTML = `<p style="text-align:center; opacity:0.4; font-size:0.8rem; margin-top:20px;">No hay citas agendadas.</p>`;
        return;
    }

    // Ordenar por fecha y hora
    historial.sort((a, b) => new Date(a.fecha + "T" + a.hora_inicio) - new Date(b.fecha + "T" + b.hora_inicio));

    listaCitas.innerHTML = historial.map(cita => `
        <div class="card" style="border-left: 6px solid ${cita.sincronizado ? '#b5921c' : '#ff8a80'}; padding: 20px; background: #ffffff; border-radius: 16px; margin-bottom: 16px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); position: relative;">
            <div class="btn-delete" onclick="borrarCita(${cita.id})" style="top: 10px; right: 10px; cursor:pointer; position:absolute;">✕</div>
            <div style="margin-bottom: 12px;">
                <strong style="font-size: 1.1rem; color: #1e293b; display: block;">${cita.nombre}</strong>
                <span style="font-size: 0.85rem; color: #b5921c; font-weight: 600;">
                     ${cita.servicio} 
                    ${!cita.sincronizado ? '<small style="color:#ff8a80; font-weight:400;">(Esperando... ☁️)</small>' : ''}
                </span>
            </div>
            <div style="background: #fdfaf0; padding: 10px 14px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <small style="display:block; font-size:0.6rem; color: #94a3b8; text-transform:uppercase;">Horario</small>
                    <span style="font-weight: 700; font-size: 0.9rem;">${format12h(cita.hora_inicio)} — ${format12h(cita.hora_fin)}</span>
                </div>
                <div style="text-align: right;">
                    <small style="display:block; font-size:0.6rem; color: #94a3b8; text-transform:uppercase;">Fecha</small>
                    <span style="font-weight: 700; color: #b5921c;">${cita.fecha.split('-').reverse().join('/')}</span>
                </div>
            </div>
        </div>`).join('');
};

// --- GUARDAR CITA (LÓGICA HÍBRIDA) ---
if (formCitas) {
    formCitas.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const btn = formCitas.querySelector('button');
        btn.disabled = true;
        btn.innerText = "Agendando...";

        const nuevaCita = {
            id: Date.now(), // ID temporal
            nombre: document.getElementById('cita-nombre').value,
            servicio: document.getElementById('cita-servicio').value,
            fecha: document.getElementById('cita-fecha').value,
            hora_inicio: document.getElementById('cita-inicio').value,
            hora_fin: document.getElementById('cita-fin').value,
            sincronizado: false
        };

        // 1. Guardar en local de inmediato
        let historial = JSON.parse(localStorage.getItem('citas_prisma')) || [];
        historial.push(nuevaCita);
        localStorage.setItem('citas_prisma', JSON.stringify(historial));
        
        renderCitas();
        formCitas.reset();

        // 2. Intentar subir a Supabase
        await subirCitasPendientes();

        btn.disabled = false;
        btn.innerText = "Agendar Cita";
    });
}

// --- FUNCIÓN DE SINCRONIZACIÓN (Igual que en ganancias) ---
const subirCitasPendientes = async () => {
    if (!navigator.onLine || typeof supabaseClient === 'undefined' || !supabaseClient) return;

    let historial = JSON.parse(localStorage.getItem('citas_prisma')) || [];
    let huboCambios = false;

    for (let cita of historial) {
        if (!cita.sincronizado) {
            try {
                // Preparamos los datos para la nube (quitamos campos que Supabase no necesita o autogenera)
                const { id, sincronizado, ...paraNube } = cita;
                
                const { data, error } = await supabaseClient
                    .from('citas')
                    .insert([paraNube])
                    .select();

                if (!error) {
                    cita.sincronizado = true;
                    if (data && data[0]) cita.id = data[0].id; // Reemplazamos el ID temporal con el de la DB
                    huboCambios = true;
                }
            } catch (err) {
                console.error("Error al sincronizar cita:", err);
            }
        }
    }

    if (huboCambios) {
        localStorage.setItem('citas_prisma', JSON.stringify(historial));
        renderCitas();
    }
};

// --- BORRAR CITA ---
window.borrarCita = async (id) => {
    if (!confirm("¿Eliminar esta cita?")) return;
    
    let historial = JSON.parse(localStorage.getItem('citas_prisma')) || [];
    const registro = historial.find(c => c.id === id);

    // Si estaba sincronizado, borrar de la nube
    if (registro && registro.sincronizado && typeof supabaseClient !== 'undefined' && navigator.onLine) {
        await supabaseClient.from('citas').delete().eq('id', id);
    }

    // Borrar de local
    localStorage.setItem('citas_prisma', JSON.stringify(historial.filter(c => c.id !== id)));
    renderCitas();
};

// --- EVENTOS INICIALES ---
window.addEventListener('online', subirCitasPendientes);
document.addEventListener('DOMContentLoaded', () => {
    renderCitas();
    subirCitasPendientes();
});