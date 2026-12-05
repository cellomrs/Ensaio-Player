// Mixer: as versões tocando juntas, sincronizadas com a base, com volume, mudo e solo por faixa
export default {
  name: 'Mixer',
  async run(t, page){
    const ev = e => page.ev(e);
    await ev(`localStorage.setItem('ensaio-naipe', 'Contralto')`);
    await ev(`T.addFiles([['Hino - Tutti.wav', 30], ['Hino - Soprano.wav', 30], ['Hino - Contralto.wav', 30], ['Outra.wav', 10]], 900)`);
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(3500); })()`);
    const ids = await ev(`(async()=>{ const s = await T.song('Hino'); return Object.fromEntries(s.versions.map(v => [v.name, v.id])); })()`);
    const mixOf = async () => (await ev(`T.song('Hino')`)).mix || {};
    /* faixas extras do mixer que estão montadas agora */
    const extras = `__as.filter(x => x.dataset && x.dataset.mixv && x.getAttribute('src'))`;
    const estado = () => ev(`(()=>{ const xs = ${extras}; return { n: xs.length, base: __a.currentTime, dif: Math.max(0, ...xs.map(x => Math.abs(x.currentTime - __a.currentTime))), pausadas: xs.filter(x => x.paused).length, vel: xs.map(x => x.playbackRate) }; })()`);
    const abrir = () => ev(`(async()=>{ T.click('#versions [data-mixer]'); await T.sleep(550); })()`);

    await ev(`(async()=>{ await T.openSong('Hino'); __a.pause(); })()`);
    await t.check('abre no meu naipe (Contralto) e mostra o chip Mixer', await ev(`({ on: T.$('#versions .ver-chip.on:not([data-mixer])').textContent, mixer: !!T.$('#versions [data-mixer]') })`), { on:'Contralto', mixer:true });
    await abrir();
    await t.check('janela do Mixer: uma linha por versão, a primeira é a base', await ev(`[...document.querySelectorAll('#sheet .mx-row .mx-n')].map(x => x.textContent)`), ['Tuttibase', 'Soprano', 'Contraltomeu naipe']);
    await ev(`(async()=>{ T.click('#sheet [data-m=on]'); await T.sleep(1200); })()`);
    await t.check('Tocar juntas: a base (Tutti) vai para o player e as outras 2 entram como faixas extras', { ...(await estado()), botao: await ev(`T.$('#sheet [data-m=on]').textContent`), ligado: (await mixOf()).on },
      x => x.n === 2 && x.botao === 'Tocando juntas ✓' && x.ligado === true);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
    await t.check('chips: Mixer ligado e as 3 faixas tocando', await ev(`[...document.querySelectorAll('#versions .ver-chip:not(.edit)')].map(x => x.textContent + (x.getAttribute('aria-pressed') === 'true' ? '+' : '-'))`), ['Mixer+', 'Tutti+', 'Soprano+', 'Contralto+']);

    await ev(`(async()=>{ __a.currentTime = 3; await __a.play(); await T.sleep(2200); })()`);
    await t.check('tocando: as faixas extras andam junto com a base (diferença < 0,15 s)', await estado(), x => x.n === 2 && x.pausadas === 0 && x.base > 4 && x.dif < 0.15);
    await ev(`(async()=>{ __a.pause(); await T.sleep(300); })()`);
    await t.check('pausa: as extras param', (await estado()).pausadas, 2);
    await ev(`(async()=>{ __a.currentTime = 12; await T.sleep(500); })()`);
    await t.check('pular para 0:12: as extras vão junto', await estado(), x => Math.abs(x.base - 12) < 0.1 && x.dif < 0.1);
    await ev(`(async()=>{ __a.playbackRate = 0.75; await __a.play(); await T.sleep(1500); })()`);
    await t.check('velocidade 0,75×: as extras seguem e continuam juntas', await estado(), x => x.vel.every(v => v === 0.75) && x.dif < 0.15 && x.pausadas === 0);
    await ev(`(async()=>{ __a.pause(); __a.playbackRate = 1; await T.sleep(200); })()`);

    await ev(`(async()=>{ document.querySelector('#versions .ver-chip[data-vid="${ids.Soprano}"]').click(); await T.sleep(400); })()`);
    await t.check('tocar no chip Soprano: fica em silêncio (sem trocar a versão)', { mudo: ((await mixOf()).t || {})[ids.Soprano], chip: await ev(`T.$('#versions .ver-chip[data-vid="${ids.Soprano}"]').getAttribute('aria-pressed')`), extras: (await estado()).n },
      { mudo:{ m:true }, chip:'false', extras:2 });

    await abrir();
    await ev(`(async()=>{ document.querySelector('#sheet .mx-row[data-vid="${ids.Contralto}"] [data-mx=s]').click(); await T.sleep(300); })()`);
    await t.check('S (solo) no Contralto: as outras linhas ficam apagadas', await ev(`[...document.querySelectorAll('#sheet .mx-row')].map(r => r.classList.contains('off'))`), [true, true, false]);
    await ev(`(async()=>{ T.click('#sheet [data-m=mine]'); await T.sleep(400); })()`);
    await t.check('Destacar meu naipe: Contralto 100%, base 80%, resto 25%', (await mixOf()).t, { [ids.Tutti]:{ g:0.8 }, [ids.Soprano]:{ g:0.25 }, [ids.Contralto]:{ g:1 } });
    await ev(`(async()=>{ const r = document.querySelector('#sheet .mx-row[data-vid="${ids.Soprano}"] .mx-g'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles:true })); await T.sleep(700); })()`);
    await t.check('arrastar o volume do Soprano para 50%', (await mixOf()).t[ids.Soprano], { g:0.5 });
    await ev(`(async()=>{ document.querySelector('#sheet .mx-row[data-vid="${ids.Tutti}"] [data-mx=m]').click(); await T.sleep(600); })()`);
    await t.check('M na base: fica em silêncio, mas continua sendo o relógio (o player segue)', { tutti: (await mixOf()).t[ids.Tutti], chip: await ev(`T.$('#versions .ver-chip[data-vid="${ids.Tutti}"]').getAttribute('aria-pressed')`) }, { tutti:{ g:0.8, m:true }, chip:'false' });
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);

    await page.go(t.origin + '/');
    await ev(`(async()=>{ await T.openSong('Hino'); __a.pause(); await T.sleep(800); })()`);
    await t.check('depois de recarregar: o mixer volta ligado, com a base no player', { extras: (await estado()).n, mixer: await ev(`T.$('#versions [data-mixer]').getAttribute('aria-pressed')`), volumes: (await mixOf()).t[ids.Soprano] }, { extras:2, mixer:'true', volumes:{ g:0.5 } });

    await ev(`(async()=>{ await T.key('v'); await T.sleep(800); })()`);
    await t.check('trocar de versão (tecla V) desliga o mixer e tira as extras', { extras: (await estado()).n, ligado: (await mixOf()).on, chip: await ev(`T.$('#versions .ver-chip.on:not([data-mixer])').textContent`) }, x => x.extras === 0 && x.ligado === false && !!x.chip);

    await abrir();
    await ev(`(async()=>{ T.click('#sheet [data-m=on]'); await T.sleep(1200); T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
    await t.check('ligar de novo pela janela', (await estado()).n, 2);
    await ev(`(async()=>{ await T.openSong('Outra'); __a.pause(); await T.sleep(500); })()`);
    await t.check('outra música: o mixer é desmontado', (await estado()).n, 0);
    await t.check('… e a música sem versões não mostra o Mixer na fileira', await ev(`T.$('#versions').hidden`), true);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Mixer'); await T.sleep(550); })()`);
    await t.check('Letra → Mixer numa música de um áudio só explica e oferece adicionar versão', await ev(`({ texto: T.$('#sheet').textContent.includes('tem um áudio só'), add: !!T.$('#sheet [data-m=add]') })`), { texto:true, add:true });
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); await T.openSong('Hino'); __a.pause(); await T.sleep(800); })()`);
    await t.check('voltar para o Hino: o mixer liga sozinho', (await estado()).n, 2);
    await abrir();
    await ev(`(async()=>{ T.click('#sheet [data-m=reset]'); await T.sleep(600); })()`);
    await t.check('Zerar: volumes voltam ao normal', (await mixOf()).t, {});
  }
};
