// Tutorial: imagens existem, abre por cima do app sem parar a música, voltar, sozinho e sem internet
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/harness.mjs';

export default {
  name: 'Tutorial',
  async run(t, page){
    const ev = e => page.ev(e);
    const html = fs.readFileSync(path.join(ROOT, 'tutorial.html'), 'utf8');
    const imgs = [...new Set([...html.matchAll(/img\/tutorial\/[^"]+/g)].map(m => m[0]))];
    await t.check('todas as imagens citadas no tutorial existem (' + imgs.length + ')', imgs.filter(f => !fs.existsSync(path.join(ROOT, f))), []);
    const ids = [...html.matchAll(/<section class="tut-sec" id="([^"]+)"/g)].map(m => m[1]);
    const toc = [...html.matchAll(/<li><a href="#([^"]+)">/g)].map(m => m[1]);
    await t.check('o sumário tem todas as seções, na ordem', toc, ids);
    await t.check('seções numeradas em sequência', [...html.matchAll(/<span class="n">(\d+)<\/span>/g)].map(m => +m[1]), ids.map((_, i) => i + 1));

    const tut = () => ev(`(()=>{ const f = T.$('#tutFrame'), d = f && f.contentDocument; return { aberto: !T.$('#tutorial').hidden, secoes: d ? d.querySelectorAll('.tut-sec').length : 0, tocando: T.playing() }; })()`);
    await ev(`(async()=>{ await T.addFiles(['Estrada_de_Terra.wav']); T.click('#libList .row-main'); await T.sleep(1200); T.click('[data-v=help]'); await T.sleep(400); T.click('.tut-link'); await T.sleep(2000); })()`);
    await t.check('abre pela Ajuda, por cima do app, com a música tocando', await tut(), { aberto:true, secoes:ids.length, tocando:true });
    /* a rolagem é suave e a página é longa (e as imagens carregam no caminho): espera a seção parar de se mexer, até 8 s */
    const topo = await ev(`(async()=>{ const d = T.$('#tutFrame').contentDocument; d.querySelector('a[href="#ferramentas"]').click();
      const y = () => Math.round(d.querySelector('#ferramentas').getBoundingClientRect().top);
      let ant = null, parado = 0;
      for (let i = 0; i < 53; i++) { await T.sleep(150); const v = y(); parado = v === ant ? parado + 1 : 0; ant = v; if (parado >= 3 && v >= 0 && v < 120) break; }
      return ant; })()`);
    await t.check('o sumário leva à seção', topo, x => x >= 0 && x < 120);
    await ev(`(async()=>{ T.$('#tutFrame').contentDocument.querySelector('#tutBack').click(); await T.sleep(800); })()`);
    await t.check('"Voltar ao app" fecha, fica na Ajuda e a música não para', { ...(await tut()), aba: await ev(`T.$('.tab[aria-current]').textContent`) }, { aberto:false, secoes:ids.length, tocando:true, aba:'Ajuda' });
    await ev(`(async()=>{ T.click('.tut-link'); await T.sleep(800); history.back(); await T.sleep(800); })()`);
    await t.check('o botão voltar do celular também fecha', (await tut()).aberto, false);

    await page.go(t.origin + '/tutorial.html', 1500);
    await t.check('tutorial.html sozinho: sem modo embutido, sem rolagem lateral', await ev(`({ embutido: document.documentElement.classList.contains('embed'), voltar: document.querySelector('#tutBack').getAttribute('href'), cabe: document.documentElement.scrollWidth <= innerWidth })`), { embutido:false, voltar:'./', cabe:true });

    await page.go(t.origin + '/', 1500); await page.go(t.origin + '/', 1000);
    await ev(`(async()=>{ T.click('[data-v=help]'); await T.sleep(300); T.click('.tut-link'); await T.sleep(1500); T.$('#tutFrame').contentDocument.querySelector('#comecar').scrollIntoView(); await T.sleep(1500); })()`);
    await page.offline(true);
    await page.go(t.origin + '/tutorial.html', 1500);
    await t.check('sem internet: o tutorial abre e mostra as imagens já vistas', await ev(`(()=>{ const i = [...document.querySelectorAll('#comecar .phone img')]; return { titulo: document.title, imagens: i.filter(x => x.complete && x.naturalWidth).length + ' de ' + i.length }; })()`), { titulo:'Tutorial do Ensaio', imagens:'2 de 2' });
    await page.go(t.origin + '/', 1200);
    await t.check('sem internet: o app continua abrindo', await ev(`T.$('h1').textContent`), 'Ensaio');
    await page.offline(false);
  }
};
