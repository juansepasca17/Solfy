// Solfy Android: crea window.solfy con la misma forma que app/preload.js del PC,
// así la interfaz (app/renderer) no cambia. Cada llamada va a Kotlin (Puente.kt).
// Se inserta en index.html antes de la interfaz, al compilar el APK (android/app/build.gradle.kts).
(function () {
  'use strict';
  if (window.solfy) return;
  var A = window.SolfyAndroid;
  if (!A) return;

  function call(metodo) {
    var args = Array.prototype.slice.call(arguments, 1);
    var r = JSON.parse(A[metodo].apply(A, args));
    if (!r.ok) throw new Error(r.error);
    return r.value;
  }
  // Promise para que la interfaz pueda usar await igual que en el PC
  function sync(metodo) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve, reject) {
      try { resolve(call.apply(null, [metodo].concat(args))); } catch (e) { reject(e); }
    });
  }

  // métodos que abren un diálogo del sistema: Kotlin responde después con __solfyCb(id, respuesta)
  var siguiente = 1;
  var pendientes = {};
  window.__solfyCb = function (id, texto) {
    var p = pendientes[id];
    delete pendientes[id];
    if (!p) return;
    var r = JSON.parse(texto);
    if (r.ok) p.resolve(r.value); else p.reject(new Error(r.error));
  };
  function async(metodo) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve, reject) {
      var id = siguiente++;
      pendientes[id] = { resolve: resolve, reject: reject };
      A[metodo].apply(A, [id].concat(args));
    });
  }

  window.solfy = {
    lessonVideo: function (number) { return sync('abrirClase',number); },
    platform: { name: 'android', canProcess: false, canTrain: true, canExportPackage: true, mediaAsBlob: true },
    mediaUrl: function (id, file) { return 'https://appassets.androidplatform.net/media/' + encodeURIComponent(id) + '/' + encodeURIComponent(file); },
    library: {
      list: function () { return sync('lista'); },
      load: function (id) { return sync('cargar', id); },
      pick: function () { return async('elegirArchivos'); },
      importFile: function () { return Promise.reject(new Error('Usa "Elegir archivo…"')); },
      retry: function () { return Promise.resolve(false); },
      remove: function (id) { return sync('borrar', id); },
      rename: function (id, t) { return sync('renombrar', id, String(t)); },
      exportMidi: function (id, mode, notes) { return async('exportarMidi', id, mode, notes ? JSON.stringify(notes) : ''); },
      exportPackage: function (id, selection) { return async('exportarPaquete', id, selection ? JSON.stringify(selection) : ''); },
      exportAllPackages: function () { return window.solfy.backup.export().then(function (r) { return r && { count: r.songs, dir: 'el respaldo' }; }); },
      exportMusicXml: function (id, mode, xml) { return async('exportarMusicXml', id, mode, xml); },
    },
    takes: {
      save: function (id, mime, b64) { return async('guardarToma', id, String(mime), String(b64)); },
      list: function () { return sync('listaTomas'); },
      read: function (id, file) { return async('leerToma', id, String(file)); },
      remove: function (id, file) { return sync('borrarToma', id, String(file)); },
      export: function (id, file) { return async('exportarToma', id, String(file)); },
    },
    backup: {
      export: function () { return async('exportarRespaldo'); },
      import: function () { return async('importarRespaldo'); },
    },
    engine: {
      cancel: function () { return Promise.resolve(true); },
      setDevice: function () { return Promise.resolve(true); },
      gpuInfo: function () { return Promise.resolve({ names: [], available: false, dml: false, models: false }); },
      onEvent: function () { return function () {}; },
    },
    notes: {
      save: function (id, mode, notes) { return sync('guardarNotas', id, mode, JSON.stringify(notes)); },
      restore: function (id, mode) { return sync('restaurarNotas', id, mode); },
    },
    lyrics: { save: function (id, words, text) { return sync('guardarLetra', id, JSON.stringify(words), JSON.stringify({text})); } },
    scores: {
      add: function (e) { return sync('agregarPuntaje', JSON.stringify(e)); },
      list: function () { return sync('puntajes'); },
    },
    info: function () { return sync('info'); },
  };

  // práctica limpia en el celular: solo las notas, con el botón de ajustes y ▶ flotando abajo a la derecha.
  // ese botón abre el resto de los controles en un panel desde abajo. Solo cambia la vista: la lógica es la del PC.
  function practicaLimpia() {
    var controles = document.querySelector('#view-practice .controls');
    var barra = controles && controles.querySelector('.row');
    if (!barra || document.getElementById('btn-opciones')) return;
    var editor = document.getElementById('editor-bar');
    if (editor) controles.before(editor);
    var seek = document.getElementById('seek');
    if (seek) controles.insertBefore(Object.assign(document.createElement('div'), { className: 'row barra-seek' }), barra).appendChild(seek);
    var b = document.createElement('button');
    b.id = 'btn-opciones';
    b.className = 'btn round';
    b.title = 'Más controles';
    b.setAttribute('aria-label', 'Más controles');
    b.setAttribute('aria-expanded', 'false');
    controles.id = 'controles-practica';
    b.setAttribute('aria-controls', controles.id);
    // ícono "ajustes" dibujado (tres líneas con perillas): se ve igual en todos los celulares
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">' +
      '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/>' +
      '<circle cx="16" cy="6" r="2.2"/><circle cx="10" cy="12" r="2.2"/><circle cx="18" cy="18" r="2.2"/></svg>';
    barra.appendChild(b);
    var raiz = document.documentElement;
    var play = document.getElementById('btn-play');
    var pausadoPorPanel = false;
    function sonando() { try { return !!(window.__solfyStatus && window.__solfyStatus().playing); } catch (e) { return false; } }
    // abrir el panel pausa la canción; cerrarlo (tocar las notas o deslizar hacia abajo) la retoma
    function abrir() {
      raiz.classList.add('opciones-abiertas');
      b.setAttribute('aria-expanded', 'true');
      controles.scrollTop = 0;
      pausadoPorPanel = sonando();
      if (pausadoPorPanel) play.click();
    }
    function cerrar(reanudar) {
      if (!raiz.classList.contains('opciones-abiertas')) return false;
      raiz.classList.remove('opciones-abiertas');
      b.setAttribute('aria-expanded', 'false');
      var retomar = reanudar && pausadoPorPanel && !sonando();
      pausadoPorPanel = false;
      if (retomar) play.click();
      return true;
    }
    window.__solfyClosePracticeControls = cerrar;
    b.addEventListener('click', function () { if (!cerrar(true)) abrir(); });
    // si tocas ▶/❚❚ con el panel abierto, decides tú: ya no se retoma sola al cerrar
    play.addEventListener('click', function (e) { if (e.isTrusted) pausadoPorPanel = false; });
    document.getElementById('btn-stop').addEventListener('click', function () { pausadoPorPanel = false; });
    document.getElementById('stage').addEventListener('pointerdown', function () { cerrar(true); }, true);
    // deslizar el panel hacia abajo (estando arriba del todo) lo cierra
    var y0 = null;
    controles.addEventListener('touchstart', function (e) { y0 = controles.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    controles.addEventListener('touchend', function (e) {
      if (y0 !== null && e.changedTouches[0].clientY - y0 > 70) cerrar(true);
      y0 = null;
    }, { passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', practicaLimpia);
  else practicaLimpia();

  // La gráfica es estática. Algunos WebView no componen la capa del canvas
  // dentro del diálogo. Publicar una imagen local al terminar cada medición.
  function mostrarComparacion(dialogo) {
    var canvas = dialogo.querySelector('canvas');
    var estado = dialogo.querySelector('#ab-state');
    if (!canvas || !estado) return;
    var copia = new Image();
    copia.alt = canvas.getAttribute('aria-label');
    copia.className = 'curvas-vocales';
    copia.hidden = true;
    canvas.after(copia);
    function actualizar() {
      copia.src = canvas.toDataURL('image/png');
    }
    copia.onload = function () {
      canvas.hidden = true;
      copia.hidden = false;
    };
    var cambios = new MutationObserver(actualizar);
    cambios.observe(estado, {childList:true});
    dialogo.addEventListener('close', function () { cambios.disconnect(); }, {once:true});
    actualizar();
  }
  function observarDialogos() {
    new MutationObserver(function (cambios) {
      cambios.forEach(function (cambio) {
        cambio.addedNodes.forEach(function (nodo) {
          if (nodo.id === 'compare-take') mostrarComparacion(nodo);
        });
      });
    }).observe(document.body, {childList:true});
  }
  if (document.body) observarDialogos();
  else document.addEventListener('DOMContentLoaded', observarDialogos, {once:true});

  // pantalla encendida mientras suena la canción; barras del sistema con el color del tema
  var encendida = false;
  var temaOscuro = null;
  setInterval(function () {
    try {
      var sonando = !!(window.__solfyStatus && window.__solfyStatus().playing);
      if (sonando !== encendida) { encendida = sonando; A.pantallaEncendida(sonando); }
      var oscuro = document.documentElement.dataset.theme === 'dark';
      if (oscuro !== temaOscuro) { temaOscuro = oscuro; A.tema(oscuro); }
    } catch (e) { /* la interfaz todavía carga */ }
  }, 1000);
})();
