// Alinhar uma versão com a base: dois áudios da mesma música que começam em pontos diferentes
export default {
  name: 'Alinhar versões',
  async run(t, page){
    const ev = e => page.ev(e);
    /* A base tem bipes em tempos irregulares; o Soprano (outro "instrumento", 660 Hz) tem os mesmos bipes 3,2 s depois */
    const BIPES = [1.0, 2.3, 3.1, 4.9, 5.4, 7.2, 8.8, 9.3, 11.6, 12.1, 13.9, 15.5, 16.2, 18.0, 19.7, 21.1, 22.4, 24.8, 25.3, 27.0];
    await ev(`(async()=>{
      const b = ${JSON.stringify(BIPES)};
      const fs = [await T.beeps('Hino - Tutti.wav', 30, b), await T.beeps('Hino - Soprano.wav', 33.2, b.map(x => x + 3.2), 660), T.wav('Coro - Tutti.wav', 20), T.wav('Coro - Baixo.wav', 22)];
      await T.give('#file', fs, 900); T.click('#sheet [data-m=ok]'); await T.sleep(3500);
    })()`);
    const ids = await ev(`(async()=>{ const s = await T.song('Hino'); return Object.fromEntries(s.versions.map(v => [v.name, v.id])); })()`);
    const sop = async () => (await ev(`T.song('Hino')`)).versions.find(v => v.name === 'Soprano');
    const estado = () => ev(`T.$('#alState') && T.$('#alState').textContent`);
    const valor = async () => { const m = /(\d+,\d+) s/.exec(await estado() || ''); const x = m ? +m[1].replace(',', '.') : 0; return /versão tem/.test(await estado()) ? -x : x; };
    const abrir = (titulo, vid) => ev(`(async()=>{
      T.click('#versions [data-vedit]'); await T.sleep(550);
      T.click('#sheet [data-vmenu="' + ${JSON.stringify(vid)} + '"]'); await T.sleep(550);
      T.act('Alinhar com a base'); await T.sleep(700);
    })()`);
    const auto = () => ev(`(async()=>{ T.click('#sheet [data-m=auto]'); for (let i = 0; i < 60 && /Comparando/.test(T.$('#alMsg').textContent); i++) await T.sleep(100); await T.sleep(100); return T.$('#alMsg').textContent; })()`);

    await ev(`(async()=>{ await T.openSong('Hino'); __a.pause(); })()`);
    await ev(`(async()=>{ T.click('#versions [data-vedit]'); await T.sleep(550); T.click('#sheet [data-vmenu="' + ${JSON.stringify(ids.Tutti)} + '"]'); await T.sleep(550); })()`);
    await t.check('a base não tem "Alinhar com a base" no menu', await ev(`[...document.querySelectorAll('#sheet .act')].some(x => x.textContent.startsWith('Alinhar'))`), false);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

    await abrir('Hino', ids.Soprano);
    await t.check('janela Alinhar: título, estado inicial e a prévia da versão montada', { titulo: await ev(`T.$('#sheet h2').textContent`), estado: await estado(), previa: await ev(`!!__as.find(x => x.dataset && x.dataset.mixv === 'preview' && x.getAttribute('src'))`) },
      { titulo:'Alinhar “Soprano” com a base', estado:'As duas começam juntas', previa:true });
    const msg = await auto();
    const achado = await valor();
    await t.check('Calcular automaticamente: acha a versão com 3,2 s a mais no começo (erro < 0,05 s)', { msg, achado }, x => /^Encontrado/.test(x.msg) && Math.abs(x.achado + 3.2) < 0.05);
    await t.check('… e nada fica guardado antes de Salvar', (await sop()).at, undefined);
    await ev(`(async()=>{ T.click('#sheet [data-nudge="0.1"]'); T.click('#sheet [data-nudge="-0.01"]'); await T.sleep(100); })()`);
    await t.check('ajuste fino: +0,1 s e −10 ms', +(await valor() - achado).toFixed(2), 0.09);
    await ev(`(async()=>{ T.click('#sheet [data-nudge="-0.1"]'); T.click('#sheet [data-nudge="0.01"]'); __a.currentTime = 2; await T.sleep(200); T.click('#sheet [data-m=play]'); await T.sleep(1800); })()`);
    await t.check('Ouvir: a base e a versão tocam juntas, a versão 3,2 s à frente', await ev(`(()=>{ const p = __as.find(x => x.dataset && x.dataset.mixv === 'preview' && x.getAttribute('src')); return { previa: !p.paused, dif: p.currentTime - __a.currentTime, botao: T.$('#sheet [data-m=play]').textContent }; })()`),
      x => x.previa && Math.abs(x.dif - 3.2) < 0.15 && x.botao === '❚❚ Pausar');
    await ev(`(async()=>{ T.click('#sheet [data-m=play]'); await T.sleep(200); })()`);
    await ev(`(async()=>{ T.click('#sheet [data-hear=base]'); await T.sleep(100); })()`);
    await t.check('Só a base: o botão fica marcado', await ev(`[...document.querySelectorAll('#sheet [data-hear]')].map(b => b.getAttribute('aria-pressed'))`), ['false', 'true', 'false']);

    /* marcar o mesmo ponto: base em 0:05, versão em 8,2 s do áudio dela */
    await ev(`(async()=>{ T.click('#sheet [data-m=zero]'); __a.currentTime = 5; await T.sleep(200); T.click('#sheet [data-m=mb]'); await T.sleep(100); })()`);
    await t.check('Marcar na base: guarda o ponto e passa a tocar só a versão', { botao: await ev(`T.$('#sheet [data-m=mb]').textContent`), so: await ev(`T.$('#sheet [data-hear=ver]').getAttribute('aria-pressed')`) }, { botao:'Base: 00:05.00 ✓', so:'true' });
    await ev(`(async()=>{ __a.currentTime = 8.2; await T.sleep(200); T.click('#sheet [data-m=mv]'); await T.sleep(100); })()`);
    await t.check('Marcar na versão: dá 3,20 s a mais na versão', await estado(), 'Esta versão tem 3,20 s a mais no começo');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(1000); })()`);
    let v = await sop();
    await t.check('Salvar: grava o começo (at) e marca como alinhada', { at: v.at, al: v.al, aviso: await ev(`T.toast()`) }, { at:-3.2, al:true, aviso:'Alinhamento salvo. Esta versão tem 3,20 s a mais no começo' });
    await t.check('… e o volume da base volta ao normal, sem prévia', await ev(`!__as.find(x => x.dataset && x.dataset.mixv === 'preview' && x.getAttribute('src'))`), true);

    await ev(`(async()=>{ document.querySelector('#versions .ver-chip[data-vid="${ids.Soprano}"]').click(); await T.sleep(1200); __a.currentTime = 2; await __a.play(); await T.sleep(2000); })()`);
    const s1 = await ev(`T.song('Hino')`);
    await t.check('chip Soprano: a base vira o relógio e o Soprano toca sozinho no mixer, 3,2 s à frente', { mixer: s1.mix.on, solo: s1.mix.t[ids.Soprano], dif: await ev(`(()=>{ const x = __as.find(x => x.dataset && x.dataset.mixv === ${JSON.stringify(ids.Soprano)} && x.getAttribute('src')); return x && !x.paused ? x.currentTime - __a.currentTime : null; })()`) },
      x => x.mixer === true && x.solo.s === true && x.dif != null && Math.abs(x.dif - 3.2) < 0.15);
    await ev(`(async()=>{ __a.pause(); await T.key('v'); await T.sleep(800); })()`);
    await t.check('tecla V: do Soprano (solo) volta para o Tutti, sem mixer', { mixer: (await ev(`T.song('Hino')`)).mix.on, chip: await ev(`T.$('#versions .ver-chip.on:not([data-mixer])').textContent`) }, { mixer:false, chip:'Tutti' });
    await ev(`(async()=>{ await T.key('v'); await T.sleep(1000); })()`);
    await t.check('tecla V de novo: vai para o Soprano alinhado (mixer em solo)', (await ev(`T.song('Hino')`)).mix.on, true);
    await ev(`(async()=>{ await T.key('v'); await T.sleep(800); })()`);

    await ev(`(async()=>{ localStorage.setItem('ensaio-naipe', 'Soprano'); await T.openSong('Coro'); await T.openSong('Hino'); __a.pause(); await T.sleep(800); })()`);
    const s2 = await ev(`T.song('Hino')`);
    await t.check('meu naipe Soprano: a música abre com a base de relógio e o Soprano alinhado sozinho no mixer', { mixer: s2.mix.on, solo: s2.mix.t[ids.Soprano] && s2.mix.t[ids.Soprano].s, extras: await ev(`__as.filter(x => x.dataset && x.dataset.mixv === ${JSON.stringify(ids.Soprano)} && x.getAttribute('src')).length`) },
      { mixer:true, solo:true, extras:1 });
    await ev(`(async()=>{ T.click('#versions [data-vedit]'); await T.sleep(550); })()`);
    await t.check('lista de versões: o Soprano aparece como alinhado', await ev(`[...document.querySelectorAll('#sheet .vr-t span')].map(x => x.textContent.replace(/^[\\d:]+/, ''))`), x => x[1] === ' · alinhada');
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

    await abrir('Hino', ids.Soprano);
    await t.check('reabrir: mostra o alinhamento guardado', await estado(), 'Esta versão tem 3,20 s a mais no começo');
    await ev(`(async()=>{ T.click('#sheet [data-m=zero]'); T.click('#sheet [data-m=ok]'); await T.sleep(1000); })()`);
    v = await sop();
    await t.check('Zerar e Salvar: o alinhamento sai', { at: v.at, al: v.al }, { at:undefined, al:undefined });

    /* áudios sem som: não dá para calcular, e nada muda */
    await ev(`(async()=>{ localStorage.removeItem('ensaio-naipe'); await T.openSong('Coro'); __a.pause(); })()`);
    const coro = await ev(`(async()=>{ const s = await T.song('Coro'); return Object.fromEntries(s.versions.map(v => [v.name, v.id])); })()`);
    await abrir('Coro', coro.Baixo);
    await t.check('silêncio: "Não deu para achar com segurança" e o valor não muda', { msg: await auto(), estado: await estado() },
      { msg:'Não deu para achar com segurança. Ajuste na mão ou marque o mesmo ponto nas duas.', estado:'As duas começam juntas' });
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(500); })()`);
    await t.check('Cancelar: nada guardado', (await ev(`T.song('Coro')`)).versions.find(v => v.name === 'Baixo').at, undefined);
  }
};
