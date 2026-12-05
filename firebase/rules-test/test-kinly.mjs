// Rules tests for Kinly (kn_*): families, devices enrolled by code, policies, commands, events
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-kn', firestore: { host: '127.0.0.1', port: 8089, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
await env.clearFirestore();
let pass = 0, fail = 0;
const T = async (name, p) => { try { await p; pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message).split('\n')[0]); } };
const ok = (n, p) => T(n, assertSucceeds(p)), no = (n, p) => T(n, assertFails(p));
const g = { firebase: { sign_in_provider: 'google.com' }, email_verified: true };
const an = { firebase: { sign_in_provider: 'anonymous' } };
const P = env.authenticatedContext('parentA', { email: 'a@x.com', ...g }).firestore();   // family A parent
const Q = env.authenticatedContext('parentB', { email: 'b@x.com', ...g }).firestore();   // other family
const D = env.authenticatedContext('dev1', an).firestore();                              // child device
const D2 = env.authenticatedContext('dev2', an).firestore();                             // another device
const PA = env.authenticatedContext('parentA', an).firestore();                          // anonymous with parent's uid
const nobody = env.unauthenticatedContext().firestore();
const in1h = () => Timestamp.fromMillis(Date.now() + 3600e3);
const fam = (uid) => ({ parents: [uid], owner: uid, name: 'Cohen family', createdAt: serverTimestamp() });
const code = (o = {}) => ({ fid: 'parentA', childIds: ['c1'], shared: false, deviceName: 'Tablet', method: 'qr', used: false, createdBy: 'parentA', createdAt: serverTimestamp(), exp: in1h(), ...o });
const device = (o = {}) => ({ name: 'Tablet', childIds: ['c1'], shared: false, enrollCode: 'ABCDEFGHJKMN', method: 'qr', enrolledAt: serverTimestamp(), info: { model: 'Pixel' }, state: {}, fcmToken: '', lastSeen: serverTimestamp(), ...o });
const enroll = (db, uid, c = 'ABCDEFGHJKMN', fid = 'parentA', dev = {}) => {
  const b = writeBatch(db);
  b.set(doc(db, `kn_families/${fid}/devices/${uid}`), device({ enrollCode: c, ...dev }));
  b.update(doc(db, `kn_enroll/${c}`), { used: true, usedBy: uid, usedAt: serverTimestamp(), deviceModel: 'Pixel' });
  return b.commit();
};
const policy = (o = {}) => ({ fid: 'parentA', v: 1, settings: { no_install_apps: true }, hiddenApps: ['com.game'], profileId: null, profileName: null, updatedAt: serverTimestamp(), updatedBy: 'parentA', ...o });

console.log('--- kn_families');
await ok('new parent can check for own family before it exists', getDoc(doc(P, 'kn_families/parentA')));
await no('cannot check someone else\'s family', getDoc(doc(P, 'kn_families/parentB')));
await no('anonymous cannot create a family', setDoc(doc(PA, 'kn_families/parentA'), fam('parentA')));
await no('family id must be own uid', setDoc(doc(P, 'kn_families/parentB'), fam('parentA')));
await no('cannot add another parent', setDoc(doc(P, 'kn_families/parentA'), { ...fam('parentA'), parents: ['parentA', 'parentB'] }));
await ok('parent creates own family', setDoc(doc(P, 'kn_families/parentA'), fam('parentA')));
await ok('other parent creates own family', setDoc(doc(Q, 'kn_families/parentB'), fam('parentB')));
await ok('parent renames family', updateDoc(doc(P, 'kn_families/parentA'), { name: 'Levi' }));
await no('parent cannot change parents list', updateDoc(doc(P, 'kn_families/parentA'), { parents: ['parentA', 'parentB'] }));
await no('other family cannot read', getDoc(doc(Q, 'kn_families/parentA')));
await no('not enrolled device cannot read', getDoc(doc(D, 'kn_families/parentA')));
await no('signed out cannot read', getDoc(doc(nobody, 'kn_families/parentA')));

console.log('--- children');
await ok('add child', setDoc(doc(P, 'kn_families/parentA/children/c1'), { name: 'Noa', color: '#ff8800', birthYear: 2016, createdAt: serverTimestamp() }));
await no('other family cannot add child', setDoc(doc(Q, 'kn_families/parentA/children/c2'), { name: 'X' }));
await no('child with extra field', setDoc(doc(P, 'kn_families/parentA/children/c3'), { name: 'Y', admin: true }));
await no('empty child name', setDoc(doc(P, 'kn_families/parentA/children/c3'), { name: '' }));

