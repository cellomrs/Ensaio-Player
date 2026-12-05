// Segurar um verso: corrigir o texto e a anotação sem perder o tempo; apagar o verso
export default {
  name: 'Editar verso',
  async run(t, page){
    const ev = e => page.ev(e);
    const letra = () => ev(`(async()=> (await T.song('Musica Teste')).lyrics.map(l => (l.t != null ? '[' + l.t + '] ' : '') + (l.text || '(vazio)') + (l.note ? ' {' + l.note + '}' : '')))()`);
    const LRC = '[00:01.00]Primeiro verso\n[00:04.00]Segundo verso com erro\n[00:08.00]Terceiro verso\n[00:12.00]Quarto verso';
    await ev(`T.addFiles(['Musica_Teste.wav'])`);
    await ev(`(async()=>{ T.click('#libList .row-main'); await T.sleep(1000); T.click('.mini-open'); await T.sleep(600); await T.setLyrics(${JSON.stringify(LRC)}); __a.pause(); })()`);
    await t.check('letra de partida', await letra(), ['[1] Primeiro verso', '[4] Segundo verso com erro', '[8] Terceiro verso', '[12] Quarto verso']);

    await ev(`T.hold(T.line(1))`);
    await t.check('segurar o verso abre "Editar verso" com o tempo e o texto', await ev(`({ titulo: T.$('#sheet h2').textContent, info: T.$('#sheet p.small').textContent, texto: T.$('#lvTxt').value })`),
      { titulo:'Editar verso', info:'Começa em 0:04. O tempo continua o mesmo.', texto:'Segundo verso com erro' });
    await ev(`(async()=>{ T.$('#lvTxt').value = 'Segundo verso corrigido'; T.$('#lnTxt').value = 'entra a segunda voz'; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('salva texto e anotação, mantendo o tempo', (await letra())[1], '[4] Segundo verso corrigido {entra a segunda voz}');
    await ev(`(async()=>{ __a.currentTime = 5; await __a.play().catch(()=>{}); await T.sleep(700); __a.pause(); })()`);
    await t.check('aos 5 s o destaque continua no 2º verso', await ev(`T.$('#lyrics .line.on').firstChild.textContent`), 'Segundo verso corrigido');

    await ev(`(async()=>{ await T.hold(T.line(1)); T.$('#lvTxt').value = '   '; T.click('#sheet [data-m=ok]'); await T.sleep(300); })()`);
    await t.check('texto vazio: avisa e não fecha', await ev(`({ aviso: T.toast(), aberta: !!T.$('#lvTxt') })`), { aviso:'Escreva o verso ou use Apagar', aberta:true });
    await ev(`(async()=>{ T.$('#lvTxt').value = '[00:10.00] Segundo verso final'; T.$('#lnTxt').value = ''; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('tempo digitado no texto é removido; anotação vazia é apagada', (await letra())[1], '[4] Segundo verso final');

    await ev(`(async()=>{ __a.pause(); __a.currentTime = 9; await T.sleep(100); const el = T.line(0), r = el.getBoundingClientRect(), o = { bubbles:true, clientX:r.x + 12, clientY:r.y + 8, pointerId:1 };
      el.dispatchEvent(new PointerEvent('pointerdown', o)); await T.sleep(150); el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); await T.sleep(400); })()`);
    await t.check('toque curto não abre a janela e pula para o verso', await ev(`({ janela: !!T.$('#lvTxt'), pos: Math.round(__a.currentTime) })`), x => !x.janela && x.pos <= 2);

    await ev(`(async()=>{ __a.pause(); await T.hold(T.line(1)); T.click('#sheet [data-m=del]'); await T.sleep(500); })()`);
    await t.check('apagar pede confirmação', await ev(`T.$('#sheet h2').textContent`), 'Apagar este verso?');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('apagou o verso; os outros mantêm os tempos', await letra(), ['[1] Primeiro verso', '[8] Terceiro verso', '[12] Quarto verso']);

    await ev(`(async()=>{ T.click('#bSync'); await T.sleep(550); T.act('Ajustar tempos'); await T.sleep(500); await T.hold(T.line(2)); T.$('#lvTxt').value = 'Quarto verso editado no ajuste'; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('no Ajustar: edita o texto e continua no modo', await ev(`!T.$('#adjBar').hidden`), true);
    await ev(`(async()=>{ await T.hold(T.line(2)); T.click('#sheet [data-m=del]'); await T.sleep(500); T.click('#sheet [data-m=ok]'); await T.sleep(700); })()`);
    await t.check('no Ajustar: apagar um verso encerra o modo', await ev(`({ ajustando: !T.$('#adjBar').hidden, ferramentas: !T.$('#tools').hidden })`), { ajustando:false, ferramentas:true });
    await page.go(t.origin + '/');
    await t.check('depois de recarregar a letra continua igual', await letra(), ['[1] Primeiro verso', '[8] Terceiro verso']);
  }
};
