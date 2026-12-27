package com.solfy.app

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.time.Instant
import java.util.UUID
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Paquete .solfy (docs/FORMATO-SOLFY.md): el mismo formato que app/lib/package.js del PC.
 * Importar valida todo antes de escribir; solo se aceptan los archivos de la lista.
 */
class Paquete(private val bib: Biblioteca, private val versionApp: String) {
    companion object {
        const val FORMATO = 1
        const val MAX_PAQUETE = 300L * 1024 * 1024
        const val MAX_MIDI = 5L * 1024 * 1024
        val JSON = listOf("meta.json", "notes.json", "notes_learning.json", "pitch_curve.json", "lyrics.json",
            "notes.orig.json", "notes_learning.orig.json", "lyrics.orig.json", "lyrics-source.json")
        val BINARIOS = listOf("instrumental.ogg", "vocals.ogg", "melody.mid", "melody_learning.mid")
        private val NOTAS = setOf("notes.json", "notes_learning.json", "notes.orig.json", "notes_learning.orig.json")
        private val LETRAS = setOf("lyrics.json", "lyrics.orig.json")
    }

    data class Resultado(val cancion: JSONObject, val actualizada: Boolean)

    private fun validarJson(nombre: String, texto: String): Any {
        val dato: Any = try {
            if (texto.trim().startsWith("[")) JSONArray(texto) else JSONObject(texto)
        } catch (e: Exception) {
            throw IllegalArgumentException("$nombre inválido")
        }
        return when (nombre) {
            in NOTAS -> Validar.notas(dato as? JSONArray ?: throw IllegalArgumentException("$nombre inválido"))
            "lyrics-source.json" -> {
                val text = (dato as? JSONObject)?.opt("text")
                require(text is String && text.length <= 20000)
                JSONObject().put("text", text)
            }
            in LETRAS -> Validar.palabras(dato as? JSONArray ?: throw IllegalArgumentException("$nombre inválido"))
            "meta.json" -> Validar.meta(dato as? JSONObject ?: throw IllegalArgumentException("meta.json inválido"))
            "pitch_curve.json" -> Validar.curva(dato as? JSONObject ?: throw IllegalArgumentException("pitch_curve.json inválido"))
            else -> throw IllegalArgumentException("Archivo no permitido: $nombre")
        }
    }

    private fun esOgg(b: ByteArray) = b.size > 4 && b[0] == 0x4f.toByte() && b[1] == 0x67.toByte() && b[2] == 0x67.toByte() && b[3] == 0x53.toByte()
    private fun esMidi(b: ByteArray) = b.size > 14 && String(b, 0, 4, Charsets.ISO_8859_1) == "MThd"

    /** Lee las entradas permitidas de un zip, con límite de tamaño total. */
    private fun leerZip(entrada: InputStream, permitido: (String) -> Boolean, limite: Long): Map<String, ByteArray> {
        val out = HashMap<String, ByteArray>()
        var total = 0L
        ZipInputStream(entrada).use { zip ->
            while (true) {
                val e = zip.nextEntry ?: break
                if (e.isDirectory || !permitido(e.name)) continue // ignora "../", carpetas y archivos extra
                val buf = ByteArrayOutputStream()
                val tmp = ByteArray(64 * 1024)
                while (true) {
                    val n = zip.read(tmp)
                    if (n < 0) break
                    total += n
                    if (total > limite) throw IllegalArgumentException("El paquete es demasiado grande")
                    buf.write(tmp, 0, n)
                }
                out[e.name] = buf.toByteArray()
            }
        }
        return out
    }

