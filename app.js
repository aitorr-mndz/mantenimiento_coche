// 1. NAVEGACIÓN DEL MENÚ DE 4 PESTAÑAS
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('activo'));
        document.querySelectorAll('.vista-seccion').forEach(v => v.classList.add('seccion-oculto'));
        btn.classList.add('activo');
        document.getElementById(btn.dataset.vista).classList.remove('seccion-oculto');
    });
});

// =========================================================================
// 2. SOLO LA URL DE TU REALTIME DATABASE (SIN CREAR APP WEB NI API KEY)
// =========================================================================
const proyecto = "mantenimientocoche-default-rtdb";
const DB_URL = "https://" + proyecto + ".europe-west1.firebasedatabase.app";
// =========================================================================

let vehiculosGuardados = new Array();
let todosLosRegistros = new Array();

const alertaVehiculo = document.getElementById('alerta-vehiculo');
const contenedorAlertas = document.getElementById('contenedor-alertas');
const filtroVehiculo = document.getElementById('filtro-vehiculo');
const listaVehiculosEl = document.getElementById('lista-vehiculos');
const listaRegistrosEl = document.getElementById('lista-registros');
const totalEl = document.getElementById('gasto-total');

// FUNCIONES DE CONEXIÓN DIRECTA A FIREBASE (API REST)
async function fbGet(ruta) {
    const res = await fetch(`${DB_URL}/${ruta}.json`);
    if (!res.ok) throw new Error("No se pudo leer la base de datos");
    return await res.json();
}

async function fbPost(ruta, datos) {
    const res = await fetch(`${DB_URL}/${ruta}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
    });
    if (!res.ok) throw new Error("Error al guardar en Firebase");
    return await res.json();
}

async function fbPatch(ruta, datos) {
    const res = await fetch(`${DB_URL}/${ruta}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
    });
    if (!res.ok) throw new Error("Error al actualizar en Firebase");
    return await res.json();
}

async function fbDelete(ruta) {
    const res = await fetch(`${DB_URL}/${ruta}.json`, { method: 'DELETE' });
    if (!res.ok) throw new Error("Error al borrar en Firebase");
}

// ACTUALIZAR KILÓMETROS ACTUALES DEL VEHÍCULO
const btnActualizarKm = document.getElementById('btn-actualizar-km');
if (btnActualizarKm) {
    btnActualizarKm.addEventListener('click', async () => {
        const matriculaSel = alertaVehiculo.value;
        const coche = vehiculosGuardados.find(v => v.matricula === matriculaSel);
        if (!coche) return alert("Selecciona un coche primero.");

        const nuevosKm = Number(document.getElementById('input-km-actuales').value);
        if (!nuevosKm || nuevosKm <= 0) return alert("Introduce un kilometraje válido.");

        try {
            await fbPatch(`vehiculos/${coche.id}`, { kmActuales: nuevosKm });
            document.getElementById('input-km-actuales').value = '';
            await cargarVehiculos();
            actualizarAlertas();
        } catch (error) {
            alert("Error al actualizar kilómetros: " + error.message);
        }
    });
}

// AGREGAR COCHE
document.getElementById('form-vehiculo').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const matricula = document.getElementById('v-matricula').value.toUpperCase().trim();
        const marca = document.getElementById('v-marca').value.trim();
        const modelo = document.getElementById('v-modelo').value.trim();

        await fbPost("vehiculos", { matricula, marca, modelo });
        e.target.reset();
        await cargarVehiculos();
        actualizarAlertas();
    } catch (error) {
        alert("Error al agregar coche: " + error.message);
    }
});

// CONFIGURAR PRÓXIMA ITV
document.getElementById('form-itv').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const coche = vehiculosGuardados.find(v => v.id === document.getElementById('itv-vehiculo').value);
        if (!coche) return alert("Selecciona un coche.");

        const proximaItv = document.getElementById('itv-fecha').value;
        const itvAnios = Number(document.getElementById('itv-periodicidad').value);
        const coste = parseFloat(document.getElementById('itv-coste').value) || 0;

        await fbPatch(`vehiculos/${coche.id}`, { proximaItv, itvAnios });

        if (coste > 0) {
            await fbPost("mantenimientos", {
                matricula: coche.matricula,
                marca: coche.marca,
                modelo: coche.modelo,
                fecha: new Date().toISOString().split('T').at(0),
                km: 0,
                tipo: "ITV",
                coste,
                notas: `Próxima ITV fijada para ${proximaItv} (cada ${itvAnios} año/s)`
            });
        }

        e.target.reset();
        await cargarVehiculos();
        await cargarRegistros();
        alert(`Próxima ITV de ${coche.matricula} guardada.`);
    } catch (error) {
        alert("Error al guardar ITV: " + error.message);
    }
});

