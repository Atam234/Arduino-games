// Pagsusuri ng lahat ng misyon: dapat PUMASA ang sagot (C++ at Python) at dapat HINDI pumasa ang panimulang code.
// Patakbuhin:  node feeder/test/missions.mjs [id ...]
import { MISSIONS, solutionOf, switchCircuit } from '../src/content.js';
import { DOJO } from '../src/dojo.js';
import { runCheck } from '../src/tester.js';

const only = process.argv.slice(2);
let fails = 0;
const fmt = r => Object.entries(r).map(([k, v]) => k + (v === true ? ' ✓' : ' ✗ ' + v)).join('\n      ');

async function check(M, parts, wires, code, lang, expectPass, label) {
  const t0 = performance.now();
  const ctx = await runCheck(M, parts, wires, code, lang, { maxWall: 120000 });
  const ms = (performance.now() - t0).toFixed(0);
  if (ctx.compileErrors) {
    const ok = !expectPass;
    if (!ok) fails++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${M.id} ${label} [${lang}] compile error: ${JSON.stringify(ctx.compileErrors[0])}`);
    return;
  }
  if (ctx.res && !ctx.res.ok) console.log(`     runtime: ${JSON.stringify(ctx.res.error)}`);
  const r = M.test.check(ctx);
  const req = M.goals.filter(g => !g.live && !g.bonus).map(g => g.id);
  const all = M.goals.filter(g => !g.live).map(g => g.id);
  const passReq = req.every(id => r[id] === true), passAll = all.every(id => r[id] === true);
  const ok = expectPass ? passAll : !passReq;
  if (!ok) fails++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${M.id} ${label} [${lang}] ${ms}ms t=${ctx.w.t.toFixed(1)} disp=${ctx.w.feed.dispensed.toFixed(0)}g cost=₱${ctx.w.stats.cost}${ctx.report ? ' report=' + JSON.stringify({ ...ctx.report, farmer: ctx.report.farmer.map(v => v.did.join('+') + '@' + Math.round(v.tod / 60)) }) : ''}`);
  if (!ok || process.env.V) console.log('      ' + fmt(r));
  if ((!ok || process.env.V) && ctx.log.length) console.log('      log: ' + ctx.log.slice(-6).map(e => `[${e.t.toFixed(1)}] ${e.msg.slice(0, 110)}`).join('\n           '));
  if (process.env.V && ctx.serial) console.log('      serial: ' + JSON.stringify(ctx.serial.slice(-300)));
}

for (const M of [...MISSIONS, ...DOJO]) {
  if (only.length && !only.includes(M.id)) continue;
  if (!M.test) { console.log(`--   ${M.id} (live lang)`); continue; }
  const S = solutionOf(M);
  if (M.id === 'm3') {
    for (const model of ['PN2222A', 'TIP120', 'IRF540N', 'IRLZ44N']) {
      const v = switchCircuit(model);
      await check(M, v.parts, v.wires, M.code.c, 'c', model === 'IRLZ44N', 'switch ' + model);
    }
    continue;
  }
  for (const lang of ['c', 'py']) if (S[lang]) await check(M, S.parts, S.wires, S[lang], lang, true, 'sagot');
  // panimula: circuit at code ng misyon (dapat may mali)
  await check(M, M.parts, M.wires, M.code ? M.code.c : null, 'c', false, 'panimula');
  if (M.code && M.code.py) await check(M, M.parts, M.wires, M.code.py, 'py', false, 'panimula');
}
console.log(fails ? `\n${fails} ang hindi pumasa` : '\nLahat pumasa');
process.exit(fails ? 1 : 0);
