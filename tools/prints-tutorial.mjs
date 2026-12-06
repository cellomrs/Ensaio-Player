// Gera os prints do tutorial (img/tutorial/*.webp) no app de verdade, em tela de celular 390×844 @2x.
//   node tools/prints-tutorial.mjs           refaz todos os prints
//   node tools/prints-tutorial.mjs --ver     com o Chrome visível
// As músicas e letras dos prints são exemplos inventados (e a Ave Maria em latim, de domínio público).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, startServer, launchChrome, closeChrome, Page, sleep } from '../tests/lib/harness.mjs';

const OUT = path.join(ROOT, 'img', 'tutorial');
const headed = process.argv.includes('--ver');

const SONGS = [
  ['Estrada_de_Terra', 214], ['Luz_da_Manhã', 187], ['Canção_do_Ensaio', 241], ['Valsa_da_Praça', 176],
  ['Maré_Cheia', 203], ['Sereno', 158], ['Vento_Norte', 229], ['Último_Bonde', 195],
  ['Casa_Amarela', 172], ['Ciranda_do_Cais', 248], ['Fim_de_Tarde', 181], ['Rio_Manso', 207]
];
const ESTRADA = [
  'Na estrada de terra eu vim devagar', 'Trazendo a viola e um verso pra dar', 'O sol na janela, a poeira no chão', 'E o tempo cabendo na palma da mão', '',
  'Ê, estrada, me leva', 'Ê, estrada, me traz', 'Que a saudade que fica', 'Não pesa demais', '',
  'Passei pela ponte, cruzei o capim', 'Cantando baixinho pra lembrar de mim', 'Se a noite chegar antes de eu voltar', 'Acende a candeia e me deixa cantar', '',
  'Ê, estrada, me leva', 'Ê, estrada, me traz', 'Que a saudade que fica', 'Não pesa demais'
];
const LUZ = ['Acordei com a luz da manhã', 'Batendo devagar no portão', 'Tinha café, tinha hortelã', 'E um samba esperando no chão', '',
  'Abre a janela, deixa entrar', 'O dia inteiro pra gente cantar'];
const ESTRADA_CP = [
  '[D]Na estrada de [G]terra eu vim de[A]vagar', '[D]Trazendo a [Bm]viola e um [G]verso pra [A]dar', '[D]O sol na ja[F#m]nela, a [G]poeira no chão', 'E o [Em]tempo ca[A]bendo na palma da [D]mão', '',
  '[G]Ê, estrada, me [D]leva', '[A]Ê, estrada, me [D]traz', 'Que a [G]saudade que [D]fica', '[A]Não pesa de[D]mais', '',
  '[D]Passei pela [G]ponte, cru[A]zei o capim', '[D]Cantando bai[Bm]xinho pra [G]lembrar de [A]mim', '[D]Se a noite che[F#m]gar antes [G]de eu voltar', 'A[Em]cende a can[A]deia e me deixa can[D]tar', '',
  '[G]Ê, estrada, me [D]leva', '[A]Ê, estrada, me [D]traz', 'Que a [G]saudade que [D]fica', '[A]Não pesa de[D]mais'
];
function splitCP(raw){ let text = '', chords = [], last = 0, m; const re = /\[([^\]\s]{1,12})\]/g;
  while ((m = re.exec(raw))) { text += raw.slice(last, m.index); chords.push({ i:text.length, c:m[1] }); last = m.index + m[0].length; }
  text += raw.slice(last); return { text, chords }; }
const ESTRADA_CH = ESTRADA_CP.map(x => x ? splitCP(x).chords : null);
const ENSAIO = ['Mais uma vez do começo', 'Que agora vai dar certo', 'O baixo segura o compasso', 'E a voz chega mais perto', '',
  'Respira no fim da frase', 'Olha pro violão', 'Quem erra no ensaio', 'Acerta na canção'];

