// Internet ruim: se o Google Fonts não responder, o app e o tutorial abrem mesmo assim (com a fonte do sistema)
export default {
  name: 'Internet ruim',
  async run(t, page){
    const opens = async (path, sel) => {
      await page.cdp('Page.navigate', { url: t.origin + path });
      const t0 = Date.now();
      while (Date.now() - t0 < 6000) {
        try { if (await page.ev(sel)) return Date.now() - t0; } catch(e){}
        await new Promise(r => setTimeout(r, 100));
      }
      return null;
    };
    /* como na primeira visita: sem cache do navegador, sem service worker e sem dados guardados */
    await page.cdp('Page.navigate', { url:'about:blank' });
    await page.cdp('Network.clearBrowserCache');
    await page.cdp('Storage.clearDataForOrigin', { origin:t.origin, storageTypes:'all' });
    /* segura, sem responder, todo pedido ao Google Fonts */
    await page.cdp('Fetch.enable', { patterns: [{ urlPattern:'*fonts.googleapis.com*' }, { urlPattern:'*fonts.gstatic.com*' }] });
    await t.check('com o Google Fonts travado, o app abre em menos de 3 s', await opens('/', `document.querySelector('#hdr').children.length > 0`), ms => ms != null && ms < 3000);
    await t.check('… e funciona: adicionar música', await page.ev(`(async()=>{ await T.addFiles(['Teste.wav']); return [...document.querySelectorAll('#libList .t')].map(x => x.textContent); })()`), ['Teste']);
    await t.check('com o Google Fonts travado, o tutorial abre em menos de 3 s', await opens('/tutorial.html', `document.querySelectorAll('.tut-sec').length > 0 && document.readyState !== 'loading'`), ms => ms != null && ms < 3000);
    await page.cdp('Fetch.disable');
  }
};
