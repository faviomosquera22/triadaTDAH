/* Tríada 7-min — Prototipo estático (sin backend).
   - Módulo 1: Go/No-Go (1 min)
   - Módulo 2: Reproducción temporal (2 min)
   - Movimiento: acelerómetro si está disponible (DeviceMotion)
   Exporta JSON con crudos + métricas.

   Nota ética: esto es TAMIZAJE/INVESTIGACIÓN, no diagnóstico.
*/
'use strict';

const $ = (sel) => document.querySelector(sel);
const view = $('#view');
const hint = $('#hint');
const statusPill = $('#statusPill');

const state = {
  version: '0.3-result-explain',
  startedAtISO: null,
  participant: {
    consent: false,
    age: null,
    sleepHours: null,
    caffeine: 'no',
    stress: 3
  },
  device: {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    screen: { w: window.screen.width, h: window.screen.height, dpr: window.devicePixelRatio },
    timeOrigin: performance.timeOrigin || null,
  },
  motion: {
    enabled: false,
    permission: 'unknown',
    samples: [], // {t, ax, ay, az}
    sampleHzApprox: null
  },
  gng: {
    config: { durationMs: 60_000, isiMs: 650, goProb: 0.78, stimGo: '●', stimNoGo: '▲' },
    trials: [], // {tStim, isGo, responded, rtMs}
  },
  timeTask: {
    targetsMs: [10_000, 12_000, 15_000, 20_000],
    trials: [], // {targetMs, shownAt, startedAt, endedAt, producedMs}
  },
  metrics: null
};

function setHint(text){ hint.textContent = text || ''; }
function setStatus(text){ statusPill.textContent = text; }

function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }

function mean(arr){
  if(!arr.length) return null;
  return arr.reduce((s,x)=>s+x,0)/arr.length;
}
function sd(arr){
  if(arr.length < 2) return null;
  const m = mean(arr);
  const v = arr.reduce((s,x)=>s+(x-m)*(x-m),0)/(arr.length-1);
  return Math.sqrt(v);
}
function cv(arr){
  const m = mean(arr); const s = sd(arr);
  if(m === null || s === null || m === 0) return null;
  return s/m;
}
function pct(n){ return (n*100).toFixed(1)+'%'; }