// CONFIGURAR PRÓXIMO SEGURO
document.getElementById('form-seguro').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const coche = vehiculosGuardados.find(v => v.id === document.getElementById('seg-vehiculo').value);
        if (!coche) return alert("Selecciona un coche.");

        const proximoSeguro = document.getElementById('seg-fecha').value;
        const coste = parseFloat(document.getElementById('seg-coste').value) || 0;
        const notasSeguro = document.getElementById('seg-notas').value.trim();

        await fbPatch(`vehiculos/${coche.id}`, { proximoSeguro, notasSeguro });

        if (coste > 0) {
            await fbPost("mantenimientos", {
                matricula: coche.matricula,
                marca: coche.marca,
                modelo: coche.modelo,
                fecha: new Date().toISOString().split('T').at(0),
                km: 0,
                tipo: "Seguro",
                coste,
                notas: `${notasSeguro || 'Póliza'} · Próximo pago: ${proximoSeguro}`
            });
        }

        e.target.reset();
        await cargarVehiculos();
        await cargarRegistros();
        alert(`Fecha de seguro de ${coche.matricula} guardada.`);
    } catch (error) {
        alert("Error al guardar seguro: " + error.message);
    }
});

// REGISTRAR MANTENIMIENTO
document.getElementById('form-mantenimiento').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const coche = vehiculosGuardados.find(v => v.id === document.getElementById('m-vehiculo').value);
        if (!coche) return alert("Selecciona un coche.");

        const fecha = document.getElementById('m-fecha').value;
        const km = Number(document.getElementById('m-km').value);
        const tipo = document.getElementById('m-tipo').value;
        const intervaloKm = Number(document.getElementById('m-intervalo-km').value) || 15000;
        const coste = parseFloat(document.getElementById('m-coste').value);
        const notas = document.getElementById('m-notas').value;

        await fbPost("mantenimientos", {
            matricula: coche.matricula,
            marca: coche.marca,
            modelo: coche.modelo,
            fecha,
            km,
            tipo,
            intervaloKm,
            coste,
            notas
        });

        // Actualizamos los km actuales si son mayores a los registrados
        const datosActualizar = {};
        if (km > (coche.kmActuales || 0)) {
            datosActualizar.kmActuales = km;
        }

        // Si es aceite o revisión, actualizamos el próximo mantenimiento del coche
        if (tipo === "Aceite y filtros" || tipo === "Revisión general") {
            const fechaProx = new Date(fecha + "T00:00:00");
            fechaProx.setFullYear(fechaProx.getFullYear() + 1);
            datosActualizar.proximoMantKm = km + intervaloKm;
            datosActualizar.proximoMantFecha = fechaProx.toISOString().split('T').at(0);
        }

        if (Object.keys(datosActualizar).length > 0) {
            await fbPatch(`vehiculos/${coche.id}`, datosActualizar);
        }

        e.target.reset();
        document.getElementById('m-intervalo-km').value = 15000;
        await cargarVehiculos();
        await cargarRegistros();
    } catch (error) {
        alert("Error al guardar mantenimiento: " + error.message);
    }
});

