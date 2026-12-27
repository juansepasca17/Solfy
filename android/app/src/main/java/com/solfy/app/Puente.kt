package com.solfy.app

import android.webkit.JavascriptInterface
import android.webkit.WebView
import java.io.File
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
    @JavascriptInterface fun abrirClase(numero: Int): String = responder {
        val clases = listOf("Jp4vZ7mY0bs","XKV2PgZfZKg","65HqPwttEEQ","UJNCYH8Ac0c","phnJpGkoGkc","Vcg-EQdJN7g","J7iP0r4uvpk")
        val url = android.net.Uri.parse("https://www.youtube.com/watch?v=" + clases[numero - 1])
        actividad.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, url))
        true
    }
    @JavascriptInterface fun cargar(id: String): String = responder { bib.cargar(id) }
    @JavascriptInterface fun borrar(id: String): String = responder { bib.borrar(id); true }
    @JavascriptInterface fun renombrar(id: String, titulo: String): String = responder { bib.renombrar(id, titulo) }
    @JavascriptInterface fun guardarNotas(id: String, modo: String, json: String): String = responder { bib.guardarNotas(id, modo, JSONArray(json)) }
    @JavascriptInterface fun restaurarNotas(id: String, modo: String): String = responder { bib.restaurarNotas(id, modo) }
    @JavascriptInterface fun guardarLetra(id: String, json: String, source: String): String = responder { bib.guardarLetra(id, JSONArray(json), JSONObject(source)) }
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
    fun exportarPaquete(id: Int, songId: String, seleccion: String) {
        val datos = try {
            require(seleccion.length <= 3_000_000) { "La selección es demasiado grande" }
            if (seleccion.isEmpty()) null else JSONObject(seleccion)
        } catch (e: Exception) {
            entregar(id, error(e))
            return
        }
        val voz = datos?.optInt("voice", 0) ?: 0
        val sufijo = if (datos == null) "" else if (voz in 1..4) " (voz $voz)" else " (selección)"
        val nombre = "${nombreSeguro(songId)}$sufijo.solfy"
        actividad.crearDocumento(nombre, "application/octet-stream") { uri ->
            diferido(id) {
                if (uri == null) return@diferido JSONObject.NULL
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use {
                    paquete.exportar(songId, it, datos?.getJSONArray("notes"), voz)
                }
                JSONObject().put("path", nombre).put("mb", actividad.tamanoMb(uri))
            }
        }
    }

    @JavascriptInterface
    fun exportarMidi(id: Int, songId: String, modo: String, seleccion: String) {
        val nombre = "${nombreSeguro(songId)}${if (modo == "learning") " (aprendizaje)" else ""}.mid"
        actividad.crearDocumento(nombre, "audio/midi") { uri ->
            diferido(id) {
                if (uri == null) return@diferido false
                val bytes = if (seleccion.isEmpty()) bib.rutaMidi(songId, modo).readBytes()
                    else bib.midiSeleccion(songId, JSONArray(seleccion))
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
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

    // ---------- mis tomas: guardadas a pedido en <canción>/tomas/; nunca van en paquetes ni respaldos ----------
    private val tomaRe = Regex("""^toma-(\d{13})\.(webm|ogg|m4a)$""")
    private val tomaTipos = mapOf("audio/webm" to "webm", "audio/ogg" to "ogg", "audio/mp4" to "m4a")
    private fun archivoToma(songId: String, archivo: String): File {
        require(tomaRe.matches(archivo)) { "Toma inválida" }
        return File(File(bib.dir(songId), "tomas"), archivo)
    }

    @JavascriptInterface
    fun guardarToma(id: Int, songId: String, mime: String, b64: String) = diferido(id) {
        val ext = tomaTipos[mime.substringBefore(';')]
        require(ext != null && b64.length <= 80 * 1024 * 1024) { "Toma inválida" }
        require(bib.cancion(songId) != null) { "Canción no encontrada" }
        val datos = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
        require(datos.size in 100..(60 * 1024 * 1024)) { "Toma inválida" }
        val dir = File(bib.dir(songId), "tomas").apply { mkdirs() }
        var ms = System.currentTimeMillis()
        while (File(dir, "toma-$ms.$ext").exists()) ms++
        File(dir, "toma-$ms.$ext").writeBytes(datos)
        "toma-$ms.$ext"
    }

    @JavascriptInterface
    fun listaTomas(): String = responder {
        val out = mutableListOf<JSONObject>()
        val canciones = bib.lista()
        for (i in 0 until canciones.length()) {
            val s = canciones.getJSONObject(i)
            val dir = File(bib.dir(s.getString("id")), "tomas")
            for (f in dir.listFiles() ?: emptyArray()) {
                val m = tomaRe.matchEntire(f.name) ?: continue
                out.add(JSONObject().put("songId", s.getString("id")).put("title", s.optString("title")).put("file", f.name)
                    .put("date", java.time.Instant.ofEpochMilli(m.groupValues[1].toLong()).toString()).put("bytes", f.length()))
            }
        }
        JSONArray(out.sortedByDescending { it.getString("date") })
    }

    @JavascriptInterface
    fun leerToma(id: Int, songId: String, archivo: String) = diferido(id) {
        val f = archivoToma(songId, archivo)
        val ext = tomaRe.matchEntire(archivo)!!.groupValues[2]
        JSONObject().put("mime", tomaTipos.entries.first { it.value == ext }.key)
            .put("b64", android.util.Base64.encodeToString(f.readBytes(), android.util.Base64.NO_WRAP))
    }

    @JavascriptInterface
    fun borrarToma(songId: String, archivo: String): String = responder { archivoToma(songId, archivo).delete(); true }

    @JavascriptInterface
    fun exportarToma(id: Int, songId: String, archivo: String) {
        val f = runCatching { archivoToma(songId, archivo) }.getOrElse { entregar(id, error(it)); return }
        val ext = f.extension
        val tipo = tomaTipos.entries.first { it.value == ext }.key
        actividad.crearDocumento("${nombreSeguro(songId)} - mi toma.$ext", tipo) { uri ->
            diferido(id) {
                if (uri == null) return@diferido false
                actividad.contentResolver.openOutputStream(uri, "wt")!!.use { out -> f.inputStream().use { it.copyTo(out) } }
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
