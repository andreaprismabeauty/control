// 1. CONFIGURACIÓN
const SUPABASE_URL = 'https://uhlztqqmhjwwlxqewbgd.supabase.co'; 
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVobHp0cXFtaGp3d2x4cWV3YmdkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3MjUyNDQsImV4cCI6MjA5MjMwMTI0NH0.aGfBSNyIaZNQRVPSh_m1MT2NbmrEmzq6Dk23_-Njsm8'; 

let supabaseClient = null;
try { 
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY); 
} catch (e) {
    console.error("Error al conectar con Supabase:", e);
}

const form = document.getElementById('registro-form');
const listaDiv = document.getElementById('lista-registros');
const liveCalc = document.getElementById('live-calc');

const totalYoUSD_DOM = document.getElementById('split-yo');
const totalYoBS_DOM = document.getElementById('yo-bs');
const totalLocalUSD_DOM = document.getElementById('split-local');
const totalLocalBS_DOM = document.getElementById('local-bs');

// --- UTILIDADES DE FORMATO ---

// Convierte "13.000" en 13000 para poder sumar/dividir
const limpiarMonto = (valor) => {
    if (!valor) return 0;
    return parseFloat(valor.replace(/\./g, '').replace(',', '.')) || 0;
};

// Pone los puntos de miles automáticamente mientras escribes
const formatInput = (e) => {
    let cursorPosition = e.target.selectionStart;
    let originalLength = e.target.value.length;
    
    let value = e.target.value.replace(/\D/g, ""); 
    if (value === "") {
        e.target.value = "";
        return;
    }
    
    // Formato estilo alemán (puntos para miles)
    e.target.value = new Intl.NumberFormat('de-DE').format(value);
    
    // Ajustar posición del cursor
    let newLength = e.target.value.length;
    e.target.setSelectionRange(cursorPosition + (newLength - originalLength), cursorPosition + (newLength - originalLength));
};

// --- LÓGICA DE CÁLCULO ---
const calcular = (mUSD, mBS, tasa) => {
    let usdEntrado = limpiarMonto(mUSD);
    let bsEntrado = limpiarMonto(mBS);
    const t = limpiarMonto(tasa);
    
    let totalUSD = 0;

    if (usdEntrado > 0 && bsEntrado > 0 && t > 0) {
        totalUSD = usdEntrado + (bsEntrado / t);
    } else if (usdEntrado === 0 && bsEntrado > 0 && t > 0) {
        totalUSD = bsEntrado / t;
    } else if (bsEntrado === 0 && usdEntrado > 0) {
        totalUSD = usdEntrado;
    }
    
    return { 
        usd: totalUSD, 
        bs_original: bsEntrado, 
        usd_original: usdEntrado,
        t: t, 
        yo: totalUSD * 0.4, 
        local: totalUSD * 0.6 
    };
};

// --- ACTUALIZACIÓN EN VIVO ---
const updateLive = (e) => {
    // Formatear el campo actual si es de monto o tasa
    if (e && (e.target.id === 'monto' || e.target.id === 'monto_bs_input' || e.target.id === 'tasa')) {
        formatInput(e);
    }

    const valUSD = document.getElementById('monto').value;
    const valBS = document.getElementById('monto_bs_input').value;
    const valTasa = document.getElementById('tasa').value;
    const metodoInput = document.getElementById('metodo-pago');

    const res = calcular(valUSD, valBS, valTasa);
    
    // Mostrar total en amarillo arriba
    liveCalc.innerText = res.usd > 0 ? `Total: $${res.usd.toLocaleString('de-DE', {minimumFractionDigits: 2})}` : "";

    // Lógica DETECCIÓN MIXTA AUTOMÁTICA
    const u = limpiarMonto(valUSD);
    const b = limpiarMonto(valBS);

    if (u > 0 && b > 0) {
        metodoInput.value = `Mixto (Recibido: $${valUSD} + ${valBS} Bs)`;
    } else if (u > 0 && b === 0) {
        metodoInput.value = "Efectivo USD";
    } else if (b > 0 && u === 0) {
        metodoInput.value = "Pago en Bolívares";
    } else {
        metodoInput.value = ""; 
    }
};

document.getElementById('monto').addEventListener('input', updateLive);
document.getElementById('monto_bs_input').addEventListener('input', updateLive);
document.getElementById('tasa').addEventListener('input', updateLive);