    fun importar(entrada: InputStream): Resultado {
        val e = try {
            leerZip(entrada, { it == "manifest.json" || it in JSON || it in BINARIOS }, MAX_PAQUETE)
        } catch (x: IllegalArgumentException) {
            throw x
        } catch (x: Exception) {
            throw IllegalArgumentException("El archivo no es un paquete .solfy válido")
        }
        val manifiesto = e["manifest.json"]?.let { runCatching { JSONObject(String(it, Charsets.UTF_8)) }.getOrNull() }
            ?: throw IllegalArgumentException(if (e.isEmpty()) "El archivo no es un paquete .solfy válido" else "Al paquete le falta manifest.json")
        require(manifiesto.optString("app") == "solfy") { "El archivo no es un paquete de Solfy" }
        val formato = manifiesto.optInt("format", 0)
        require(formato in 1..FORMATO) { "Este paquete es de una versión más nueva de Solfy. Actualiza la app." }
        require(e.containsKey("notes.json") && e.containsKey("meta.json")) { "Al paquete le faltan las notas" }

        val limpio = LinkedHashMap<String, Any>()
        for (f in JSON) e[f]?.let { limpio[f] = validarJson(f, String(it, Charsets.UTF_8)) }
        for (f in listOf("instrumental.ogg", "vocals.ogg")) e[f]?.let { require(esOgg(it)) { "$f no es un audio OGG válido" } }

        val meta = limpio["meta.json"] as JSONObject
        val idManifiesto = manifiesto.optString("id")
        val idValido = Biblioteca.ID_RE.matches(idManifiesto)
        val existente = if (idValido) bib.cancion(idManifiesto) else null
        val id = if (idValido) idManifiesto else UUID.randomUUID().toString()
        val d = bib.dir(id).apply { mkdirs() }
        for ((f, dato) in limpio) Biblioteca.escribirJson(File(d, f), dato)
        for (f in BINARIOS) {
            val bytes = e[f] ?: continue
            if (f.endsWith(".mid") && !esMidi(bytes)) continue
            if (existente != null && f.endsWith(".ogg") && File(d, f).isFile) continue // el audio no cambia
            File(d, f).writeBytes(bytes)
        }
        val titulo = manifiesto.optString("title").ifBlank { meta.optString("title") }.trim().take(120).ifBlank { "Canción" }
        val cancion = bib.actualizar(id, JSONObject()
            .put("id", id)
            .put("title", existente?.optString("title") ?: titulo)
            .put("status", "ready")
            .put("error", JSONObject.NULL)
            .put("duration", meta.optDouble("duration"))
            .put("hasLyrics", limpio.containsKey("lyrics.json"))
            .put("source", meta.optString("source"))
            .put("imported", true)
            .put("created", existente?.optString("created") ?: Instant.now().toString()))
        bib.escribirMidis(id)
        return Resultado(cancion, existente != null)
    }

    fun importarMidi(bytes: ByteArray, nombreArchivo: String): Resultado {
        require(bytes.size <= MAX_MIDI) { "El MIDI es demasiado grande" }
        val leido = Midi.leer(bytes)
        require(leido.notes.size >= 2) { "El MIDI casi no tiene notas" }
        val notas = JSONArray(leido.notes.map { n ->
            JSONObject().put("note", Midi.midiANombre(n.pitch))
                .put("freq", (440 * 2.0.pow((n.pitch - 69) / 12.0) * 100).roundToInt() / 100.0)
                .put("start", (n.start * 1000).roundToInt() / 1000.0)
                .put("end", (n.end * 1000).roundToInt() / 1000.0)
        })
        val id = UUID.randomUUID().toString()
        val d = bib.dir(id).apply { mkdirs() }
        val titulo = File(nombreArchivo).nameWithoutExtension.take(120).ifBlank { "MIDI" }
        val alturas = leido.notes.map { it.pitch }
        val meta = JSONObject()
            .put("title", titulo)
            .put("duration", (leido.duration * 1000).roundToInt() / 1000.0)
            .put("tuning_offset_cents", 0)
            .put("tempo_bpm", leido.tempoBpm)
            .put("beats", JSONArray(leido.beats))
            .put("range", JSONObject().put("low", alturas.min()).put("high", alturas.max()))
            .put("created", Instant.now().toString())
            .put("lyrics", leido.words.isNotEmpty())
            .put("source", "midi")
        Biblioteca.escribirJson(File(d, "meta.json"), meta)
        Biblioteca.escribirJson(File(d, "notes.json"), notas)
        Biblioteca.escribirJson(File(d, "notes_learning.json"), notas)
        Biblioteca.escribirJson(File(d, "pitch_curve.json"), JSONObject().put("hop", 0.02).put("midi", JSONArray()))
        if (leido.words.isNotEmpty()) {
            val palabras = JSONArray(leido.words.map { JSONObject().put("word", it.word).put("start", it.start).put("end", it.end) })
            Biblioteca.escribirJson(File(d, "lyrics.json"), Validar.palabras(palabras))
        }
        val cancion = bib.actualizar(id, JSONObject().put("id", id).put("title", titulo).put("status", "ready")
            .put("duration", meta.getDouble("duration")).put("hasLyrics", leido.words.isNotEmpty())
            .put("source", "midi").put("created", Instant.now().toString()))
        bib.escribirMidis(id)
        return Resultado(cancion, false)
    }

    private fun agregar(zip: ZipOutputStream, nombre: String, datos: ByteArray, comprimir: Boolean) {
        val e = ZipEntry(nombre)
        if (!comprimir) {
            // el audio ya viene comprimido: se guarda tal cual (STORED necesita tamaño y CRC por adelantado)
            e.method = ZipEntry.STORED
            e.size = datos.size.toLong()
            e.compressedSize = datos.size.toLong()
            e.crc = CRC32().apply { update(datos) }.value
        }
        zip.putNextEntry(e)
        zip.write(datos)
        zip.closeEntry()
    }

