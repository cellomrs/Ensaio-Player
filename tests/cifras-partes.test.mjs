// Cifras (ChordPro, formato de site, transpor, esconder, .lrc) e partes da música (marcar, pular, repetir)
export default {
  name: 'Cifras e partes',
  async run(t, page){
    const ev = e => page.ev(e);
    await ev(`T.addFiles(['Estrada_de_Terra.wav', 'Luz_da_Manha.wav'])`);
    const CP = '{title: Estrada de Terra}\n[00:02.00][D]Na estrada de [G]terra eu vim de[A]vagar\n[00:06.00]Trazendo a [Bm]viola e um [Bb]verso pra [D/F#]dar\n[00:09.00][G] [D] [A]\n[00:11.00]O sol na janela, a poeira no chão';
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); await T.setLyrics(${JSON.stringify(CP)}); })()`);
    const s1 = await ev(`T.song('Estrada de Terra')`);
    await t.check('ChordPro + .lrc: textos e tempos', s1.lyrics.map(l => [l.t, l.text]), [[2,'Na estrada de terra eu vim devagar'],[6,'Trazendo a viola e um verso pra dar'],[9,''],[11,'O sol na janela, a poeira no chão']]);
    await t.check('ChordPro: acordes na posição certa', s1.lyrics.map(l => (l.chords || []).map(c => c.c + '@' + c.i).join(' ')), ['D@0 G@14 A@29', 'Bm@11 Bb@22 D/F#@32', 'G@0 D@0 A@0', '']);
    await t.check('diretiva {title: …} ignorada', s1.lyrics.length, 4);

    /* Acorde acompanhando o áudio: tempo estimado pela posição no verso (0:02 a 0:06; linha só de acordes 0:09 a 0:11) */
    const nowAt = tm => ev(`(async()=>{ __a.currentTime = ${tm}; await T.sleep(250); const c = document.querySelectorAll('#lyrics .now'); return [...c].map(x => x.closest('.line').dataset.i + ':' + x.textContent); })()`);
    await t.check('antes do 1º verso: nenhum acorde aceso', await nowAt(1), []);
    await t.check('0:02,5: D aceso (começo do verso)', await nowAt(2.5), ['0:D']);
    await t.check('0:04: G aceso (meio do verso)', await nowAt(4), ['0:G']);
    await t.check('0:05,6: A aceso (fim do verso)', await nowAt(5.6), ['0:A']);
    await t.check('0:06,5: A continua até o próximo acorde (Bm)', await nowAt(6.5), ['0:A']);
    await t.check('linha só de acordes: repartidos por igual (0:09,8 = D)', await nowAt(9.8), ['2:D']);
    await t.check('voltar no tempo: G de novo', await nowAt(3.8), ['0:G']);

    const SITE = 'D          G\nAcordei com a luz da manhã\nBm            A\nBatendo devagar no portão\n\nG   D   A\n\nTinha café, tinha hortelã';
    await ev(`(async()=>{ await T.openSong('Luz da Manha'); __a.pause(); await T.setLyrics(${JSON.stringify(SITE)}); })()`);
    const s2 = await ev(`T.song('Luz da Manha')`);
    await t.check('formato de site: acordes juntados pela coluna', s2.lyrics.filter(l => l.text || l.chords).map(l => l.text + ' | ' + (l.chords || []).map(c => c.c + '@' + c.i).join(' ')),
      ['Acordei com a luz da manhã | D@0 G@11', 'Batendo devagar no portão | Bm@0 A@14', ' | G@0 D@0 A@0', 'Tinha café, tinha hortelã | ']);

    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); T.click('#pEdit'); await T.sleep(550); T.act('Tom: transpor'); await T.sleep(550); T.click('#sheet [data-m="1"]'); await T.sleep(200); T.click('#sheet [data-m="1"]'); await T.sleep(300); })()`);
    await t.check('transpor +2: janela mostra D → E', await ev(`T.$('.tr-now').textContent`), 'Original D → agora E (+2 semitons)');
    await t.check('transpor +2: D G A / Bm Bb D/F# / G D A', await ev(`[...document.querySelectorAll('#lyrics .line')].map(l => [...l.querySelectorAll('.ch, .ch-only b')].map(c => c.textContent).join(' '))`), ['E A B', 'C#m C E/G#', 'A E B', '']);
    await ev(`(async()=>{ T.click('#sheet [data-m="-1"]'); await T.sleep(100); for (let k = 0; k < 12; k++) { T.click('#sheet [data-m="-1"]'); await T.sleep(50); } })()`);
    await t.check('transpor dá a volta sem passar de ±11', await ev(`T.$('.tr-now').textContent`), 'Original D → agora D# (−11 semitons)');
    await ev(`(async()=>{ T.click('#sheet [data-m="0"]'); await T.sleep(150); T.click('#sheet [data-m="1"]'); await T.sleep(100); T.click('#sheet [data-m="1"]'); await T.sleep(100); T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
    await t.check('tom guardado na música', (await ev(`T.song('Estrada de Terra')`)).transpose, 2);

    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Esconder cifras'); await T.sleep(400); })()`);
    await t.check('esconder cifras', await ev(`document.querySelectorAll('#lyrics .ch, #lyrics .ch-only').length`), 0);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Mostrar cifras'); await T.sleep(400); })()`);
    await t.check('mostrar cifras', await ev(`document.querySelectorAll('#lyrics .ch, #lyrics .ch-only').length`), 7);

    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Exportar letra'); await T.sleep(500); })()`);
    await t.check('.lrc exportado sai sem acordes', await ev(`T.$('#lrcOut').value.split('\\n')`), ['[ti:Estrada de Terra]', '[00:02.00]Na estrada de terra eu vim devagar', '[00:06.00]Trazendo a viola e um verso pra dar', '[00:09.00]', '[00:11.00]O sol na janela, a poeira no chão', '']);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); await T.hold(T.line(0)); })()`);
    await t.check('Editar verso mostra os acordes entre colchetes', await ev(`T.$('#lvTxt').value`), '[D]Na estrada de [G]terra eu vim de[A]vagar');
    await ev(`(async()=>{ T.$('#lvTxt').value = '[D]Na estrada de [G]terra eu [Em]vim devagar'; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('Editar verso: acorde novo, mesmo tempo', (await ev(`T.song('Estrada de Terra')`)).lyrics[0], { t:2, text:'Na estrada de terra eu vim devagar', chords:[{ i:0, c:'D' }, { i:14, c:'G' }, { i:23, c:'Em' }] });

    /* Partes */
    const addPart = (tm, name) => ev(`(async()=>{ __a.currentTime = ${tm}; await T.sleep(300); T.$('#parts [data-add]').click(); await T.sleep(550); T.act(${JSON.stringify(name)}); await T.sleep(500); })()`);
    await addPart(0, 'Intro'); await addPart(2, 'Verso'); await addPart(6, 'Refrão'); await addPart(9, 'Verso');
    await ev(`(async()=>{ __a.currentTime = 9.4; await T.sleep(300); T.$('#parts [data-add]').click(); await T.sleep(400); })()`);
    await t.check('partes marcadas; a 2ª "Verso" vira "Verso 2"', (await ev(`T.song('Estrada de Terra')`)).parts.map(p => p.name + '@' + p.t), ['Intro@0', 'Verso@2', 'Refrão@6', 'Verso 2@9']);
    await t.check('outra parte a menos de 1 s é recusada', await ev(`T.toast()`), 'Já tem uma parte começando aqui');
    await t.check('chips, traços e rótulos na letra', await ev(`({ chips: [...document.querySelectorAll('#parts .part-chip .pn')].map(x => x.textContent), tracos: document.querySelectorAll('#partMarks .pmk').length, rotulos: [...document.querySelectorAll('#lyrics .part-tag')].map(x => x.textContent) })`),
      { chips:['Intro', 'Verso', 'Refrão', 'Verso 2'], tracos:4, rotulos:['Verso', 'Refrão', 'Verso 2'] });
    await ev(`(async()=>{ document.querySelectorAll('#parts .part-chip[data-k]')[2].click(); await T.sleep(400); __a.pause(); })()`);
    await t.check('tocar no chip Refrão pula para 0:06', await ev(`({ pos: Math.floor(__a.currentTime), ativo: T.$('#parts .part-chip.on .pn').textContent })`), { pos:6, ativo:'Refrão' });
    await ev(`T.hold(document.querySelectorAll('#parts .part-chip[data-k]')[2])`);
    await t.check('segurar o chip abre o menu da parte', await ev(`[...document.querySelectorAll('#sheet .act')].map(x => x.textContent)`), x => x[0] === 'Repetir esta parte' && x.includes('Renomear') && x.includes('Apagar parte'));
    await ev(`(async()=>{ T.act('Repetir esta parte'); await T.sleep(300); })()`);
    await t.check('repetir o Refrão liga o A–B', await ev(`({ aviso: T.toast(), ab: T.$('#bLoop').textContent })`), { aviso:'Repetindo Refrão', ab:'A–B ✓' });
    await ev(`(async()=>{ __a.currentTime = 8.6; await __a.play().catch(()=>{}); await T.sleep(900); })()`);
    await t.check('passou do fim do Refrão: volta para o começo dele', await ev(`T.pos()`), x => x >= 6 && x < 7.5);
    await ev(`(async()=>{ document.querySelectorAll('#parts .part-chip[data-k]')[3].click(); await T.sleep(400); __a.currentTime = 19.6; await T.sleep(1200); })()`);
    await t.check('tocar em Verso 2 move a repetição; a última parte repete até o fim', await ev(`({ chip: T.$('#parts .part-chip.looping .pn').textContent, pos: T.pos(), tocando: T.playing() })`), x => x.chip === 'Verso 2' && x.pos >= 9 && x.pos < 11 && x.tocando);
    await ev(`(async()=>{ T.click('#bLoop'); await T.sleep(300); })()`);
    await t.check('A–B desliga a repetição da parte', await ev(`({ repetindo: !!T.$('#parts .part-chip.looping'), ab: T.$('#bLoop').textContent })`), { repetindo:false, ab:'A–B' });
    await ev(`(async()=>{ __a.pause(); __a.currentTime = 6.5; await T.sleep(300); await T.hold(document.querySelectorAll('#parts .part-chip[data-k]')[2]); T.act('Renomear'); await T.sleep(550); T.act('Pré-refrão'); await T.sleep(400);
      await T.hold(document.querySelectorAll('#parts .part-chip[data-k]')[0]); T.act('Apagar parte'); await T.sleep(400); })()`);
    await t.check('renomear e apagar parte', (await ev(`T.song('Estrada de Terra')`)).parts.map(p => p.name), ['Verso', 'Pré-refrão', 'Verso 2']);

    /* Backup */
    await ev(`(async()=>{ T.click('#pClose'); await T.sleep(300); T.$('#main').scrollTop = 9999; T.click('[data-act=export]'); await T.sleep(500); T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const exp = JSON.parse(await ev(`(async()=>{ const b = T.lastBlob(/json/); return b ? b.text() : '{}'; })()`));
    const es = (exp.songs || []).find(s => s.title === 'Estrada de Terra') || {};
    await t.check('Exportar dados leva partes, acordes e tom', { partes:(es.parts || []).map(p => p.name), tom:es.transpose, acordes:(es.lyrics || [{}])[0].chords }, { partes:['Verso', 'Pré-refrão', 'Verso 2'], tom:2, acordes:[{ i:0, c:'D' }, { i:14, c:'G' }, { i:23, c:'Em' }] });
    const imp = { app:'ensaio', kind:'dados', version:1, songs:[
      { title:'Luz da Manha', notes:'', lyrics:[{ text:'Linha antiga sem nada novo' }] },
      { title:'Noite Nova', notes:'', lyrics:[{ text:'Acende a fogueira', t:1, chords:[{ i:0, c:'C' }, { i:8, c:'G7' }] }], parts:[{ t:0, name:'Intro' }, { t:5, name:'Refrão' }], transpose:3 } ], playlists:[] };
    await ev(`(async()=>{ await T.give('#dataFile', T.jsonFile(${JSON.stringify(imp)})); T.click('#sheet [data-m=ok]'); await T.sleep(800); await T.addFiles(['Noite_Nova.wav']); })()`);
    const nn = await ev(`T.song('Noite Nova')`);
    await t.check('arquivo antigo (sem cifras/partes) importa; letra esperando recebe partes, acordes e tom', { antigo:(await ev(`T.song('Luz da Manha')`)).lyrics[0].text, partes:nn.parts.length, tom:nn.transpose, acordes:nn.lyrics[0].chords.length }, { antigo:'Linha antiga sem nada novo', partes:2, tom:3, acordes:2 });

    await page.go(t.origin + '/');
    await ev(`(async()=>{ await T.openSong('Estrada de Terra'); __a.pause(); __a.currentTime = 6.5; await T.sleep(500); })()`);
    await t.check('depois de recarregar: partes, tom e cifras continuam', await ev(`({ chips: [...document.querySelectorAll('#parts .part-chip[data-k] .pn')].map(c => c.textContent), acorde: T.$('#lyrics .ch').textContent })`), { chips:['Verso', 'Pré-refrão', 'Verso 2'], acorde:'E' });
    await ev(`(async()=>{ T.click('#bSync'); await T.sleep(550); T.act('Ajustar tempos'); await T.sleep(500); })()`);
    await t.check('no Ajustar as partes ficam escondidas', await ev(`({ partes: T.$('#parts').hidden, ajuste: !T.$('#adjBar').hidden })`), { partes:true, ajuste:true });
    await ev(`(async()=>{ T.click('#aCancel'); await T.sleep(300); })()`);
    await page.mobile(360, 640); await new Promise(r => setTimeout(r, 500));
    await t.check('tela pequena (360×640): o player não rola', await ev(`T.$('#player').scrollHeight <= innerHeight`), true);
  }
};