function prettyMs(x){
  if(x === null || x === undefined || !Number.isFinite(x)) return '—';
  return `${Math.round(x)} ms`;
}
function prettySecFromMs(x){
  if(x === null || x === undefined || !Number.isFinite(x)) return '—';
  return `${(x/1000).toFixed(1)} s`;
}
function topDrivers(components){
  const sorted = components
    .filter(c => c && Number.isFinite(c.z))
    .slice()
    .sort((a,b)=>Math.abs(b.z)-Math.abs(a.z));
  return sorted.slice(0,2);
}
function explainResults(metrics, participant){
  const { gng, time, motion, compositeZ, riskBand, components } = metrics;
  const drivers = topDrivers(components);
  const driverNames = new Set(drivers.map(d=>d.name));

  const bullets = [];
  if(driverNames.has('omisiones')){
    bullets.push(`• Se notaron <b>momentos de “se me fue”</b> (no responder a algunos ●). Eso suele reflejar lapsos de atención o distracciones.`);
  }
  if(driverNames.has('comisiones')){
    bullets.push(`• Hubo <b>respuestas en ▲</b> (cuando tocaba frenar). Esto suele apuntar a impulsividad o dificultad para “parar”.`);
  }
  if(driverNames.has('RT_cv')){
    bullets.push(`• Tu rapidez fue <b>variable</b>: a veces muy rápido, a veces más lento. Esa irregularidad es una señal importante (más que el promedio).`);
  }
  if(driverNames.has('tiempo_abs')){
    bullets.push(`• En el paso del tiempo, tus estimaciones tuvieron <b>desvíos</b>. Esto puede relacionarse con manejo del tiempo y organización diaria.`);
  }
  if(driverNames.has('mov_rms')){
    bullets.push(`• Se detectó <b>más movimiento</b> durante la prueba. Ojo: esto no “diagnostica” nada; solo describe cómo tu cuerpo acompañó el esfuerzo de concentrarte.`);
  }
  if(!bullets.length){
    bullets.push(`• No apareció una señal dominante: el rendimiento fue bastante parejo entre pasos.`);
  }

  const influence = [];
  const sleep = participant?.sleepHours;
  const stress = participant?.stress;
  const caffeine = participant?.caffeine;

  if(Number.isFinite(sleep)){
    if(sleep < 6) influence.push(`• Dormiste <b>poco</b> (${sleep} h). La falta de sueño suele aumentar errores y variabilidad.`);
    else if(sleep > 10) influence.push(`• Dormiste <b>mucho</b> (${sleep} h). A veces también se nota en lentitud o “niebla”.`);
  }
  if(Number.isFinite(stress)){
    if(stress >= 4) influence.push(`• Reportaste <b>estrés alto</b> (${stress}/5). El estrés compite por atención.`);
  }
  if(caffeine && caffeine !== 'no'){
    influence.push(`• Hubo <b>cafeína</b> (${String(caffeine).replaceAll('_',' ')}). Puede acelerar o volver más inquietas las respuestas.`);
  }
  if(!influence.length){
    influence.push(`• Sueño, ánimo y entorno influyen. Si hoy fue un día raro, este resultado puede reflejar eso.`);
  }

  let recTitle = 'Qué se recomienda';
  let rec = [];
  if(riskBand === 'Bajo'){
    rec = [
      '• Si tienes dificultades ocasionales, prueba rutinas simples: <b>lista corta</b> de tareas, descansos breves, y quitar notificaciones.',
      '• Si quieres, repite la prueba otro día (ideal: con buen sueño) para ver estabilidad.'
    ];
  }else if(riskBand === 'Medio'){
    rec = [
      '• Repite la prueba en 2–7 días (en condiciones parecidas) y mira si el patrón se repite.',
      '• Si esto refleja un problema diario (estudio/trabajo/vida), considera una <b>evaluación profesional</b> para entender causas y opciones.',
      '• Mientras tanto: divide tareas en pasos, usa temporizador 10–15 min, y pausas de movimiento planificadas.'
    ];
  }else if(riskBand === 'Alto'){
    rec = [
      '• Este resultado sugiere que <b>sí vale la pena</b> una evaluación clínica completa.',
      '• Lleva información útil: sueño, historial escolar/laboral, y si es posible escalas como <b>SNAP-IV</b> o <b>Conners</b>.',
      '• Si hay impacto fuerte (estudio/trabajo/seguridad), no lo dejes para después: el “después” es donde se pierden los lunes.'
    ];
  }else{
    rec = ['• No se pudo calcular un puntaje. Intenta de nuevo.'];
  }

  const note = `Nota: esta prueba <b>no diagnostica</b> TDAH. Sirve para orientar y priorizar una evaluación cuando hace falta.`;

  return { bullets, influence, recTitle, rec, note };
}

