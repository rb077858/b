// בדיקות לחוקים של kr_rooms (צפייה משותפת ומסך ענק של קופה ראשית)
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, serverTimestamp, Timestamp, runTransaction } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-kr', firestore: { host: '127.0.0.1', port: 8089, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
let pass = 0, fail = 0;
const T = async (name, p) => { try { await p; pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message).split('\n')[0]); } };
const ok = (n, p) => T(n, assertSucceeds(p)), no = (n, p) => T(n, assertFails(p));
const anon = env.unauthenticatedContext().firestore();
const st = (o = {}) => ({ v: 1, play: true, t0: 1764400000000.5, a0: 1764399990000, r: 1, hold: null, end: false, ...o });
const room = (o = {}) => ({ k: 'watch', host: 'HostId123456', hn: '', c: serverTimestamp(), exp: Timestamp.fromMillis(Date.now() + 864e5), st: st(), w: {}, ...o });
const R = 'AbCdEfGhJk2345';

console.log('--- חדר');
await no('short room id', setDoc(doc(anon, 'kr_rooms/abc'), room()));
await no('bad st', setDoc(doc(anon, `kr_rooms/${R}`), room({ st: { v: 1, play: 'yes' } })));
await no('extra field', setDoc(doc(anon, `kr_rooms/${R}`), room({ evil: 1 })));
await no('bad rate', setDoc(doc(anon, `kr_rooms/${R}`), room({ st: st({ r: 100 }) })));
await no('client time as created', setDoc(doc(anon, `kr_rooms/${R}`), room({ c: Timestamp.now() })));
await ok('create room', setDoc(doc(anon, `kr_rooms/${R}`), room()));
await ok('get room', getDoc(doc(anon, `kr_rooms/${R}`)));
await no('list rooms', getDocs(collection(anon, 'kr_rooms')));
await ok('host control', updateDoc(doc(anon, `kr_rooms/${R}`), { st: st({ v: 2, play: false }) }));
await ok('hold', updateDoc(doc(anon, `kr_rooms/${R}`), { st: st({ v: 3, play: false, hold: { by: 'Mem1234567', n: 'דני', at: 1 } }) }));
await ok('hold via transaction', runTransaction(anon, async tx => { const s = await tx.get(doc(anon, `kr_rooms/${R}`)); tx.update(s.ref, { st: { ...s.data().st, v: 4, play: true, hold: null } }); }));
await ok('end flag', updateDoc(doc(anon, `kr_rooms/${R}`), { 'st.end': true }));
await ok('wall fields', updateDoc(doc(anon, `kr_rooms/${R}`), { 'w.ph': 'align', 'w.scr.Mem1234567': { x: 1, y: 2, s: 0.17, th: 0, w: 390, h: 844, c: 0 }, 'w.fr': { x: 0, y: 0, w: 100, h: 56.25, mode: 'exact' } }));
await no('steal host', updateDoc(doc(anon, `kr_rooms/${R}`), { host: 'Thief1234567' }));
await no('bad st on update', updateDoc(doc(anon, `kr_rooms/${R}`), { 'st.v': 'x' }));
await no('delete room', deleteDoc(doc(anon, `kr_rooms/${R}`)));

console.log('--- משתתפים');
const M = `kr_rooms/${R}/m/Mem1234567`;
await ok('join', setDoc(doc(anon, M), { n: 'דני', role: 'screen', seen: 1, st: 'wait', rd: 0, d: 3, ce: 12, scr: { w: 390, h: 844, dpr: 3, fs: true, o: 'portrait-primary' } }));
await ok('firestore clock sample', setDoc(doc(anon, M), { sn: serverTimestamp() }, { merge: true }));
await ok('list members', getDocs(collection(anon, `kr_rooms/${R}/m`)));
await no('bad role', setDoc(doc(anon, M), { role: 'admin' }, { merge: true }));
await no('long name', setDoc(doc(anon, M), { n: 'x'.repeat(41) }, { merge: true }));
await no('extra member field', setDoc(doc(anon, M), { evil: 1 }, { merge: true }));
await no('bad member id', setDoc(doc(anon, `kr_rooms/${R}/m/x`), { n: 'a' }));
await ok('leave', deleteDoc(doc(anon, M)));

console.log('--- לא נשבר');
await no('sites still admin-only write', setDoc(doc(anon, 'sites/kupa-rashit'), { a: 1 }));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