console.log('--- kn_enroll');
await ok('parent creates code', setDoc(doc(P, 'kn_enroll/ABCDEFGHJKMN'), code()));
await ok('code for the helper script', setDoc(doc(P, 'kn_enroll/SSSSSSSSSSSS'), code({ method: 'script' })));
await no('unknown method', setDoc(doc(P, 'kn_enroll/TTTTTTTTTTTT'), code({ method: 'hack' })));
await ok('parent creates second code', setDoc(doc(P, 'kn_enroll/ZZZZZZZZZZZZ'), code({ shared: true, childIds: [] })));
await no('code for another family', setDoc(doc(Q, 'kn_enroll/BBBBBBBBBBBB'), code()));
await no('code too long-lived', setDoc(doc(P, 'kn_enroll/CCCCCCCCCCCC'), code({ exp: Timestamp.fromMillis(Date.now() + 48 * 3600e3) })));
await no('code already used', setDoc(doc(P, 'kn_enroll/DDDDDDDDDDDD'), code({ used: true })));
await no('short code id', setDoc(doc(P, 'kn_enroll/SHORT'), code()));
await ok('expired code can be created for test', setDoc(doc(P, 'kn_enroll/EEEEEEEEEEEE'), code({ exp: Timestamp.fromMillis(Date.now() + 2000) })));
await ok('device can get a code it knows', getDoc(doc(D, 'kn_enroll/ABCDEFGHJKMN')));
await no('device cannot list codes', getDocs(collection(D, 'kn_enroll')));
await ok('parent lists own history', getDocs(query(collection(P, 'kn_enroll'), where('fid', '==', 'parentA'))));
await no('parent cannot list other history', getDocs(query(collection(Q, 'kn_enroll'), where('fid', '==', 'parentA'))));

console.log('--- enrollment');
await no('device doc without claiming the code', setDoc(doc(D, 'kn_families/parentA/devices/dev1'), device()));
await no('claim code without device doc', updateDoc(doc(D, 'kn_enroll/ABCDEFGHJKMN'), { used: true, usedBy: 'dev1', usedAt: serverTimestamp() }));
await no('enroll with different children than the code', enroll(D, 'dev1', 'ABCDEFGHJKMN', 'parentA', { childIds: ['c1', 'c9'] }));
await no('enroll into a family the code is not for', enroll(D, 'dev1', 'ABCDEFGHJKMN', 'parentB'));
await no('device cannot enroll as another uid', (() => { const b = writeBatch(D); b.set(doc(D, 'kn_families/parentA/devices/dev9'), device()); b.update(doc(D, 'kn_enroll/ABCDEFGHJKMN'), { used: true, usedBy: 'dev9', usedAt: serverTimestamp() }); return b.commit(); })());
await ok('device enrolls with code', enroll(D, 'dev1'));
await no('code cannot be used twice', enroll(D2, 'dev2'));
await new Promise(r => setTimeout(r, 2500));
await no('expired code rejected', enroll(D2, 'dev2', 'EEEEEEEEEEEE'));
await ok('parent revokes unused code', updateDoc(doc(P, 'kn_enroll/ZZZZZZZZZZZZ'), { revoked: true }));
await no('revoked code rejected', enroll(D2, 'dev2', 'ZZZZZZZZZZZZ', 'parentA', { childIds: [], shared: true }));
await ok('enrolled device reads family', getDoc(doc(D, 'kn_families/parentA')));
await ok('enrolled device reads children', getDocs(collection(D, 'kn_families/parentA/children')));
await no('device reads another family', getDoc(doc(D, 'kn_families/parentB')));

console.log('--- devices');
await ok('device reports state', updateDoc(doc(D, 'kn_families/parentA/devices/dev1'), { state: { appliedV: 1, deviceOwner: true }, lastSeen: serverTimestamp() }));
await no('device cannot reassign itself', updateDoc(doc(D, 'kn_families/parentA/devices/dev1'), { childIds: [] }));
await no('device cannot rename itself', updateDoc(doc(D, 'kn_families/parentA/devices/dev1'), { name: 'Free' }));
await no('other device cannot write this device', updateDoc(doc(D2, 'kn_families/parentA/devices/dev1'), { state: {} }));
await ok('parent assigns to children', updateDoc(doc(P, 'kn_families/parentA/devices/dev1'), { childIds: ['c1', 'c2'], shared: false }));
await ok('parent marks shared', updateDoc(doc(P, 'kn_families/parentA/devices/dev1'), { shared: true }));
await no('parent cannot forge device state', updateDoc(doc(P, 'kn_families/parentA/devices/dev1'), { state: { deviceOwner: false } }));
await no('other family cannot read device', getDoc(doc(Q, 'kn_families/parentA/devices/dev1')));
await ok('parent lists devices', getDocs(collection(P, 'kn_families/parentA/devices')));

