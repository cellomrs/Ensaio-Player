// Marca-texto: trecho ou verso inteiro, tirar cor, texto alterado, nomes das cores e legenda, backup
export default {
  name: 'Marca-texto',
  async run(t, page){
    const ev = e => page.ev(e);
    const onScreen = i => ev(`[...T.line(${i}).querySelectorAll('mark.hl')].map(m => m.className.replace('hl hl-', '') + ':' + m.textContent)`);
    const select = w => ev(`(async()=>{ const inp = T.$('#lvTxt'), at = inp.value.indexOf(${JSON.stringify(w)}); inp.focus(); inp.setSelectionRange(at, at + ${JSON.stringify(w)}.length); await T.sleep(150); })()`);
    const color = k => ev(`(async()=>{ T.$('#sheet [data-mk="${k}"]').click(); await T.sleep(250); })()`);
    await ev(`T.addFiles(['Estrada_de_Terra.wav'])`);
    const CP = '[00:02.00][D]Na estrada de [G]terra eu vim de[A]vagar\n[00:06.00][D]Trazendo a [Bm]viola e um [G]verso pra [A]dar\n[00:10.00]O sol na janela, a poeira no chão\n[00:14.00]E o tempo cabendo na palma da mão';
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); await T.setLyrics(${JSON.stringify(CP)}); })()`);

    await ev(`T.hold(T.line(0))`); await select('terra'); await color('y');
    await t.check('trecho selecionado ("terra") + amarelo: prévia', await ev(`[...document.querySelectorAll('#mkPrev mark')].map(m => m.className + ':' + m.textContent)`), ['hl hl-y:terra']);
    await select('estrada'); await color('p');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('salvo com posições no texto sem acordes', (await ev(`T.song('Estrada de Terra')`)).lyrics[0].marks, [{ a:3, b:10, k:'p' }, { a:14, b:19, k:'y' }]);
    await t.check('na tela, dentro dos segmentos de acordes', await onScreen(0), ['p:estrada', 'y:terra']);

    await ev(`(async()=>{ await T.hold(T.line(1)); T.$('#lvTxt').blur(); T.$('#sheet [data-mk="g"]').click(); await T.sleep(250); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('sem seleção: o verso inteiro', (await ev(`T.song('Estrada de Terra')`)).lyrics[1].marks, [{ a:0, b:35, k:'g' }]);

    await ev(`T.hold(T.line(2))`); await select('O sol na janela, a poeira'); await color('b'); await select('janela'); await color('');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('"Sem cor" tira só o trecho selecionado', await onScreen(2), ['b:O sol na ', 'b:, a poeira']);

    await ev(`(async()=>{ await T.hold(T.line(0)); const inp = T.$('#lvTxt'); inp.value = inp.value.replace('vim', 'venho'); inp.dispatchEvent(new Event('input')); await T.sleep(200); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('texto mudou: as marcas acompanham as palavras', await onScreen(0), ['p:estrada', 'y:terra']);

    await t.check('sem nomes: legenda escondida', await ev(`T.$('#mkLegend').hidden`), true);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Cores do marca-texto'); await T.sleep(550);
      T.$('#sheet input[data-k=y]').value = 'Minha voz'; T.$('#sheet input[data-k=g]').value = '2ª voz'; T.$('#sheet input[data-k=b]').value = 'Coro'; T.click('#sheet [data-m=ok]'); await T.sleep(500); })()`);
    await t.check('legenda: só cores usadas e com nome', await ev(`[...document.querySelectorAll('#mkLegend span')].map(x => x.textContent)`), ['Minha voz', '2ª voz', 'Coro']);
    await ev(`T.hold(T.line(3))`);
    await t.check('os botões de cor mostram os nomes', await ev(`[...document.querySelectorAll('#sheet .mk-btn')].map(b => b.textContent)`), ['Minha voz', '2ª voz', 'Rosa', 'Coro', 'Sem cor']);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#pEdit'); await T.sleep(550); T.act('Editar letra'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('salvar a letra inteira mantém as marcas', (await ev(`T.song('Estrada de Terra')`)).lyrics.map(l => (l.marks || []).length), [2, 1, 2, 0]);

    await ev(`(async()=>{ T.click('#pClose'); await T.sleep(300); T.$('#main').scrollTop = 9999; T.click('[data-act=export]'); await T.sleep(500); T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const exp = JSON.parse(await ev(`(async()=>{ const b = T.lastBlob(/json/); return b ? b.text() : '{}'; })()`));
    await t.check('Exportar dados leva nomes das cores e marcas', { nomes:exp.markNames, marcas:exp.songs && exp.songs[0].lyrics[0].marks }, { nomes:{ y:'Minha voz', g:'2ª voz', b:'Coro' }, marcas:[{ a:3, b:10, k:'p' }, { a:14, b:19, k:'y' }] });
    const imp = { app:'ensaio', kind:'dados', version:1, markNames:{ p:'Solo do Zé' }, songs:[], playlists:[{ name:'X', songs:['Estrada de Terra'] }] };
    await ev(`(async()=>{ await T.give('#dataFile', T.jsonFile(${JSON.stringify(imp)})); T.click('#sheet [data-m=ok]'); await T.sleep(800); })()`);
    await t.check('Importar: os nomes do arquivo se juntam aos daqui', await ev(`JSON.parse(localStorage.getItem('ensaio-marks'))`), { y:'Minha voz', g:'2ª voz', b:'Coro', p:'Solo do Zé' });
    await page.go(t.origin + '/');
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); })()`);
    await t.check('depois de recarregar: marcas e legenda', { marcas: await onScreen(0), legenda: await ev(`[...document.querySelectorAll('#mkLegend span')].map(x => x.textContent)`) }, { marcas:['p:estrada', 'y:terra'], legenda:['Minha voz', '2ª voz', 'Solo do Zé', 'Coro'] });
  }
};
