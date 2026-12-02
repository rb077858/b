// בדיקות לחוקים של hg_* (הגרלות - hagrala)
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, serverTimestamp, Timestamp, runTransaction, writeBatch, increment } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-hg', firestore: { host: '127.0.0.1', port: 8089, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
let pass = 0, fail = 0;
const T = async (name, p) => { try { await p; pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message).split('\n')[0]); } };
const ok = (n, p) => T(n, assertSucceeds(p)), no = (n, p) => T(n, assertFails(p));

const owner = env.authenticatedContext('owner1').firestore();
const owner2 = env.authenticatedContext('owner2dev').firestore(); // אותו מנהל, מכשיר אחר
const p1 = env.authenticatedContext('p1').firestore();
const p2 = env.authenticatedContext('p2').firestore();
const p3 = env.authenticatedContext('p3').firestore();
const evil = env.authenticatedContext('evil').firestore();
const anon = env.unauthenticatedContext().firestore();

const R = 'Raffle12345';
const KEY = 'k'.repeat(10) + 'SecretManageKey1234';
const raffle = (o = {}) => ({
  v: 1, t: 'הגרלה', d: '', mode: 'first', k: 1, pz: [{ n: 'אוזניות', q: 2 }], tot: 2, cap: 2,
  fl: [{ id: 'name', t: 'name', l: 'שם', r: true }, { id: 'phone', t: 'phone', l: 'טלפון', r: true }],
  fk: ['name', 'phone'], uq: 'phone', end: null, st: 'open', n: 0, w: [], wl: [], dt: null,
  th: { c: 'party', e: '🎁' }, pub: true, cnt: true, terms: '', img: '', owner: 'owner1', c: serverTimestamp(), ...o
});
const create = (db, id, data, key = KEY, uid = 'owner1') => {
  const b = writeBatch(db);
  b.set(doc(db, `hg_raffles/${id}`), data);
  b.set(doc(db, `hg_keys/${id}`), { key });
  b.set(doc(db, `hg_raffles/${id}/mg/${uid}`), { key, at: serverTimestamp() });
  return b.commit();
};
// הצטרפות כמו בדף: טרנזקציה שמעלה את המונה ויוצרת רשומה
const join = (db, uid, id, f, uk, over = {}) => runTransaction(db, async tx => {
  const r = await tx.get(doc(db, `hg_raffles/${id}`));
  const no = r.data().n + 1;
  tx.update(r.ref, { n: no });
  const e = { no, at: serverTimestamp(), f, code: 'ABC123', ...over };
  if (uk !== undefined) { e.uk = uk; tx.set(doc(db, `hg_raffles/${id}/u/${uk}`), { uid }); }
  tx.set(doc(db, `hg_raffles/${id}/e/${uid}`), e);
});

console.log('--- יצירה');
await no('anon create', create(anon, R, raffle()));
await no('bad id', create(owner, 'ab', raffle()));
await no('owner mismatch', create(owner, R, raffle({ owner: 'someone' })));
await no('short key', create(owner, R, raffle(), 'short'));
await no('n not zero', create(owner, R, raffle({ n: 5 })));
await no('extra field', create(owner, R, raffle({ evil: 1 })));
await no('bad mode', create(owner, R, raffle({ mode: 'cheat' })));
await no('uq not in fk', create(owner, R, raffle({ uq: 'email' })));
await no('raffle without key', setDoc(doc(owner, `hg_raffles/${R}`), raffle()));
await ok('create', create(owner, R, raffle()));
await no('re-create over existing (takeover)', create(evil, R, raffle({ owner: 'evil' }), 'x'.repeat(30), 'evil'));
await ok('anyone gets raffle', getDoc(doc(anon, `hg_raffles/${R}`)));
await no('list raffles', getDocs(collection(anon, 'hg_raffles')));
await no('read key', getDoc(doc(owner, `hg_keys/${R}`)));
await no('overwrite key', setDoc(doc(evil, `hg_keys/${R}`), { key: 'x'.repeat(30) }));