// CARGAR VEHÍCULOS
async function cargarVehiculos() {
    const matriculaPrevia = alertaVehiculo.value;
    const datos = await fbGet("vehiculos");
    vehiculosGuardados = new Array();
    listaVehiculosEl.innerHTML = '';
    filtroVehiculo.innerHTML = '<option value="TODOS">Todos los vehículos</option>';
    alertaVehiculo.innerHTML = '';

    const selectsCoches = document.querySelectorAll('.select-lista-coches');
    selectsCoches.forEach(s => s.innerHTML = '<option value="">Selecciona un coche...</option>');

    if (datos) {
        vehiculosGuardados = Object.keys(datos).map(key => ({ id: key, ...datos.valueOf()[key] }));

        vehiculosGuardados.forEach((v) => {
            const chip = document.createElement('div');
            chip.className = 'chip-coche';
            chip.innerHTML = `<strong>${v.matricula}</strong> ${v.marca} ${v.modelo} <button title="Eliminar coche" data-id="${v.id}">×</button>`;
            listaVehiculosEl.appendChild(chip);

            selectsCoches.forEach(s => {
                const opt = document.createElement('option');
                opt.value = v.id;
                opt.textContent = `${v.matricula} - ${v.marca} ${v.modelo}`;
                s.appendChild(opt);
            });

            const optFiltro = document.createElement('option');
            optFiltro.value = v.matricula;
            optFiltro.textContent = `${v.matricula} (${v.marca} ${v.modelo})`;
            filtroVehiculo.appendChild(optFiltro);

            const optAlerta = document.createElement('option');
            optAlerta.value = v.matricula;
            optAlerta.textContent = `${v.matricula} - ${v.marca} ${v.modelo}`;
            alertaVehiculo.appendChild(optAlerta);
        });

        if (vehiculosGuardados.length === 1) {
            selectsCoches.forEach(s => s.value = vehiculosGuardados.at(0).id);
        }
        if (matriculaPrevia && vehiculosGuardados.some(v => v.matricula === matriculaPrevia)) {
            alertaVehiculo.value = matriculaPrevia;
        }
    } else {
        listaVehiculosEl.innerHTML = '<span style="color:#94a3b8; font-size:0.9rem;">Aún no has agregado ningún coche.</span>';
        alertaVehiculo.innerHTML = '<option value="">Sin vehículos</option>';
    }

    document.querySelectorAll('.chip-coche button').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (confirm('¿Eliminar este coche de tu lista?')) {
                await fbDelete(`vehiculos/${btn.dataset.id}`);
                await cargarVehiculos();
                actualizarAlertas();
            }
        });
    });
}

// CARGAR MANTENIMIENTOS
async function cargarRegistros() {
    listaRegistrosEl.innerHTML = '<tr><td colspan="8">Cargando...</td></tr>';
    const datos = await fbGet("mantenimientos");
    todosLosRegistros = new Array();

    if (datos) {
        todosLosRegistros = Object.keys(datos).map(key => ({ id: key, ...datos.valueOf()[key] }));
        todosLosRegistros.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    }
    renderizarTabla();
    actualizarAlertas();
}