console.log('--- policies');
await ok('parent writes policy', setDoc(doc(P, 'kn_families/parentA/policies/dev1'), policy()));
await no('version must increase', setDoc(doc(P, 'kn_families/parentA/policies/dev1'), policy({ v: 1 })));
await ok('parent updates policy', setDoc(doc(P, 'kn_families/parentA/policies/dev1'), policy({ v: 2 })));
await no('policy with wrong fid', setDoc(doc(P, 'kn_families/parentA/policies/dev1'), policy({ v: 3, fid: 'parentB' })));
await no('other family writes policy', setDoc(doc(Q, 'kn_families/parentA/policies/dev1'), policy({ v: 9, updatedBy: 'parentB' })));
await no('device cannot write its own policy', setDoc(doc(D, 'kn_families/parentA/policies/dev1'), policy({ v: 9, updatedBy: 'dev1' })));
await no('policy for a device that does not exist', setDoc(doc(P, 'kn_families/parentA/policies/devX'), policy()));
await ok('device reads its policy', getDoc(doc(D, 'kn_families/parentA/policies/dev1')));
await no('other device cannot read the policy', getDoc(doc(D2, 'kn_families/parentA/policies/dev1')));

console.log('--- deviceApps');
await ok('device reports apps', setDoc(doc(D, 'kn_families/parentA/deviceApps/dev1'), { apps: [{ p: 'com.game', l: 'Game' }], hash: 'x', updatedAt: serverTimestamp() }));
await no('device writes apps of another device', setDoc(doc(D, 'kn_families/parentA/deviceApps/dev2'), { apps: [] }));
await ok('parent reads apps', getDoc(doc(P, 'kn_families/parentA/deviceApps/dev1')));

console.log('--- commands');
const cmd = (o = {}) => ({ did: 'dev1', type: 'lock', status: 'pending', createdAt: serverTimestamp(), createdBy: 'parentA', ...o });
await ok('parent sends lock', setDoc(doc(P, 'kn_families/parentA/commands/k1'), cmd()));
await no('unknown command', setDoc(doc(P, 'kn_families/parentA/commands/k2'), cmd({ type: 'wipe' })));
await no('device cannot create commands', setDoc(doc(D, 'kn_families/parentA/commands/k3'), cmd({ createdBy: 'dev1' })));
await no('other family cannot command', setDoc(doc(Q, 'kn_families/parentA/commands/k4'), cmd({ createdBy: 'parentB' })));
await ok('device lists its commands', getDocs(query(collection(D, 'kn_families/parentA/commands'), where('did', '==', 'dev1'))));
await ok('device marks done', updateDoc(doc(D, 'kn_families/parentA/commands/k1'), { status: 'done', doneAt: serverTimestamp() }));
await no('device cannot reopen', updateDoc(doc(D, 'kn_families/parentA/commands/k1'), { status: 'pending' }));

console.log('--- events');
await ok('device posts event', setDoc(doc(D, 'kn_families/parentA/events/e1'), { did: 'dev1', type: 'policy_failed', title: 'Policy failed', message: 'x', at: serverTimestamp() }));
await no('device posts as another device', setDoc(doc(D, 'kn_families/parentA/events/e2'), { did: 'dev2', type: 'x', title: 'x', message: '', at: serverTimestamp() }));
await no('non-member posts event', setDoc(doc(D2, 'kn_families/parentA/events/e3'), { did: 'dev2', type: 'x', title: 'x', message: '', at: serverTimestamp() }));
await no('device cannot read events', getDoc(doc(D, 'kn_families/parentA/events/e1')));
await ok('parent reads events', getDocs(collection(P, 'kn_families/parentA/events')));

console.log('--- location & ring');
const loc = (o = {}) => ({ lat: 32.08, lng: 34.78, acc: 12, battery: 80, at: serverTimestamp(), ...o });
await ok('device writes its location', setDoc(doc(D, 'kn_families/parentA/locations/dev1'), loc()));
await no('device writes another device location', setDoc(doc(D, 'kn_families/parentA/locations/dev2'), loc()));
await no('bad latitude', setDoc(doc(D, 'kn_families/parentA/locations/dev1'), loc({ lat: 200 })));
await no('extra field in location', setDoc(doc(D, 'kn_families/parentA/locations/dev1'), loc({ address: 'x' })));
await ok('parent reads location', getDoc(doc(P, 'kn_families/parentA/locations/dev1')));
await no('other family reads location', getDoc(doc(Q, 'kn_families/parentA/locations/dev1')));
await no('device cannot read location back', getDoc(doc(D, 'kn_families/parentA/locations/dev1')));
await ok('parent sends ring', setDoc(doc(P, 'kn_families/parentA/commands/r1'), cmd({ type: 'ring' })));
await ok('parent sends locate', setDoc(doc(P, 'kn_families/parentA/commands/r2'), cmd({ type: 'locate' })));