function downloadJSON(obj, filename){
  const blob = new Blob([JSON.stringify(obj, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 500);
}

function resetView(html){
  view.innerHTML = html;
}

function renderWelcome(){
  setStatus('Listo');
  setHint('Consejo: si tu teléfono pregunta por permiso de movimiento, toca “Permitir”.');
  resetView(`
    <section class="card">
      <p class="big">Prototipo de app: <b>Tríada 7-min</b></p>
      <p class="muted">
        Esto es una <b>prueba breve</b> para ver cómo estás hoy con <b>atención</b> y <b>control de impulsos</b>. No es un diagnóstico: solo orienta si conviene una evaluación completa.
      </p>
      <div class="hr"></div>
      <div class="row">
        <div class="col">
          <label>Edad</label>
          <input id="age" type="number" min="6" max="80" placeholder="Ej. 17" />
          <small>Si no sabes tu edad exacta (raro, pero pasa), pon un aproximado.</small>
        </div>
        <div class="col">
          <label>Horas de sueño (última noche)</label>
          <input id="sleep" type="number" min="0" max="14" step="0.5" placeholder="Ej. 7.5" />
        </div>
        <div class="col">
          <label>Cafeína hoy</label>
          <select id="caffeine">
            <option value="no">No</option>
            <option value="si_poca">Sí, poca</option>
            <option value="si_mucha">Sí, mucha</option>
          </select>
        </div>
        <div class="col">
          <label>Estrés hoy (1–5)</label>
          <input id="stress" type="range" min="1" max="5" step="1" value="3" />
          <div class="muted">Valor: <span id="stressVal">3</span></div>
        </div>
      </div>

      <div class="hr"></div>

      <label style="display:flex;gap:10px;align-items:flex-start">
        <input id="consent" type="checkbox" style="width:auto;margin-top:2px" />
        <span class="muted">
          Entiendo que esto es una <b>prueba orientativa</b>. Puedo parar cuando quiera.
          Los datos se guardan de forma <b>anónima</b> en este dispositivo (puedes exportarlos).
        </span>
      </label>

      <div class="row" style="margin-top:12px">
        <div class="col">
          <button class="btn-primary" id="startBtn">Empezar la prueba (≈ 3–4 min)</button>
        </div>
        <div class="col">
          <button class="btn-ghost" id="demoBtn">Modo práctica (sin guardar)</button>
        </div>
      </div>

      <div class="hr"></div>
      <div class="grid2">
        <div class="badge">Paso 1: Reacción y freno <span class="muted">(1 min)</span></div>
        <div class="badge">Paso 2: Reloj interno <span class="muted">(2 min)</span></div>
      </div>
    </section>
  `);

  $('#stress').addEventListener('input', (e)=>$('#stressVal').textContent = e.target.value);

  $('#startBtn').addEventListener('click', ()=>{
    const age = Number($('#age').value);
    const sleep = Number($('#sleep').value);
    const consent = $('#consent').checked;

    state.participant.age = Number.isFinite(age) ? age : null;
    state.participant.sleepHours = Number.isFinite(sleep) ? sleep : null;
    state.participant.caffeine = $('#caffeine').value;
    state.participant.stress = Number($('#stress').value) || 3;
    state.participant.consent = consent;

    if(!consent){
      alert('Necesitas aceptar el consentimiento para iniciar (prototipo).');
      return;
    }
    state.startedAtISO = new Date().toISOString();
    startMotionIfPossible().finally(()=> startTutorial());
  });

  $('#demoBtn').addEventListener('click', ()=>{
    state.startedAtISO = new Date().toISOString();
    startMotionIfPossible().finally(()=> startTutorial());
  });
}

async function startMotionIfPossible(){
  // DeviceMotion permission (iOS 13+)
  state.motion.samples = [];
  state.motion.enabled = false;
  state.motion.permission = 'unknown';

  const handler = (e) => {
    const t = performance.now();
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if(!acc) return;
    const ax = acc.x ?? 0;
    const ay = acc.y ?? 0;
    const az = acc.z ?? 0;
    state.motion.samples.push({ t, ax, ay, az });
    // cap size to keep memory tame
    if(state.motion.samples.length > 50_000) state.motion.samples.shift();
  };

  // Try to request permission if needed
  try{
    if(typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function'){
      setStatus('Permiso sensores…');
      state.motion.permission = 'prompt';
      const p = await DeviceMotionEvent.requestPermission();
      state.motion.permission = p;
      if(p !== 'granted'){
        setStatus('Sin sensores');
        setHint('Acelerómetro no disponible (permiso denegado). Funciona igual sin esa pata.');
        return;
      }
    }
    if(typeof window.DeviceMotionEvent === 'undefined'){
      setStatus('Sin sensores');
      setHint('Este dispositivo/navegador no expone DeviceMotionEvent.');
      return;
    }
    window.addEventListener('devicemotion', handler);
    state.motion.enabled = true;
    setStatus('Sensores OK');
    setHint('Sensores activos: registrando movimiento durante tareas.');
    // Estimate Hz after a short moment
    setTimeout(()=>{
      const s = state.motion.samples;
      if(s.length > 30){
        const dt = (s[s.length-1].t - s[0].t) / 1000;
        state.motion.sampleHzApprox = dt>0 ? (s.length/dt) : null;
      }
    }, 1200);
  }catch(err){
    setStatus('Sin sensores');
    setHint('No se pudo activar acelerómetro. (OK para prototipo)');
    console.warn(err);
  }
}

function stopMotion(){
  // We added anonymous handler? We used named handler closure, can't remove.
  // For prototype we keep it; in producción guardar handler y remover.
}


function startTutorial(){
  setStatus('Instrucciones');
  setHint('Lee esto una vez. Luego haces una práctica cortita (10–15 s).');

  resetView(`
    <section class="card">
      <p class="big"><b>Antes de empezar (30 segundos)</b></p>
      <p class="muted">
        Harás dos pasos:
        <br>• <b>Paso 1</b>: toca rápido cuando veas un <b>círculo ●</b> y <b>no</b> toques cuando veas un <b>triángulo ▲</b>.
        <br>• <b>Paso 2</b>: verás una barra por unos segundos y luego intentarás hacer la misma duración con <b>Start</b> y <b>Stop</b>.
      </p>

      <div class="hr"></div>

      <div class="grid2">
        <div class="card" style="margin:0">
          <p class="big">Regla del Paso 1</p>
          <div class="taskBox" style="height:160px">
            <div>
              <div class="stim">●</div>
              <div class="muted">Aquí sí tocas ✅</div>
            </div>
          </div>
          <div style="height:10px"></div>
          <div class="taskBox" style="height:160px">
            <div>
              <div class="stim">▲</div>
              <div class="muted">Aquí NO tocas ❌</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin:0">
          <p class="big">Consejos</p>
          <ul class="muted" style="margin:0;padding-left:18px;line-height:1.5">
            <li>Si te equivocas, no pasa nada: sigue.</li>
            <li>Hazlo en un lugar tranquilo si puedes.</li>
            <li>Si estás incómodo, puedes parar cuando quieras.</li>
          </ul>
          <div class="hr"></div>
          <div class="badge">Responde con <span class="kbd">tap</span> o <span class="kbd">Espacio</span></div>
        </div>
      </div>

      <div class="hr"></div>
      <div class="row">
        <div class="col"><button class="btn-primary" id="practiceBtn">Hacer práctica rápida</button></div>
        <div class="col"><button class="btn-ghost" id="skipBtn">Saltar práctica</button></div>
      </div>
    </section>
  `);

  $('#practiceBtn').addEventListener('click', ()=> startPracticeGNG());
  $('#skipBtn').addEventListener('click', ()=> startGoNoGo());
}

function startPracticeGNG(){
  setStatus('Práctica');
  setHint('Práctica: toca SOLO con ●. Dura 12 segundos.');

  const cfg = { durationMs: 12_000, isiMs: 650, goProb: 0.75, stimGo: '●', stimNoGo: '▲' };
  let running = true;
  let trialIndex = 0;
  const totalTrials = Math.floor(cfg.durationMs / cfg.isiMs);
  let awaiting = null;

  const keyListener = (e)=>{ if(e.code==='Space') register(); };
  function register(){
    if(!running || !awaiting) return;
    awaiting.responded = true;
    awaiting.rtMs = performance.now() - awaiting.tStim;
    awaiting = null;
  }

  function step(){
    if(!running) return;
    if(trialIndex >= totalTrials){
      running = false;
      window.removeEventListener('keydown', keyListener);
      $('#stimP').textContent = '✓';
      setHint('Listo. Ahora empieza la prueba real.');
      setTimeout(()=> startGoNoGo(), 700);
      return;
    }

    // close previous
    if(awaiting){
      awaiting.responded = false;
      awaiting.rtMs = null;
      awaiting = null;
    }

    const isGo = Math.random() < cfg.goProb;
    const tStim = performance.now();
    awaiting = { tStim, isGo, responded:false, rtMs:null };
    $('#stimP').textContent = isGo ? cfg.stimGo : cfg.stimNoGo;
    $('#pcnt').textContent = `${trialIndex+1} / ${totalTrials}`;
    trialIndex++;
    setTimeout(step, cfg.isiMs);
  }

  resetView(`
    <section class="card">
      <p class="big"><b>Práctica</b></p>
      <div class="taskBox" id="pbox">
        <div>
          <div class="stim" id="stimP">●</div>
          <div class="muted">Toca con <b>●</b>. No toques con <b>▲</b>.</div>
          <div class="muted">Ensayos: <span id="pcnt">0</span></div>
        </div>
      </div>
      <div class="hr"></div>
      <button class="btn-ghost" id="abortP">Parar</button>
    </section>
  `);

  $('#pbox').addEventListener('pointerdown', register);
  window.addEventListener('keydown', keyListener);
  $('#abortP').addEventListener('click', ()=>{
    running = false;
    window.removeEventListener('keydown', keyListener);
    renderWelcome();
  });

  setTimeout(step, 700);
}

function startGoNoGo(){
  setStatus('Módulo 1');
  setHint('Regla: toca SOLO cuando veas ●. Cuando veas ▲, no toques.');

  const cfg = state.gng.config;
  const totalTrials = Math.floor(cfg.durationMs / cfg.isiMs);

  let started = false;
  let running = true;
  let trialIndex = 0;
  let lastStimAt = null;
  let awaitingResponse = null; // {tStim, isGo}
  const keyListener = (e) => {
    if(e.code === 'Space') registerResponse();
  };

  function registerResponse(){
    if(!running || !awaitingResponse) return;
    const now = performance.now();
    const rt = now - awaitingResponse.tStim;
    // record response and clear awaiting
    awaitingResponse.responded = true;
    awaitingResponse.rtMs = rt;
    awaitingResponse = null;
  }

  function newTrial(){
    if(!running) return;
    if(trialIndex >= totalTrials){
      finish();
      return;
    }
    const now = performance.now();
    const isGo = Math.random() < cfg.goProb;

    // Close previous awaiting trial as omission if it was GO and no response
    if(awaitingResponse){
      // It means they didn't respond within ISI window
      awaitingResponse.responded = false;
      awaitingResponse.rtMs = null;
      awaitingResponse = null;
    }

    const tStim = now;
    const trial = { tStim, isGo, responded: false, rtMs: null, stim: isGo ? cfg.stimGo : cfg.stimNoGo };
    state.gng.trials.push(trial);
    awaitingResponse = trial;

    // Render stimulus
    $('#stim').textContent = trial.stim;
    $('#trialCount').textContent = `${trialIndex+1} / ${totalTrials}`;

    trialIndex++;
    lastStimAt = now;
    setTimeout(newTrial, cfg.isiMs);
  }

  function finish(){
    running = false;
    window.removeEventListener('keydown', keyListener);
    $('#stim').textContent = '…';
    setHint('Listo. Pasamos al módulo de tiempo.');
    // Close last awaiting trial
    if(awaitingResponse){
      awaitingResponse.responded = false;
      awaitingResponse.rtMs = null;
      awaitingResponse = null;
    }
    setTimeout(()=> startTimeTask(), 700);
  }

  resetView(`
    <section class="card">
      <p class="big"><b>Paso 1</b> • Reacción y freno</p>
      <div class="taskBox" id="box">
        <div>
          <div class="stim" id="stim">●</div>
          <div class="muted">Toca con <b>●</b>. Con <b>▲</b>, quieto.</div>
          <div class="muted">Ensayos: <span id="trialCount">0</span></div>
          <div style="margin-top:10px" class="badge">Tecla <span class="kbd">Espacio</span> o tap</div>
        </div>
      </div>
      <div class="hr"></div>
      <button class="btn-ghost" id="abort1">Parar</button>
    </section>
  `);

  const box = $('#box');
  box.addEventListener('pointerdown', () => registerResponse());

  $('#abort1').addEventListener('click', ()=>{
    running = false;
    window.removeEventListener('keydown', keyListener);
    renderWelcome();
  });

  window.addEventListener('keydown', keyListener);
  // Countdown start
  setTimeout(()=>{ started = true; newTrial(); }, 800);
}

function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}

function startTimeTask(){
  setStatus('Módulo 2');
  setHint('Primero verás una barra por unos segundos. Luego intentarás hacer la misma duración con Start/Stop.');

  const targets = shuffle(state.timeTask.targetsMs);
  let idx = 0;
  let phase = 'show'; // show -> reproduce
  let reproduceStart = null;

  function fmt(ms){ return (ms/1000).toFixed(1)+' s'; }

  function showTarget(){
    phase = 'show';
    const target = targets[idx];
    $('#title2').textContent = `Duración objetivo: ${fmt(target)}`;
    $('#desc2').textContent = 'Mira la barra llenarse. No toques nada todavía.';
    $('#bar').style.width = '0%';
    $('#startStop').disabled = true;
    $('#startStop').textContent = 'Start';
    $('#nextBtn').disabled = true;

    const t0 = performance.now();
    const trial = { targetMs: target, shownAt: t0, startedAt: null, endedAt: null, producedMs: null };
    state.timeTask.trials.push(trial);

    const timer = setInterval(()=>{
      const t = performance.now();
      const p = clamp((t - t0) / target, 0, 1);
      $('#bar').style.width = (p*100).toFixed(1)+'%';
      if(p >= 1){
        clearInterval(timer);
        setTimeout(()=>{ startReproduce(); }, 350);
      }
    }, 33);
  }

  function startReproduce(){
    phase = 'reproduce';
    $('#desc2').textContent = 'Ahora intenta repetir la misma duración: toca Start y luego Stop.';
    $('#startStop').disabled = false;
    $('#startStop').textContent = 'Start';
    $('#nextBtn').disabled = true;
    reproduceStart = null;
  }

  function onStartStop(){
    const now = performance.now();
    const trial = state.timeTask.trials[state.timeTask.trials.length-1];

    if(reproduceStart === null){
      reproduceStart = now;
      trial.startedAt = now;
      $('#startStop').textContent = 'Stop';
      $('#nextBtn').disabled = true;
    }else{
      trial.endedAt = now;
      trial.producedMs = now - reproduceStart;
      $('#startStop').disabled = true;
      $('#startStop').textContent = 'Listo';
      $('#nextBtn').disabled = false;
      $('#desc2').innerHTML = `Tu reproducción: <b>${fmt(trial.producedMs)}</b> • objetivo: <b>${fmt(trial.targetMs)}</b>`;
    }
  }

  function next(){
    idx++;
    if(idx >= targets.length){
      finish();
      return;
    }
    showTarget();
  }

  function finish(){
    setHint('Calculando métricas…');
    setTimeout(()=>{ computeAndRenderResults(); }, 200);
  }

  resetView(`
    <section class="card">
      <p class="big"><b>Paso 2</b> • Reloj interno</p>

      <div class="taskBox">
        <div style="width:min(560px, 92vw)">
          <div class="big" id="title2">Preparando…</div>
          <div class="muted" id="desc2"></div>
          <div style="height:12px;border:1px solid rgba(255,255,255,.12);border-radius:999px;overflow:hidden;margin-top:12px;background:rgba(255,255,255,.05)">
            <div id="bar" style="height:100%;width:0%;background:linear-gradient(90deg, rgba(109,214,255,.7), rgba(43,229,167,.65));"></div>
          </div>
          <div class="row" style="margin-top:14px">
            <div class="col"><button class="btn-primary" id="startStop">Start</button></div>
            <div class="col"><button class="btn-ghost" id="nextBtn" disabled>Siguiente</button></div>
          </div>
          <div class="muted">Intento <span id="idx2">1</span> / ${targets.length}</div>
        </div>
      </div>

      <div class="hr"></div>
      <button class="btn-ghost" id="abort2">Parar</button>
    </section>
  `);

  $('#startStop').addEventListener('click', ()=>{
    onStartStop();
  });
  $('#nextBtn').addEventListener('click', ()=>{
    $('#idx2').textContent = String(idx+2);
    next();
  });
  $('#abort2').addEventListener('click', ()=>{
    renderWelcome();
  });

  // kickoff
  $('#idx2').textContent = '1';
  showTarget();
}

function motionMetrics(samples){
  // Compute simple movement metrics from acceleration magnitude
  // samples: {t, ax, ay, az}
  if(!samples || samples.length < 10) return {
    motionEnabled: false,
    sampleCount: samples ? samples.length : 0,
    hzApprox: state.motion.sampleHzApprox,
    rms: null,
    peakRatePerMin: null,
    magMean: null,
    magSd: null
  };

  const mags = samples.map(s => Math.sqrt((s.ax||0)**2 + (s.ay||0)**2 + (s.az||0)**2));
  const m = mean(mags);
  const s = sd(mags);
  const rms = Math.sqrt(mean(mags.map(x=>x*x)));

  // Peak counting: local peaks above mean+1sd
  const thr = (m ?? 0) + (s ?? 0);
  let peaks = 0;
  for(let i=1;i<mags.length-1;i++){
    if(mags[i] > thr && mags[i] > mags[i-1] && mags[i] > mags[i+1]) peaks++;
  }

  const durationSec = (samples[samples.length-1].t - samples[0].t)/1000;
  const peakRatePerMin = durationSec>0 ? peaks/(durationSec/60) : null;

  return {
    motionEnabled: true,
    sampleCount: samples.length,
    hzApprox: state.motion.sampleHzApprox,
    rms,
    peakRatePerMin,
    magMean: m,
    magSd: s
  };
}

function gngMetrics(trials){
  const go = trials.filter(t=>t.isGo);
  const nogo = trials.filter(t=>!t.isGo);

  const omissions = go.filter(t=>!t.responded).length;
  const commissions = nogo.filter(t=>t.responded).length;
  const goCorrect = go.filter(t=>t.responded).length;
  const nogoCorrect = nogo.filter(t=>!t.responded).length;

  const rts = go.filter(t=>t.responded && t.rtMs !== null).map(t=>t.rtMs);
  const m = mean(rts);
  const s = sd(rts);
  const variability = s; // SD
  const variabilityCV = cv(rts);

  // Lapses: very slow responses. Here: > max(1000ms, mean + 2sd)
  const lapseThr = Math.max(1000, (m ?? 0) + 2*(s ?? 0));
  const lapses = rts.filter(rt => rt > lapseThr).length;

  return {
    trials: trials.length,
    goTrials: go.length,
    noGoTrials: nogo.length,
    omissions,
    commissions,
    goCorrect,
    nogoCorrect,
    rtMeanMs: m,
    rtSdMs: s,
    rtCv: variabilityCV,
    lapses,
    lapseThresholdMs: lapseThr
  };
}

function timeMetrics(trials){
  // produced vs target
  const errors = trials
    .filter(t=>Number.isFinite(t.producedMs))
    .map(t => t.producedMs - t.targetMs);

  const absErrors = errors.map(e=>Math.abs(e));
  return {
    trials: trials.length,
    errorMeanMs: mean(errors),
    errorAbsMeanMs: mean(absErrors),
    errorSdMs: sd(errors),
    errorAbsSdMs: sd(absErrors),
  };
}

function computeAndRenderResults(){
  const gng = gngMetrics(state.gng.trials);
  const tmet = timeMetrics(state.timeTask.trials);
  const mm = motionMetrics(state.motion.samples);

  // Simple composite: normalize roughly with heuristic anchors (prototype only)
  // In a real study you would compute z-scores by age group.
  function z(x, mu, sig){
    if(x === null || x === undefined || !Number.isFinite(x)) return null;
    return (x - mu) / sig;
  }
  // Heuristic "typical" anchors
  const zOmit = z(gng.omissions/(gng.goTrials||1), 0.08, 0.07);
  const zComm = z(gng.commissions/(gng.noGoTrials||1), 0.10, 0.08);
  const zRTcv = z(gng.rtCv ?? null, 0.25, 0.10);
  const zTimeAbs = z((tmet.errorAbsMeanMs ?? null)/1000, 1.8, 0.9);
  const zMove = z((mm.rms ?? null), 10.5, 4.0); // depends on device; placeholder

  const components = [
    {name:'omisiones', z: zOmit, w: 0.18},
    {name:'comisiones', z: zComm, w: 0.18},
    {name:'RT_cv', z: zRTcv, w: 0.24},
    {name:'tiempo_abs', z: zTimeAbs, w: 0.25},
    {name:'mov_rms', z: zMove, w: 0.15},
  ].filter(c => c.z !== null && Number.isFinite(c.z));

  const score = components.length
    ? components.reduce((s,c)=>s + c.w*c.z, 0) / components.reduce((s,c)=>s + c.w, 0)
    : null;

  // Convert to risk band (prototype heuristic)
  let band = 'N/D';
  if(score !== null){
    if(score < 0.3) band = 'Bajo';
    else if(score < 1.0) band = 'Medio';
    else band = 'Alto';
  }

  state.metrics = { gng, time: tmet, motion: mm, compositeZ: score, riskBand: band, components };

  setStatus('Resultados');
  setHint('Aquí tienes una explicación simple. Si eres investigador, puedes exportar el archivo JSON.');

  const riskClass = band === 'Bajo' ? 'good' : band === 'Medio' ? 'warn' : band === 'Alto' ? 'bad' : 'muted';

  const narrative = explainResults(state.metrics, state.participant);

  resetView(`
    <section class="card">
      <p class="big"><b>Resultados (prototipo)</b></p>
      <div class="badge">Riesgo estimado: <b class="${riskClass}" style="margin-left:6px">${band}</b></div>
      <p class="muted" style="margin-top:10px">
        Esto es una maqueta: en un estudio real se calibran los cortes con escalas (SNAP-IV/Conners) y/o evaluación clínica.
      </p>
      <div class="hr"></div>

      <div class="grid2">
        <div class="card" style="margin:0">
          <p class="big"><b>Por qué salió este resultado</b></p>
          <div class="muted" style="line-height:1.55">
            ${narrative.bullets.join('<br>')}
          </div>
          <div class="hr"></div>
          <div class="muted">
            Resumen rápido del paso 1:
            omisiones ${gng.goTrials? pct(gng.omissions/(gng.goTrials||1)) : '—'} •
            respuestas en ▲ ${gng.noGoTrials? pct(gng.commissions/(gng.noGoTrials||1)) : '—'} •
            rapidez promedio ${gng.rtMeanMs ? Math.round(gng.rtMeanMs)+' ms' : '—'}
          </div>
        </div>

        <div class="card" style="margin:0">
          <p class="big"><b>Qué podría influir hoy</b></p>
          <div class="muted" style="line-height:1.55">
            ${narrative.influence.join('<br>')}
          </div>
          <div class="hr"></div>
          <p class="big"><b>${narrative.recTitle}</b></p>
          <div class="muted" style="line-height:1.55">
            ${narrative.rec.join('<br>')}
          </div>
        </div>
      </div>

      <div class="hr"></div>
      <p class="muted">${narrative.note}</p>


      <div class="hr"></div>

      <div class="grid2">
        <div class="card" style="margin:0">
          <p class="big"><b>Paso 1</b> (Reacción y freno)</p>
          <table>
            <tr><th>Métrica</th><th>Valor</th></tr>
            <tr><td>Ensayos</td><td>${gng.trials}</td></tr>
            <tr><td>Omisiones (GO sin respuesta)</td><td>${gng.omissions} (${pct(gng.omissions/(gng.goTrials||1))})</td></tr>
            <tr><td>Comisiones (respuesta en NO-GO)</td><td>${gng.commissions} (${pct(gng.commissions/(gng.noGoTrials||1))})</td></tr>
            <tr><td>Rapidez promedio (ms)</td><td>${gng.rtMeanMs ? gng.rtMeanMs.toFixed(0) : '—'}</td></tr>
            <tr><td>Qué tanto cambia tu rapidez (ms)</td><td>${gng.rtSdMs ? gng.rtSdMs.toFixed(0) : '—'}</td></tr>
            <tr><td>Variación relativa</td><td>${gng.rtCv ? gng.rtCv.toFixed(2) : '—'}</td></tr>
            <tr><td>“Pausas” muy lentas (>${gng.lapseThresholdMs.toFixed(0)} ms)</td><td>${gng.lapses}</td></tr>
          </table>
        </div>

        <div class="card" style="margin:0">
          <p class="big"><b>Paso 2</b> (Tiempo)</p>
          <table>
            <tr><th>Métrica</th><th>Valor</th></tr>
            <tr><td>Intentos</td><td>${tmet.trials}</td></tr>
            <tr><td>Error medio (ms)</td><td>${tmet.errorMeanMs !== null ? tmet.errorMeanMs.toFixed(0) : '—'}</td></tr>
            <tr><td>Error absoluto medio (ms)</td><td>${tmet.errorAbsMeanMs !== null ? tmet.errorAbsMeanMs.toFixed(0) : '—'}</td></tr>
            <tr><td>SD del error (ms)</td><td>${tmet.errorSdMs !== null ? tmet.errorSdMs.toFixed(0) : '—'}</td></tr>
          </table>

          <div class="hr"></div>
          <p class="big"><b>Movimiento</b> (sensores)</p>
          <table>
            <tr><th>Métrica</th><th>Valor</th></tr>
            <tr><td>Sensores</td><td>${mm.motionEnabled ? 'Sí' : 'No'}</td></tr>
            <tr><td>Muestras</td><td>${mm.sampleCount}</td></tr>
            <tr><td>Hz aprox</td><td>${mm.hzApprox ? mm.hzApprox.toFixed(1) : '—'}</td></tr>
            <tr><td>RMS magnitud</td><td>${mm.rms ? mm.rms.toFixed(2) : '—'}</td></tr>
            <tr><td>Picos/min</td><td>${mm.peakRatePerMin ? mm.peakRatePerMin.toFixed(1) : '—'}</td></tr>
          </table>
        </div>
      </div>

      <div class="hr"></div>

      <div class="row">
        <div class="col"><button class="btn-primary" id="exportBtn">Exportar JSON</button></div>
        <div class="col"><button class="btn-ghost" id="restartBtn">Reiniciar</button></div>
      </div>

      <div class="hr"></div>
      <details>
        <summary class="muted">Ver fórmula del puntaje (prototipo)</summary>
        <p class="muted">
          Puntaje = promedio ponderado de z-scores heurísticos (no calibrados). Componentes usados:
          ${state.metrics.components.map(c=>`<code>${c.name}</code>`).join(', ')}.
        </p>
        <pre class="muted" style="white-space:pre-wrap">${escapeHtml(JSON.stringify(state.metrics, null, 2))}</pre>
      </details>
    </section>
  `);

  $('#exportBtn').addEventListener('click', ()=>{
    const fname = `triada7min_${new Date().toISOString().slice(0,19).replaceAll(':','-')}.json`;
    downloadJSON(state, fname);
  });
  $('#restartBtn').addEventListener('click', ()=>{
    // soft reset (keep version/device)
    const keep = { version: state.version, device: state.device };
    for(const k of Object.keys(state)) delete state[k];
    Object.assign(state, keep, {
      startedAtISO: null,
      participant: { consent:false, age:null, sleepHours:null, caffeine:'no', stress:3 },
      motion: { enabled:false, permission:'unknown', samples:[], sampleHzApprox:null },
      gng: { config: { durationMs: 60_000, isiMs: 650, goProb: 0.78, stimGo:'●', stimNoGo:'▲' }, trials: [] },
      timeTask: { targetsMs: [10_000, 12_000, 15_000, 20_000], trials: [] },
      metrics: null
    });
    renderWelcome();
  });
}

function escapeHtml(s){
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// Boot
renderWelcome();
