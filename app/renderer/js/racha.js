// Racha de práctica: días seguidos con al menos un intento. Sin dependencias (corre en Node para las pruebas).

/** "2026-12-12" en hora local. */
export function diaLocal(fecha) {
  const d = new Date(fecha);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * { dias, hoy, practicoHoy }: días seguidos hasta hoy (si hoy todavía no practicaste, la racha de ayer
 * sigue viva) e intentos de hoy.
 */
export function racha(intentos, ahora = new Date()) {
  const dias = new Set(intentos.map((r) => diaLocal(r.date)));
  const hoyKey = diaLocal(ahora);
  const hoy = intentos.filter((r) => diaLocal(r.date) === hoyKey).length;
  const d = new Date(ahora);
  if (!dias.has(hoyKey)) d.setDate(d.getDate() - 1); // la racha de ayer no se pierde hasta mañana
  let n = 0;
  while (dias.has(diaLocal(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return { dias: n, hoy, practicoHoy: hoy > 0 };
}
