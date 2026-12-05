// Importação: Escolher áudio (qualquer nome), Usar letra importada, Trocar o áudio, vínculo automático pelo nome
export default {
  name: 'Importação e trocar o áudio',
  async run(t, page){
    const ev = e => page.ev(e);
    const resumo = () => ev(`(async()=>{ const d = await T.db(), by = {}; d.songs.forEach(s => by[s.id] = s.title);
      return { musicas: d.songs.map(s => s.title + ' (' + Math.round(s.duration || 0) + ' s)').sort(), esperando: (d.pending || []).map(p => p.title).sort(),
        playlist: d.playlists.map(p => p.name + ': ' + p.songIds.map(i => by[i]).join(', ') + (p.pendingTitles && p.pendingTitles.length ? ' | esperando: ' + p.pendingTitles.map(x => x.title).join(', ') : '')) }; })()`);
    const menu = (title, item) => ev(`(async()=>{ T.click('[data-v=library]'); await T.sleep(300); T.$('#main').scrollTop = 0; [...document.querySelectorAll('#libList .row')].find(r => r.querySelector('.t').textContent === ${JSON.stringify(title)}).querySelector('[data-act=more]').click(); await T.sleep(550); T.act(${JSON.stringify(item)}); await T.sleep(500); })()`);
    await ev(`T.addFiles([['Existente.wav', 12], ['Com_Letra.wav', 10], ['Outra.wav', 8]], 3000)`);
    await ev(`T.idb(async d => { const c = (await T.getAll(d, 'songs')).find(x => x.title === 'Com Letra'); c.lyrics = [{ t:null, text:'Letra que já existia' }]; await T.putAll(d, 'songs', [c]); })`);
    await page.go(t.origin + '/');
    await t.check('a duração aparece ao adicionar, sem tocar', (await resumo()).musicas, ['Com Letra (10 s)', 'Existente (12 s)', 'Outra (8 s)']);

    const imp = { app:'ensaio', kind:'dados', version:1, songs:[
      { title:'Noite Nova', notes:'Tom: Lá', duration:15, transpose:2, parts:[{ t:0, name:'Intro' }, { t:4, name:'Refrão' }],
        lyrics:[{ text:'Acende a fogueira', t:1, chords:[{ i:0, c:'A' }], marks:[{ a:0, b:6, k:'y' }] }, { text:'Que a noite é de festa', t:5 }] },
      { title:'Luz da Manhã', notes:'', duration:12, lyrics:[{ text:'Acordei com a luz da manhã', t:2 }] },
      { title:'Auto Teste', notes:'', lyrics:[{ text:'Liga sozinho pelo nome' }] } ],
      playlists:[{ name:'Show', songs:['Existente', 'Noite Nova', 'Luz da Manhã', 'Outra'] }] };
    await ev(`(async()=>{ await T.give('#dataFile', T.jsonFile(${JSON.stringify(imp)})); T.click('#sheet [data-m=ok]'); await T.sleep(900); T.$('#main').scrollTop = 9999; await T.sleep(300); })()`);
    await t.check('"Esperando o áudio" com botão em cada letra', await ev(`[...document.querySelectorAll('.pending-row')].map(r => r.querySelector('.pr-t').textContent + ' [' + r.querySelector('button').textContent + ']')`),
      ['Auto Teste [Escolher áudio]', 'Luz da Manhã [Escolher áudio]', 'Noite Nova [Escolher áudio]']);

    await ev(`(async()=>{ [...document.querySelectorAll('.pending-row')].find(r => r.textContent.includes('Noite Nova')).querySelector('button').click(); await T.sleep(200); await T.give('#linkFile', T.wav('faixa_07 (ao vivo).wav', 15), 2000); })()`);
    await t.check('Escolher áudio com outro nome: aviso', await ev(`T.toast()`), 'Letra de “Noite Nova” ligada a “faixa_07 (ao vivo).wav”');
    let r = await resumo();
    await t.check('a música entra com o título importado e na posição certa da playlist', { musicas:r.musicas, esperando:r.esperando, playlist:r.playlist },
      { musicas:['Com Letra (10 s)', 'Existente (12 s)', 'Noite Nova (15 s)', 'Outra (8 s)'], esperando:['Auto Teste', 'Luz da Manhã'], playlist:['Show: Existente, Noite Nova, Outra | esperando: Luz da Manhã'] });
    const nn = await ev(`T.song('Noite Nova')`);
    await t.check('recebe letra, cifras, marcas, partes, tom e observações', { notas:nn.notes, tom:nn.transpose, partes:nn.parts.length, verso:nn.lyrics[0] },
      { notas:'Tom: Lá', tom:2, partes:2, verso:{ text:'Acende a fogueira', t:1, chords:[{ i:0, c:'A' }], marks:[{ a:0, b:6, k:'y' }] } });

    await menu('Outra', 'Usar letra importada');
    await t.check('"Usar letra importada…" lista as letras esperando', await ev(`[...document.querySelectorAll('#sheet .act')].map(x => x.textContent)`), ['Auto Teste', 'Luz da Manhã', 'Cancelar']);
    await ev(`(async()=>{ T.act('Luz da Manhã'); await T.sleep(800); })()`);
    r = await resumo();
    await t.check('música sem letra recebe sem perguntar e não duplica na playlist', { aviso: await ev(`T.toast()`), playlist:r.playlist, esperando:r.esperando },
      { aviso:'“Luz da Manhã” recebeu a letra importada', playlist:['Show: Existente, Noite Nova, Luz da Manhã'], esperando:['Auto Teste'] });

    const imp2 = { app:'ensaio', kind:'dados', version:1, songs:[{ title:'Letra Nova', notes:'', lyrics:[{ text:'Outra letra' }] }], playlists:[] };
    await ev(`(async()=>{ await T.give('#dataFile', T.jsonFile(${JSON.stringify(imp2)})); T.click('#sheet [data-m=ok]'); await T.sleep(900); })()`);
    await menu('Com Letra', 'Usar letra importada');
    await ev(`(async()=>{ T.act('Letra Nova'); await T.sleep(600); })()`);
    await t.check('música com letra: pede confirmação', await ev(`T.$('#sheet h2').textContent`), x => x.startsWith('O que “Com Letra” tem hoje'));
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(400); })()`);
    await t.check('Cancelar mantém a letra', (await ev(`T.song('Com Letra')`)).lyrics.map(l => l.text), ['Letra que já existia']);

    await ev(`(async()=>{ await T.openSong('Noite Nova'); T.click('#pEdit'); await T.sleep(550); T.act('Trocar o áudio'); await T.sleep(200); await T.give('#swapFile', T.wav('certo.wav', 25), 1400); })()`);
    const sw = await ev(`(async()=>{ const s = await T.song('Noite Nova'); return { tamanho: s.size, duracao: Math.round(s.duration), player: Math.round(__a.duration), letra: s.lyrics.length, partes: s.parts.length, tom: s.transpose, aviso: T.toast() }; })()`);
    await t.check('Trocar o áudio: tamanho e duração novos, tudo o mais mantido, aviso da duração', sw,
      { tamanho:200044, duracao:25, player:25, letra:2, partes:2, tom:2, aviso:'Áudio trocado. A duração mudou (0:15 → 0:25): confira os tempos em Sincronizar → Ajustar tempos.' });
    await ev(`(async()=>{ await __a.play().catch(()=>{}); await T.sleep(1800); })()`);
    await t.check('o player toca o áudio novo', await ev(`({ tocando: T.playing(), andou: __a.currentTime > 0.5 })`), { tocando:true, andou:true });
    await ev(`(async()=>{ __a.pause(); T.click('#pClose'); await T.sleep(300); await T.addFiles([['Auto_Teste.wav', 6]]); })()`);
    await t.check('áudio com o mesmo nome continua ligando sozinho', { aviso: await ev(`T.toast()`), esperando:(await resumo()).esperando }, { aviso:'Música adicionada. 1 recebeu a letra importada', esperando:['Letra Nova'] });
  }
};