const H = `
window.T = {
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  $: s => document.querySelector(s),
  click(s){ (typeof s === 'string' ? document.querySelector(s) : s).click(); },
  act(label){ const b = [...document.querySelectorAll('#sheet .act')].find(x => x.textContent.trim().startsWith(label)); if (!b) throw new Error('sem item ' + label); b.click(); },
  wav(name, secs){
    const rate = 8000, n = rate*secs, b = new ArrayBuffer(44+n), v = new DataView(b);
    const w = (o,s) => { for (let i=0;i<s.length;i++) v.setUint8(o+i, s.charCodeAt(i)); };
    w(0,'RIFF'); v.setUint32(4,36+n,true); w(8,'WAVE'); w(12,'fmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
    v.setUint32(24,rate,true); v.setUint32(28,rate,true); v.setUint16(32,1,true); v.setUint16(34,8,true); w(36,'data'); v.setUint32(40,n,true);
    new Uint8Array(b,44).fill(128);
    return new File([b], name, { type:'audio/wav' });
  },
  ring(sel, on){ document.querySelectorAll('.tut-ring').forEach(x => x.classList.remove('tut-ring')); if (on !== false && sel) (typeof sel === 'string' ? document.querySelectorAll(sel) : [sel]).forEach(x => x.classList.add('tut-ring')); },
  toasts(on){ document.documentElement.classList.toggle('tut-notoast', !on); },
  async holdEl(el){ const r = el.getBoundingClientRect(); const o = { bubbles:true, clientX:r.x+12, clientY:r.y+8, pointerId:1 };
    el.dispatchEvent(new PointerEvent('pointerdown', o)); await T.sleep(700); el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); await T.sleep(600); },
  async hold(i){ const el = document.querySelector('#lyrics .line[data-i="' + i + '"]'); const r = el.getBoundingClientRect(); const o = { bubbles:true, clientX:r.x+20, clientY:r.y+8, pointerId:1 };
    el.dispatchEvent(new PointerEvent('pointerdown', o)); await T.sleep(700); el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); await T.sleep(500); },
  idb(fn){ return new Promise((res, rej) => { const r = indexedDB.open('ensaio'); r.onsuccess = () => { const d = r.result; Promise.resolve(fn(d)).then(v => { d.close(); res(v); }, rej); }; }); },
  getAll(d, store){ return new Promise(res => { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result); }); },
  putAll(d, store, items){ return new Promise(res => { const t = d.transaction(store, 'readwrite'); items.forEach(x => t.objectStore(store).put(x)); t.oncomplete = res; }); }
};
(function(){ const st = document.createElement('style'); st.textContent =
  '.tut-ring{box-shadow:0 0 0 3px #FE7354,0 0 0 8px rgba(254,115,84,.28)!important;border-radius:12px;position:relative;z-index:5}' +
  'html.tut-notoast #toast{visibility:hidden!important}'; document.head.appendChild(st); T.toasts(false); })();
`;


