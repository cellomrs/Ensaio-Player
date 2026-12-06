// Gravar voz: o microfone (falso, do Chrome de teste) grava por cima da base e vira uma faixa do mixer
export default {
  name: 'Gravar voz',
  async run(t, page){
    const ev = e => page.ev(e);
    await ev(`localStorage.setItem('ensaio-naipe', 'Tenor')`);
    await ev(`T.addFiles([['Solo.wav', 30]])`);
    await ev(`(async()=>{ await T.openSong('Solo'); __a.pause(); __a.currentTime = 5; await T.sleep(300); })()`);
    const song = () => ev(`T.song('Solo')`);
    const extras = `__as.filter(x => x.dataset && x.dataset.mixv && x.dataset.mixv !== 'preview' && x.getAttribute('src'))`;
    const abrirGravar = () => ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Gravar voz'); await T.sleep(550); })()`);
    const gravar = (seg, fim = `T.click('#rStop')`) => ev(`(async()=>{ T.click('#sheet [data-m=go]'); await T.sleep(3600 + ${seg * 1000}); ${fim}; for (let i = 0; i < 40 && !(T.$('#sheet h2') || {}).textContent?.startsWith('Gravação'); i++) await T.sleep(150); await T.sleep(600); })()`);

    await abrirGravar();
    await t.check('janela Gravar voz: nome do meu naipe, começar daqui, aviso do fone', await ev(`({ nome: T.$('#recName').value, opcoes: [...document.querySelectorAll('#sheet .rec-opt')].map(x => x.textContent.trim() + (x.querySelector('input').checked ? ' ✓' : '')), fone: T.$('#sheet .rec-warn').textContent.startsWith('Use fone com fio') })`),
      { nome:'Tenor', opcoes:['Do começo da música', 'Daqui (0:05) ✓'], fone:true });
    await ev(`(async()=>{ T.click('#sheet [data-m=go]'); await T.sleep(700); })()`);
    await t.check('contagem: a barra de gravação toma o lugar das ferramentas', await ev(`({ barra: !T.$('#recBar').hidden, ferramentas: T.$('#tools').hidden, texto: T.$('#rTime').textContent })`), x => x.barra && x.ferramentas && /^Começa em [321]…$/.test(x.texto));
    await ev(`(async()=>{ await T.sleep(3300); })()`);
    await t.check('gravando: a base toca a partir de 0:05', await ev(`({ texto: T.$('#rTime').textContent, tocando: T.playing(), pos: T.pos() })`), x => x.texto.startsWith('Gravando') && x.tocando && x.pos >= 5 && x.pos < 6.5);
    await ev(`(async()=>{ await T.sleep(2500); T.click('#rStop'); for (let i = 0; i < 40 && !(T.$('#sheet h2') || {}).textContent?.startsWith('Gravação'); i++) await T.sleep(150); await T.sleep(600); })()`);
    await t.check('Parar: a base para e abre a revisão', await ev(`({ titulo: T.$('#sheet h2').textContent, texto: T.$('#sheet p').textContent, tocando: T.playing(), barra: T.$('#recBar').hidden })`),
      x => x.titulo === 'Gravação: Tenor' && /gravados a partir de 0:05/.test(x.texto) && !x.tocando && x.barra);
    const lat0 = await ev(`parseInt(T.$('#recLatV').textContent)`);
    await ev(`(async()=>{ T.click('#sheet [data-lat="0.05"]'); await T.sleep(100); T.click('#sheet [data-lat="-0.01"]'); await T.sleep(100); })()`);
    await t.check('atraso: +50 e −10 ms', await ev(`parseInt(T.$('#recLatV').textContent)`), lat0 + 40);
    await ev(`(async()=>{ T.click('#sheet [data-m=play]'); await T.sleep(1800); })()`);
    await t.check('Ouvir junto: a prévia toca a partir de 0:04, junto com a base', await ev(`(()=>{ const p = __as.find(x => x.dataset && x.dataset.mixv === 'preview' && x.getAttribute('src')); return { base: __a.currentTime, previa: p && !p.paused, botao: T.$('#sheet [data-m=play]').textContent }; })()`),
      x => x.previa && x.base > 5 && x.botao === '❚❚ Pausar');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(1500); })()`);
    let s = await song();
    const g = (s.versions || [])[1] || {};
    const tipo = await ev(`T.idb(d => new Promise(r => { const q = d.transaction('audio').objectStore('audio').get(${JSON.stringify(g.id || '')}); q.onsuccess = () => r(q.result && q.result.type); }))`);
    await t.check('Salvar: vira a versão "Tenor", em WAV, começando um pouco antes de 0:05 (descontado o atraso)', { nomes: s.versions.map(v => v.name), tipo, at: g.at, dur: g.duration, latencia: await ev(`localStorage.getItem('ensaio-latencia')`) },
      x => x.nomes.join() === 'Original,Tenor' && x.tipo === 'audio/wav' && x.at > 3.5 && x.at < 5 && x.dur > 1.5 && x.dur < 5 && Math.round(x.latencia * 1000) === lat0 + 40);
    await t.check('… e o mixer liga com a gravação', { mixer: s.mix && s.mix.on, extras: await ev(`${extras}.length`), chips: await ev(`[...document.querySelectorAll('#versions .ver-chip:not(.edit)')].map(x => x.textContent)`) },
      { mixer:true, extras:1, chips:['Mixer', 'Original', 'Tenor'] });

    await ev(`(async()=>{ __a.currentTime = 2; await __a.play(); await T.sleep(600); })()`);
    await t.check('antes do começo da gravação, a faixa dela espera', await ev(`${extras}[0].paused`), true);
    await ev(`(async()=>{ await T.sleep(${Math.ceil((g.at - 2) * 1000) + 1500}); })()`);
    await t.check('depois do começo, ela toca alinhada (posição = base − começo)', await ev(`(()=>{ const x = ${extras}[0]; return { tocando: !x.paused, dif: Math.abs(x.currentTime - (__a.currentTime - ${g.at})) }; })()`), x => x.tocando && x.dif < 0.15);
    await ev(`(async()=>{ __a.pause(); await T.key('v'); await T.sleep(800); })()`);
    s = await song();
    await t.check('tecla V passa pela gravação: ela toca sozinha no mixer, com a base de relógio', { mixer: s.mix.on, solo: s.mix.t[g.id] && s.mix.t[g.id].s }, { mixer:true, solo:true });
    await ev(`(async()=>{ await T.key('v'); await T.sleep(800); })()`);
    await t.check('tecla V de novo: volta para a base, sem mixer', { mixer: (await song()).mix.on, chip: await ev(`T.$('#versions .ver-chip.on:not([data-mixer])').textContent`) }, { mixer:false, chip:'Original' });
    await ev(`(async()=>{ [...document.querySelectorAll('#versions .ver-chip')].find(x => x.textContent === 'Tenor').click(); await T.sleep(1000); })()`);
    s = await song();
    await t.check('tocar no chip da gravação: liga o mixer com ela sozinha (solo)', { mixer: s.mix.on, solo: s.mix.t[g.id], base: await ev(`T.$('#versions .ver-chip[data-vid="' + ${JSON.stringify(s.id)} + '"]').getAttribute('aria-pressed')`) }, { mixer:true, solo:{ s:true }, base:'false' });

    const nAudios = async () => (await ev(`T.audioKeys()`)).length;
    const antes = await nAudios();
    await ev(`(async()=>{ __a.currentTime = 1; await T.sleep(200); })()`);
    await abrirGravar();
    await ev(`(async()=>{ T.click('#sheet [data-m=go]'); await T.sleep(800); T.click('#rCancel'); await T.sleep(400); })()`);
    await t.check('Cancelar na contagem: nada gravado, ferramentas de volta', { barra: await ev(`T.$('#recBar').hidden`), ferramentas: await ev(`!T.$('#tools').hidden`), aviso: await ev(`T.toast()`), audios: await nAudios() }, { barra:true, ferramentas:true, aviso:'Gravação cancelada', audios:antes });
    await abrirGravar();
    await gravar(2, `__a.pause()`);
    await t.check('pausar a música durante a gravação também para e abre a revisão', await ev(`T.$('#sheet h2').textContent`), 'Gravação: Tenor');
    await ev(`(async()=>{ T.click('#sheet [data-m=del]'); await T.sleep(500); })()`);
    await t.check('Descartar: nada novo no aparelho', { audios: await nAudios(), versoes: (await song()).versions.length, aviso: await ev(`T.toast()`) }, { audios:antes, versoes:2, aviso:'Gravação descartada' });
    await abrirGravar();
    await gravar(1.5);
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(1500); })()`);
    await t.check('segunda gravação do mesmo naipe vira "Tenor 2"', (await song()).versions.map(v => v.name), ['Original', 'Tenor', 'Tenor 2']);

    /* Pacote de ensaio: as gravações vão junto, com o ponto onde começam */
    await ev(`(async()=>{ await T.give('#dataFile', T.jsonFile({ app:'ensaio', kind:'dados', version:1, songs:[], playlists:[{ name:'Coro', songs:['Solo'] }] })); T.click('#sheet [data-m=ok]'); await T.sleep(800); })()`);
    const ats = (await song()).versions.map(v => v.at || 0);
    await ev(`(async()=>{ T.click('#pClose'); await T.sleep(300); T.click('[data-v=playlists]'); await T.sleep(300); T.click('[data-act=openpl]'); await T.sleep(400); T.click('[data-act=plmore]'); await T.sleep(550); T.act('Enviar pacote'); await T.sleep(3000); T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const b64 = await ev(`(async()=>{ const b = T.lastBlob(/zip/); return b ? T.b64(b) : ''; })()`);
    await ev(`(async()=>{ localStorage.clear(); await new Promise(r => { const q = indexedDB.deleteDatabase('ensaio'); q.onsuccess = q.onerror = q.onblocked = r; }); })()`);
    await page.go(t.origin + '/');
    await ev(`(async()=>{ await T.give('#dataFile', T.fromB64(${JSON.stringify(b64)}, 'Ensaio - Coro.zip', 'application/zip'), 1500); T.click('#sheet [data-m=ok]'); await T.sleep(2500); })()`);
    s = await song();
    await t.check('pacote → outro aparelho: as gravações chegam com o mesmo começo', { nomes: s && s.versions.map(v => v.name), at: s && s.versions.map(v => v.at || 0) }, { nomes:['Original', 'Tenor', 'Tenor 2'], at:ats });
  }
};
