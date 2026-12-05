// Versões por naipe (kits do coral): reconhecer o naipe no nome, agrupar, trocar de voz no mesmo ponto, Meu naipe, gerenciar
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/harness.mjs';

/* Funções puras do app.js, testadas direto no Node */
function loadNaipeFns(){
  const src = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const grab = re => { const m = re.exec(src); if (!m) throw new Error('não achei ' + re); return m[0]; };
  const code = [ /function normTitle\(t\)\{[^\n]*\}/, /var NAIPE_RANK = [^\n]*/, /var NAIPE_TOKEN = [^\n]*/, /function naipeKey\(name\)\{[\s\S]*?\n\}/,
    /function naipeRank\(name\)\{[^\n]*\}/, /function prettyNaipe\(w\)\{[\s\S]*?\n\}/, /function splitNaipe\(fileName\)\{[\s\S]*?\n\}/ ].map(grab).join('\n');
  return new Function(code + '\nreturn { splitNaipe, naipeKey, naipeRank };')();
}

export default {
  name: 'Versões por naipe',
  async run(t, page){
    const ev = e => page.ev(e);
    const { splitNaipe } = loadNaipeFns();
    const table = { 'Ave Maria - Soprano.mp3':'Ave Maria|Soprano', 'Ave Maria (Contralto).mp3':'Ave Maria|Contralto', 'Ave_Maria_Tenor.mp3':'Ave Maria|Tenor',
      'Contralto - Ave Maria.mp3':'Ave Maria|Contralto', '[Tenor 2] Ave Maria.mp3':'Ave Maria|Tenor 2', 'Ave Maria Soprano 1.mp3':'Ave Maria|Soprano 1',
      'Ave Maria - Mezzo-soprano.mp3':'Ave Maria|Mezzo', 'Ave Maria - Barítono.mp3':'Ave Maria|Barítono', 'Ave Maria (Alto).mp3':'Ave Maria|Contralto',
      'Ave Maria - Bass.mp3':'Ave Maria|Baixo', 'Piano Man.mp3':'-', 'Alto da Serra.mp3':'-', 'Tenor.mp3':'-', 'Estrada de Terra.mp3':'-' };
    const got = {}; Object.keys(table).forEach(n => { const r = splitNaipe(n); got[n] = r.naipe ? r.base + '|' + r.naipe : '-'; });
    await t.check('reconhece o naipe no nome do arquivo (e não confunde títulos comuns)', got, table);

    const vers = tl => ev(`(async()=>{ const s = await T.song(${JSON.stringify(tl)}); return s ? (s.versions || []).map(v => v.name + ' ' + Math.round(v.id === s.id ? s.duration : v.duration)) : null; })()`);
    const st = () => ev(`({ versao: (T.$('#versions .ver-chip.on') || {}).textContent, pos: T.pos(), tocando: T.playing(), duracao: Math.round(__a.duration || 0) })`);
    await ev(`T.addFiles([['Ave Maria - Soprano.wav', 10], ['Ave Maria (Contralto).wav', 11], ['Ave_Maria_Tenor.wav', 12], ['Ave Maria - Baixo.wav', 13], ['Outra.wav', 8]], 900)`);
    await t.check('pergunta se agrupa o kit', await ev(`[...document.querySelectorAll('#sheet .kit-list li')].map(x => x.textContent)`), ['Ave Maria: Soprano, Contralto, Tenor, Baixo']);
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(4000); })()`);
    await t.check('Agrupar: 1 música com 4 versões, mais a outra', { musicas:(await ev(`T.db()`)).songs.map(s => s.title).sort(), versoes: await vers('Ave Maria'), audios:(await ev(`T.audioKeys()`)).length },
      { musicas:['Ave Maria', 'Outra'], versoes:['Soprano 10', 'Contralto 11', 'Tenor 12', 'Baixo 13'], audios:5 });
    await t.check('a lista mostra "4 versões"', await ev(`[...document.querySelectorAll('#libList .row .s')].map(x => x.textContent)[0]`), '0:10, 4 versões, sem letra');

    await ev(`(async()=>{ await T.addFiles([['Salve Rainha - Soprano.wav', 6], ['Salve Rainha - Tenor.wav', 6]], 900); T.click('#sheet [data-m=sep]'); await T.sleep(2500); })()`);
    await t.check('"Adicionar separadas" cria músicas separadas', (await ev(`T.db()`)).songs.map(s => s.title).sort(), ['Ave Maria', 'Outra', 'Salve Rainha - Soprano', 'Salve Rainha - Tenor']);
    await ev(`T.addFiles([['Ave Maria - Piano.wav', 14]], 900)`);
    await t.check('um arquivo do kit de uma música que já existe também pergunta', await ev(`[...document.querySelectorAll('#sheet .kit-list li')].map(x => x.textContent)`), ['Ave Maria: Piano (entram na música que já existe)']);
    await ev(`(async()=>{ T.click('#sheet [data-m=ok]'); await T.sleep(1800); })()`);
    await t.check('entra como versão da música existente', await vers('Ave Maria'), ['Soprano 10', 'Contralto 11', 'Tenor 12', 'Baixo 13', 'Piano 14']);

    await ev(`T.idb(async d => { const s = (await T.getAll(d, 'songs')).find(x => x.title === 'Ave Maria'); s.lyrics = [{ t:1, text:'Ave Maria, gratia plena' }, { t:4, text:'Dominus tecum' }, { t:7, text:'Benedicta tu' }]; s.parts = [{ t:0, name:'Intro' }, { t:3, name:'Verso' }, { t:6, name:'Refrão' }]; await T.putAll(d, 'songs', [s]); })`);
    await page.go(t.origin + '/');
    await ev(`T.openSong('Ave Maria')`);
    await t.check('player mostra o Mixer e os botões de versão', await ev(`[...document.querySelectorAll('#versions .ver-chip')].map(x => x.textContent + (x.classList.contains('on') ? ' ✓' : ''))`), ['Mixer', 'Soprano ✓', 'Contralto', 'Tenor', 'Baixo', 'Piano', '⋯']);
    await ev(`(async()=>{ __a.currentTime = 6.5; await __a.play().catch(()=>{}); await T.sleep(400); [...document.querySelectorAll('#versions .ver-chip')].find(x => x.textContent === 'Tenor').click(); await T.sleep(1200); })()`);
    await t.check('trocar para Tenor tocando: continua do mesmo ponto, no áudio do Tenor', await st(), x => x.versao === 'Tenor' && x.tocando && x.duracao === 12 && x.pos >= 6.4 && x.pos < 9);
    await ev(`(async()=>{ await T.hold(document.querySelectorAll('#parts .part-chip[data-k]')[2]); T.act('Repetir esta parte'); await T.sleep(400); await T.key('v', null, 900); })()`);
    await t.check('tecla V: próxima versão, e a repetição da parte continua', { ...(await st()), ab: await ev(`T.$('#bLoop').textContent`), chip: await ev(`(T.$('#parts .part-chip.looping .pn') || {}).textContent`) }, x => x.versao === 'Baixo' && x.duracao === 13 && x.tocando && x.ab === 'A–B ✓' && x.chip === 'Refrão');
    await ev(`(async()=>{ T.click('#bLoop'); __a.pause(); T.click('#pEdit'); await T.sleep(550); T.act('Versões (naipe)'); await T.sleep(550);
      const sel = T.$('#naipeSel'); sel.value = 'Contralto'; sel.dispatchEvent(new Event('change', { bubbles:true })); await T.sleep(400); })()`);
    await t.check('janela de versões marca o meu naipe', await ev(`[...document.querySelectorAll('#sheet .ver-row b')].map(x => x.textContent)`), ['Soprano', 'Contralto meu naipe', 'Tenor', 'Baixo', 'Piano']);
    await ev(`(async()=>{ T.click('#sheet [data-m=x]'); await T.sleep(300); await T.openSong('Outra'); await T.openSong('Ave Maria'); })()`);
    await t.check('Meu naipe = Contralto: a música abre nessa versão', await st(), x => x.versao === 'Contralto' && x.duracao === 11);
    await ev(`(async()=>{ __a.pause(); await T.openSong('Outra'); __a.pause(); })()`);
    await t.check('música sem versões não mostra os botões', await ev(`T.$('#versions').hidden`), true);

    const row = n => `[...document.querySelectorAll('#sheet .ver-row')].find(r => r.querySelector('b').textContent.startsWith('${n}')).querySelector('[data-vmenu]')`;
    await ev(`(async()=>{ await T.openSong('Ave Maria'); __a.pause(); T.click('#pEdit'); await T.sleep(550); T.act('Versões (naipe)'); await T.sleep(550);
      ${row('Piano')}.click(); await T.sleep(550); T.act('Renomear'); await T.sleep(550); T.act('Outro nome'); await T.sleep(550); T.$('#askIn').value = 'Acompanhamento'; T.click('#sheet [data-m=ok]'); await T.sleep(600); })()`);
    await t.check('renomear versão', await vers('Ave Maria'), ['Soprano 10', 'Contralto 11', 'Tenor 12', 'Baixo 13', 'Acompanhamento 14']);
    await ev(`(async()=>{ ${row('Baixo')}.click(); await T.sleep(550); T.act('Trocar o áudio'); await T.sleep(200); await T.give('#swapFile', T.wav('baixo novo.wav', 16), 1400); })()`);
    await t.check('trocar o áudio de uma versão', await vers('Ave Maria'), ['Soprano 10', 'Contralto 11', 'Tenor 12', 'Baixo 16', 'Acompanhamento 14']);
    const k0 = (await ev(`T.audioKeys()`)).length;
    await ev(`(async()=>{ T.click('#pEdit'); await T.sleep(550); T.act('Versões (naipe)'); await T.sleep(550); ${row('Acompanhamento')}.click(); await T.sleep(550); T.act('Apagar versão'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(900); })()`);
    await t.check('apagar versão tira o áudio do banco', { versoes: await vers('Ave Maria'), audios:(await ev(`T.audioKeys()`)).length - k0 }, { versoes:['Soprano 10', 'Contralto 11', 'Tenor 12', 'Baixo 16'], audios:-1 });
    await ev(`(async()=>{ ${row('Soprano')}.click(); await T.sleep(550); T.act('Apagar versão'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(1200); T.click('#sheet [data-m=x]'); await T.sleep(300); })()`);
    await t.check('apagar a versão principal: a próxima assume', await vers('Ave Maria'), ['Contralto 11', 'Tenor 12', 'Baixo 16']);
    await ev(`(async()=>{ __a.currentTime = 2; await __a.play().catch(()=>{}); await T.sleep(900); })()`);
    await t.check('continua tocando', await st(), x => x.versao === 'Contralto' && x.tocando && x.pos > 2);
    await ev(`(async()=>{ __a.pause(); T.click('#pStage'); await T.sleep(800); })()`);
    await t.check('o modo palco mostra a versão', await ev(`T.$('#stNext').textContent`), x => x.includes('Contralto'));
    await ev(`(async()=>{ T.click('#stExit'); await T.sleep(500); T.click('#pClose'); await T.sleep(300); T.$('#main').scrollTop = 9999; T.click('[data-act=export]'); await T.sleep(500); T.click('#sheet [data-m=dl]'); await T.sleep(500); T.click('#sheet [data-m=x]'); await T.sleep(200); })()`);
    const exp = JSON.parse(await ev(`(async()=>{ const b = T.lastBlob(/json/); return b ? b.text() : '{}'; })()`));
    await t.check('Exportar dados leva os nomes das versões', (exp.songs || []).filter(s => s.versions).map(s => s.title + ': ' + s.versions.join(', ')), ['Ave Maria: Contralto, Tenor, Baixo']);
    const k1 = (await ev(`T.audioKeys()`)).length;
    await ev(`(async()=>{ T.$('#main').scrollTop = 0; await T.sleep(200); [...document.querySelectorAll('#libList .row')].find(r => r.querySelector('.t').textContent === 'Ave Maria').querySelector('[data-act=more]').click(); await T.sleep(550); T.act('Excluir do aparelho'); await T.sleep(550); T.click('#sheet [data-m=ok]'); await T.sleep(900); })()`);
    await t.check('excluir a música apaga o áudio de todas as versões', (await ev(`T.audioKeys()`)).length - k1, -3);
  }
};