    /** Escribe el .solfy de una canción (por ejemplo, para devolverla al PC con las ediciones del celular). */
    fun exportar(id: String, salida: OutputStream, seleccion: JSONArray? = null, voz: Int = 0) {
        val s = bib.cancion(id)
        require(s != null && s.optString("status") == "ready") { "La canción no está lista" }
        val d = bib.dir(id)
        val archivos = mutableListOf<String>()
        val titulo = s.optString("title").let {
            if (seleccion == null) it else {
                val sufijo = if (voz in 1..4) " (voz $voz)" else " (selección)"
                it.take(120 - sufijo.length) + sufijo
            }
        }
        ZipOutputStream(salida).use { zip ->
            if (seleccion != null) {
                val notas = Validar.notas(seleccion)
                require(notas.length() > 0) { "No hay notas para exportar" }
                val notasMidi = List(notas.length()) { i ->
                    val nota = notas.getJSONObject(i)
                    nota.remove("voice")
                    Triple(nota.getString("note"), nota.getDouble("start"), nota.getDouble("end"))
                }
                val alturas = notasMidi.map { Midi.nombreAMidi(it.first) }
                val meta = (Biblioteca.leerJson(File(d, "meta.json")) as? JSONObject)
                    ?: throw IllegalArgumentException("meta.json inválido")
                meta.put("title", titulo).put("lyrics", false)
                    .put("range", JSONObject().put("low", alturas.min()).put("high", alturas.max()))
                val json = notas.toString().toByteArray(Charsets.UTF_8)
                val midi = Midi.construir(notasMidi, titulo, meta.optDouble("tuning_offset_cents", 0.0))
                for ((nombre, bytes) in listOf(
                    "notes.json" to json, "notes_learning.json" to json,
                    "meta.json" to meta.toString().toByteArray(Charsets.UTF_8),
                    "melody.mid" to midi, "melody_learning.mid" to midi,
                )) {
                    agregar(zip, nombre, bytes, comprimir = nombre.endsWith(".json"))
                    archivos += nombre
                }
            }
            for (f in JSON + BINARIOS) {
                if (seleccion != null && f != "instrumental.ogg") continue
                val a = File(d, f)
                if (!a.isFile) continue
                agregar(zip, f, a.readBytes(), comprimir = f.endsWith(".json"))
                archivos += f
            }
            val manifiesto = JSONObject()
                .put("app", "solfy").put("format", FORMATO).put("id", if (seleccion == null) id else UUID.randomUUID().toString())
                .put("title", titulo).put("duration", s.optDouble("duration", 0.0))
                .put("hasLyrics", seleccion == null && s.optBoolean("hasLyrics")).put("source", s.optString("source", "audio"))
                .put("exportedBy", "Solfy Android $versionApp").put("exported", Instant.now().toString())
                .put("files", JSONArray(archivos))
            agregar(zip, "manifest.json", manifiesto.toString(2).toByteArray(Charsets.UTF_8), comprimir = true)
        }
    }

    fun exportarRespaldo(salida: OutputStream): Int {
        val canciones = bib.lista()
        var n = 0
        ZipOutputStream(salida).use { zip ->
            for (i in 0 until canciones.length()) {
                val s = canciones.getJSONObject(i)
                if (s.optString("status") != "ready") continue
                val buf = ByteArrayOutputStream()
                exportar(s.getString("id"), buf)
                agregar(zip, "songs/${s.getString("id")}.solfy", buf.toByteArray(), comprimir = false)
                n++
            }
            agregar(zip, "scores.json", bib.puntajes().toString().toByteArray(Charsets.UTF_8), comprimir = true)
            agregar(zip, "backup.json", JSONObject().put("app", "solfy").put("backup", 1)
                .put("exportedBy", "Solfy Android $versionApp").put("exported", Instant.now().toString()).put("songs", n)
                .toString().toByteArray(Charsets.UTF_8), comprimir = true)
        }
        return n
    }

    /** Restaura un respaldo: importa cada canción y combina el historial. Devuelve (canciones, intentos nuevos). */
    fun importarRespaldo(entrada: InputStream): Pair<Int, Int> {
        val e = leerZip(entrada, { it == "backup.json" || it == "scores.json" || Regex("""^songs/[0-9a-f-]{36}\.solfy$""").matches(it) }, 4L * 1024 * 1024 * 1024)
        val info = e["backup.json"]?.let { runCatching { JSONObject(String(it, Charsets.UTF_8)) }.getOrNull() }
        require(info != null && info.optString("app") == "solfy") { "El archivo no es un respaldo de Solfy" }
        var canciones = 0
        for ((nombre, bytes) in e) {
            if (!nombre.startsWith("songs/")) continue
            importar(ByteArrayInputStream(bytes))
            canciones++
        }
        val puntajes = e["scores.json"]?.let { runCatching { JSONArray(String(it, Charsets.UTF_8)) }.getOrNull() } ?: JSONArray()
        return canciones to bib.combinarPuntajes(puntajes)
    }
}