const generarPDF = () => {
    const { jsPDF } = window.jspdf;
    const historial = JSON.parse(localStorage.getItem('ganancias_prisma')) || [];

    // 1. Rango de fecha (Domingo a Sábado)
    const hoy = new Date();
    const primerDia = new Date(hoy.setDate(hoy.getDate() - hoy.getDay())); 
    const ultimoDia = new Date(hoy.setDate(hoy.getDate() - hoy.getDay() + 6)); 
    
    const f = (date) => date.toLocaleDateString('es-ES');

    // --- NUEVO FORMATO DE HORA (9:11 p. m.) ---
    const ahora = new Date();
    const horaEmision = ahora.toLocaleTimeString('es-ES', { 
        hour: 'numeric', 
        minute: '2-digit', 
        hour12: true 
    });
    const fechaEmision = `${f(ahora)}, ${horaEmision}`;

    // Filtrar registros de la semana
    const registrosSemana = historial.filter(reg => {
        const fechaReg = new Date(reg.fecha + "T00:00:00");
        return fechaReg >= primerDia && fechaReg <= ultimoDia;
    });

    if (registrosSemana.length === 0) {
        alert("No hay servicios registrados en esta semana.");
        return;
    }

    const doc = new jsPDF('landscape');
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // --- FORMATO DE NÚMEROS (2 DECIMALES MÁXIMO) ---
    const fmt = new Intl.NumberFormat('de-DE', { 
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2 
    });

   // --- ENCABEZADO ---
    // Nombre del estudio en cursiva elegante
doc.setFont("times", "bolditalic");    doc.setFontSize(32); 
    doc.setTextColor(184, 134, 11); // Dorado
    doc.text("PRISMA BEAUTY STUDIO", pageWidth / 2, 22, { align: 'center' });

    // Subtítulo
    doc.setFont("helvetica", "normal");
    doc.setFontSize(14);
    doc.setTextColor(120, 120, 120);
    doc.text("REPORTE SEMANAL DE INGRESOS", pageWidth / 2, 30, { align: 'center' });

    // --- REINCORPORACIÓN DE PERIODO Y HORA ---
    doc.setFontSize(10);
    doc.setTextColor(150, 150, 150);
    // Usamos la variable fechaEmision que definimos arriba con el formato "p. m."
    doc.text(`Periodo: ${f(primerDia)} - ${f(ultimoDia)}  |  Emitido: ${fechaEmision}`, pageWidth / 2, 38, { align: 'center' });

    // Línea decorativa dorada
    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.5);
    doc.line(40, 42, pageWidth - 40, 42);

    // Tabla
    let totalUSD = 0, totalBS = 0, yoUSD = 0, yoBS = 0, localUSD = 0, localBS = 0;
    const rows = registrosSemana.map(reg => {
        const t = reg.tasa_dia;
        totalUSD += reg.monto_usd;
        totalBS += (reg.monto_usd * t);
        yoUSD += reg.ganancia_yo_usd;
        yoBS += reg.ganancia_yo_bs;
        localUSD += reg.ganancia_local_usd;
        localBS += reg.ganancia_local_bs;

        return [
            reg.fecha,
            reg.cliente.toUpperCase(),
            reg.servicio,
            reg.metodo_pago,
            fmt.format(t),
            `$ ${fmt.format(reg.monto_usd)}`,
            `${fmt.format(reg.monto_usd * t)} Bs`,
            `$${fmt.format(reg.ganancia_local_usd)} / ${fmt.format(reg.ganancia_local_bs)} Bs`,
            `$${fmt.format(reg.ganancia_yo_usd)} / ${fmt.format(reg.ganancia_yo_bs)} Bs`
        ];
    });

    doc.autoTable({
        startY: 48,
        head: [['FECHA', 'CLIENTA', 'SERVICIO', 'MÉTODO / DESGLOSE', 'TASA', 'TOTAL $', 'TOTAL BS', 'LOCAL 60%', 'PERSONAL 40%']],
        body: rows,
        theme: 'striped',
        headStyles: { fillColor: [184, 134, 11], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8 }
    });

    // Cuadro de Resumen
    let finalY = doc.lastAutoTable.finalY + 15;
    doc.setFillColor(255, 253, 245);
    doc.setDrawColor(212, 175, 55);
    doc.roundedRect(15, finalY, 160, 45, 3, 3, 'FD');

    doc.setFontSize(12);
    doc.setTextColor(184, 134, 11);
    doc.setFont(undefined, 'bold');
    doc.text("RESUMEN GENERAL DE CUENTAS", 22, finalY + 10);

    doc.setFontSize(10);
    doc.setTextColor(60, 60, 60);
    doc.setFont(undefined, 'normal');
    doc.text("GANANCIA PERSONAL (40%):", 22, finalY + 20);
    doc.setFont(undefined, 'bold');
    doc.text(`$ ${fmt.format(yoUSD)}  |  ${fmt.format(yoBS)} Bs`, 85, finalY + 20);

    doc.setFont(undefined, 'normal');
    doc.text("GANANCIA LOCAL (60%):", 22, finalY + 28);
    doc.setFont(undefined, 'bold');
    doc.text(`$ ${fmt.format(localUSD)}  |  ${fmt.format(localBS)} Bs`, 85, finalY + 28);

    doc.setDrawColor(230, 230, 230);
    doc.line(22, finalY + 32, 165, finalY + 32);

   // --- TOTAL NETO: TEXTO NEGRO, NÚMEROS EN VERDE ---
    doc.setFontSize(13);
    doc.setFont(undefined, 'bold');
    
    // 1. Etiqueta en Negro
    doc.setTextColor(0, 0, 0); 
    doc.text("TOTAL NETO SEMANA:", 22, finalY + 40);

    // 2. Montos en Verde
    doc.setTextColor(16, 185, 129); 
    const textoMontos = `$ ${fmt.format(totalUSD)} USD  —  ${fmt.format(totalBS)} BS`;
    doc.text(textoMontos, 85, finalY + 40);

    // --- GUARDAR CON FECHA COMPLETA (Día_Mes_Año) ---
    const dia = String(ahora.getDate()).padStart(2, '0');
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const anio = ahora.getFullYear();

    doc.save(`Reporte_Prisma_${dia}_${mes}_${anio}.pdf`);
};
// --- RENDERIZADO DEL HISTORIAL ---
const render = () => {
    const historial = JSON.parse(localStorage.getItem('ganancias_prisma')) || [];
    const fmt = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    
    let aYoU = 0; let aYoB = 0; let aLoU = 0; let aLoB = 0;

    historial.forEach(reg => {
        const t = parseFloat(reg.tasa_dia) || 0;
        const y = parseFloat(reg.ganancia_yo_usd) || 0;
        const l = parseFloat(reg.ganancia_local_usd) || 0;
        aYoU += y; aYoB += (y * t);
        aLoU += l; aLoB += (l * t);
    });

    totalYoUSD_DOM.innerText = `$${fmt.format(aYoU)}`;
    totalYoBS_DOM.innerText = `${fmt.format(aYoB)} Bs`;
    totalLocalUSD_DOM.innerText = `$${fmt.format(aLoU)}`;
    totalLocalBS_DOM.innerText = `${fmt.format(aLoB)} Bs`;

    if (historial.length === 0) {
        listaDiv.innerHTML = `<p style="text-align:center; opacity:0.4; font-size:0.8rem; margin-top:20px;">Sin registros.</p>`;
        return;
    }

 listaDiv.innerHTML = historial.map(reg => {
    const mUSD = parseFloat(reg.monto_usd) || 0;
    const mTasa = parseFloat(reg.tasa_dia) || 1;
    const esMixto = reg.metodo_pago?.toLowerCase().includes('mixto');
    const parteBs = parseFloat(reg.monto_bs_cash) || 0;
    const parteUsd = mUSD - (parteBs / mTasa);

    return `
    <div class="card" style="border-left-color: ${reg.sincronizado ? '#d4af37' : '#ff8a80'}">
        <div class="btn-delete" onclick="borrarRegistro(${reg.id})">✕</div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
            <div>
                <strong style="font-size: 1.1rem;">${reg.cliente}</strong>
                <div style="font-size: 0.8rem; color: #666;">
                    ${reg.servicio} 
                    ${!reg.sincronizado ? '<span style="color:#ff8a80; font-size:0.6rem;">(Pendiente ☁️)</span>' : ''}
                </div>
            </div>
            <div style="text-align: right;">
                <span style="color: #10b981; font-weight: 700; font-size: 1.1rem;">$${fmt.format(mUSD)}</span>
                <br>
                <small style="color: #94a3b8; font-weight: 600;">${fmt.format(mUSD * mTasa)} Bs</small>
            </div>
        </div>

        ${esMixto ? `
        <div style="background: #fff5f5; padding: 8px; border-radius: 8px; margin: 10px 0; border: 1px dashed #feb2b2; display: flex; justify-content: space-between; font-size: 0.75rem;">
            <span style="color: #c53030;"> Recibido en $: <strong>$${fmt.format(parteUsd)}</strong></span>
            <span style="color: #c53030;">Recibido en Bs: <strong>${fmt.format(parteBs)}</strong></span>
        </div>
        ` : ''}

        <div class="tags-container">
            <span class="metodo-badge">💵 ${reg.metodo_pago}</span>
            <span class="metodo-badge">📅 ${reg.fecha.split('-').reverse().join('/')}</span>
            <span class="metodo-badge">📊 Tasa: ${fmt.format(mTasa)}</span>
        </div>
            <div class="split-box">
                <div class="split-item">
                    <span class="split-label">Mi 40%</span>
                    <span class="split-usd">$${fmt.format(reg.ganancia_yo_usd)}</span>
                    <span class="split-bs">${fmt.format(reg.ganancia_yo_usd * mTasa)} Bs</span>
                </div>
                <div style="width:1px; background:#e2e8f0; margin:0 10px;"></div>
                <div class="split-item" style="text-align:right;">
                    <span class="split-label">Local 60%</span>
                    <span class="split-usd" style="color:#64748b;">$${fmt.format(reg.ganancia_local_usd)}</span>
                    <span class="split-bs">${fmt.format(reg.ganancia_local_usd * mTasa)} Bs</span>
                </div>
            </div>
        </div>`;
    }).join('');
};