console.log('--- ניהול');
await no('stranger edit', updateDoc(doc(evil, `hg_raffles/${R}`), { t: 'נפרץ' }));
await no('wrong key login', setDoc(doc(evil, `hg_raffles/${R}/mg/evil`), { key: 'wrong'.repeat(6), at: serverTimestamp() }));
await no('login for another uid', setDoc(doc(evil, `hg_raffles/${R}/mg/owner2dev`), { key: KEY }));
await ok('second device login with key', setDoc(doc(owner2, `hg_raffles/${R}/mg/owner2dev`), { key: KEY, at: serverTimestamp() }));
await ok('manager edit', updateDoc(doc(owner2, `hg_raffles/${R}`), { t: 'הגרלה חדשה', d: 'תיאור' }));
await no('manager changes counter', updateDoc(doc(owner2, `hg_raffles/${R}`), { n: 100 }));
await no('manager changes owner', updateDoc(doc(owner2, `hg_raffles/${R}`), { owner: 'x' }));
await no('manager invalid data', updateDoc(doc(owner2, `hg_raffles/${R}`), { mode: 'bad' }));

console.log('--- הצטרפות');
await no('anon join', join(anon, 'x', R, { name: 'a', phone: '0501' }, '0501'));
await no('join without unique doc', join(p1, 'p1', R, { name: 'דני', phone: '0501111111' }));
await no('uk != field', join(p1, 'p1', R, { name: 'דני', phone: '0501111111' }, '0509999999'));
await no('unknown field', join(p1, 'p1', R, { name: 'דני', phone: '0501111111', hack: 'x' }, '0501111111'));
await no('wrong number', runTransaction(p1, async tx => {
  const r = await tx.get(doc(p1, `hg_raffles/${R}`));
  tx.update(r.ref, { n: r.data().n + 1 });
  tx.set(doc(p1, `hg_raffles/${R}/u/0501111111`), { uid: 'p1' });
  tx.set(doc(p1, `hg_raffles/${R}/e/p1`), { no: 7, at: serverTimestamp(), f: { name: 'a', phone: '0501111111' }, code: 'ABC123', uk: '0501111111' });
}));
await no('client time', join(p1, 'p1', R, { name: 'דני', phone: '0501111111' }, '0501111111', { at: Timestamp.now() }));
await no('counter without entry', updateDoc(doc(p1, `hg_raffles/${R}`), { n: increment(1) }));
await no('entry without counter', setDoc(doc(p1, `hg_raffles/${R}/e/p1`), { no: 1, at: serverTimestamp(), f: {}, code: 'ABC123' }));
await ok('join #1', join(p1, 'p1', R, { name: 'דני', phone: '0501111111' }, '0501111111'));
await no('join twice same device', join(p1, 'p1', R, { name: 'דני', phone: '0502222222' }, '0502222222'));
await no('same phone other device', join(p2, 'p2', R, { name: 'דני', phone: '0501111111' }, '0501111111'));
await ok('own entry', getDoc(doc(p1, `hg_raffles/${R}/e/p1`)));
await no('read others entry', getDoc(doc(p2, `hg_raffles/${R}/e/p1`)));
await no('list entries (participant)', getDocs(collection(p1, `hg_raffles/${R}/e`)));
await no('read unique docs', getDoc(doc(p2, `hg_raffles/${R}/u/0501111111`)));
await no('participant edits own entry', updateDoc(doc(p1, `hg_raffles/${R}/e/p1`), { no: 1, f: {} }));
await no('participant edits raffle', updateDoc(doc(p1, `hg_raffles/${R}`), { st: 'drawn', w: [1] }));
await ok('join #2', join(p2, 'p2', R, { name: 'רותי', phone: '0502222222' }, '0502222222'));
await no('join over cap', join(p3, 'p3', R, { name: 'משה', phone: '0503333333' }, '0503333333'));
const r = (await getDoc(doc(anon, `hg_raffles/${R}`))).data();
await T('counter is 2', r.n === 2 ? Promise.resolve() : Promise.reject(new Error('n=' + r.n)));

