// Ao terminar a música: pausar, seguir a fila, repetir a música, repetir a fila
export default {
  name: 'Ao terminar a música',
  async run(t, page){
    const ev = e => page.ev(e);
    const where = () => ev(`({ musica: T.title(), tocando: T.playing(), pos: T.pos() })`);
    const choose = label => ev(`(async()=>{ T.click('#bRepeat'); await T.sleep(550); T.act(${JSON.stringify(label)}); await T.sleep(300); })()`);
    const endOf = () => ev(`(async()=>{ while (!isFinite(__a.duration) || !__a.duration) await T.sleep(100); __a.currentTime = __a.duration - 0.3; await T.sleep(1800); return { musica: T.title(), tocando: T.playing(), pos: T.pos() }; })()`);

    await ev(`T.addFiles(['A_Primeira.wav', 'B_Segunda.wav', 'C_Terceira.wav'])`);
    await ev(`(async()=>{ T.click('#libList .row-main'); await T.sleep(1200); T.click('.mini-open'); await T.sleep(700); })()`);
    await t.check('padrão é "Seguir a fila", sem destaque', await ev(`({ label: T.$('#bRepeat').getAttribute('aria-label').includes('Seguir a fila'), destaque: T.$('#bRepeat').getAttribute('aria-pressed') })`), { label:true, destaque:'false' });

    let r = await endOf();
    await t.check('Seguir a fila: no fim da 1ª, toca a 2ª', { musica:r.musica, tocando:r.tocando }, { musica:'B Segunda', tocando:true });

    await choose('Pausar ao fim');
    r = await endOf();
    await t.check('Pausar ao fim: para e volta ao começo da mesma música', r, { musica:'B Segunda', tocando:false, pos:0 });

    await ev(`__a.play()`); await choose('Repetir esta');
    r = await endOf();
    await t.check('Repetir esta: recomeça a mesma música', r, x => x.musica === 'B Segunda' && x.tocando && x.pos < 3);
    r = await endOf();
    await t.check('Repetir esta: repete de novo', r, x => x.musica === 'B Segunda' && x.tocando && x.pos < 3);

    await choose('Repetir a fila');
    r = await endOf();
    await t.check('Repetir a fila: no fim da 2ª, toca a 3ª', { musica:r.musica, tocando:r.tocando }, { musica:'C Terceira', tocando:true });
    r = await endOf();
    await t.check('Repetir a fila: no fim da última, volta à 1ª', { musica:r.musica, tocando:r.tocando }, { musica:'A Primeira', tocando:true });
    await ev(`(async()=>{ T.click('#bPrev'); await T.sleep(1200); })()`);
    await t.check('Repetir a fila: Anterior na 1ª vai para a última', (await where()).musica, 'C Terceira');
    await ev(`(async()=>{ T.click('#bNext'); await T.sleep(1200); })()`);
    await t.check('Repetir a fila: Próxima na última vai para a 1ª', (await where()).musica, 'A Primeira');

    await choose('Seguir a fila');
    await ev(`(async()=>{ T.click('#bNext'); await T.sleep(1200); T.click('#bNext'); await T.sleep(1200); })()`);
    r = await endOf();
    await t.check('Seguir a fila: no fim da última, para e volta ao começo', r, { musica:'C Terceira', tocando:false, pos:0 });

    await choose('Repetir esta');
    await page.go(t.origin + '/');
    await ev(`(async()=>{ T.click('#libList .row-main'); await T.sleep(1200); T.click('.mini-open'); await T.sleep(700); })()`);
    await t.check('a escolha fica guardada depois de recarregar', await ev(`({ label: T.$('#bRepeat').getAttribute('aria-label').includes('Repetir esta música'), destaque: T.$('#bRepeat').getAttribute('aria-pressed') })`), { label:true, destaque:'true' });
  }
};
