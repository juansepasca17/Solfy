package com.solfy.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class PaqueteTest {
    private fun bibTemporal() = Biblioteca(Files.createTempDirectory("solfy-test").toFile())
    private val id = "11111111-2222-4333-8444-555555555555"

    private fun zip(vararg entradas: Pair<String, String>): ByteArray {
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { z -> for ((n, t) in entradas) { z.putNextEntry(ZipEntry(n)); z.write(t.toByteArray()); z.closeEntry() } }
        return out.toByteArray()
    }

    private fun falla(mensaje: String, bloque: () -> Unit) {
        try { bloque(); fail("debía fallar: $mensaje") } catch (e: IllegalArgumentException) {
            assertTrue("'${e.message}' no contiene '$mensaje'", e.message!!.contains(mensaje))
        }
    }

    @Test fun `abre un paquete exportado por Solfy para PC`() {
        val bytes = javaClass.getResourceAsStream("/pc.solfy")!!.readBytes()
        val bib = bibTemporal()
        val r = Paquete(bib, "test").importar(ByteArrayInputStream(bytes))
        assertEquals(id, r.cancion.getString("id"))
        assertEquals("Prueba PC", r.cancion.getString("title"))
        val c = bib.cargar(id)
        assertEquals(2, c.getJSONArray("notes").length())
        assertEquals("Hola", c.getJSONArray("lyrics").getJSONObject(0).getString("word"))
        assertEquals(-12.0, c.getJSONObject("meta").getDouble("tuning_offset_cents"), 0.0)
        assertTrue(c.getJSONObject("media").getBoolean("instrumental"))
        assertFalse(c.getJSONObject("media").getBoolean("vocals"))
        assertTrue(File(bib.dir(id), "melody.mid").isFile)
    }

    @Test fun `exportar e importar en otro celular conserva las ediciones y no duplica`() {
        val pc = javaClass.getResourceAsStream("/pc.solfy")!!.readBytes()
        val a = bibTemporal()
        val pa = Paquete(a, "test")
        pa.importar(ByteArrayInputStream(pc))
        a.guardarNotas(id, "normal", JSONArray()
            .put(JSONObject().put("note", "G4").put("start", 0.5).put("end", 1.0))
            .put(JSONObject().put("note", "A4").put("start", 0.5).put("end", 1.0).put("voice", 2)))
        val buf = ByteArrayOutputStream()
        pa.exportar(id, buf)

        val b = bibTemporal()
        val r = Paquete(b, "test").importar(ByteArrayInputStream(buf.toByteArray()))
        assertFalse(r.actualizada)
        val guardadas = b.cargar(id).getJSONArray("notes")
        assertEquals("G4", guardadas.getJSONObject(0).getString("note"))
        assertEquals(2, guardadas.getJSONObject(1).getInt("voice"))
        val seleccion = JSONArray().put(guardadas.getJSONObject(1))
        assertEquals(listOf(69), Midi.leer(b.midiSeleccion(id, seleccion)).notes.map { it.pitch })
        assertTrue(b.cargar(id).getJSONObject("edited").getBoolean("normal"))
        // reimportar en la misma biblioteca: actualiza, no duplica
        assertTrue(Paquete(b, "test").importar(ByteArrayInputStream(buf.toByteArray())).actualizada)
        assertEquals(1, b.lista().length())

        val derivado = ByteArrayOutputStream()
        Paquete(b, "test").exportar(id, derivado, seleccion, 2)
        val copia = Paquete(b, "test").importar(ByteArrayInputStream(derivado.toByteArray()))
        val copiaId = copia.cancion.getString("id")
        assertFalse(copia.actualizada)
        assertTrue(copiaId != id)
        val paqueteVoz = b.cargar(copiaId)
        for (modo in listOf("notes", "notesLearning")) {
            val editadas = paqueteVoz.getJSONArray(modo)
            assertEquals(1, editadas.length())
            assertEquals("A4", editadas.getJSONObject(0).getString("note"))
            assertFalse(editadas.getJSONObject(0).has("voice"))
        }
        assertTrue(b.medio(copiaId, "instrumental.ogg") != null)
        assertEquals(null, b.medio(copiaId, "vocals.ogg"))
        assertEquals(listOf(69), Midi.leer(b.rutaMidi(copiaId, "normal").readBytes()).notes.map { it.pitch })
        assertEquals(2, b.cargar(id).getJSONArray("notes").length())
    }

    @Test fun `un paquete con rutas peligrosas no escribe fuera de la biblioteca`() {
        val bib = bibTemporal()
        val malo = zip(
            "manifest.json" to """{"app":"solfy","format":1,"id":"x","title":"Mal"}""",
            "notes.json" to """[{"note":"C4","start":0,"end":1}]""",
            "meta.json" to """{"duration":2}""",
            "../../escape.txt" to "mal",
            "virus.exe" to "MZ",
        )
        val r = Paquete(bib, "test").importar(ByteArrayInputStream(malo))
        val nuevo = r.cancion.getString("id")
        assertTrue(Biblioteca.ID_RE.matches(nuevo))
        assertFalse(File(bib.raiz.parentFile, "escape.txt").exists())
        assertEquals(setOf("meta.json", "notes.json", "melody.mid", "melody_learning.mid", "song.json"), bib.dir(nuevo).list()!!.toSet())
    }

    @Test fun `rechaza paquetes inválidos`() {
        val p = Paquete(bibTemporal(), "test")
        falla("Nota inválida") { p.importar(ByteArrayInputStream(zip("manifest.json" to """{"app":"solfy","format":1}""", "notes.json" to """[{"note":"Z9","start":0,"end":1}]""", "meta.json" to "{}"))) }
        falla("no es un paquete de Solfy") { p.importar(ByteArrayInputStream(zip("manifest.json" to """{"app":"otra"}"""))) }
        falla("más nueva") { p.importar(ByteArrayInputStream(zip("manifest.json" to """{"app":"solfy","format":99}"""))) }
        falla("no es un paquete") { p.importar(ByteArrayInputStream("no es zip".toByteArray())) }
    }

    @Test fun `MIDI ida y vuelta y la melodía es la nota más aguda`() {
        val mid = Midi.construir(listOf(Triple("C4", 0.0, 1.0), Triple("E4", 0.0, 1.0), Triple("G4", 0.0, 1.0), Triple("A4", 1.0, 2.0)))
        val leido = Midi.leer(mid)
        assertEquals(listOf(67, 69), leido.notes.map { it.pitch })
        assertEquals(2.0, leido.notes.last().end, 0.01)
    }

    @Test fun `el generador de MIDI descarta tiempos inválidos en vez de colgarse`() {
        val mid = Midi.construir(listOf(Triple("C4", Double.NaN, 1.0), Triple("D4", -1.0, 0.5), Triple("F4", 2.0, 2.5)))
        assertEquals(listOf(65), Midi.leer(mid).notes.map { it.pitch })
    }

    @Test fun `importar un MIDI suelto crea una canción solo con piano`() {
        val bib = bibTemporal()
        val mid = Midi.construir(listOf(Triple("A4", 0.0, 0.4), Triple("B4", 0.4, 0.8), Triple("C5", 0.8, 1.6)))
        val r = Paquete(bib, "test").importarMidi(mid, "melodia.mid")
        val c = bib.cargar(r.cancion.getString("id"))
        assertEquals("melodia", r.cancion.getString("title"))
        assertFalse(c.getJSONObject("media").getBoolean("instrumental"))
        assertEquals(3, c.getJSONArray("notes").length())
    }

    @Test fun `respaldo restaurado trae canciones e historial sin duplicar`() {
        val a = bibTemporal()
        val pa = Paquete(a, "test")
        pa.importar(ByteArrayInputStream(javaClass.getResourceAsStream("/pc.solfy")!!.readBytes()))
        a.agregarPuntaje(JSONObject().put("songId", id).put("mode", "normal").put("speed", 1).put("transpose", 0)
            .put("score", 80).put("hitPct", 70).put("grade", "A").put("notes", 2))
        val buf = ByteArrayOutputStream()
        assertEquals(1, pa.exportarRespaldo(buf))

        val b = bibTemporal()
        val pb = Paquete(b, "test")
        assertEquals(1 to 1, pb.importarRespaldo(ByteArrayInputStream(buf.toByteArray())))
        assertEquals(1 to 0, pb.importarRespaldo(ByteArrayInputStream(buf.toByteArray())))
        assertEquals(1, b.puntajes().length())
    }

    @Test fun `la biblioteca solo entrega audios permitidos`() {
        val bib = bibTemporal()
        Paquete(bib, "test").importar(ByteArrayInputStream(javaClass.getResourceAsStream("/pc.solfy")!!.readBytes()))
        assertTrue(bib.medio(id, "instrumental.ogg") != null)
        assertEquals(null, bib.medio(id, "notes.json"))
        assertEquals(null, bib.medio("../../etc", "instrumental.ogg"))
    }
}