console.log('--- מנהל ומשתתפים');
await ok('manager lists entries', getDocs(collection(owner, `hg_raffles/${R}/e`)));
await ok('manager disqualifies', updateDoc(doc(owner, `hg_raffles/${R}/e/p2`), { x: true }));
await no('manager rewrites entry', updateDoc(doc(owner, `hg_raffles/${R}/e/p2`), { no: 1 }));
await ok('manager draws', updateDoc(doc(owner, `hg_raffles/${R}`), { st: 'drawn', w: [1], wl: ['דני'], dt: serverTimestamp() }));
await no('join when drawn', join(p3, 'p3', R, { name: 'משה', phone: '0503333333' }, '0503333333'));

console.log('--- הגרלה בלי שדה ייחודי, עם תאריך סיום');
const R2 = 'Raffle2nd99';
await ok('create draw raffle', create(owner, R2, raffle({ mode: 'draw', cap: 0, uq: '', fl: [], fk: [], end: Timestamp.fromMillis(Date.now() + 864e5) })));
await ok('join no fields', join(p1, 'p1', R2, {}));
await ok('join #2 no fields', join(p2, 'p2', R2, {}));
const R3 = 'Raffle3rd99';
await ok('create ended raffle', create(owner, R3, raffle({ mode: 'draw', cap: 0, uq: '', fl: [], fk: [], end: Timestamp.fromMillis(Date.now() - 1000) })));
await no('join after end', join(p1, 'p1', R3, {}));
await ok('close', updateDoc(doc(owner, `hg_raffles/${R2}`), { st: 'closed' }));
await no('join closed', join(p3, 'p3', R2, {}));

console.log('--- the organizer adds and edits manually');
const R4 = 'Raffle4th99';
await ok('create raffle 4', create(owner, R4, raffle({ mode: 'draw', cap: 0 })));
const madd = (db, id, f, uk, over = {}) => runTransaction(db, async tx => {
  const r = await tx.get(doc(db, `hg_raffles/${id}`));
  const no = r.data().n + 1, eid = 'm' + no;
  tx.update(r.ref, { n: no });
  tx.set(doc(db, `hg_raffles/${id}/e/${eid}`), { no, at: serverTimestamp(), f, code: 'MAN123', uk, man: true, ...over });
  tx.set(doc(db, `hg_raffles/${id}/u/${uk}`), { uid: eid });
});
await ok('participant joins', join(p1, 'p1', R4, { name: 'דני', phone: '0501111111' }, '0501111111'));
await no('stranger adds manually', madd(evil, R4, { name: 'x', phone: '0509999999' }, '0509999999'));
await ok('organizer adds manually', madd(owner, R4, { name: 'סבתא', phone: '0507777777' }, '0507777777'));
await no('manual dup phone', madd(owner, R4, { name: 'שוב', phone: '0501111111' }, '0501111111'));
await no('manual wrong id', runTransaction(owner, async tx => {
  const r = await tx.get(doc(owner, `hg_raffles/${R4}`));
  tx.update(r.ref, { n: r.data().n + 1 });
  tx.set(doc(owner, `hg_raffles/${R4}/e/whatever`), { no: r.data().n + 1, at: serverTimestamp(), f: {}, code: 'MAN123', man: true });
}));
await no('manual unknown field', madd(owner, R4, { name: 'x', phone: '0508888888', evil: 1 }, '0508888888'));
const r4 = (await getDoc(doc(anon, `hg_raffles/${R4}`))).data();
await T('counter is 2 after manual', r4.n === 2 ? Promise.resolve() : Promise.reject(new Error('n=' + r4.n)));
await ok('organizer adds when closed', (async () => { await updateDoc(doc(owner, `hg_raffles/${R4}`), { st: 'closed' }); await madd(owner, R4, { name: 'מאוחר', phone: '0506666666' }, '0506666666'); })());
await ok('organizer edits name', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { f: { name: 'דניאל', phone: '0501111111' }, ed: serverTimestamp() }));
await ok('organizer edits phone (move unique doc)', (async () => {
  const b = writeBatch(owner);
  b.update(doc(owner, `hg_raffles/${R4}/e/p1`), { f: { name: 'דניאל', phone: '0505555555' }, uk: '0505555555' });
  b.delete(doc(owner, `hg_raffles/${R4}/u/0501111111`));
  b.set(doc(owner, `hg_raffles/${R4}/u/0505555555`), { uid: 'p1' });
  await b.commit();
})());
await no('edit to a taken phone', (async () => {
  const b = writeBatch(owner);
  b.update(doc(owner, `hg_raffles/${R4}/e/p1`), { f: { name: 'דניאל', phone: '0507777777' }, uk: '0507777777' });
  b.set(doc(owner, `hg_raffles/${R4}/u/0507777777`), { uid: 'p1' });
  await b.commit();
})());
await no('edit uk mismatch', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { f: { name: 'x', phone: '0504444444' } }));
await no('edit number', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { no: 99 }));
await no('edit code', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { code: 'ZZZZZZ' }));
await no('stranger edits', updateDoc(doc(evil, `hg_raffles/${R4}/e/p1`), { f: { name: 'x', phone: '0505555555' } }));
await no('participant edits self', updateDoc(doc(p1, `hg_raffles/${R4}/e/p1`), { f: { name: 'x', phone: '0505555555' } }));
await ok('organizer deletes manual entry', deleteDoc(doc(owner, `hg_raffles/${R4}/e/m2`)));

