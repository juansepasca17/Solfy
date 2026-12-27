package com.solfy.app

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.Instant
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Validación de lo que entra a la biblioteca: las mismas reglas que app/lib/library.js y app/lib/package.js del PC.
 * Todo lo que viene de la interfaz o de un paquete pasa por aquí antes de escribirse.
 */
object Validar {
    private val NOTA_RE = Regex("""^[A-G]#?-?\d$""")
    private fun r3(x: Double) = (x * 1000).roundToInt() / 1000.0

    fun notas(arr: JSONArray): JSONArray {
        require(arr.length() <= 20000) { "Lista de notas inválida" }
        val lista = (0 until arr.length()).map { i ->
            val n = arr.optJSONObject(i) ?: throw IllegalArgumentException("Nota inválida")
            val nombre = n.optString("note")
            require(NOTA_RE.matches(nombre)) { "Nota inválida" }
            val ini = n.optDouble("start", Double.NaN)
            val fin = n.optDouble("end", Double.NaN)
            require(ini.isFinite() && fin.isFinite() && ini >= 0 && fin > ini && fin <= 3600) { "Tiempo inválido" }
            val midi = Midi.nombreAMidi(nombre)
            JSONObject().put("note", Midi.midiANombre(midi))
                .put("freq", (440 * 2.0.pow((midi - 69) / 12.0) * 100).roundToInt() / 100.0)
                .put("start", r3(ini)).put("end", r3(fin)).apply {
                    val voz = n.opt("voice") as? Number
                    if (voz != null && voz.toDouble() in listOf(2.0, 3.0, 4.0)) put("voice", voz.toInt())
                }
        }.sortedBy { it.getDouble("start") }
        return JSONArray(lista)
    }

    fun palabras(arr: JSONArray): JSONArray {
        require(arr.length() <= 20000) { "Letra inválida" }
        val out = JSONArray()
        for (i in 0 until arr.length()) {
            val w = arr.optJSONObject(i) ?: continue
            val texto = w.optString("word").trim()
            if (texto.isEmpty()) continue
            val ini = w.optDouble("start", Double.NaN)
            val fin = w.optDouble("end", Double.NaN)
            require(ini.isFinite() && fin.isFinite() && ini >= 0 && fin >= ini) { "Tiempo inválido" }
            out.put(JSONObject().put("word", texto.take(60)).put("start", ini).put("end", fin).apply {
                for (key in listOf("lineStart", "pending")) if (w.opt(key) == true) put(key, true)
            })
        }
        return out
    }

    fun meta(m: JSONObject): JSONObject {
        fun num(k: String, lo: Double, hi: Double, def: Double): Double {
            val v = m.optDouble(k, Double.NaN)
            return if (v.isFinite() && v >= lo && v <= hi) v else def
        }
        val beats = JSONArray()
        m.optJSONArray("beats")?.let { b ->
            for (i in 0 until minOf(b.length(), 20000)) {
                val x = b.optDouble(i, Double.NaN)
                if (x.isFinite() && x >= 0 && x < 3600) beats.put(x)
            }
        }
        val out = JSONObject()
            .put("title", m.optString("title").take(120))
            .put("duration", num("duration", 0.1, 3600.0, 0.0))
            .put("tuning_offset_cents", num("tuning_offset_cents", -50.0, 50.0, 0.0))
            .put("tempo_bpm", num("tempo_bpm", 0.0, 400.0, 0.0))
            .put("beats", beats)
            .put("engine_version", m.optString("engine_version").take(20))
            .put("created", m.optString("created").take(30))
            .put("lyrics", m.optBoolean("lyrics"))
            .put("source", if (m.optString("source") == "midi") "midi" else "audio")
        m.optJSONObject("range")?.let { r ->
            if (r.has("low") && r.has("high")) out.put("range", JSONObject().put("low", r.optInt("low")).put("high", r.optInt("high")))
        }
        return out
    }