// ACTUALIZAR TARJETAS DE VENCIMIENTOS
function actualizarAlertas() {
    const matriculaSel = alertaVehiculo.value;
    if (!matriculaSel) {
        contenedorAlertas.innerHTML = '<p class="texto-vacio">Añade un coche en "Mis Coches" para ver sus próximos vencimientos.</p>';
        return;
    }

    const coche = vehiculosGuardados.find(v => v.matricula === matriculaSel);
    const registrosCoche = todosLosRegistros.filter(r => r.matricula === matriculaSel);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    // Toma el mayor valor entre el historial y los km actualizados manualmente
    const maxHistorial = registrosCoche.length > 0 ? Math.max(...registrosCoche.map(r => r.km || 0)) : 0;
    const kmActuales = Math.max(maxHistorial, coche?.kmActuales || 0);

    function crearTarjetaFecha(titulo, icono, fechaStr, subtextoExtra = "") {
        if (!fechaStr) {
            return `<div class="alerta-card alerta-neutro"><div class="alerta-titulo">${icono} ${titulo}</div><div class="alerta-valor">Sin configurar</div><div class="alerta-detalle">Configúralo en su pestaña</div></div>`;
        }
        const fechaVenc = new Date(fechaStr + "T00:00:00");
        const diasRestantes = Math.ceil((fechaVenc - hoy) / (1000 * 60 * 60 * 24));

        let estado = "alerta-ok";
        let textoEstado = `Faltan ${diasRestantes} días`;
        if (diasRestantes < 0) {
            estado = "alerta-peligro";
            textoEstado = `¡Vencido hace ${Math.abs(diasRestantes)} días!`;
        } else if (diasRestantes <= 30) {
            estado = "alerta-aviso";
            textoEstado = `¡Atención! Quedan ${diasRestantes} días`;
        }

        return `<div class="alerta-card ${estado}"><div class="alerta-titulo">${icono} ${titulo}</div><div class="alerta-valor">${fechaVenc.toLocaleDateString('es-ES')}</div><div class="alerta-detalle">${textoEstado}${subtextoExtra ? ' · ' + subtextoExtra : ''}</div></div>`;
    }

    let htmlMant = '';
    if (!coche || !coche.proximoMantKm) {
        htmlMant = `<div class="alerta-card alerta-neutro"><div class="alerta-titulo">🔧 Próximo Mantenimiento</div><div class="alerta-valor">Sin configurar</div><div class="alerta-detalle">Registra un cambio de aceite</div></div>`;
    } else {
        const kmRestantes = coche.proximoMantKm - kmActuales;
        const fechaVenc = new Date(coche.proximoMantFecha + "T00:00:00");
        const diasRestantes = Math.ceil((fechaVenc - hoy) / (1000 * 60 * 60 * 24));

        let estado = "alerta-ok";
        if (kmRestantes <= 0 || diasRestantes < 0) estado = "alerta-peligro";
        else if (kmRestantes <= 1500 || diasRestantes <= 30) estado = "alerta-aviso";

        const textoKm = kmRestantes >= 0
            ? `Quedan ${kmRestantes.toLocaleString('es-ES')} km (actual: ${kmActuales.toLocaleString('es-ES')} km)`
            : `¡Pasado por ${Math.abs(kmRestantes).toLocaleString('es-ES')} km!`;

        htmlMant = `<div class="alerta-card ${estado}"><div class="alerta-titulo">🔧 Próximo Mantenimiento</div><div class="alerta-valor">${coche.proximoMantKm.toLocaleString('es-ES')} km</div><div class="alerta-detalle">${textoKm} · o antes del ${fechaVenc.toLocaleDateString('es-ES')}</div></div>`;
    }

    contenedorAlertas.innerHTML =
        crearTarjetaFecha("Próxima ITV", "📋", coche?.proximaItv, coche?.itvAnios ? `Cada ${coche.itvAnios} año(s)` : "") +
        crearTarjetaFecha("Pago del Seguro", "🛡️", coche?.proximoSeguro, coche?.notasSeguro || "") +
        htmlMant;
}

// PINTAR HISTORIAL
function renderizarTabla() {
    listaRegistrosEl.innerHTML = '';
    let total = 0;
    const filtro = filtroVehiculo.value;

    const filtrados = filtro === 'TODOS'
        ? todosLosRegistros
        : todosLosRegistros.filter(r => r.matricula === filtro);

    filtrados.forEach((reg) => {
        total += reg.coste || 0;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${reg.matricula}</strong></td>
            <td>${reg.marca || ''} ${reg.modelo || ''}</td>
            <td>${reg.fecha}</td>
            <td>${reg.km ? reg.km.toLocaleString('es-ES') + ' km' : '-'}</td>
            <td>${reg.tipo}</td>
            <td>${(reg.coste || 0).toFixed(2)} €</td>
            <td>${reg.notas || '-'}</td>
            <td><button class="btn-del" data-id="${reg.id}">X</button></td>
        `;
        listaRegistrosEl.appendChild(tr);
    });

    totalEl.textContent = `Total gastado: ${total.toFixed(2)} €`;

    document.querySelectorAll('.btn-del').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (confirm('¿Borrar este registro?')) {
                await fbDelete(`mantenimientos/${btn.dataset.id}`);
                cargarRegistros();
            }
        });
    });
}

filtroVehiculo.addEventListener('change', renderizarTabla);
alertaVehiculo.addEventListener('change', actualizarAlertas);

// REGISTRAR SERVICE WORKER PARA INSTALACIÓN (PWA)
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// INICIALIZAR AL ABRIR
(async () => {
    try {
        await cargarVehiculos();
        await cargarRegistros();
    } catch (err) {
        console.error(err);
        contenedorAlertas.innerHTML = `<p class="texto-vacio" style="color:#f87171;">⚠️ Error al conectar con la URL de Firebase. Revisa la variable DB_URL en app.js.</p>`;
    }
})();
