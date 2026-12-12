package com.solfy.app

import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Lo que la interfaz llama desde bridge.js (window.SolfyAndroid). Cada método síncrono devuelve
 * {"ok":true,"value":…} o {"ok":false,"error":"…"}; los que abren un diálogo del sistema responden
 * después llamando a window.__solfyCb(id, respuesta).
 */
class Puente(private val actividad: MainActivity, private val web: WebView, private val bib: Biblioteca, private val paquete: Paquete) {
    private val trabajo = Executors.newSingleThreadExecutor()

    private fun ok(valor: Any?): String = JSONObject().put("ok", true).put("value", valor ?: JSONObject.NULL).toString()
    private fun error(e: Throwable): String = JSONObject().put("ok", false).put("error", e.message ?: e.toString()).toString()
    private inline fun responder(bloque: () -> Any?): String = try { ok(bloque()) } catch (e: Throwable) { error(e) }

    /** Respuesta diferida (diálogos): se entrega en el hilo de la interfaz. */
    fun entregar(id: Int, respuesta: String) {
        actividad.runOnUiThread { web.evaluateJavascript("window.__solfyCb && window.__solfyCb($id, ${JSONObject.quote(respuesta)})", null) }
    }
    private fun diferido(id: Int, bloque: () -> Any?) = trabajo.execute { entregar(id, responder(bloque)) }

    @JavascriptInterface fun info(): String = responder { JSONObject().put("version", actividad.version).put("dark", actividad.temaOscuro()) }
    @JavascriptInterface fun lista(): String = responder { bib.lista() }
    @JavascriptInterface fun cargar(id: String): String = responder { bib.cargar(id) }
    @JavascriptInterface fun borrar(id: String): String = responder { bib.borrar(id); true }
    @JavascriptInterface fun renombrar(id: String, titulo: String): String = responder { bib.renombrar(id, titulo) }
    @JavascriptInterface fun guardarNotas(id: String, modo: String, json: String): String = responder { bib.guardarNotas(id, modo, JSONArray(json)) }
    @JavascriptInterface fun restaurarNotas(id: String, modo: String): String = responder { bib.restaurarNotas(id, modo) }
    @JavascriptInterface fun guardarLetra(id: String, json: String): String = responder { bib.guardarLetra(id, JSONArray(json)) }
    @JavascriptInterface fun puntajes(): String = responder { bib.puntajes() }
    @JavascriptInterface fun agregarPuntaje(json: String): String = responder { bib.agregarPuntaje(JSONObject(json)) }

    /** Mantener la pantalla encendida mientras suena la canción. */
    @JavascriptInterface fun pantallaEncendida(encendida: Boolean) = actividad.runOnUiThread { actividad.pantallaEncendida(encendida) }

    /** Colores de las barras del sistema según el tema de la app. */
    @JavascriptInterface fun tema(oscuro: Boolean) = actividad.runOnUiThread { actividad.colorBarras(oscuro) }

    // ---------- importar (selector de archivos del sistema) ----------
    @JavascriptInterface
    fun elegirArchivos(id: Int) {
        actividad.elegirDocumentos { uris ->
            diferido(id) { JSONArray(uris.map { actividad.importarUri(it) }) }
        }
    }

    @JavascriptInterface
    fun importarRespaldo(id: Int) {
        actividad.elegirDocumentos { uris ->
            diferido(id) {
                val uri = uris.firstOrNull() ?: return@diferido JSONObject.NULL
                val (canciones, intentos) = actividad.contentResolver.openInputStream(uri)!!.use { paquete.importarRespaldo(it) }
                JSONObject().put("songs", canciones).put("scores", intentos)
            }
        }
    }

    // ---------- exportar (el usuario elige dónde guardar) ----------
    private fun nombreSeguro(id: String) = (bib.cancion(id)?.optString("title") ?: "cancion").replace(Regex("""[<>:"/\\|?*\x00-\x1f]"""), "_").take(100)

    @JavascriptInterface
    fun exportarPaquete(id: Int, songId: String) {
        val nombre = "${nombreSeguro(songId)}.solfy"
        actividad.crearDocumento(nombre, "application/octet-stream") { uri ->
            diferido(id) {
                if (uri == null) return@diferido JSONObject.NULL
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use { paquete.exportar(songId, it) }
                JSONObject().put("path", nombre).put("mb", actividad.tamanoMb(uri))
            }
        }
    }

    @JavascriptInterface
    fun exportarMidi(id: Int, songId: String, modo: String) {
        val nombre = "${nombreSeguro(songId)}${if (modo == "learning") " (aprendizaje)" else ""}.mid"
        actividad.crearDocumento(nombre, "audio/midi") { uri ->
            diferido(id) {
                if (uri == null) return@diferido false
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bib.rutaMidi(songId, modo).readBytes()) }
                true
            }
        }
    }

    @JavascriptInterface
    fun exportarMusicXml(id: Int, songId: String, modo: String, xml: String) {
        if (xml.length > 20 * 1024 * 1024 || !xml.startsWith("<?xml") || !xml.contains("<score-partwise")) {
            entregar(id, error(IllegalArgumentException("Partitura inválida")))
            return
        }
        val nombre = "${nombreSeguro(songId)}${if (modo == "learning") " (aprendizaje)" else ""}.musicxml"
        actividad.crearDocumento(nombre, "application/vnd.recordare.musicxml+xml") { uri ->
            diferido(id) {
                if (uri == null) return@diferido false
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(xml.toByteArray(Charsets.UTF_8)) }
                true
            }
        }
    }

    @JavascriptInterface
    fun exportarRespaldo(id: Int) {
        val fecha = java.time.LocalDate.now().toString()
        actividad.crearDocumento("Solfy-respaldo-$fecha.solfybackup", "application/octet-stream") { uri ->
            diferido(id) {
                if (uri == null) return@diferido JSONObject.NULL
                val n = actividad.contentResolver.openOutputStream(uri, "wt")!!.use { paquete.exportarRespaldo(it) }
                JSONObject().put("songs", n).put("mb", actividad.tamanoMb(uri))
            }
        }
    }
}
