// Sincronizar acordes: marcar o momento de cada acorde, que passa a valer no lugar do tempo estimado
export default {
  name: 'Sincronizar acordes',
  async run(t, page){
    const ev = e => page.ev(e);
    const perto = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.3;
    const CP = '[00:02.00][D]Na estrada de [G]terra eu vim de[A]vagar\n[00:06.00]Trazendo a [Bm]viola e um [Bb]verso pra [D/F#]dar\n[00:09.00][G] [D] [A]\n[00:11.00]O sol na janela, a poeira no chão';
    await ev(`T.addFiles(['Estrada_de_Terra.wav'])`);
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); await T.setLyrics(${JSON.stringify(CP)}); })()`);

    const menu = () => ev(`(async()=>{ T.click('#bSync'); await T.sleep(550); return [...document.querySelectorAll('#sheet .act')].map(x => x.textContent.trim()); })()`);
    const alvo = () => ev(`(()=>{ const c = T.$('#lyrics .ch-target'); return c ? c.closest('.line').dataset.i + ':' + c.textContent : null; })()`);
    const marca = tm => ev(`(async()=>{ __a.currentTime = ${tm}; await __a.play().catch(()=>{}); await T.sleep(60); T.click('#sMark'); await T.sleep(200); })()`);
    const nowAt = tm => ev(`(async()=>{ __a.pause(); __a.currentTime = ${tm}; await T.sleep(250); return [...document.querySelectorAll('#lyrics .now')].map(x => x.closest('.line').dataset.i + ':' + x.textContent); })()`);
    const tempos = async () => (await ev(`T.song('Estrada de Terra')`)).lyrics.map(l => (l.chords || []).map(c => c.o));

    await t.check('menu Sincronizar oferece "Sincronizar acordes"', await menu(), x => x.includes('Sincronizar acordes, um por um') && !x.includes('Acordes de volta ao tempo estimado'));
    await ev(`(async()=>{ T.act('Sincronizar acordes'); await T.sleep(500); })()`);
    await t.check('modo acordes: botões e 1º acorde com contorno', await ev(`({ marcar: T.$('#sMark').textContent, voltar: T.$('#sUndo').textContent, barra: !T.$('#syncBar').hidden })`), { marcar:'Marcar acorde', voltar:'Voltar acorde', barra:true });
    await t.check('alvo: D do 1º verso', await alvo(), '0:D');
    await t.check('sem play, não marca', await ev(`(async()=>{ __a.pause(); T.click('#sMark'); await T.sleep(200); return T.toast(); })()`), 'Dê play primeiro');

    await marca(2.2); await marca(5.0); await marca(5.5);
    await t.check('depois de 3 marcas, o alvo é o Bm do 2º verso', await alvo(), '1:Bm');
    await ev(`(async()=>{ T.click('#sUndo'); await T.sleep(300); })()`);
    await t.check('Voltar acorde: alvo volta ao A e o áudio volta ~3 s antes', { alvo: await alvo(), pos: await ev(`T.pos()`) }, x => x.alvo === '0:A' && x.pos >= 2.2 && x.pos < 3.3);
    await marca(5.5);
    await ev(`(async()=>{ T.click(T.line(2)); await T.sleep(300); })()`);
    await t.check('tocar num verso pula para o 1º acorde dele', await alvo(), '2:G');
    await ev(`(async()=>{ __a.pause(); T.click('#sDone'); await T.sleep(500); })()`);
    let o = await tempos();
    await t.check('tempos guardados (segundos depois do começo do verso)', o, x => perto(x[0][0], 0.1) && perto(x[0][1], 2.9) && perto(x[0][2], 3.4) && x[1].every(v => v === undefined) && x[2].every(v => v === undefined));

    await t.check('0:04,5: ainda D (marcado), não G (estimado)', await nowAt(4.5), ['0:D']);
    await t.check('0:05,2: G', await nowAt(5.2), ['0:G']);
    await t.check('0:05,7: A', await nowAt(5.7), ['0:A']);

    await ev(`(async()=>{ T.click('#bSync'); await T.sleep(550); T.act('Ajustar tempos'); await T.sleep(500); T.click(T.line(0)); await T.sleep(200); T.click('#adjBar [data-adj="1"]'); await T.sleep(300); __a.pause(); T.click('#aDone'); await T.sleep(500); })()`);
    await t.check('Ajustar +1 s no verso: acordes vão junto', { o: (await tempos())[0], agora55: await nowAt(5.5), agora61: await nowAt(6.1) }, x => perto(x.o[1], 2.9) && x.agora55.join() === '0:D' && x.agora61.join() === '0:G');

    await ev(`(async()=>{ await T.hold(T.line(0)); T.$('#lvTxt').value = '[E]Na estrada de [G]terra eu vim de[A]vagar'; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    o = await tempos();
    await t.check('Editar verso: G e A mantêm o tempo; o acorde trocado (D → E) volta ao estimado', o[0], x => x[0] === undefined && perto(x[1], 2.9) && perto(x[2], 3.4));
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Editar letra'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('Editar letra e salvar: tempos continuam', (await tempos())[0], x => x[0] === undefined && perto(x[1], 2.9) && perto(x[2], 3.4));

    await ev(`(async()=>{ T.click('#pClose'); await T.sleep(300); T.$('#main').scrollTop = 9999; T.click('[data-act=export]'); await T.sleep(500); T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const exp = JSON.parse(await ev(`(async()=>{ const b = T.lastBlob(/json/); return b ? b.text() : '{}'; })()`));
    const es = (exp.songs || []).find(s => s.title === 'Estrada de Terra') || {};
    await t.check('Exportar dados leva os tempos dos acordes', ((es.lyrics || [{}])[0].chords || []).map(c => c.o), x => x[0] === undefined && perto(x[1], 2.9) && perto(x[2], 3.4));

    await page.go(t.origin + '/');
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); })()`);
    await t.check('depois de recarregar: G acende no tempo marcado', { antes: await nowAt(5.5), depois: await nowAt(6.1) }, { antes:['0:E'], depois:['0:G'] });

    await ev(`(async()=>{ T.click('#bSync'); await T.sleep(550); T.act('Sincronizar acordes'); await T.sleep(500); })()`);
    await t.check('começa no 1º acorde sem tempo (o E do 1º verso)', await alvo(), '0:E');
    await marca(7); await ev(`(async()=>{ __a.pause(); T.click('#sCancel'); await T.sleep(500); })()`);
    await t.check('Cancelar desfaz as marcas desta vez', (await tempos())[0], x => x[0] === undefined && perto(x[1], 2.9) && perto(x[2], 3.4));

    await t.check('menu oferece voltar ao tempo estimado', await menu(), x => x.includes('Acordes de volta ao tempo estimado'));
    await ev(`(async()=>{ T.act('Acordes de volta ao tempo estimado'); await T.sleep(500); })()`);
    await t.check('acordes de volta ao estimado', { o: (await tempos()).flat().filter(v => v !== undefined), agora: await nowAt(4.9) }, { o:[], agora:['0:G'] });
  }
};