// --- GUARDAR REGISTRO ---
form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar');
    btn.disabled = true;
    btn.innerText = "Registrando...";

    const c = calcular(document.getElementById('monto').value, document.getElementById('monto_bs_input').value, document.getElementById('tasa').value);
    
    const datos = {
        cliente: document.getElementById('cliente').value || 'Cliente',
        servicio: document.getElementById('servicio').value,
        monto_usd: c.usd, 
        monto_bs: c.usd * c.t, 
        tasa_dia: c.t,
        metodo_pago: document.getElementById('metodo-pago').value,
        fecha: document.getElementById('fecha').value,
        ganancia_yo_usd: c.yo, 
        ganancia_local_usd: c.local,
        ganancia_yo_bs: c.yo * c.t, 
        ganancia_local_bs: c.local * c.t
    };

    let idTemporal = Date.now();
    let sincronizado = false;

    try {
        if (supabaseClient && navigator.onLine) {
            const { data, error } = await supabaseClient.from('ganancias').insert([datos]).select();
            if (!error && data[0]) {
                idTemporal = data[0].id;
                sincronizado = true;
            }
        }
    } catch (err) { console.log("Offline: Guardando local"); }

    const paraLocal = { ...datos, id: idTemporal, monto_bs_cash: c.bs_original, sincronizado: sincronizado };
    let h = JSON.parse(localStorage.getItem('ganancias_prisma')) || [];
    h.unshift(paraLocal);
    localStorage.setItem('ganancias_prisma', JSON.stringify(h));
    
    form.reset();
    liveCalc.innerText = "";
    render();
    btn.disabled = false;
    btn.innerText = "Registrar Servicio";
});

