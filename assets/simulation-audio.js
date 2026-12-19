const sounds = {
  arm: { type: "sine", frequency: 150, noise: .08, level: .14 },
  amr: { type: "triangle", frequency: 72, noise: .19, level: .15 },
  rover: { type: "triangle", frequency: 47, noise: .63, level: .15 },
  drone: { type: "sawtooth", frequency: 89, noise: .14, level: .11 },
  dog: { type: "sine", frequency: 101, noise: .14, level: .05, steps: .24 },
  humanoid: { type: "sine", frequency: 82, noise: .18, level: .06, steps: .37 }
};

export function simulationAudio(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const voices = new Map();
  let context, output, noise, muted = false;
  try { muted = localStorage.getItem("nexa.simulation-muted") === "true"; } catch { /* Storage may be unavailable. */ }

  function sync() {
    button.setAttribute("aria-pressed", !muted && Boolean(Audio));
    button.setAttribute("title", muted ? "시뮬레이션 소리 켜기" : "시뮬레이션 소리 끄기");
    button.querySelector("span").textContent = muted ? "음소거" : "소리";
    if (output) output.gain.setTargetAtTime(muted ? 0 : .29, context.currentTime, .04);
  }

  function unlock() {
    if (!Audio || muted) return;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.gain.value = .29;
        output.connect(context.destination);
        const size = Math.ceil(context.sampleRate * 1.3);
        noise = context.createBuffer(1, size, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state === "suspended") context.resume().catch(() => {});
    } catch { button.disabled = true; }
  }

  button.addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem("nexa.simulation-muted", String(muted)); } catch { /* The switch still works. */ }
    if (!muted) unlock();
    sync();
  });
  button.disabled = !Audio;
  sync();

  function voice(type) {
    if (voices.has(type)) return voices.get(type);
    const settings = sounds[type];
    const motor = context.createOscillator();
    const hiss = context.createBufferSource();
    const lowpass = context.createBiquadFilter();
    const band = context.createBiquadFilter();
    const motorGain = context.createGain(), noiseGain = context.createGain();
    motor.type = settings.type;
    motor.frequency.value = settings.frequency;
    lowpass.frequency.value = type === "drone" ? 530 : 380;
    band.type = "bandpass";
    band.frequency.value = type === "rover" ? 190 : 340;
    band.Q.value = .68;
    hiss.buffer = noise;
    hiss.loop = true;
    motorGain.gain.value = 0;
    noiseGain.gain.value = 0;
    motor.connect(lowpass).connect(motorGain).connect(output);
    hiss.connect(band).connect(noiseGain).connect(output);
    motor.start();
    hiss.start();
    const node = { motor, motorGain, noiseGain, settings, nextStep: 0 };
    voices.set(type, node);
    return node;
  }

  function burst(frequency, strength, duration, delay = 0, shape = "triangle") {
    const time = context.currentTime + delay;
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = shape;
    source.frequency.setValueAtTime(frequency, time);
    source.frequency.exponentialRampToValueAtTime(frequency * .73, time + duration);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.linearRampToValueAtTime(strength, time + .012);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    source.connect(gain).connect(output);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(time);
    source.stop(time + duration + .015);
  }

  function update(activity) {
    if (!context || context.state !== "running") return;
    const mix = new Map();
    if (!muted && !document.hidden) for (const { type, amount } of activity) {
      if (amount > .025) mix.set(type, Math.max(mix.get(type) ?? 0, Math.min(1, amount)));
    }
    for (const type of mix.keys()) voice(type);
    const time = context.currentTime;
    for (const [type, node] of voices) {
      const amount = mix.get(type) ?? 0, { settings } = node;
      node.motor.frequency.setTargetAtTime(settings.frequency * (1 + amount * .77), time, .07);
      node.motorGain.gain.setTargetAtTime(amount * settings.level, time, .065);
      node.noiseGain.gain.setTargetAtTime(amount * settings.noise * .10, time, .085);
      if (settings.steps && amount > .16 && time > node.nextStep) {
        burst(type === "dog" ? 116 : 86, .11 * amount, .087, 0, "sine");
        node.nextStep = time + settings.steps / (.65 + amount * .35);
      }
    }
  }

  return {
    unlock,
    update,
    work(kind = "transfer") {
      if (!context || context.state !== "running" || muted || document.hidden) return;
      if (kind === "inspect") {
        burst(770, .12, .10, 0, "sine");
        burst(1050, .11, .11, .12, "sine");
      } else {
        burst(185, .15, .085);
        burst(118, .095, .10, .055, "sine");
      }
    }
  };
}