console.log('--- tickets');
await ok('organizer sets 5 tickets', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { t: 5 }));
await ok('organizer lowers to 1', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { t: 1 }));
await no('zero tickets', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { t: 0 }));
await no('fraction', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { t: 2.5 }));
await no('too many', updateDoc(doc(owner, `hg_raffles/${R4}/e/p1`), { t: 100000 }));
await no('participant sets own tickets', updateDoc(doc(p1, `hg_raffles/${R4}/e/p1`), { t: 50 }));
await ok('manual add with 3 tickets', madd(owner, R4, { name: 'שלושה', phone: '0503030303' }, '0503030303', { t: 3 }));
await ok('create open raffle 5', create(owner, 'Raffle5th99', raffle({ mode: 'draw', cap: 0, uq: '', fl: [], fk: [] })));
await no('participant joins with tickets', join(p2, 'p2', 'Raffle5th99', {}, undefined, { t: 9 }));
await ok('participant joins normally', join(p2, 'p2', 'Raffle5th99', {}));

console.log('--- bonus rules');
await ok('raffle with bonus rules', create(owner, 'Raffle6th99', raffle({ mode: 'draw', cap: 0, bt: [{ k: 'first', n: 10, t: 5 }, { k: 'before', at: Timestamp.now(), t: 3 }] })));
await ok('manager edits bonus rules', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { bt: [{ k: 'first', n: 3, t: 2 }] }));
await no('too many bonus rules', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { bt: Array(11).fill({ k: 'first', n: 1, t: 2 }) }));
await no('bonus rules not a list', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { bt: 'x' }));
await no('stranger edits bonus rules', updateDoc(doc(evil, 'hg_raffles/Raffle6th99'), { bt: [] }));

console.log('--- draw style');
await ok('draw last-standing', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { st: 'drawn', ds: 'last', w: [1], wl: ['x'], el: [3, 2], dt: serverTimestamp() }));
await ok('draw first-out', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { ds: 'first', el: [] }));
await no('bad style', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { ds: 'random' }));
await no('el not list', updateDoc(doc(owner, 'hg_raffles/Raffle6th99'), { el: 'x' }));
await no('stranger sets style', updateDoc(doc(evil, 'hg_raffles/Raffle6th99'), { ds: 'last' }));

console.log('--- מחיקה');
await no('stranger deletes', deleteDoc(doc(evil, `hg_raffles/${R2}`)));
await ok('delete entry', deleteDoc(doc(owner, `hg_raffles/${R2}/e/p1`)));
await ok('delete raffle', deleteDoc(doc(owner, `hg_raffles/${R2}`)));
await ok('delete key', deleteDoc(doc(owner, `hg_keys/${R2}`)));

console.log('--- לא נשבר');
await no('sites still admin-only write', setDoc(doc(anon, 'sites/kupa-rashit'), { a: 1 }));
await ok('kr_rooms still readable', getDoc(doc(anon, 'kr_rooms/AbCdEfGhJk2345')));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
