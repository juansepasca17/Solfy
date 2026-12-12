package com.solfy.app

import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** MIDI: generar la melodía (igual que app/lib/midi.js del PC) y leer un .mid importado. */
object Midi {
    private val NOMBRES = listOf("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
    private const val PPQ = 480
    private const val TEMPO_US = 500000 // 120 bpm -> 1 s = 960 ticks
    private const val TICKS_POR_SEG = PPQ * 1_000_000.0 / TEMPO_US
    private const val MAX_VARLEN = 0x0fffffff
    private val NOTA_RE = Regex("""^([A-G]#?)(-?\d+)$""")

    data class Nota(val pitch: Int, val start: Double, val end: Double)
    data class Palabra(val word: String, val start: Double, val end: Double)
    data class Leido(val notes: List<Nota>, val words: List<Palabra>, val tempoBpm: Double, val beats: List<Double>, val duration: Double)

    fun nombreAMidi(nombre: String): Int {
        val m = NOTA_RE.matchEntire(nombre) ?: throw IllegalArgumentException("Nota inválida: $nombre")
        return NOMBRES.indexOf(m.groupValues[1]) + (m.groupValues[2].toInt() + 1) * 12
    }

    fun midiANombre(midi: Int): String = "${NOMBRES[((midi % 12) + 12) % 12]}${Math.floorDiv(midi, 12) - 1}"

    private fun varLen(valor: Int): List<Int> {
        // con un número negativo, un bucle con desplazamientos no termina nunca (el bug de Solfy 0.1.0)
        require(valor in 0..MAX_VARLEN) { "Valor MIDI inválido: $valor" }
        var n = valor
        val bytes = ArrayDeque<Int>()
        bytes.addFirst(n % 128)
        n /= 128
        while (n > 0) {
            bytes.addFirst((n % 128) or 0x80)
            n /= 128
        }
        return bytes.toList()
    }

    private data class Evento(val t: Int, val o: Int, val datos: List<Int>)

    /** notas: (nombre, inicio, fin). Devuelve el .mid (formato 0, un piano). */
    fun construir(notas: List<Triple<String, Double, Double>>, titulo: String = "Solfy", afinacionCents: Double = 0.0): ByteArray {
        val eventos = mutableListOf<Evento>()
        val nombre = titulo.take(100).toByteArray(Charsets.UTF_8).map { it.toInt() and 0xff }
        eventos += Evento(0, 0, listOf(0xff, 0x03) + varLen(nombre.size) + nombre)
        eventos += Evento(0, 0, listOf(0xff, 0x51, 0x03, (TEMPO_US shr 16) and 0xff, (TEMPO_US shr 8) and 0xff, TEMPO_US and 0xff))
        eventos += Evento(0, 0, listOf(0xc0, 0x00))
        if (afinacionCents != 0.0) {
            val bend = (8192 + afinacionCents / 200 * 8192).roundToInt().coerceIn(0, 16383)
            eventos += Evento(0, 0, listOf(0xe0, bend and 0x7f, (bend shr 7) and 0x7f))
        }
        for ((nota, ini, fin) in notas) {
            val pitch = nombreAMidi(nota)
            if (pitch !in 0..127) continue
            if (!ini.isFinite() || !fin.isFinite() || ini < 0 || fin > MAX_VARLEN / TICKS_POR_SEG) continue
            val on = (ini * TICKS_POR_SEG).roundToInt()
            val off = max(on + 1, (fin * TICKS_POR_SEG).roundToInt())
            eventos += Evento(on, 1, listOf(0x90, pitch, 90))
            eventos += Evento(off, 0, listOf(0x80, pitch, 0))
        }
        eventos.sortWith(compareBy<Evento>({ it.t }, { it.o }))
        val pista = mutableListOf<Int>()
        var ultimo = 0
        for (e in eventos) {
            pista += varLen(e.t - ultimo)
            pista += e.datos
            ultimo = e.t
        }
        pista += listOf(0x00, 0xff, 0x2f, 0x00)
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ shr 8).toByte(), (PPQ and 0xff).toByte()))
        val len = pista.size
        out.write(byteArrayOf(0x4d, 0x54, 0x72, 0x6b, (len ushr 24).toByte(), (len ushr 16).toByte(), (len ushr 8).toByte(), len.toByte()))
        out.write(ByteArray(pista.size) { pista[it].toByte() })
        return out.toByteArray()
    }

    private class NotaTick(val pitch: Int, val on: Long, var off: Long)
    private class Texto(val tick: Long, val texto: String, val lyric: Boolean)
    private class Pista(val notas: MutableList<NotaTick>, val textos: MutableList<Texto>)

    /**
     * Lee un MIDI (formato 0/1) y devuelve una melodía monofónica + letra, igual que parseMidi del PC:
     * la pista con letra si la hay; si no, la nota más aguda de cada instante (sin batería).
     */
    fun leer(buf: ByteArray): Leido {
        fun u16(i: Int) = ((buf[i].toInt() and 0xff) shl 8) or (buf[i + 1].toInt() and 0xff)
        fun u32(i: Int) = ((buf[i].toLong() and 0xff) shl 24) or ((buf[i + 1].toLong() and 0xff) shl 16) or
            ((buf[i + 2].toLong() and 0xff) shl 8) or (buf[i + 3].toLong() and 0xff)
        fun texto(i: Int, n: Int) = String(buf, i, n, Charsets.ISO_8859_1)
        if (buf.size < 14 || texto(0, 4) != "MThd") throw IllegalArgumentException("No es un archivo MIDI válido")
        val nPistas = u16(10)
        val division = u16(12)
        if (division and 0x8000 != 0) throw IllegalArgumentException("MIDI con tiempo SMPTE no soportado")
        if (nPistas > 256) throw IllegalArgumentException("MIDI con demasiadas pistas")
        var pos = (8 + u32(4)).toInt()
        val pistas = mutableListOf<Pista>()
        val tempos = mutableListOf(0L to 500000)
        for (t in 0 until nPistas) {
            if (pos + 8 > buf.size || texto(pos, 4) != "MTrk") break
            val fin = minOf(buf.size.toLong(), pos + 8 + u32(pos + 4)).toInt()
            var i = pos + 8
            var tick = 0L
            var status = 0
            val notas = mutableListOf<NotaTick>()
            val textos = mutableListOf<Texto>()
            val abiertas = HashMap<Int, Long>()
            fun leerVar(): Long {
                var v = 0L
                for (k in 0 until 4) {
                    if (i >= fin) break
                    val b = buf[i++].toInt() and 0xff
                    v = v * 128 + (b and 0x7f)
                    if (b and 0x80 == 0) break
                }
                return v
            }
            while (i < fin) {
                tick += leerVar()
                if (i >= fin) break
                var st = buf[i].toInt() and 0xff
                if (st and 0x80 != 0) i++ else st = status
                if (st == 0xff) {
                    if (i >= fin) break
                    val tipo = buf[i++].toInt() and 0xff
                    val l = leerVar().toInt()
                    val n = minOf(l, fin - i).coerceAtLeast(0)
                    if (tipo == 0x51 && l == 3 && n == 3) tempos += tick to (((buf[i].toInt() and 0xff) shl 16) or ((buf[i + 1].toInt() and 0xff) shl 8) or (buf[i + 2].toInt() and 0xff))
                    else if (tipo == 0x05 || tipo == 0x01) textos += Texto(tick, String(buf, i, n, Charsets.UTF_8), tipo == 0x05)
                    i += l
                    if (tipo == 0x2f) break
                    continue
                }
                if (st == 0xf0 || st == 0xf7) { i += leerVar().toInt(); continue }
                status = st
                val tipo = st and 0xf0
                val canal = st and 0x0f
                if (i >= fin) break
                val a = buf[i++].toInt() and 0xff
                val b = if (tipo == 0xc0 || tipo == 0xd0 || i >= fin) 0 else buf[i++].toInt() and 0xff
                if (canal == 9) continue // batería
                val clave = canal * 128 + a
                if (tipo == 0x90 && b > 0) abiertas.putIfAbsent(clave, tick)
                else if (tipo == 0x80 || (tipo == 0x90 && b == 0)) abiertas.remove(clave)?.let { notas += NotaTick(a, it, tick) }
            }
            pistas += Pista(notas, textos)
            pos = fin
        }

        val ordenados = tempos.sortedBy { it.first }
        fun aSeg(tick: Long): Double {
            var seg = 0.0
            var ultimo = 0L
            var us = 500000
            for ((tt, u) in ordenados) {
                if (tt > tick) break
                seg += (tt - ultimo).toDouble() * us / 1e6 / division
                ultimo = tt
                us = u
            }
            return seg + (tick - ultimo).toDouble() * us / 1e6 / division
        }

        val conLetra = pistas.firstOrNull { p -> p.textos.any { it.lyric } }
            ?: pistas.firstOrNull { p -> p.textos.count { !it.texto.startsWith("@") } > 8 && p.notas.isNotEmpty() }
        var fuente: List<NotaTick> = if (conLetra != null && conLetra.notas.isNotEmpty()) conLetra.notas else pistas.flatMap { it.notas }
        if (fuente.isEmpty()) throw IllegalArgumentException("El MIDI no tiene notas")
        fuente = fuente.filter { it.off > it.on }.sortedWith(compareBy<NotaTick>({ it.on }, { -it.pitch }))
        val mono = mutableListOf<NotaTick>()
        for (n in fuente) {
            val prev = mono.lastOrNull()
            if (prev != null && n.on < prev.off) {
                if (n.on == prev.on) continue
                if (n.pitch < prev.pitch && n.off <= prev.off) continue
                prev.off = n.on
            }
            mono += NotaTick(n.pitch, n.on, n.off)
        }
        val notas = mono.filter { it.off > it.on }.map { Nota(it.pitch, aSeg(it.on), aSeg(it.off)) }

        val palabras = mutableListOf<Palabra>()
        if (conLetra != null) {
            val hayLyric = conLetra.textos.any { it.lyric }
            for (x in conLetra.textos.filter { if (hayLyric) it.lyric else !it.texto.startsWith("@") }) {
                val w = x.texto.replace(Regex("""[\\/\r\n]"""), " ").trim()
                if (w.isEmpty()) continue
                val s = aSeg(x.tick)
                palabras += Palabra(w.take(60), s, s + 0.3)
            }
        }

        val ultimoTick = pistas.flatMap { p -> p.notas.map { it.off } }.maxOrNull() ?: 0L
        val beats = mutableListOf<Double>()
        var tk = 0L
        while (tk <= ultimoTick + division) { beats += (aSeg(tk) * 1000).roundToInt() / 1000.0; tk += division }
        val primerTempo = ordenados.lastOrNull { it.first == 0L }?.second ?: 500000
        return Leido(notas, palabras, ((60e6 / primerTempo) * 10).roundToInt() / 10.0, beats, aSeg(ultimoTick) + 1)
    }
}
