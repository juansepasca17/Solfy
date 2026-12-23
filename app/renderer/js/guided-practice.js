const steps = {
  listen: { title: 'Escuchar y preparar', view: 'route', instruction: 'Elige una nota cómoda y escucha el ejemplo de la lección.' },
  sing: { title: 'Cantar la lección', view: 'route', instruction: 'Prueba la frase y después su variante. Observa un solo detalle que quieras ajustar.' },
  game: { title: 'Jugar con lo aprendido', view: 'games', instruction: 'Elige un juego y prueba una ronda a tu ritmo.' },
  piece: { title: 'Aplicarlo a una miniatura', view: 'free', instruction: 'Busca una miniatura al final de Explorar. Escúchala y canta una frase.' },
  reflect: { title: 'Escuchar el resultado', view: 'lab', instruction: 'Decide qué quieres repetir en la próxima sesión. Puedes usar el Laboratorio para observar una nota.' },
};

const plans = {
  5: [['listen', 1], ['sing', 2], ['piece', 1], ['reflect', 1]],
  12: [['listen', 2], ['sing', 3], ['game', 3], ['piece', 3], ['reflect', 1]],
};

export class GuidedPractice {
  constructor(minutes) {
    this.plan = plans[minutes].map(([key, duration]) => ({ ...steps[key], seconds: duration * 60 }));
    this.index = 0;
    this.seconds = this.step.seconds;
    this.started = null;
  }

  get step() {
    return this.plan[this.index];
  }

  remaining(now) {
    return Math.max(0, this.seconds - (this.started === null ? 0 : (now - this.started) / 1000));
  }

  resume(now) {
    if (this.started === null && this.seconds > 0) this.started = now;
  }

  pause(now) {
    this.seconds = this.remaining(now);
    this.started = null;
  }

  next() {
    if (!this.step) return;
    this.index++;
    this.started = null;
    this.seconds = this.step?.seconds ?? 0;
  }
}