console.log('--- app approval');
const req = (o = {}) => ({ did: 'dev1', pkg: 'com.game.new', label: 'New Game', status: 'pending', at: serverTimestamp(), ...o });
await ok('device files an approval request', setDoc(doc(D, 'kn_families/parentA/appRequests/dev1_com.game.new'), req()));
await no('device files a request for another device', setDoc(doc(D, 'kn_families/parentA/appRequests/dev2_com.game.new'), req({ did: 'dev2' })));
await no('device cannot approve itself', setDoc(doc(D, 'kn_families/parentA/appRequests/dev1_com.game.new'), req({ status: 'approved' })));
await ok('parent reads requests', getDocs(query(collection(P, 'kn_families/parentA/appRequests'), where('status', '==', 'pending'))));
await ok('parent approves', updateDoc(doc(P, 'kn_families/parentA/appRequests/dev1_com.game.new'), { status: 'approved' }));
await no('other family cannot read requests', getDocs(collection(Q, 'kn_families/parentA/appRequests')));
await ok('parent sends uninstall', setDoc(doc(P, 'kn_families/parentA/commands/u1'), cmd({ type: 'uninstall', pkg: 'com.game.new' })));
await no('uninstall without package', setDoc(doc(P, 'kn_families/parentA/commands/u2'), cmd({ type: 'uninstall' })));
await ok('policy with approved apps', setDoc(doc(P, 'kn_families/parentA/policies/dev1'), policy({ v: 50, approvedApps: ['com.game.new'] })));

console.log('--- kidsMode');
const kids = (o = {}) => ({ fid: 'parentA', v: 1, enabled: true, lockTask: true, pausedUntil: 0, showClock: true, showDate: true, columns: 0, buttonSize: 'l', exitPin: null, allowedSites: ['khanacademy.org'], layouts: [{ id: 'shared', name: 'Fun', tiles: [] }], updatedAt: serverTimestamp(), updatedBy: 'parentA', ...o });
await ok('parent writes kids mode', setDoc(doc(P, 'kn_families/parentA/kidsMode/dev1'), kids()));
await no('kids version must increase', setDoc(doc(P, 'kn_families/parentA/kidsMode/dev1'), kids()));
await ok('parent updates kids mode', setDoc(doc(P, 'kn_families/parentA/kidsMode/dev1'), kids({ v: 2, enabled: false })));
await no('kids mode needs a layout', setDoc(doc(P, 'kn_families/parentA/kidsMode/dev1'), kids({ v: 3, layouts: [] })));
await no('kids mode extra field', setDoc(doc(P, 'kn_families/parentA/kidsMode/dev1'), kids({ v: 3, admin: true })));
await no('device cannot write kids mode', setDoc(doc(D, 'kn_families/parentA/kidsMode/dev1'), kids({ v: 9, updatedBy: 'dev1' })));
await no('other family cannot write kids mode', setDoc(doc(Q, 'kn_families/parentA/kidsMode/dev1'), kids({ v: 9, updatedBy: 'parentB' })));
await ok('device reads its kids mode', getDoc(doc(D, 'kn_families/parentA/kidsMode/dev1')));
await no('other device cannot read kids mode', getDoc(doc(D2, 'kn_families/parentA/kidsMode/dev1')));
await ok('parent saves history', setDoc(doc(P, 'kn_families/parentA/kidsHistory/h1'), { did: 'dev1', config: kids(), savedAt: serverTimestamp(), savedBy: 'parentA' }));
await no('device cannot read history', getDoc(doc(D, 'kn_families/parentA/kidsHistory/h1')));
await ok('parent saves layout', setDoc(doc(P, 'kn_families/parentA/kidsLayouts/l1'), { name: 'Fun', layout: { id: 'shared' }, updatedAt: serverTimestamp() }));
await no('other family reads layouts', getDocs(collection(Q, 'kn_families/parentA/kidsLayouts')));

console.log('--- removal');
await ok('parent removes device', deleteDoc(doc(P, 'kn_families/parentA/devices/dev1')));
await no('removed device cannot read policy', getDoc(doc(D, 'kn_families/parentA/policies/dev1')));
await no('removed device cannot read family', getDoc(doc(D, 'kn_families/parentA')));
await no('removed device cannot post events', setDoc(doc(D, 'kn_families/parentA/events/e4'), { did: 'dev1', type: 'x', title: 'x', message: '', at: serverTimestamp() }));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
