// Para o regente: anotações por naipe, notas iniciais (diapasão) e pacote de ensaio (.zip com áudios)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './lib/harness.mjs';

/* Lê um ZIP e confere assinatura e CRC de cada arquivo */
function readZip(buf){
  let e = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('sem fim de diretório');
  const n = buf.readUInt16LE(e + 10), files = {};
  let p = buf.readUInt32LE(e + 16);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('diretório central inválido');
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28),
      xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nlen);
    if (buf.readUInt32LE(off) !== 0x04034b50) throw new Error('cabeçalho local inválido');
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    let data = buf.subarray(start, start + csize);
    if (method === 8) data = zlib.inflateRawSync(data);
    files[name] = { method, size:data.length, crcOk: zlib.crc32(data) === crc, data };
    p += 46 + nlen + xlen + clen;
  }
  return files;
}
/* Recompacta com deflate, como faria um descompactador qualquer */
function deflateZip(files){
  const parts = [], central = []; let off = 0;
  for (const [name, f] of Object.entries(files)) {
    const nm = Buffer.from(name), comp = zlib.deflateRawSync(f.data), crc = zlib.crc32(f.data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(f.data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, comp); central.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
function pitchFns(){
  const src = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8'), g = re => re.exec(src)[0];
  return new Function([g(/var PITCH_NAMES = [^\n]*/), g(/var PITCH_RE = [^\n]*/), g(/function pitchLabel\(n\)\{[^\n]*\}/), g(/function pitchFreq\(n\)\{[\s\S]*?\n\}/)].join('\n') + '\nreturn { pitchLabel, pitchFreq };')();
}

export default {
  name: 'Para o regente',
  async run(t, page){
    const ev = e => page.ev(e);
    const { pitchLabel, pitchFreq } = pitchFns();
    await t.check('notas: nomes e frequências (Lá4 = 440 Hz)', ['A4', 'C4', 'F#3', 'D3', 'C6'].map(n => pitchLabel(n) + ' ' + pitchFreq(n).toFixed(2)), ['Lá4 440.00', 'Dó4 261.63', 'Fá♯3 185.00', 'Ré3 146.83', 'Dó6 1046.50']);

    await ev(`(async()=>{ await T.addFiles([['Ave Maria - Soprano.wav', 10], ['Ave Maria (Contralto).wav', 11], ['Ave_Maria_Tenor.wav', 12], ['Ave Maria - Baixo.wav', 13], ['Outra.wav', 8]], 900); T.click('#sheet [data-m=ok]'); await T.sleep(4500); })()`);
    await ev(`T.idb(async d => { const ss = await T.getAll(d, 'songs'), s = ss.find(x => x.title === 'Ave Maria'), o = ss.find(x => x.title === 'Outra');
      s.lyrics = [{ t:1, text:'Ave Maria, gratia plena', chords:[{ i:0, c:'D' }], marks:[{ a:0, b:9, k:'y' }] }, { t:4, text:'Dominus tecum' }, { t:7, text:'Benedicta tu in mulieribus' }];
      s.parts = [{ t:0, name:'Intro' }, { t:3, name:'Verso' }]; s.notes = 'Contraltos entram no compasso 5';
      await T.putAll(d, 'songs', [s]); await T.putAll(d, 'playlists', [{ id:'plx', name:'Concerto de Natal', songIds:[s.id, o.id] }]); });
      localStorage.setItem('ensaio-marks', JSON.stringify({ y:'Todos' }));`);
    await page.go(t.origin + '/');

    /* Anotações por naipe */
    const vn = () => ev(`[...T.line(1).querySelectorAll('.lnote.vn')].map(x => x.textContent + (x.classList.contains('mine') ? ' [meu]' : ''))`);
    await ev(`(async()=>{ await T.openSong('Ave Maria'); __a.pause(); await T.hold(T.line(1));
      const add = async (k, v) => { T.click('#sheet [data-vnadd]'); await T.sleep(150); const r = [...document.querySelectorAll('#vnList .vn-row')].pop(); r.querySelector('.vn-k').value = k; r.querySelector('.vn-t').value = v; };
      await add('Tenor', 'respirar aqui'); await add('Soprano', 'piano, sem crescer'); await add('Baixo', 'x');
      [...document.querySelectorAll('#vnList .vn-row')].pop().querySelector('[data-vndel]').click(); await T.sleep(100); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('anotações por naipe salvas (a removida não entra)', (await ev(`T.song('Ave Maria')`)).lyrics[1].vnotes, [{ k:'Tenor', text:'respirar aqui' }, { k:'Soprano', text:'piano, sem crescer' }]);
    await ev(`(async()=>{ localStorage.setItem('ensaio-naipe', 'Tenor'); T.click('#pClose'); await T.sleep(300); await T.openSong('Ave Maria'); __a.pause(); })()`);
    await t.check('Meu naipe = Tenor: a minha fica destacada', await vn(), ['Tenor: respirar aqui [meu]', 'Soprano: piano, sem crescer']);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Esconder anotações de outros naipes'); await T.sleep(400); })()`);
    await t.check('esconder as anotações dos outros naipes', await vn(), ['Tenor: respirar aqui [meu]']);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Mostrar anotações de outros naipes'); await T.sleep(400); T.click('#pEdit'); await T.sleep(550); T.act('Editar letra'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('salvar a letra inteira mantém as anotações por naipe', (await ev(`T.song('Ave Maria')`)).lyrics[1].vnotes.length, 2);

    /* Notas iniciais */
    await t.check('sem notas: o diapasão fica escondido', await ev(`T.$('#pPitch').hidden`), true);
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Notas iniciais por naipe'); await T.sleep(550);
      const set = (k, v) => { T.$('#sheet select[data-pk="' + k + '"]').value = v; }; set('Soprano', 'D4'); set('Contralto', 'A3'); set('Tenor', 'F#3'); set('Baixo', 'D3');
      T.$('#sheet [data-pplay="Tenor"]').click(); await T.sleep(300); T.click('#sheet [data-m=ok]'); await T.sleep(500); })()`);
    await t.check('notas salvas e o diapasão aparece', { notas:(await ev(`T.song('Ave Maria')`)).pitches.map(p => p.k + ' ' + p.n), botao: await ev(`!T.$('#pPitch').hidden`) }, { notas:['Soprano D4', 'Contralto A3', 'Tenor F#3', 'Baixo D3'], botao:true });
    await ev(`(async()=>{ T.click('#pPitch'); await T.sleep(600); })()`);
    await t.check('diapasão: minha nota em destaque, todas e cada naipe', await ev(`[...document.querySelectorAll('#sheet .pitch-big, #sheet .pitch-b')].map(x => x.textContent)`), ['▶ Minha nota (Tenor): Fá♯3', '▶ Todas, uma a uma, e o acorde', 'SopranoRé4', 'ContraltoLá3', 'TenorFá♯3', 'BaixoRé3']);
    await ev(`(async()=>{ T.$('#sheet .pitch-big').click(); await T.sleep(300); T.$('#sheet [data-pall]').click(); await T.sleep(300); T.click('#sheet [data-m=x]'); await T.sleep(300); T.click('#pStage'); await T.sleep(700); })()`);
    await t.check('o diapasão também aparece no modo palco', await ev(`!T.$('#stPitch').hidden`), true);
    await ev(`(async()=>{ T.click('#stExit'); await T.sleep(500); T.click('#pClose'); await T.sleep(300); })()`);

    /* Pacote de ensaio */
    await ev(`(async()=>{ T.click('[data-v=playlists]'); await T.sleep(300); T.click('[data-act=openpl]'); await T.sleep(400); T.click('[data-act=plmore]'); await T.sleep(550); T.act('Enviar pacote'); await T.sleep(2500); })()`);
    await t.check('pacote pronto', await ev(`T.$('#sheet h2').textContent`), 'Pacote de ensaio pronto');
    await ev(`(async()=>{ T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const b64 = await ev(`(async()=>{ const b = T.lastBlob(/zip/); return b ? T.b64(b) : ''; })()`);
    const zip = Buffer.from(b64, 'base64');
    fs.mkdirSync(t.out, { recursive:true }); fs.writeFileSync(path.join(t.out, 'pacote.zip'), zip);
    const files = readZip(zip), json = JSON.parse(files['ensaio.json'].data.toString('utf8'));
    await t.check('o .zip é válido: arquivos e CRC conferem', Object.entries(files).map(([n, f]) => n + (f.crcOk ? '' : ' (CRC errado)')), ['ensaio.json', 'audio/1-1.wav', 'audio/1-2.wav', 'audio/1-3.wav', 'audio/1-4.wav', 'audio/2-1.wav']);
    await t.check('ensaio.json: tipo, playlist e versões', { kind:json.kind, playlist:json.playlist, audios:json.songs[0].audio.map(a => a.name), notas:json.songs[0].pitches.length, naipe:json.songs[0].lyrics[1].vnotes.length },
      { kind:'pacote', playlist:{ name:'Concerto de Natal', songs:['Ave Maria', 'Outra'] }, audios:['Soprano', 'Contralto', 'Tenor', 'Baixo'], notas:4, naipe:2 });

    /* aparelho zerado do coralista */
    await ev(`(async()=>{ localStorage.clear(); await new Promise(r => { const q = indexedDB.deleteDatabase('ensaio'); q.onsuccess = q.onerror = q.onblocked = r; }); })()`);
    await page.go(t.origin + '/');
    await t.check('aparelho zerado', await ev(`(async()=>({ musicas: (await T.db()).songs.length, audios: (await T.audioKeys()).length }))()`), { musicas:0, audios:0 });
    const importZip = (data, name) => ev(`(async()=>{ await T.give('#dataFile', T.fromB64(${JSON.stringify(data.toString('base64'))}, ${JSON.stringify(name)}, 'application/zip'), 1500); })()`);
    await importZip(zip, 'Ensaio - Concerto de Natal.zip');
    await t.check('resumo antes de importar', await ev(`[...document.querySelectorAll('#sheet li')].map(x => x.textContent)`),
      ['2 músicas com 5 gravações (menos de 1 MB), prontas para estudar: letra, partes, cifras, anotações e notas iniciais.', 'A playlist Concerto de Natal será criada com a ordem do pacote.']);
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(4000); })()`);
    const after = await ev(`(async()=>{ const d = await T.db(); return { tela: T.$('#hdr h1').textContent, musicas: d.songs.map(s => s.title + ':' + ((s.versions || []).map(v => v.name).join('/') || '1') + ':' + (s.pitches || []).length + ':' + (s.parts || []).length).sort(), audios: (await T.audioKeys()).length, cores: localStorage.getItem('ensaio-marks') }; })()`);
    await t.check('importou: playlist aberta, músicas, versões, notas, partes e cores', after, { tela:'Concerto de Natal', musicas:['Ave Maria:Soprano/Contralto/Tenor/Baixo:4:2', 'Outra:1:0:0'], audios:5, cores:'{"y":"Todos"}' });
    await ev(`(async()=>{ localStorage.setItem('ensaio-naipe', 'Contralto'); T.click('[data-act=plplay]'); await T.sleep(1500); if (!T.$('#player.open')) { T.click('.mini-open'); await T.sleep(700); } })()`);
    await t.check('o coralista (Contralto) toca: abre na versão dele', await ev(`({ versao: T.$('#versions .ver-chip.on').textContent, duracao: Math.round(__a.duration), tocando: T.playing() })`), { versao:'Contralto', duracao:11, tocando:true });
    await ev(`(async()=>{ __a.pause(); T.click('#pClose'); await T.sleep(300); })()`);
    await importZip(zip, 'p.zip');
    await t.check('reimportar: avisa que substitui', await ev(`[...document.querySelectorAll('#sheet li')].map(x => x.textContent)[1]`), '2 já estão no aparelho: letra, anotações e gravações serão substituídas pelas do pacote.');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(4000); })()`);
    await t.check('reimportar não duplica músicas nem áudios', await ev(`(async()=>{ const d = await T.db(); return { musicas: d.songs.length, audios: (await T.audioKeys()).length, playlists: d.playlists.map(p => p.name + ' (' + p.songIds.length + ')') }; })()`), { musicas:2, audios:5, playlists:['Concerto de Natal (2)'] });

    await ev(`(async()=>{ await new Promise(r => { const q = indexedDB.deleteDatabase('ensaio'); q.onsuccess = q.onerror = q.onblocked = r; }); })()`);
    await page.go(t.origin + '/');
    await importZip(deflateZip(files), 'recompactado.zip');
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(4000); })()`);
    await t.check('pacote recompactado com deflate também importa', await ev(`(async()=> (await T.db()).songs.map(s => s.title + ' ' + ((s.versions || []).length || 1)).sort())()`), ['Ave Maria 4', 'Outra 1']);
  }
};
