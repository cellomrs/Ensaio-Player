// Roda os testes do Ensaio no Chrome em tela de celular.
//   node tests/run.mjs              todas as suítes
//   node tests/run.mjs cifras palco só as que têm esses nomes no arquivo
//   node tests/run.mjs --ver        com o Chrome visível
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, startServer, launchChrome, closeChrome, Page, same } from './lib/harness.mjs';

const args = process.argv.slice(2);
const headed = args.includes('--ver');
const filters = args.filter(a => !a.startsWith('--'));
const DIR = path.join(ROOT, 'tests'), OUT = path.join(DIR, 'saida');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.test.mjs')).sort()
  .filter(f => !filters.length || filters.some(x => f.includes(x)));
if (!files.length) { console.error('Nenhuma suíte encontrada para: ' + filters.join(', ')); process.exit(2); }

fs.rmSync(OUT, { recursive:true, force:true }); fs.mkdirSync(OUT, { recursive:true });
const logLines = [];
function log(s){ console.log(s); logLines.push(s); }
const show = v => { const s = JSON.stringify(v); return s && s.length > 400 ? s.slice(0, 400) + '…' : s; };

let passed = 0, failed = 0;
const failures = [];
const started = Date.now();

for (const file of files) {
  const suite = (await import(pathToFileURL(path.join(DIR, file)).href)).default;
  const slug = file.replace('.test.mjs', '');
  log('\n▶ ' + suite.name + '  (' + file + ')');
  const t0 = Date.now();
  const server = await startServer();
  let chrome = null, page = null, nFail = 0;
  const t = {
    origin: server.origin, server, out: path.join(OUT, slug),
    /* Verifica um valor: esperado pode ser um valor (comparação exata) ou uma função que devolve true/false */
    async check(desc, actual, expected){
      let ok;
      try { ok = typeof expected === 'function' ? !!expected(actual) : same(actual, expected); } catch(e){ ok = false; }
      if (ok) { passed++; log('  ✓ ' + desc); return true; }
      failed++; nFail++; failures.push(suite.name + ': ' + desc);
      log('  ✗ ' + desc + '\n      obtido:   ' + show(actual) + (typeof expected === 'function' ? '' : '\n      esperado: ' + show(expected)));
      try { await page.shot(path.join(t.out, 'falha-' + nFail + '.png')); } catch(e){}
      return false;
    },
    shot: name => page.shot(path.join(t.out, name + '.png'))
  };
  try {
    chrome = await launchChrome({ headed });
    page = new Page(chrome.wsUrl); await page.open();
    t.page = page;
    await page.go(server.origin + '/');
    await suite.run(t, page);
  } catch(e) {
    failed++; nFail++; failures.push(suite.name + ': o teste parou');
    log('  ✗ o teste parou: ' + (e && e.message || e));
    try { await page.shot(path.join(t.out, 'parou.png')); } catch(_){}
  }
  if (page) await t.check('sem erros de JavaScript na página', page.errors, []);
  if (page) page.close();
  await closeChrome(chrome);
  await server.close();
  log('  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
}

log('\n' + (failed ? '✗' : '✓') + ' ' + passed + ' verificações passaram, ' + failed + ' falharam  (' + ((Date.now() - started) / 60000).toFixed(1) + ' min)');
if (failures.length) { log('\nFalhas:'); failures.forEach(f => log('  - ' + f)); log('\nPrints das falhas em tests/saida/'); }
fs.writeFileSync(path.join(OUT, 'ultimo.log'), logLines.join('\n') + '\n');
process.exit(failed ? 1 : 0);