// --- ELIMINAR ---
window.borrarRegistro = async (id) => {
    if (!id || !confirm("¿Eliminar este registro?")) return;
    let h = JSON.parse(localStorage.getItem('ganancias_prisma')) || [];
    const regABorrar = h.find(r => r.id === id);
    if (regABorrar && regABorrar.sincronizado && supabaseClient && navigator.onLine) {
        await supabaseClient.from('ganancias').delete().eq('id', id);
    }
    localStorage.setItem('ganancias_prisma', JSON.stringify(h.filter(r => r.id !== id)));
    render();
};

// --- SINCRONIZACIÓN ---
const subirPendientes = async () => {
    if (!navigator.onLine) return; 
    let h = JSON.parse(localStorage.getItem('ganancias_prisma')) || [];
    let huboCambios = false;
    for (let reg of h) {
        if (!reg.sincronizado) {
            try {
                const { id, sincronizado, monto_bs_cash, ...paraNube } = reg;
                const { data, error } = await supabaseClient.from('ganancias').insert([paraNube]).select();
                if (!error) {
                    reg.sincronizado = true;
                    if (data && data[0]) reg.id = data[0].id; 
                    huboCambios = true;
                }
            } catch (e) { }
        }
    }
    if (huboCambios) {
        localStorage.setItem('ganancias_prisma', JSON.stringify(h));
        render();
    }
};

window.addEventListener('online', subirPendientes);
document.addEventListener('DOMContentLoaded', () => { render(); subirPendientes(); });

// Al final de todo tu archivo app.js
document.addEventListener('DOMContentLoaded', () => {
    const botonPDF = document.getElementById('btn-reporte');
    if (botonPDF) {
        botonPDF.addEventListener('click', generarPDF);
    }
});

