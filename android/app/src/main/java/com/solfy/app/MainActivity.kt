package com.solfy.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.util.concurrent.Executors

/**
 * Solfy para Android: la interfaz del PC (app/renderer) dentro de un WebView.
 * - Se sirve desde https://appassets.androidplatform.net (contexto seguro: micrófono, AudioWorklet y WASM funcionan).
 * - /media/<id>/<archivo> entrega el audio de la biblioteca con soporte de Range (para poder saltar en la canción).
 * - Sin permiso INTERNET: la app no puede conectarse a nada.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var raiz: FrameLayout
    lateinit var bib: Biblioteca
    private lateinit var paquete: Paquete
    private lateinit var puente: Puente
    private val fondo = Executors.newSingleThreadExecutor()
    val version: String get() = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull() ?: "?"

    private var alElegir: ((List<Uri>) -> Unit)? = null
    private var alCrear: ((Uri?) -> Unit)? = null
    private var permisoPendiente: PermissionRequest? = null

    private val abrirDocumentos = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        alElegir?.invoke(uris ?: emptyList()); alElegir = null
    }
    private val crearDoc = registerForActivityResult(object : ActivityResultContracts.CreateDocument("application/octet-stream") {
        override fun createIntent(context: android.content.Context, input: String): Intent {
            // "nombre|tipo": el tipo MIME depende de lo que se exporta
            val (nombre, tipo) = input.split("|", limit = 2).let { it[0] to it.getOrElse(1) { "application/octet-stream" } }
            return super.createIntent(context, nombre).setType(tipo)
        }
    }) { uri -> alCrear?.invoke(uri); alCrear = null }
    private val pedirMicrofono = registerForActivityResult(ActivityResultContracts.RequestPermission()) { concedido ->
        permisoPendiente?.let { if (concedido) it.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else it.deny() }
        permisoPendiente = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        bib = Biblioteca(filesDir)
        paquete = Paquete(bib, version)
        if (0 != applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) WebView.setWebContentsDebuggingEnabled(true)

        raiz = FrameLayout(this)
        web = WebView(this)
        raiz.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(raiz)
        colorBarras(temaOscuro())
        ViewCompat.setOnApplyWindowInsetsListener(raiz) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true            // ajustes de la interfaz (localStorage)
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
            textZoom = 100
        }
        puente = Puente(this, web, bib, paquete)
        web.addJavascriptInterface(puente, "SolfyAndroid")

        val cargador = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                if (url.host != HOST) return bloqueado() // nada fuera de la app
                if (url.path?.startsWith("/media/") == true) return medio(request)
                return cargador.shouldInterceptRequest(url) ?: bloqueado()
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = request.url.host != HOST

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                // solo el micrófono, solo para la propia app (igual que en el PC)
                val soloAudio = request.resources.all { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
                if (!soloAudio || request.origin.host != HOST) { request.deny(); return }
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    permisoPendiente?.deny()
                    permisoPendiente = request
                    pedirMicrofono.launch(Manifest.permission.RECORD_AUDIO)
                }
            }

            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                android.util.Log.d("Solfy-ui", "${m.message()} (${m.sourceId()}:${m.lineNumber()})")
                return true
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // la interfaz cierra un diálogo o vuelve a la biblioteca; si no hay nada que hacer, la app pasa a segundo plano
                web.evaluateJavascript("window.__solfyBack ? window.__solfyBack() : false") { r ->
                    if (r != "true") moveTaskToBack(true)
                }
            }
        })

        web.loadUrl("https://$HOST/assets/www/index.html")
        recibirArchivo(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        recibirArchivo(intent)
    }

    override fun onPause() {
        // al salir de la app (llamada, otra app, pantalla apagada) se pausa la canción y se suelta el micrófono
        web.evaluateJavascript("window.__solfyPause && window.__solfyPause()", null)
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    // ---------- audio de la biblioteca, con Range ----------
    private fun bloqueado() = WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", emptyMap(), null)

    private fun medio(request: WebResourceRequest): WebResourceResponse {
        val partes = request.url.pathSegments // media, <id>, <archivo>
        val archivo = (if (partes.size == 3) runCatching { bib.medio(partes[1], partes[2]) }.getOrNull() else null)
            ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), null)
        val tam = archivo.length()
        val rango = request.requestHeaders.entries.firstOrNull { it.key.equals("Range", true) }?.value
        val m = rango?.let { Regex("""bytes=(\d*)-(\d*)""").matchEntire(it.trim()) }
        val cabeceras = mutableMapOf("Accept-Ranges" to "bytes", "Cache-Control" to "no-cache", "Access-Control-Allow-Origin" to "https://$HOST")
        if (m != null && (m.groupValues[1].isNotEmpty() || m.groupValues[2].isNotEmpty())) {
            val ini = m.groupValues[1].toLongOrNull() ?: (tam - (m.groupValues[2].toLongOrNull() ?: 0)).coerceAtLeast(0)
            val fin = (if (m.groupValues[1].isNotEmpty()) m.groupValues[2].toLongOrNull() else null)?.coerceAtMost(tam - 1) ?: (tam - 1)
            if (ini > fin || ini >= tam) return WebResourceResponse("audio/ogg", null, 416, "Range Not Satisfiable", mapOf("Content-Range" to "bytes */$tam"), null)
            val flujo = FileInputStream(archivo).apply { skip(ini) }
            cabeceras["Content-Range"] = "bytes $ini-$fin/$tam"
            cabeceras["Content-Length"] = (fin - ini + 1).toString()
            return WebResourceResponse("audio/ogg", null, 206, "Partial Content", cabeceras, LimitadoInputStream(flujo, fin - ini + 1))
        }
        cabeceras["Content-Length"] = tam.toString()
        return WebResourceResponse("audio/ogg", null, 200, "OK", cabeceras, FileInputStream(archivo))
    }

    // ---------- archivos ----------
    fun elegirDocumentos(alTerminar: (List<Uri>) -> Unit) = runOnUiThread {
        alElegir?.invoke(emptyList())
        alElegir = alTerminar
        abrirDocumentos.launch(arrayOf("*/*")) // .solfy no tiene tipo MIME registrado: se filtra por extensión al importar
    }

    fun crearDocumento(nombre: String, tipo: String, alTerminar: (Uri?) -> Unit) = runOnUiThread {
        alCrear?.invoke(null)
        alCrear = alTerminar
        crearDoc.launch("$nombre|$tipo")
    }

    fun tamanoMb(uri: Uri): Double = runCatching {
        contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) Math.round(c.getLong(0) / 1048576.0 * 10) / 10.0 else 0.0
        } ?: 0.0
    }.getOrDefault(0.0)

    private fun nombreDe(uri: Uri): String = runCatching {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    }.getOrNull() ?: uri.lastPathSegment ?: "archivo"

    /** Importa un archivo según su extensión. Devuelve lo mismo que el PC: la canción + kind (+ updated). */
    fun importarUri(uri: Uri): JSONObject {
        val nombre = nombreDe(uri)
        val ext = nombre.substringAfterLast('.', "").lowercase()
        return when (ext) {
            "solfy" -> contentResolver.openInputStream(uri)!!.use { paquete.importar(it) }
                .let { r -> JSONObject(r.cancion.toString()).put("kind", "package").put("updated", r.actualizada) }
            "mid", "midi", "kar" -> {
                val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
                JSONObject(paquete.importarMidi(bytes, nombre).cancion.toString()).put("kind", "midi")
            }
            "solfybackup" -> contentResolver.openInputStream(uri)!!.use { paquete.importarRespaldo(it) }
                .let { (s, p) -> JSONObject().put("kind", "backup").put("songs", s).put("scores", p) }
            "mp3" -> throw IllegalArgumentException("Los MP3 se procesan en Solfy para PC: ábrelo allí y usa 📱 Exportar.")
            else -> throw IllegalArgumentException("\"$nombre\": Solfy abre paquetes .solfy, MIDI y respaldos.")
        }
    }

    /** "Abrir con Solfy" / "Compartir con Solfy" desde WhatsApp, Drive, Archivos… */
    private fun recibirArchivo(intent: Intent?) {
        val uris = when (intent?.action) {
            Intent.ACTION_VIEW -> listOfNotNull(intent.data)
            Intent.ACTION_SEND -> listOfNotNull(if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM))
            Intent.ACTION_SEND_MULTIPLE -> (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()
            else -> emptyList()
        }
        if (uris.isEmpty()) return
        intent?.action = null
        fondo.execute {
            val resultados = org.json.JSONArray(uris.map { u ->
                runCatching { importarUri(u) }.getOrElse { e -> JSONObject().put("kind", "error").put("error", e.message ?: "Error") }
            })
            // espera a que la interfaz esté lista para mostrar el resultado
            runOnUiThread {
                web.evaluateJavascript("""
                    (function entregar(n){
                      if (window.__solfyImported) { window.__solfyImported($resultados); return; }
                      if (n < 200) setTimeout(function(){ entregar(n + 1); }, 150);
                    })(0);
                """.trimIndent(), null)
            }
        }
    }

    // ---------- ventana ----------
    fun temaOscuro(): Boolean = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    fun colorBarras(oscuro: Boolean) {
        val color = Color.parseColor(if (oscuro) "#1b1d20" else "#f7f7f8")
        raiz.setBackgroundColor(color)
        if (::web.isInitialized) web.setBackgroundColor(color)
        WindowCompat.getInsetsController(window, raiz).apply {
            isAppearanceLightStatusBars = !oscuro
            isAppearanceLightNavigationBars = !oscuro
        }
    }

    fun pantallaEncendida(encendida: Boolean) {
        if (encendida) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    companion object {
        const val HOST = "appassets.androidplatform.net"
    }
}

/** Entrega como máximo `restantes` bytes del flujo (respuestas 206 de un rango). */
class LimitadoInputStream(private val base: java.io.InputStream, private var restantes: Long) : java.io.InputStream() {
    override fun read(): Int {
        if (restantes <= 0) return -1
        val b = base.read()
        if (b >= 0) restantes--
        return b
    }

    override fun read(b: ByteArray, off: Int, len: Int): Int {
        if (restantes <= 0) return -1
        val n = base.read(b, off, minOf(len.toLong(), restantes).toInt())
        if (n > 0) restantes -= n
        return n
    }

    override fun close() = base.close()
}
