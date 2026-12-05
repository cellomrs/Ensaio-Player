// Pedal de virar página e teclado (3 modos), modo palco e duração do repertório
export default {
  name: 'Modo palco e pedal',
  async run(t, page){
    const ev = e => page.ev(e);
    await ev(`T.addFiles(['A_Estrada.wav', 'B_Luz.wav', 'C_Mare.wav'], 3000)`);
    await ev(`T.idb(async d => {
      const ss = await T.getAll(d, 'songs'), by = {}; ss.forEach(s => by[s.title] = s);
      const e = by['A Estrada'];
      e.lyrics = [{ t:1, text:'Na estrada de terra', chords:[{ i:0, c:'D' }] }, { t:3, text:'eu vim devagar' }, { t:6, text:'Ê, estrada, me leva' }, { t:8, text:'Ê, estrada, me traz' }, { t:10, text:'Que a saudade que fica' }, { t:13, text:'Não pesa demais' }];
      e.parts = [{ t:0, name:'Intro' }, { t:2, name:'Verso' }, { t:6, name:'Refrão' }, { t:12, name:'Final' }];
      ss.forEach(s => s.duration = 20);
      await T.putAll(d, 'songs', ss);
      await T.putAll(d, 'playlists', [{ id:'pl1', name:'Show de sexta', songIds:[by['A Estrada'].id, by['B Luz'].id, by['C Mare'].id] }]); })`);
    await page.go(t.origin + '/');

    await ev(`(async()=>{ T.click('[data-v=playlists]'); await T.sleep(400); })()`);
    await t.check('playlists mostram a duração total', await ev(`[...document.querySelectorAll('#main .row .s')].map(x => x.textContent)`), ['3 músicas, 1 min']);
    await ev(`(async()=>{ T.click('[data-act=openpl]'); await T.sleep(400); })()`);
    await t.check('playlist aberta mostra a duração do repertório', await ev(`T.$('.pl-dur').textContent`), '3 músicas · 1 min de repertório');

    await ev(`(async()=>{ T.click('[data-act=plplay]'); await T.sleep(1200); if (!T.$('#player.open')) { T.click('.mini-open'); await T.sleep(700); } __a.currentTime = 0.3; await T.sleep(300); })()`);
    const seq = [];
    await ev(`T.key('PageDown')`); seq.push(await ev(`T.pos()`));
    await ev(`T.key('PageDown')`); seq.push(await ev(`T.pos()`));
    await ev(`T.key('PageUp')`); seq.push(await ev(`T.pos()`));
    await ev(`(async()=>{ __a.currentTime = 4.5; await T.sleep(200); await T.key('ArrowUp'); })()`); seq.push(await ev(`T.pos()`));
    await t.check('pedal "Partes": próxima, próxima, anterior (no começo), começo da parte', seq.map(Math.floor), [2, 6, 2, 2]);
    await ev(`(async()=>{ __a.currentTime = 12.5; await T.sleep(200); await T.key('ArrowDown'); })()`);
    await t.check('pedal na última parte avisa', await ev(`T.toast()`), 'Esta é a última parte');

    await ev(`(async()=>{ __a.pause(); __a.currentTime = 6.5; await T.sleep(200); })()`);
    await ev(`T.key(' ')`); const p1 = await ev(`T.playing()`);
    await ev(`T.key(' ')`); const p2 = await ev(`T.playing()`);
    await t.check('Espaço toca e pausa', [p1, p2], [true, false]);
    await ev(`(async()=>{ __a.currentTime = 6.5; await T.key('ArrowRight'); })()`);
    await t.check('→ avança 5 s', await ev(`Math.round(__a.currentTime * 10) / 10`), 11.5);
    await ev(`(async()=>{ __a.currentTime = 7; await T.sleep(200); await T.key('l'); })()`);
    await t.check('L repete a parte atual', await ev(`({ aviso: T.toast(), ab: T.$('#bLoop').textContent })`), { aviso:'Repetindo Refrão', ab:'A–B ✓' });
    await ev(`T.key('L')`);
    await t.check('L de novo desliga', await ev(`T.$('#bLoop').textContent`), 'A–B');
    await ev(`T.key('ArrowRight', { shiftKey:true }, 1000)`);
    await t.check('Shift+→ vai para a próxima música', await ev(`T.title()`), 'B Luz');
    await ev(`T.key('p', null, 1000)`);
    await t.check('P volta para a anterior', await ev(`T.title()`), 'A Estrada');

    await ev(`(async()=>{ __a.pause(); T.click('#pEdit'); await T.sleep(550); await T.key(' '); })()`);
    const comJanela = await ev(`T.playing()`);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#pClose'); await T.sleep(400); T.click('[data-v=library]'); await T.sleep(300);
      const i = T.$('#libSearch'); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key:' ', bubbles:true, cancelable:true })); await T.sleep(300); })()`);
    await t.check('Espaço não toca com janela aberta nem digitando na busca', [comJanela, await ev(`T.playing()`)], [false, false]);

    await ev(`(async()=>{ T.$('#libSearch').blur(); await T.key('?'); })()`);
    await t.check('? abre "Pedal e teclado"', await ev(`[...document.querySelectorAll('#sheet .pedal-opt b')].map(x => x.textContent)`), ['Partes  ✓', 'Tocar', 'Músicas']);
    /* a janela ignora toques nos primeiros 450 ms (contra toque duplo) */
    await ev(`(async()=>{ await T.sleep(500); T.$('#sheet [data-pm=play]').click(); await T.sleep(300); T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('.mini-open'); await T.sleep(700); __a.pause(); __a.currentTime = 8; await T.sleep(200); })()`);
    await ev(`T.key('PageDown')`); const q1 = await ev(`T.playing()`);
    await ev(`T.key('PageDown')`); const q2 = await ev(`T.playing()`);
    await ev(`(async()=>{ __a.currentTime = 9; await T.key('PageUp'); })()`);
    await t.check('pedal "Tocar": tocar/pausar e começo da parte', [q1, q2, Math.floor(await ev(`__a.currentTime`))], [true, false, 6]);
    await ev(`(async()=>{ __a.pause(); localStorage.setItem('ensaio-pedal', 'songs'); await T.key('PageDown', null, 1000); })()`);
    await t.check('pedal "Músicas": próxima música', await ev(`T.title()`), 'B Luz');
    await ev(`(async()=>{ await T.key('PageUp', null, 1000); localStorage.setItem('ensaio-pedal', 'parts'); __a.pause(); __a.currentTime = 6.5; await T.sleep(400); })()`);

    await ev(`(async()=>{ T.click('#pStage'); await T.sleep(900); })()`);
    await t.check('entra no palco: título, próxima, controles escondidos, letra grande', await ev(`({ palco: T.$('#player').classList.contains('stage'), titulo: T.$('#stTitle').textContent, seguir: T.$('#stNext').textContent, controles: T.$('#player').classList.contains('show-ctl'), grande: parseFloat(getComputedStyle(T.$('#lyrics .line')).fontSize) > 30 })`),
      { palco:true, titulo:'A Estrada', seguir:'1 de 3 · A seguir: B Luz', controles:false, grande:true });
    const antes = await ev(`T.pos()`);
    await ev(`(async()=>{ T.line(4).click(); await T.sleep(500); })()`);
    await t.check('no palco, tocar num verso mostra os controles e não pula', await ev(`({ controles: T.$('#player').classList.contains('show-ctl'), pos: T.pos() })`), { controles:true, pos:antes });
    await ev(`T.hold(T.line(2), 400)`);
    await t.check('no palco, segurar um verso não abre a edição', await ev(`T.$('#modal').hidden`), true);
    await ev(`(async()=>{ T.$('.st-edge.next').click(); await T.sleep(1200); })()`);
    await t.check('borda direita: próxima música pronta, parada', await ev(`({ musica: T.title(), tocando: T.playing(), pos: T.pos(), titulo: T.$('#stTitle').textContent })`), { musica:'B Luz', tocando:false, pos:0, titulo:'B Luz' });
    await ev(`(async()=>{ T.$('.st-edge.prev').click(); await T.sleep(1200); T.$('.st-edge.prev').click(); await T.sleep(600); })()`);
    await t.check('borda esquerda na primeira avisa', await ev(`({ titulo: T.$('#stTitle').textContent, aviso: T.toast() })`), { titulo:'A Estrada', aviso:'Esta é a primeira música da fila' });
    await ev(`T.key('Escape', null, 500)`);
    await t.check('Esc sai do palco e o player continua aberto', await ev(`({ palco: T.$('#player').classList.contains('stage'), aberto: T.$('#player').classList.contains('open') })`), { palco:false, aberto:true });
    await ev(`(async()=>{ await T.key('f', null, 500); history.back(); await T.sleep(600); })()`);
    await t.check('F entra; o botão voltar do celular sai', await ev(`({ palco: T.$('#player').classList.contains('stage'), aberto: T.$('#player').classList.contains('open') })`), { palco:false, aberto:true });
  }
};