    fun curva(c: JSONObject): JSONObject {
        val hop = c.optDouble("hop", Double.NaN)
        val midi = c.optJSONArray("midi")
        require(hop > 0 && hop < 1 && midi != null && midi.length() <= 400000) { "pitch_curve.json inválido" }
        val out = JSONArray()
        for (i in 0 until midi.length()) {
            val v = midi.opt(i)
            out.put(if (v is Number && v.toDouble().isFinite()) (v.toDouble() * 100).roundToInt() / 100.0 else JSONObject.NULL)
        }
        return JSONObject().put("hop", hop).put("midi", out)
    }
}

/** Biblioteca local: filesDir/library/<id>/ y filesDir/scores.json (igual que %APPDATA%\Solfy en el PC). */
class Biblioteca(base: File) {
    val raiz: File = File(base, "library").apply { mkdirs() }
    private val archivoPuntajes = File(base, "scores.json")

    companion object {
        val ID_RE = Regex("""^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$""")
        val MODOS = mapOf("normal" to "notes.json", "learning" to "notes_learning.json")
        val MEDIOS = setOf("instrumental.ogg", "vocals.ogg")

        fun leerJson(f: File): Any? = runCatching {
            val t = f.readText().trim()
            if (t.startsWith("[")) JSONArray(t) else JSONObject(t)
        }.getOrNull()

        fun escribirJson(f: File, datos: Any) {
            val tmp = File(f.path + ".tmp")
            tmp.writeText(datos.toString())
            if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f) }
        }
    }

    fun dir(id: String): File {
        require(ID_RE.matches(id)) { "ID de canción inválido" }
        return File(raiz, id)
    }

    fun cancion(id: String): JSONObject? = leerJson(File(dir(id), "song.json")) as? JSONObject

    fun actualizar(id: String, cambios: JSONObject): JSONObject {
        val f = File(dir(id).apply { mkdirs() }, "song.json")
        val s = (leerJson(f) as? JSONObject) ?: JSONObject()
        for (k in cambios.keys()) s.put(k, cambios.get(k))
        escribirJson(f, s)
        return s
    }

    fun lista(): JSONArray {
        val canciones = (raiz.listFiles() ?: emptyArray())
            .filter { ID_RE.matches(it.name) }
            .mapNotNull { cancion(it.name) }
            .sortedByDescending { it.optString("created") }
        return JSONArray(canciones)
    }

    fun cargar(id: String): JSONObject {
        val d = dir(id)
        val s = cancion(id)
        require(s != null && s.optString("status") == "ready") { "La canción no está lista" }
        return JSONObject()
            .put("song", s)
            .put("meta", leerJson(File(d, "meta.json")) ?: JSONObject())
            .put("notes", leerJson(File(d, "notes.json")) ?: JSONArray())
            .put("notesLearning", leerJson(File(d, "notes_learning.json")) ?: JSONArray())
            .put("pitchCurve", leerJson(File(d, "pitch_curve.json")) ?: JSONObject.NULL)
            .put("lyricSource", (leerJson(File(d,"lyrics-source.json")) as? JSONObject)?.optString("text") ?: JSONObject.NULL)
            .put("lyrics", leerJson(File(d, "lyrics.json")) ?: JSONObject.NULL)
            .put("originalLyrics", leerJson(File(d, "lyrics.orig.json")) ?: JSONObject.NULL)
            .put("media", JSONObject().put("instrumental", File(d, "instrumental.ogg").isFile).put("vocals", File(d, "vocals.ogg").isFile))
            .put("edited", JSONObject().put("normal", File(d, "notes.orig.json").isFile).put("learning", File(d, "notes_learning.orig.json").isFile))
    }

    /** Ruta de un audio de la biblioteca, solo para los nombres permitidos (lo usa el servidor de medios). */
    fun medio(id: String, archivo: String): File? {
        if (archivo !in MEDIOS || !ID_RE.matches(id)) return null
        return File(dir(id), archivo).takeIf { it.isFile }
    }

    fun borrar(id: String) {
        dir(id).deleteRecursively()
        val quedan = JSONArray()
        val todos = puntajes()
        for (i in 0 until todos.length()) todos.optJSONObject(i)?.let { if (it.optString("songId") != id) quedan.put(it) }
        escribirJson(archivoPuntajes, quedan)
    }

    fun renombrar(id: String, titulo: String): JSONObject {
        val limpio = titulo.trim().take(120)
        require(limpio.isNotEmpty()) { "Título vacío" }
        return actualizar(id, JSONObject().put("title", limpio))
    }

    private fun notasMidi(f: File): List<Triple<String, Double, Double>> {
        val arr = leerJson(f) as? JSONArray ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            arr.optJSONObject(i)?.let { Triple(it.optString("note"), it.optDouble("start"), it.optDouble("end")) }
        }
    }

    fun midiSeleccion(id: String, notas: JSONArray): ByteArray {
        val arr = Validar.notas(notas)
        require(arr.length() > 0)
        val meta = leerJson(File(dir(id), "meta.json")) as? JSONObject
        val ns = List(arr.length()) { i ->
            val n = arr.getJSONObject(i)
            Triple(n.getString("note"), n.getDouble("start"), n.getDouble("end"))
        }
        return Midi.construir(ns, cancion(id)?.optString("title") ?: "Solfy", meta?.optDouble("tuning_offset_cents", 0.0) ?: 0.0)
    }

    fun escribirMidis(id: String) {
        val d = dir(id)
        val meta = leerJson(File(d, "meta.json")) as? JSONObject ?: JSONObject()
        val titulo = cancion(id)?.optString("title") ?: "Solfy"
        val cents = meta.optDouble("tuning_offset_cents", 0.0)
        File(d, "melody.mid").writeBytes(Midi.construir(notasMidi(File(d, "notes.json")), titulo, cents))
        File(d, "melody_learning.mid").writeBytes(Midi.construir(notasMidi(File(d, "notes_learning.json")), titulo, cents))
    }

    fun rutaMidi(id: String, modo: String): File = File(dir(id), if (modo == "learning") "melody_learning.mid" else "melody.mid")

    fun guardarNotas(id: String, modo: String, notas: JSONArray): JSONArray {
        val nombre = MODOS[modo] ?: throw IllegalArgumentException("Modo inválido")
        val d = dir(id)
        val limpio = Validar.notas(notas)
        val respaldo = File(d, nombre.replace(".json", ".orig.json"))
        if (!respaldo.isFile) File(d, nombre).copyTo(respaldo)
        escribirJson(File(d, nombre), limpio)
        escribirMidis(id)
        return limpio
    }

    fun restaurarNotas(id: String, modo: String): JSONArray {
        val nombre = MODOS[modo] ?: throw IllegalArgumentException("Modo inválido")
        val d = dir(id)
        val respaldo = File(d, nombre.replace(".json", ".orig.json"))
        if (respaldo.isFile) respaldo.copyTo(File(d, nombre), overwrite = true).also { respaldo.delete() }
        escribirMidis(id)
        return leerJson(File(d, nombre)) as? JSONArray ?: JSONArray()
    }

    fun guardarLetra(id: String, palabras: JSONArray, source: JSONObject = JSONObject()): JSONArray {
        val d = dir(id)
        val limpio = Validar.palabras(palabras)
        if (source.has("text")) {
            val file = File(d,"lyrics-source.json")
            if (source.isNull("text")) require(!file.exists() || file.delete())
            else {
                val text = source.get("text")
                require(text is String && text.length <= 20000)
                escribirJson(file, JSONObject().put("text", text))
            }
        }
        val respaldo = File(d, "lyrics.orig.json")
        if (!respaldo.isFile && File(d, "lyrics.json").isFile) File(d, "lyrics.json").copyTo(respaldo)
        escribirJson(File(d, "lyrics.json"), limpio)
        actualizar(id, JSONObject().put("hasLyrics", limpio.length() > 0))
        return limpio
    }

    fun puntajes(): JSONArray = leerJson(archivoPuntajes) as? JSONArray ?: JSONArray()

    private fun limpiarPuntaje(e: JSONObject, fecha: String, tituloAlterno: String = ""): JSONObject {
        val id = e.optString("songId")
        require(ID_RE.matches(id)) { "ID de canción inválido" }
        fun num(k: String, lo: Double, hi: Double): Double {
            val v = e.optDouble(k, Double.NaN)
            require(v.isFinite() && v >= lo && v <= hi) { "Puntaje inválido" }
            return v
        }
        val titulo = runCatching { cancion(id)?.optString("title") }.getOrNull() ?: tituloAlterno.take(120)
        val limpio = JSONObject()
            .put("songId", id).put("title", titulo).put("date", fecha)
            .put("mode", if (e.optString("mode") == "learning") "learning" else "normal")
            .put("speed", num("speed", 0.25, 2.0))
            .put("transpose", num("transpose", -24.0, 24.0))
            .put("octaveFree", e.optBoolean("octaveFree"))
            .put("score", (num("score", 0.0, 100.0) * 10).roundToInt() / 10.0)
            .put("hitPct", (num("hitPct", 0.0, 100.0) * 10).roundToInt() / 10.0)
            .put("grade", e.optString("grade").takeIf { it in setOf("S", "A", "B", "C", "D") } ?: "D")
            .put("notes", num("notes", 0.0, 100000.0).roundToInt())
            .put("partial", e.optBoolean("partial"))
            .put("level", e.optString("level").takeIf { it in setOf("relaxed", "normal", "strict") } ?: "strict")
        val pista = e.opt("voiceTrack") as? Number
        if (pista != null && pista.toDouble() in listOf(1.0, 2.0, 3.0, 4.0)) limpio.put("voiceTrack", pista.toInt())
        e.optJSONObject("report")?.let { resumen ->
            val limites = mapOf(
                "voicedPct" to 0.0..100.0, "inTunePct" to 0.0..100.0,
                "centerCents" to -12000.0..12000.0, "errorCents" to 0.0..12000.0,
                "stabilityCents" to 0.0..12000.0, "dynamicsDb" to 0.0..140.0,
                "vibratoHz" to 3.0..9.0, "vibratoCents" to 0.0..220.0, "vibratoAt" to 0.0..3600.0,
                "entryMs" to -250.0..250.0, "entryCount" to 2.0..20000.0,
            )
            val valores = JSONObject()
            for ((clave, rango) in limites) {
                val valor = (resumen.opt(clave) as? Number)?.toDouble()
                if (valor != null && valor.isFinite() && valor in rango) valores.put(clave, valor)
            }
            if (valores.length() > 0) limpio.put("report", valores)
        }
        return limpio
    }

    fun agregarPuntaje(e: JSONObject): JSONObject {
        val limpio = limpiarPuntaje(e, Instant.now().toString())
        val todos = puntajes().put(limpio)
        escribirJson(archivoPuntajes, todos)
        return limpio
    }

    /** Combina un historial importado sin duplicar intentos (clave: canción + fecha). Devuelve cuántos agregó. */
    fun combinarPuntajes(entrantes: JSONArray): Int {
        val todos = puntajes()
        val vistos = HashSet<String>()
        for (i in 0 until todos.length()) todos.optJSONObject(i)?.let { vistos += "${it.optString("songId")}|${it.optString("date")}" }
        var agregados = 0
        for (i in 0 until minOf(entrantes.length(), 100000)) {
            val e = entrantes.optJSONObject(i) ?: continue
            val fecha = runCatching { Instant.parse(e.optString("date")).toString() }.getOrNull() ?: continue
            val limpio = runCatching { limpiarPuntaje(e, fecha, e.optString("title")) }.getOrNull() ?: continue
            if (vistos.add("${limpio.optString("songId")}|$fecha")) { todos.put(limpio); agregados++ }
        }
        escribirJson(archivoPuntajes, todos)
        return agregados
    }
}