const server = await startServer(), O = server.origin;
const chrome = await launchChrome({ headed });
const page = new Page(chrome.wsUrl); await page.open();
const cdp = (m, p) => page.cdp(m, p), ev = e => page.ev(e);
const pageErrors = page.errors, shots = [];
async function shot(name){ await sleep(250); await page.shot(path.join(OUT, name + '.webp'), 'webp', 80); shots.push(name); console.log('print:', name); }
async function go(url){ await page.go(url, 1500); await ev(H); }
let ok = true;
try {
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.webp')) fs.rmSync(path.join(OUT, f));
  /* sem animações: a letra rola na hora, e os prints saem sempre iguais */
  await cdp('Emulation.setEmulatedMedia', { features:[{ name:'prefers-color-scheme', value:'light' }, { name:'prefers-reduced-motion', value:'reduce' }] });
  await go(O + '/'); await sleep(1500);

  /* ---------- 1. Começo ---------- */
  await ev(`T.ring('#main .empty .btn')`);
  await shot('01-inicio');
  await ev(`T.ring(null)`);

  // Adiciona as músicas de exemplo
  await ev(`(async()=>{ const dt = new DataTransfer(); ${JSON.stringify(SONGS)}.forEach(([n, s]) => dt.items.add(T.wav(n + '.wav', s))); const i = T.$('#file'); i.files = dt.files; i.dispatchEvent(new Event('change')); await T.sleep(5000); })()`);
  // Letras, observações, durações e playlist direto no banco
  await ev(`T.idb(async d => {
    const songs = await T.getAll(d, 'songs'), by = {}; songs.forEach(s => by[s.title] = s);
    const durs = ${JSON.stringify(Object.fromEntries(SONGS.map(([n, s]) => [n.replace(/_/g, ' '), s])))};
    songs.forEach(s => s.duration = durs[s.title] || s.duration);
    const timed = (lines, start, step) => { let t = start; return lines.map(x => { if (!x) { t += step * 0.6; return { t:null, text:'' }; } const l = { t:+t.toFixed(2), text:x }; t += step; return l; }); };
    by['Estrada de Terra'].lyrics = timed(${JSON.stringify(ESTRADA)}, 12, 4.6);
    ${JSON.stringify(ESTRADA_CH)}.forEach((c, i) => { if (c) by['Estrada de Terra'].lyrics[i].chords = c; });
    const L = by['Estrada de Terra'].lyrics, whole = (i, k) => { L[i].marks = [{ a:0, b:L[i].text.length, k }]; };
    [0, 1, 10, 11].forEach(i => whole(i, 'y')); [2, 3, 12, 13].forEach(i => whole(i, 'g')); [5, 6, 8, 15, 16, 17, 18].forEach(i => whole(i, 'b'));
    L[7].marks = [{ a:0, b:6, k:'b' }, { a:6, b:13, k:'p' }, { a:13, b:L[7].text.length, k:'b' }];
    by['Estrada de Terra'].parts = [{ t:0, name:'Intro' }, { t:12, name:'Verso' }, { t:33.16, name:'Refrão' }, { t:54.32, name:'Verso 2' }, { t:75.48, name:'Refrão 2' }, { t:95, name:'Final' }];
    by['Estrada de Terra'].lyrics[5].note = 'entra a segunda voz';
    by['Estrada de Terra'].lyrics[12].note = 'só violão, baixinho';
    by['Estrada de Terra'].notes = 'Tom: Ré maior · capotraste na 2ª casa. Refrão duas vezes no final.';
    by['Luz da Manhã'].lyrics = timed(${JSON.stringify(LUZ)}, 9, 5);
    by['Canção do Ensaio'].lyrics = ${JSON.stringify(ENSAIO)}.map(x => ({ t:null, text:x }));
    await T.putAll(d, 'songs', songs);
    const ids = ['Estrada de Terra', 'Luz da Manhã', 'Canção do Ensaio', 'Maré Cheia', 'Vento Norte'].map(t => by[t].id);
    await T.putAll(d, 'playlists', [{ id:'plsab', name:'Ensaio de sábado', songIds:ids }, { id:'plfesta', name:'Festa junina', songIds:[by['Ciranda do Cais'].id, by['Casa Amarela'].id, by['Sereno'].id] }]);
  })`);
  await ev(`localStorage.setItem('ensaio-per', '10'); localStorage.setItem('ensaio-marks', JSON.stringify({ y:'Minha voz', g:'2ª voz', b:'Todos', p:'Caprichar' }))`);
  await go(O + '/'); await sleep(800);

  /* ---------- 2. Lista ---------- */
  await shot('02-lista');
  await ev(`(async()=>{ const i = T.$('#libSearch'); i.value = 'poeira'; i.dispatchEvent(new Event('input')); await T.sleep(500); T.ring('#libList .row'); })()`);
  await shot('03-busca');
  await ev(`(async()=>{ T.ring(null); T.click('[data-act=clearsearch]'); await T.sleep(300); T.$('#main').scrollTop = 99999; await T.sleep(300); T.ring('.pager'); })()`);
  await shot('04-paginas-espaco');
  await ev(`(async()=>{ T.ring(null); T.$('#main').scrollTop = 0; await T.sleep(200); T.click('#libList [data-act=more]'); await T.sleep(600); })()`);
  await shot('05-menu-musica');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 3. Playlists ---------- */
  await ev(`(async()=>{ T.click('[data-v=playlists]'); await T.sleep(400); })()`);
  await shot('06-playlists');
  await ev(`(async()=>{ T.click('[data-act=openpl][data-id=plsab]'); await T.sleep(400); })()`);
  await shot('07-playlist-aberta');
  await ev(`(async()=>{ T.click('[data-act=pladd]'); await T.sleep(700); })()`);
  await shot('08-escolher-musicas');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 4. Player ---------- */
  await ev(`(async()=>{ T.click('[data-act=plplay]'); await T.sleep(1500); if (!document.querySelector('#player.open')) { T.click('.mini-open'); await T.sleep(900); } __a.pause(); __a.currentTime = 40.5; await T.sleep(800); })()`);
  await shot('10-player');

  /* ---------- Partes e cifras ---------- */
  await ev(`T.ring('#parts')`);
  await shot('31-partes');
  await ev(`(async()=>{ T.ring(null); await T.holdEl(document.querySelectorAll('#parts .part-chip[data-k]')[2]); })()`);
  await shot('32-menu-parte');
  await ev(`(async()=>{ T.act('Repetir esta parte'); await T.sleep(400); __a.pause(); __a.currentTime = 40.5; await T.sleep(500); T.ring('#parts .part-chip.looping'); document.querySelector('#bLoop').classList.add('tut-ring'); })()`);
  await shot('33-repetir-parte');
  await ev(`(async()=>{ T.ring(null); T.click('#bLoop'); await T.sleep(300); __a.pause(); __a.currentTime = 40.5; await T.sleep(500); T.ring('#lyrics .line.on'); })()`);
  await shot('34-cifras');
  await ev(`(async()=>{ T.ring(null); T.click('#pEdit'); await T.sleep(600); T.act('Tom: transpor'); await T.sleep(600); T.click('#sheet [data-m="1"]'); await T.sleep(200); T.click('#sheet [data-m="1"]'); await T.sleep(400); })()`);
  await shot('35-transpor');
  await ev(`(async()=>{ T.click('#sheet [data-m="0"]'); await T.sleep(200); T.click('#sheet [data-m=x]'); await T.sleep(300); T.ring('#mkLegend'); })()`);
  await shot('37-legenda');
  await ev(`(async()=>{ T.ring(null); await T.hold(7); const inp = document.querySelector('#lvTxt'); const at = inp.value.indexOf('saudade'); inp.focus(); inp.setSelectionRange(at, at + 7); await T.sleep(200); T.ring('#sheet .mk-row'); })()`);
  await shot('36-marca-texto');
  await ev(`(async()=>{ T.ring(null); T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#pEdit'); await T.sleep(600); T.act('Tom: transpor'); await T.sleep(600); })()`);
  await ev(`(async()=>{ T.click('#sheet [data-m="0"]'); await T.sleep(200); T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
  await ev(`(async()=>{ T.ring('#pNotes'); })()`);
  await shot('11-observacoes-faixa');
  await ev(`(async()=>{ T.ring(null); T.click('#pNotes'); await T.sleep(600); })()`);
  await shot('12-observacoes');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- Modo palco e pedal ---------- */
  await ev(`(async()=>{ T.click('#pStage'); await T.sleep(900); document.querySelector('#player').classList.remove('show-ctl'); __a.pause(); __a.currentTime = 40.5; await T.sleep(700); })()`);
  await shot('38-palco');
  await ev(`(async()=>{ document.querySelector('#lyrics .line.on').click(); await T.sleep(500); })()`);
  await shot('39-palco-controles');
  await ev(`(async()=>{ T.ring(null); T.click('#stExit'); await T.sleep(700); __a.pause(); __a.currentTime = 40.5; document.dispatchEvent(new KeyboardEvent('keydown', { key:'?', bubbles:true, cancelable:true })); await T.sleep(600); })()`);
  await shot('40-pedal');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 5. Letra ---------- */
  await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(600); })()`);
  await shot('13-menu-letra');
  await ev(`(async()=>{ T.act('Editar letra'); await T.sleep(600); })()`);
  await shot('14-editor-letra');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 6. Sincronizar ---------- */
  await ev(`(async()=>{ T.click('#bSync'); await T.sleep(600); })()`);
  await shot('15-menu-tempos');
  await ev(`(async()=>{ T.act('Sincronizar de novo'); await T.sleep(700); __a.pause(); T.ring('#sMark'); })()`);
  await shot('16-sincronizar');
  await ev(`(async()=>{ T.ring(null); T.click('#sCancel'); await T.sleep(500); __a.pause(); })()`);
  await ev(`(async()=>{ T.click('#bSync'); await T.sleep(600); T.act('Sincronizar acordes'); await T.sleep(700); __a.pause();
    document.querySelector('#lyrics .line[data-i="1"]').click(); await T.sleep(500); T.ring('#sMark'); })()`);
  await shot('47-sincronizar-acordes');
  await ev(`(async()=>{ T.ring(null); T.click('#sCancel'); await T.sleep(500); __a.pause(); })()`);

  /* ---------- 7. Ajustar ---------- */
  await ev(`(async()=>{ T.click('#bSync'); await T.sleep(600); T.act('Ajustar tempos'); await T.sleep(700); __a.pause(); T.ring('#adjBar .adj-steps'); })()`);
  await shot('17-ajustar');
  await ev(`(async()=>{ T.ring(null); T.click('#aCancel'); await T.sleep(500); __a.pause(); __a.currentTime = 40.5; await T.sleep(500); })()`);

  /* ---------- 8. Editar verso ---------- */
  await ev(`(async()=>{ await T.hold(5); })()`);
  await shot('18-editar-verso');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 9. Ferramentas ---------- */
  await ev(`(async()=>{ T.click('#bRate'); await T.sleep(600); })()`);
  await shot('19-velocidade');
  await ev(`(async()=>{ T.act('0,75'); await T.sleep(300); __a.currentTime = 30; await T.sleep(100); T.click('#bLoop'); await T.sleep(100); __a.currentTime = 52; await T.sleep(100); T.click('#bLoop'); await T.sleep(400); __a.pause(); __a.currentTime = 41; await T.sleep(500); T.ring('#bLoop'); T.ring('.seek-wrap', true); document.querySelector('#bLoop').classList.add('tut-ring'); })()`);
  await shot('20-trecho-ab');
  await ev(`(async()=>{ T.ring(null); T.click('#bRepeat'); await T.sleep(600); })()`);
  await shot('21-ao-terminar');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#bSize'); await T.sleep(400); T.ring('#bSize'); })()`);
  await shot('22-letra-grande');
  await ev(`(async()=>{ T.ring(null); T.click('#bSize'); await T.sleep(200); T.click('#bSize'); await T.sleep(300); T.click('#bLoop'); T.click('#bRate'); await T.sleep(600); T.act('1×'); await T.sleep(300); })()`);

  /* ---------- 10. Exportar .lrc ---------- */
  await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(600); T.act('Exportar letra'); await T.sleep(600); })()`);
  await shot('23-exportar-lrc');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 11. Tema escuro ---------- */
  await ev(`(async()=>{ document.documentElement.setAttribute('data-theme', 'dark'); await T.sleep(400); })()`);
  await shot('24-player-escuro');
  await ev(`(async()=>{ document.documentElement.removeAttribute('data-theme'); T.click('#pClose'); await T.sleep(500); T.click('[data-v=library]'); await T.sleep(400); T.$('#main').scrollTop = 0; T.ring('#mini'); })()`);
  await shot('09-mini-player');
  await ev(`(async()=>{ T.ring(null); T.click('[data-act=theme]'); await T.sleep(600); })()`);
  await shot('25-tema');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

  /* ---------- 12. Backup ---------- */
  await ev(`(async()=>{ T.$('#main').scrollTop = 99999; await T.sleep(200); T.click('[data-act=export]'); await T.sleep(600); })()`);
  await shot('26-exportar-dados');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
  const imp = { app:'ensaio', kind:'dados', version:1, exportedAt:new Date().toISOString(),
    songs:[ { title:'Luz da Manhã', notes:'Tom: Sol', duration:187, lyrics:LUZ.map((x, i) => x ? { text:x, t:9 + i*5 } : { text:'' }) },
            { title:'Noite de São João', notes:'', duration:200, lyrics:[{ text:'Acende a fogueira', t:10 }, { text:'Que a noite é de festa', t:14 }] } ],
    playlists:[ { name:'Festa junina', songs:['Ciranda do Cais', 'Noite de São João', 'Casa Amarela', 'Sereno'] } ] };
  await ev(`(async()=>{ const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(JSON.stringify(imp))}], 'ensaio-dados.json', {type:'application/json'})); const i = T.$('#dataFile'); i.files = dt.files; i.dispatchEvent(new Event('change')); await T.sleep(1000); })()`);
  await shot('27-importar-resumo');
  await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(900); T.$('#main').scrollTop = 99999; await T.sleep(300); T.ring('.pending'); })()`);
  await shot('28-esperando-audio');
  await ev(`T.ring(null)`);

  /* ---------- 13. Ajuda, instalar e atualização ---------- */
  await ev(`(async()=>{ T.click('[data-v=help]'); await T.sleep(400); document.querySelector('#installHelp').open = true; await T.sleep(300); })()`);
  await shot('29-instalar');
  await ev(`(async()=>{ T.click('[data-v=library]'); await T.sleep(300); T.$('#main').scrollTop = 0; document.querySelector('#updateBar').hidden = false; T.ring('#updateBtn'); })()`);
  await shot('30-atualizacao');

  /* ---------- Versões por naipe ---------- */
  await ev(`(async()=>{ T.ring(null); document.querySelector('#updateBar').hidden = true; localStorage.setItem('ensaio-naipe', 'Contralto');
    const dt = new DataTransfer(); [['Ave Maria - Soprano.wav', 150], ['Ave Maria (Contralto).wav', 151], ['Ave_Maria_Tenor.wav', 150], ['Ave Maria - Baixo.wav', 152]].forEach(([n, s]) => dt.items.add(T.wav(n, s)));
    const i = T.$('#file'); i.files = dt.files; i.dispatchEvent(new Event('change')); await T.sleep(1500); })()`);
  await shot('41-kit');
  await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(5000); })()`);
  await ev(`T.idb(async d => { const s = (await T.getAll(d, 'songs')).find(x => x.title === 'Ave Maria');
    const L = ['Ave Maria, gratia plena', 'Dominus tecum', 'benedicta tu in mulieribus', 'et benedictus fructus ventris tui, Iesus', '', 'Sancta Maria, Mater Dei', 'ora pro nobis peccatoribus', 'nunc et in hora mortis nostrae', 'Amen'];
    let t = 8; s.lyrics = L.map(x => { if (!x) { t += 3; return { t:null, text:'' }; } const l = { t:+t.toFixed(2), text:x }; t += 7; return l; });
    s.lyrics[1].marks = [{ a:0, b:s.lyrics[1].text.length, k:'y' }];
    s.parts = [{ t:0, name:'Intro' }, { t:8, name:'Ave' }, { t:39, name:'Sancta Maria' }, { t:67, name:'Amen' }];
    s.notes = 'Contraltos entram no compasso 5. Respirar depois de “plena”.';
    await T.putAll(d, 'songs', [s]); })`);
  await go(O + '/'); await sleep(900);
  await ev(`(async()=>{ [...document.querySelectorAll('#libList .row-main')].find(b => b.querySelector('.t').textContent === 'Ave Maria').click(); await T.sleep(1500); T.click('.mini-open'); await T.sleep(900); __a.pause(); __a.currentTime = 16.5; await T.sleep(700); T.ring('#versions'); })()`);
  await shot('42-versoes');
  await ev(`(async()=>{ T.ring(null); document.querySelector('#versions [data-vedit]').click(); await T.sleep(700); })()`);
  await shot('43-meu-naipe');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
  /* Mixer e gravar voz */
  await ev(`(async()=>{ T.click('#versions [data-mixer]'); await T.sleep(700); T.click('#sheet [data-m=mine]'); await T.sleep(1500); __a.pause(); })()`);
  await shot('48-mixer');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); __a.currentTime = 16.5; await T.sleep(300); T.click('#pEdit'); await T.sleep(600); T.act('Gravar voz'); await T.sleep(700); })()`);
  await shot('49-gravar');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#versions [data-mixer]'); await T.sleep(700); T.click('#sheet [data-m=reset]'); await T.sleep(300); T.click('#sheet [data-m=on]'); await T.sleep(800); T.click('#sheet [data-m=x]'); await T.sleep(300); __a.pause(); })()`);
  await ev(`(async()=>{ document.querySelector('#versions [data-vedit]').click(); await T.sleep(700); document.querySelectorAll('#sheet [data-vmenu]')[2].click(); await T.sleep(700); T.act('Alinhar com a base'); await T.sleep(900);
    T.click('#sheet [data-nudge="-1"]'); for (let i = 0; i < 4; i++) T.click('#sheet [data-nudge="-0.1"]'); T.click('#sheet [data-nudge="-0.01"]'); T.click('#sheet [data-nudge="-0.01"]'); await T.sleep(300); })()`);
  await shot('50-alinhar');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(800); __a.pause(); })()`);

  /* ---------- Para o regente ---------- */
  await ev(`T.idb(async d => { const s = (await T.getAll(d, 'songs')).find(x => x.title === 'Ave Maria');
    s.lyrics[1].vnotes = [{ k:'Contralto', text:'entrar piano, sem respirar antes' }, { k:'Tenor', text:'respirar aqui' }];
    s.pitches = [{ k:'Soprano', n:'D4' }, { k:'Contralto', n:'A3' }, { k:'Tenor', n:'F#3' }, { k:'Baixo', n:'D3' }];
    await T.putAll(d, 'songs', [s]); })`);
  await go(O + '/'); await sleep(900);
  await ev(`(async()=>{ [...document.querySelectorAll('#libList .row-main')].find(b => b.querySelector('.t').textContent === 'Ave Maria').click(); await T.sleep(1500); T.click('.mini-open'); await T.sleep(900); __a.pause(); __a.currentTime = 16.5; await T.sleep(700); T.ring('#lyrics .line[data-i="1"]'); })()`);
  await shot('46-anotacao-naipe');
  await ev(`(async()=>{ T.ring(null); T.click('#pPitch'); await T.sleep(700); })()`);
  await shot('45-diapasao');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#pClose'); await T.sleep(400); T.click('[data-v=playlists]'); await T.sleep(300);
    [...document.querySelectorAll('[data-act=openpl]')].find(b => b.textContent.includes('Festa junina')).click(); await T.sleep(400);
    T.click('[data-act=plmore]'); await T.sleep(600); T.act('Enviar pacote'); await T.sleep(9000); })()`);
  await shot('44-pacote');
  await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);


  console.log('\n' + shots.length + ' prints em img/tutorial/' + (pageErrors.length ? '\nErros de JavaScript: ' + JSON.stringify(pageErrors) : ''));
  if (pageErrors.length) ok = false;
} catch (e) { ok = false; console.error('Parou:', e.message || e); }
finally { page.close(); await closeChrome(chrome); await server.close(); }
process.exit(ok ? 0 : 1);
