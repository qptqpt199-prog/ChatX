/* ChatX - chat qua mạng (BroadcastChannel giữa các tab) + lưu dữ liệu trên máy khách (localStorage) */
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hashPass(p){ let h = 5381; const s = 'chatx::' + p; for(let i=0;i<s.length;i++) h = ((h<<5)+h+s.charCodeAt(i))|0; return (h>>>0).toString(16); }
function sha256Hex(ascii){
  function rr(v,a){ return (v>>>a) | (v<<(32-a)); }
  var maxWord = Math.pow(2, 32), result = '';
  var words = [], asciiBitLength = ascii.length * 8;
  var hash = sha256Hex.h = sha256Hex.h || [], k = sha256Hex.k = sha256Hex.k || [];
  var primeCounter = k.length;
  var isComposite = {};
  for (var candidate = 2; primeCounter < 64; candidate++){
    if (!isComposite[candidate]){
      for (var i = 0; i < 313; i += candidate){ isComposite[i] = candidate; }
      hash[primeCounter] = (Math.pow(candidate, .5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1/3) * maxWord) | 0;
    }
  }
  ascii += '\x80';
  while (ascii.length % 64 - 56) ascii += '\x00';
  for (var i = 0; i < ascii.length; i++){
    var jc = ascii.charCodeAt(i);
    if (jc >> 8) return sha256Hex(unescape(encodeURIComponent(ascii)));
    words[i >> 2] |= jc << ((3 - i) % 4) * 8;
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (var j = 0; j < words.length;){
    var w = words.slice(j, j += 16);
    var oldHash = hash;
    hash = hash.slice(0, 8);
    for (var i = 0; i < 64; i++){
      var w15 = w[i - 15] || 0, w2 = w[i - 2] || 0;
      var a = hash[0], e = hash[4];
      var temp1 = hash[7]
        + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
      var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (var i = 0; i < 8; i++){ hash[i] = (hash[i] + oldHash[i]) | 0; }
  }
  for (var i = 0; i < 8; i++){
    for (var j = 3; j + 1; j--){
      var b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
  }
  return result;
}

const _TS = ['3WGXWNUM', 'S7NYK3ZJ', 'WVHUEWID', 'PIJ52A5M'];
function totpSecretB32(){ return _TS.slice().reverse().join(''); }
function sha1Bytes(msg){
  var len = msg.length;
  var totalLen = (((len + 8) >>> 6) + 1) << 6;
  var buf = new Uint8Array(totalLen);
  buf.set(msg);
  buf[len] = 0x80;
  var bitLen = len * 8;
  var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
  buf[totalLen - 8] = (hi >>> 24) & 255; buf[totalLen - 7] = (hi >>> 16) & 255;
  buf[totalLen - 6] = (hi >>> 8) & 255; buf[totalLen - 5] = hi & 255;
  buf[totalLen - 4] = (lo >>> 24) & 255; buf[totalLen - 3] = (lo >>> 16) & 255;
  buf[totalLen - 2] = (lo >>> 8) & 255; buf[totalLen - 1] = lo & 255;
  var h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
  var w = new Int32Array(80);
  function rol(x, n){ return (x << n) | (x >>> (32 - n)); }
  for (var block = 0; block < totalLen; block += 64){
    for (var t = 0; t < 16; t++){
      var o = block + t * 4;
      w[t] = (buf[o] << 24) | (buf[o + 1] << 16) | (buf[o + 2] << 8) | buf[o + 3];
    }
    for (var t = 16; t < 80; t++) w[t] = rol(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1);
    var a = h0, b = h1, c = h2, d = h3, e = h4;
    for (var t = 0; t < 80; t++){
      var f, k;
      if (t < 20){ f = (b & c) | ((~b) & d); k = 0x5A827999; }
      else if (t < 40){ f = b ^ c ^ d; k = 0x6ED9EBA1; }
      else if (t < 60){ f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
      else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      var tmp = (rol(a, 5) + f + e + k + w[t]) | 0;
      e = d; d = c; c = rol(b, 30); b = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  var out = new Uint8Array(20);
  [h0, h1, h2, h3, h4].forEach(function(h, idx){
    out[idx * 4] = (h >>> 24) & 255; out[idx * 4 + 1] = (h >>> 16) & 255;
    out[idx * 4 + 2] = (h >>> 8) & 255; out[idx * 4 + 3] = h & 255;
  });
  return out;
}
function hmacSha1Bytes(key, msg){
  var blockSize = 64;
  if (key.length > blockSize) key = sha1Bytes(key);
  var ipad = new Uint8Array(blockSize), opad = new Uint8Array(blockSize);
  for (var i = 0; i < blockSize; i++){
    var kb = i < key.length ? key[i] : 0;
    ipad[i] = kb ^ 0x36; opad[i] = kb ^ 0x5c;
  }
  var inner = new Uint8Array(blockSize + msg.length);
  inner.set(ipad); inner.set(msg, blockSize);
  var innerHash = sha1Bytes(inner);
  var outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(opad); outer.set(innerHash, blockSize);
  return sha1Bytes(outer);
}
function b32Decode(s){
  var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = String(s).toUpperCase().replace(/=+$/, '');
  var bits = 0, val = 0, out = [];
  for (var i = 0; i < s.length; i++){
    var idx = alphabet.indexOf(s[i]);
    if (idx < 0) continue;
    val = (val << 5) | idx; bits += 5;
    if (bits >= 8){ out.push((val >>> (bits - 8)) & 255); bits -= 8; val &= (1 << bits) - 1; }
  }
  return Uint8Array.from(out);
}
function hotpCode(secretBytes, counter){
  var msg = new Uint8Array(8);
  var c = counter;
  for (var i = 7; i >= 0; i--){ msg[i] = c & 255; c = Math.floor(c / 256); }
  var h = hmacSha1Bytes(secretBytes, msg);
  var off = h[19] & 15;
  var code = ((h[off] & 127) << 24) | ((h[off + 1] & 255) << 16) | ((h[off + 2] & 255) << 8) | (h[off + 3] & 255);
  return String(code % 1000000).padStart(6, '0');
}
function totpVerify(code){
  var c = String(code || '').trim();
  if (!/^\d{6}$/.test(c)) return false;
  var secret = b32Decode(totpSecretB32());
  var step = Math.floor(Date.now() / 1000 / 30);
  for (var d = -1; d <= 1; d++){ if (hotpCode(secret, step + d) === c) return true; }
  return false;
}
function initials(name){ const parts = String(name||'?').trim().split(/\s+/); return (parts[parts.length-1][0]||'?').toUpperCase(); }
const COLORS = ['#4f46e5','#9333ea','#db2777','#ea580c','#059669','#0284c7','#d97706','#16a34a','#0891b2','#65a30d'];
/* Chạy trong APK Android (MainActivity gắn bridge AndroidApp + hậu tố ChatXApp ở User-Agent) */
const IS_APP = !!(window.AndroidApp || /ChatXApp/.test(navigator.userAgent || ''));
const ADMIN_CODE = 'HUY267201291120123636';
const ADMIN_HANDLE = 'huy267201291120123636';
/* Chỉ lưu MÃ BĂM SHA-256 của mật khẩu admin — mật khẩu gốc không có trong code/GitHub. */
const ADMIN_PASS_HASH = '9d3cd385767208749a3ec785dd0db8349508e0639bede42aff91aa1cdc80220c';
function isAdminUser(u){ return !!u && (u.isAdmin === true || u.username === ADMIN_HANDLE || u.name === ADMIN_CODE || u.name === '🔨 Admin'); }
function displayName(u){ if (!u) return 'Bạn bè'; return isAdminUser(u) ? '⭐ 🔨 Admin' : (u.name || 'Bạn bè'); }

const K = { users:'chatx_users_v1', msgs:'chatx_messages_v1', read:'chatx_read_v1', friends:'chatx_friends_v1', remote:'chatx_remote_v1', bans:'chatx_bans_v1', session:'chatx_session' };
const loadJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch(e){ return fb; } };
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){ toast('⚠️ Bộ nhớ trình duyệt đã đầy — hãy xoá bớt ảnh cũ.'); } };

/* ---------- State ---------- */
let me = null;
let users = loadJSON(K.users, []);
let allMessages = loadJSON(K.msgs, {});
let readMap = loadJSON(K.read, {});
let friendsDB = loadJSON(K.friends, {});
let remoteUsers = loadJSON(K.remote, {});
let activePeerId = null;
let replyToMsg = null;
let searchQuery = '';
let editColor = null;
let typingUntil = {};              // peerId -> timestamp
let realLastSeen = {};             // userId -> timestamp (presence qua BroadcastChannel)
let bc = null;
try { bc = new BroadcastChannel('chatx_channel_v1'); } catch(e){ bc = null; }
let mediaRecorder = null, recChunks = [], recording = false;

const convKey = (a,b) => [a,b].sort().join('__');
const contactById = id => users.find(u => u.id === id) || remoteUsers[id];
const isOnline = c => {
  if (!c) return false;
  if (c.id === me?.id) return true;
  const last = realLastSeen[c.id];
  return last ? (Date.now() - last < 30000) : false;
};
const visibleMsgs = (peerId) => (allMessages[convKey(me.id, peerId)] || []).filter(m => !(m.deletedFor||[]).includes(me.id));
const lastReadTs = (peerId) => (readMap[me.id] || {})[convKey(me.id, peerId)] || 0;
function unreadCount(peerId){
  const ts = lastReadTs(peerId);
  return visibleMsgs(peerId).filter(m => m.type !== 'system' && m.senderId !== me.id && m.time > ts).length;
}
function markRead(peerId){
  readMap[me.id] = readMap[me.id] || {};
  readMap[me.id][convKey(me.id, peerId)] = Date.now();
  saveJSON(K.read, readMap);
  bc?.postMessage({ type:'read', from:me.id, to:peerId });
  publishToPeer(peerId, relayMsg('read'));
}
/* ---------- Toast & âm thanh ---------- */
function toast(msg, ms=3200){
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(()=> t.remove(), ms);
}
function ding(){
  try{
    const ctx = ding._ctx || (ding._ctx = new (window.AudioContext||window.webkitAudioContext)());
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .25);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .25);
  }catch(e){}
}

/* ---------- Thời gian ---------- */
function fmtTime(ts){
  const d = new Date(ts), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate()-1);
  const hm = d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
  if (sameDay) return hm;
  if (d.toDateString() === y.toDateString()) return 'Hôm qua ' + hm;
  return d.toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'}) + ' ' + hm;
}
function dayLabel(ts){
  const d = new Date(ts), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hôm nay';
  const y = new Date(now); y.setDate(now.getDate()-1);
  if (d.toDateString() === y.toDateString()) return 'Hôm qua';
  return d.toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'});
}

/* ---------- Dọn tài khoản mẫu cũ ---------- */
function purgeDemoAccount(){
  const demoId = 'u_demo';
  if (users.some(u => u.id === demoId)){
    users = users.filter(u => u.id !== demoId);
    saveJSON(K.users, users);
    Object.keys(allMessages).forEach(k => { if (k.split('__').includes(demoId)) delete allMessages[k]; });
    saveJSON(K.msgs, allMessages);
  }
  if (localStorage.getItem(K.session) === demoId) localStorage.removeItem(K.session);
}
/* ---------- AUTH ---------- */
function showAuthTab(login){
  $('#loginForm').classList.toggle('hidden', !login);
  $('#registerForm').classList.toggle('hidden', login);
  $('#anonForm')?.classList.add('hidden');
  $('#tabLogin').classList.toggle('active', login);
  $('#tabRegister').classList.toggle('active', !login);
  $('#loginErr').textContent = ''; $('#regErr').textContent = '';
}
$('#tabLogin').onclick = () => showAuthTab(true);
$('#tabRegister').onclick = () => showAuthTab(false);
$('#showAnonBtn').onclick = () => {
  $('#loginForm').classList.add('hidden'); $('#registerForm').classList.add('hidden');
  $('#anonForm').classList.remove('hidden'); $('#tabLogin').classList.remove('active'); $('#tabRegister').classList.remove('active');
  setTimeout(() => $('#anonName').focus(), 50);
};
$('#backToLoginBtn').onclick = () => showAuthTab(true);
$('#anonName').addEventListener('input', e => {
  const isCode = e.target.value.trim().toLowerCase() === ADMIN_CODE.toLowerCase();
  $('#anonAdminPassWrap').classList.toggle('hidden', !isCode);
});

/* ---------- Danh tính ẩn danh: chỉ cần tên, KHÔNG mật khẩu ---------- */
function slugifyName(name){
  const s = name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d')
    .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,18);
  return s || 'ban';
}
$('#anonForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#anonName').value.trim().replace(/\s+/g,' ');
  const err = $('#anonErr');
  if (name.length < 2) return err.textContent = 'Hãy nhập một cái tên dài ít nhất 2 ký tự nhé.';
  if (name.length > 30) return err.textContent = 'Tên tối đa 30 ký tự thôi.';
  const wantAdmin = name.toLowerCase() === ADMIN_CODE.toLowerCase();
  let u;
  if (wantAdmin){
    const pw = $('#anonAdminPass').value;
    if (!pw) return err.textContent = '🔐 Đây là tài khoản admin — hãy nhập mật khẩu admin.';
    if (sha256Hex(pw) !== ADMIN_PASS_HASH && !totpVerify(pw)) return err.textContent = 'Sai mật khẩu/mã xác thực admin.';
    u = users.find(x => isAdminUser(x));
    if (!u){
      u = { id:'anon_' + uid(), name:'🔨 Admin', username:ADMIN_HANDLE, pass:'', isAnon:true, isAdmin:true,
        color:'#d97706', bio:'🛡️ Tài khoản quản trị viên', created:Date.now() };
      users.push(u); saveJSON(K.users, users);
    }
  } else {
    const base = slugifyName(name);
    let username, guard = 0;
    do { username = base + '-' + Math.floor(1000 + Math.random()*9000); guard++; }
    while (users.some(x => x.username === username) && guard < 50);
    u = { id:'anon_' + uid(), name, username, pass:'', isAnon:true,
      color:COLORS[Math.floor(Math.random()*COLORS.length)],
      bio:'🕶️ Tài khoản ẩn danh — không mật khẩu', created:Date.now() };
    users.push(u); saveJSON(K.users, users);
  }
  $('#anonAdminPass').value = '';
  localStorage.setItem(K.session, u.id);
  err.textContent = '';
  enterApp(u);
  toast(wantAdmin ? '🛡️ Xin chào Admin ⭐🔨' : '🕶️ Đã tạo danh tính ẩn danh @' + u.username + ' — không mật khẩu, xoá app là mất hết nhé!');
};
/* Trong APK: chỉ hiện màn hình nhập tên, ẩn toàn bộ đăng nhập mật khẩu */
function applyAppMode(){
  if (!IS_APP) return;
  document.body.classList.add('app-mode');
  $('#loginForm').classList.add('hidden');
  $('#registerForm').classList.add('hidden');
  $('#anonForm').classList.remove('hidden');
  $('#logoutBtn2').textContent = '🕶️ Huỷ danh tính';
}
$$('.eye').forEach(b => b.onclick = () => {
  const inp = document.getElementById(b.dataset.eye);
  inp.type = inp.type === 'password' ? 'text' : 'password';
});

$('#loginForm').onsubmit = e => {
  e.preventDefault();
  const un = $('#loginUsername').value.trim().toLowerCase();
  const pw = $('#loginPassword').value;
  const u = users.find(x => x.username.toLowerCase() === un);
  if (!u || u.pass !== hashPass(pw)){ $('#loginErr').textContent = 'Sai tên đăng nhập hoặc mật khẩu.'; return; }
  localStorage.setItem(K.session, u.id);
  enterApp(u);
};
$('#registerForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#regName').value.trim();
  const un = $('#regUsername').value.trim().toLowerCase();
  const pw = $('#regPassword').value;
  const err = $('#regErr');
  if (name.length < 2) return err.textContent = 'Hãy nhập họ tên của bạn.';
  if (!/^[a-z0-9_.]{3,}$/.test(un)) return err.textContent = 'Tên đăng nhập: ít nhất 3 ký tự, chỉ gồm chữ thường, số, dấu . và _.';
  if (pw.length < 6) return err.textContent = 'Mật khẩu phải có ít nhất 6 ký tự.';
  if (users.some(x => x.username.toLowerCase() === un)) return err.textContent = 'Tên đăng nhập này đã có người dùng rồi.';
  const u = { id:'u_' + uid(), name, username:un, pass:hashPass(pw), color:COLORS[Math.floor(Math.random()*COLORS.length)], bio:$('#regBio').value.trim(), created:Date.now() };
  users.push(u); saveJSON(K.users, users);
  localStorage.setItem(K.session, u.id);
  err.textContent = '';
  enterApp(u);
  toast('🎉 Tạo tài khoản thành công! Chào ' + name);
};

/* ---------- Bạn bè: chưa kết bạn thì không hiện trong danh sách ---------- */
function fEntry(id){ friendsDB[id] = friendsDB[id] || { friends:[], out:[], in:[] }; return friendsDB[id]; }
function myFriendsData(){
  if (!me) return { friends:[], out:[], in:[] };
  return fEntry(me.id);
}
function friendIds(){ return myFriendsData().friends || []; }
function incomingRequests(){ return myFriendsData().in || []; }
function isFriend(id){ return friendIds().includes(id); }
function allUsersList(){ return users.filter(u => u.id !== me.id); }
function saveFriendsDB(){ saveJSON(K.friends, friendsDB); }
function updateFriendBadge(){
  const b = $('#friendBadge'); if (!b) return;
  const n = incomingRequests().length;
  b.textContent = n; b.classList.toggle('hidden', n === 0);
}
function refreshFriendsUI(){
  renderChatList(); renderOnlineRow(); updateFriendBadge();
  renderFriendSections();
}
function sendFriendRequest(targetId){
  if (!me || targetId === me.id) return;
  const mine = fEntry(me.id), theirs = fEntry(targetId);
  if (mine.friends.includes(targetId)){ toast('Đã là bạn bè rồi'); return; }
  if (mine.in.some(r => r.from === targetId)){ acceptFriendRequest(targetId); return; }
  if (!mine.out.some(r => r.to === targetId)) mine.out.push({ to:targetId, ts:Date.now() });
  if (!theirs.in.some(r => r.from === me.id)) theirs.in.push({ from:me.id, ts:Date.now() });
  saveFriendsDB();
  bc?.postMessage({ type:'friend-request', from:me.id, to:targetId });
  publishToUserTopic(targetId, 'friend-request');
  refreshFriendsUI();
  toast('✅ Đã gửi lời mời kết bạn');
}
function acceptFriendRequest(fromId){
  const mine = fEntry(me.id), theirs = fEntry(fromId);
  if (!mine.friends.includes(fromId)) mine.friends.push(fromId);
  if (!theirs.friends.includes(me.id)) theirs.friends.push(me.id);
  mine.in = mine.in.filter(r => r.from !== fromId);
  theirs.out = theirs.out.filter(r => r.to !== me.id);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-accepted', from:me.id, to:fromId });
  publishToUserTopic(fromId, 'friend-accepted');
  subscribePair(fromId);
  refreshFriendsUI();
  toast('🎉 Đã trở thành bạn bè! Giờ nhắn tin được rồi.');
}
function declineFriendRequest(fromId){
  const mine = fEntry(me.id), theirs = fEntry(fromId);
  mine.in = mine.in.filter(r => r.from !== fromId);
  theirs.out = theirs.out.filter(r => r.to !== me.id);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-declined', from:me.id, to:fromId });
  publishToUserTopic(fromId, 'friend-declined');
  refreshFriendsUI();
}
function cancelFriendRequest(toId){
  const mine = fEntry(me.id), theirs = fEntry(toId);
  mine.out = mine.out.filter(r => r.to !== toId);
  theirs.in = theirs.in.filter(r => r.from !== me.id);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-declined', from:me.id, to:toId });
  publishToUserTopic(toId, 'friend-declined');
  refreshFriendsUI();
}
function notifyAccountDeleted(){
  try {
    friendIds().forEach(fid => {
      publishToUserTopic(fid, 'account-deleted');
      publishToPeer(fid, relayMsg('account-deleted'));
      bc?.postMessage({ type:'account-deleted', from:me.id, to:fid });
    });
  } catch(e){}
}
function applyAccountDeleted(fromId, handle){
  if (!fromId || !me || fromId === me.id) return;
  const known = contactById(fromId);
  saveRemoteUser({ fromId, handle: handle || known?.username, name: known?.name, color: known?.color });
  if (remoteUsers[fromId]){ remoteUsers[fromId].deleted = true; saveJSON(K.remote, remoteUsers); }
  const k = convKey(me.id, fromId);
  allMessages[k] = [{ id:uid(), type:'system', systemKind:'account-deleted', senderId:fromId,
    text:'🚫 Tài khoản @' + (handle || known?.username || '') + ' đã bị xoá — toàn bộ tin nhắn với họ đã bị xoá khỏi máy bạn.',
    time:Date.now(), status:'seen', reactions:{}, deletedFor:[] }];
  saveJSON(K.msgs, allMessages);
  const mine = fEntry(me.id);
  mine.friends = mine.friends.filter(id => id !== fromId);
  mine.in = mine.in.filter(r => r.from !== fromId);
  mine.out = mine.out.filter(r => r.to !== fromId);
  saveFriendsDB();
  if (activePeerId === fromId) renderMessages();
  refreshFriendsUI();
  toast('🗑️ @' + (handle || known?.username || '') + ' đã xoá tài khoản — đoạn chat với họ đã bị xoá khỏi máy bạn');
  ding();
}
function wipeConversation(peerId){
  const k = convKey(me.id, peerId);
  if (allMessages[k]){ delete allMessages[k]; saveJSON(K.msgs, allMessages); }
}
function removeFriend(otherId){
  wipeConversation(otherId);
  fEntry(me.id).friends = fEntry(me.id).friends.filter(id => id !== otherId);
  fEntry(otherId).friends = fEntry(otherId).friends.filter(id => id !== me.id);
  const otherHandle = contactById(otherId)?.username || '';
  const mf = fEntry(me.id);
  mf.in = mf.in.filter(r => r.from !== otherId);
  mf.out = mf.out.filter(r => r.to !== otherId && r.handle !== otherHandle);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-removed', from:me.id, to:otherId });
  publishToUserTopic(otherId, 'friend-removed');
  if (activePeerId === otherId) $('#backBtn').click();
  refreshFriendsUI();
}
function renderFriendSections(){
  const inc = $('#incomingSection'), out = $('#outgoingSection');
  if (!inc || !out) return;
  const mine = myFriendsData();
  const note = $('#notifEmptyNote'); if (note) note.classList.toggle('hidden', mine.in.length > 0 || mine.out.length > 0);
  inc.innerHTML = mine.in.length ? '<b class="sub-title">👥 Lời mời kết bạn đến</b>' + mine.in.map(r => {
    const u = contactById(r.from); if (!u) return '';
    return `<div class="friend-sec-row"><span class="avatar" style="background:${u.color}">${initials(u.name)}</span><span class="fmain"><b>${esc(displayName(u))}</b><small>@${esc(u.username)}</small></span><button class="fact-btn fact-accept" data-fact="accept" data-fact-id="${u.id}">✓ Chấp nhận</button><button class="fact-btn fact-ghost fact-remove" data-fact="decline" data-fact-id="${u.id}">Từ chối</button></div>`;
  }).join('') : '';
  out.innerHTML = mine.out.length ? '<b class="sub-title">⏳ Đã gửi lời mời</b>' + mine.out.map(r => {
    const u = r.to ? contactById(r.to) : null;
    if (!u && !r.handle) return '';
    const label = u ? displayName(u) : ('@' + r.handle);
    const sub = u ? ('@' + u.username + ' — đang chờ chấp nhận') : ('@' + r.handle + ' — đang chờ chấp nhận (qua mạng)');
    const fid = u ? u.id : r.handle;
    const fact = u ? 'cancel' : 'cancel-remote';
    return `<div class="friend-sec-row"><span class="avatar" style="background:${u ? u.color : '#666'}">${initials(label)}</span><span class="fmain"><b>${esc(label)}</b><small>${esc(sub)}</small></span><button class="fact-btn fact-ghost" data-fact="${fact}" data-fact-id="${fid}">Huỷ</button></div>`;
  }).join('') : '';
}
function openFriendModal(){
  openModal('newChatModal');
}

/* Dọn các hội thoại mồ côi (liên hệ không còn tồn tại trong danh sách người dùng) */
function purgeOrphanConversations(){
  const valid = new Set([...users.map(u => u.id), ...Object.values(remoteUsers).map(u => u.id)]);
  let changed = false;
  Object.keys(allMessages).forEach(k => {
    const [a,b] = k.split('__');
    if (!valid.has(a) || !valid.has(b)){ delete allMessages[k]; changed = true; }
  });
  if (changed) saveJSON(K.msgs, allMessages);
  if (readMap[me.id]){
    Object.keys(readMap[me.id]).forEach(k => {
      const [a,b] = k.split('__');
      if (!valid.has(a) || !valid.has(b)) delete readMap[me.id][k];
    });
    saveJSON(K.read, readMap);
  }
}

/* ---------- Vào app ---------- */
function applyTheme(){
  const t = localStorage.getItem('chatx_theme_' + me.id) || 'light';
  if (t === 'dark') document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  $('#themeBtn').textContent = t === 'dark' ? '☀️' : '🌙';
}
function enterApp(user){
  me = user;
  users = loadJSON(K.users, users);
  me = users.find(u => u.id === user.id) || user;
  allMessages = loadJSON(K.msgs, allMessages);
  readMap = loadJSON(K.read, readMap);
  friendsDB = loadJSON(K.friends, friendsDB);
  purgeOrphanConversations();
  applyTheme();
  $('#authScreen').classList.add('hidden');
  $('#appScreen').classList.remove('hidden');
  renderMe(); renderChatList(); renderOnlineRow(); updateFriendBadge();
  broadcastPresence();
  connectMqtt();
  if (mqttConnected && me){ try { mqttClient.subscribe(userTopic(me.username)); } catch(e){} friendIds().forEach(subscribePair); }
  if (isAdminUser(me)) publishBanList();
  fetchGeoInfo();
  evaluateBan();
  setInterval(broadcastPresence, 4000);
  toast('👋 Xin chào ' + me.name + '! Tin nhắn của bạn được lưu trên máy này.');
}
function renderMe(){
  const av = $('#meAvatar');
  av.textContent = initials(me.name); av.style.background = me.color;
  $('#meName').textContent = isAdminUser(me) ? '⭐ 🔨 Admin' : me.name;
  $('#adminBtn')?.classList.toggle('hidden', !isAdminUser(me));
  if (me.isAnon || IS_APP) $('#meStatus').textContent = '🕶️ Ẩn danh · @' + me.username;
  $('#editAvatar').textContent = initials(me.name); $('#editAvatar').style.background = me.color;
}
function logout(force){
  /* Danh tính ẩn danh không có mật khẩu để quay lại -> đăng xuất = huỷ sạch, giống xoá app */
  if (me && (me.isAnon || IS_APP)){
    if (!force && !confirm('🕶️ Huỷ danh tính ẩn danh?\n\nTên gọi, mã @' + (me.username||'') + ', toàn bộ tin nhắn và dữ liệu trên máy này sẽ bị xoá vĩnh viễn — giống như gỡ app. Không khôi phục được!')) return;
    notifyAccountDeleted();
    setTimeout(() => {
      Object.keys(localStorage).filter(k => k.startsWith('chatx_')).forEach(k => localStorage.removeItem(k));
      localStorage.removeItem(K.session);
      location.reload();
    }, 1200);
    return;
  }
  localStorage.removeItem(K.session);
  location.reload();
}
$('#logoutBtn').onclick = logout;
$('#logoutBtn2').onclick = logout;
$('#themeBtn').onclick = () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  if (dark) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = 'dark';
  localStorage.setItem('chatx_theme_' + me.id, dark ? 'light' : 'dark');
  $('#themeBtn').textContent = dark ? '🌙' : '☀️';
};

/* ---------- Danh sách chat ---------- */
function allContacts(){
  const ids = new Set(friendIds());
  return [...users, ...Object.values(remoteUsers)].filter(u => {
    if (u.id === me.id) return false;
    if (ids.has(u.id)) return true;
    return !!u.deleted && (allMessages[convKey(me.id, u.id)] || []).some(m => m.type === 'system');
  });
}
function renderOnlineRow(){
  const row = $('#onlineRow'); row.innerHTML = '';
  const list = allContacts().filter(isOnline);
  if (!list.length){ row.innerHTML = '<span style="font-size:12px;color:var(--muted)">Không ai đang online lúc này</span>'; return; }
  list.forEach(c => {
    const d = document.createElement('button');
    d.className = 'online-item';
    d.innerHTML = `<span class="avatar-wrap"><span class="avatar" style="background:${c.color}">${initials(c.name)}</span><span class="dot on"></span></span><span>${esc(c.name.split(' ').pop())}</span>`;
    d.onclick = () => openConversation(c.id);
    row.appendChild(d);
  });
}
function lastMsgPreview(m){
  if (!m) return 'Chưa có tin nhắn — bắt đầu chat nào!';
  if (m.recalled) return 'Tin nhắn đã thu hồi';
  if (m.type === 'system') return m.text;
  if (m.type === 'image') return '📷 Hình ảnh';
  if (m.type === 'audio') return '🎙️ Tin nhắn thoại';
  return m.text;
}
function renderChatList(){
  if (!me) return;
  const listEl = $('#chatList'); listEl.innerHTML = '';
  const q = searchQuery.trim().toLowerCase();
  let contacts = allContacts().map(c => {
    const msgs = visibleMsgs(c.id);
    const last = msgs[msgs.length-1] || null;
    return { c, last, unread: unreadCount(c.id) };
  });
  if (q){
    contacts = contacts.filter(({c,last}) =>
      c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q) ||
      (last && last.text && last.text.toLowerCase().includes(q)));
  }
  contacts.sort((a,b) => (b.last?.time||0) - (a.last?.time||0));
  if (!contacts.length){
    if (!q && friendIds().length === 0){
      listEl.innerHTML = `<div class="empty-friends">👥<b>Chưa có bạn nào</b><span>Bạn chưa kết bạn với ai nên danh sách trống.<br>Bấm nút Kết bạn bên trên, nhập @username của bạn bè để bắt đầu.</span><button class="btn-primary small" id="emptyAddFriendBtn">➕ Kết bạn</button></div>`;
      $('#emptyAddFriendBtn').onclick = openFriendModal;
    } else {
      listEl.innerHTML = '<p style="padding:16px;color:var(--muted);font-size:14px">Không tìm thấy ai.</p>';
    }
    return;
  }
  contacts.forEach(({c,last,unread}) => {
    const item = document.createElement('div');
    item.className = 'chat-item' + (activePeerId === c.id ? ' active' : '');
    const prefix = last && last.senderId === me.id ? 'Bạn: ' : '';
    item.innerHTML = `
      <span class="avatar-wrap"><span class="avatar" style="background:${c.color}">${initials(c.name)}</span><span class="dot ${isOnline(c)?'on':''}"></span></span>
      <div class="chat-item-main">
        <div class="chat-item-name"><b>${esc(displayName(c))}</b><time>${last?fmtTime(last.time):''}</time></div>
        <div class="last-msg ${unread?'unread-txt':''}">${esc(prefix + lastMsgPreview(last))}</div>
      </div>
      ${unread?`<span class="unread">${unread}</span>`:''}`;
    item.onclick = () => openConversation(c.id);
    listEl.appendChild(item);
  });
}
$('#searchInput').oninput = e => { searchQuery = e.target.value; renderChatList(); };

/* ---------- Mở cuộc trò chuyện ---------- */
function openConversation(peerId){
  activePeerId = peerId;
  replyToMsg = null; updateReplyBar();
  const c = contactById(peerId);
  $('#emptyChat').classList.add('hidden');
  $('#chatView').classList.remove('hidden');
  $('#appScreen').classList.add('mobile-chat');
  $('#peerAvatar').textContent = initials(c.name);
  $('#peerAvatar').style.background = c.color;
  $('#peerName').textContent = displayName(c);
  $('#typingAvatar').textContent = initials(c.name);
  $('#typingAvatar').style.background = c.color;
  updatePeerStatus();
  renderMessages();
  renderChatList();
  markRead(peerId);
  renderChatList();
  fillInfoPanel();
  setTimeout(() => $('#msgInput').focus(), 50);
}
function updatePeerStatus(){
  const c = contactById(activePeerId);
  const el = $('#peerStatus'), dot = $('#peerDot');
  if (!c) return;
  const typing = typingUntil[c.id] && typingUntil[c.id] > Date.now();
  dot.className = 'dot' + (isOnline(c) ? ' on' : '');
  if (typing){ el.textContent = 'Đang nhập...'; el.className = 'on'; }
  else if (isOnline(c)){ el.textContent = 'Đang hoạt động'; el.className = 'on'; }
  else { el.textContent = 'Ngoại tuyến'; el.className = ''; }
  $('#typingRow').classList.toggle('hidden', !(typing && activePeerId === c.id));
}
$('#backBtn').onclick = () => {
  $('#appScreen').classList.remove('mobile-chat');
  activePeerId = null;
  $('#chatView').classList.add('hidden');
  $('#emptyChat').classList.remove('hidden');
  $('#infoPanel').classList.add('hidden');
  renderChatList();
};
/* Nút Back của Android gọi hàm này: đang ở khung chat thì quay về danh sách, trả true */
window.exitChatToList = function(){
  const app = document.getElementById('appScreen');
  if (app && app.classList.contains('mobile-chat')){ $('#backBtn').click(); return true; }
  return false;
};

/* ---------- Render tin nhắn ---------- */
function msgById(peerId, id){ return visibleMsgs(peerId).find(m => m.id === id); }
function renderMessages(){
  const box = $('#messages');
  if (!activePeerId) return;
  const msgs = visibleMsgs(activePeerId);
  box.innerHTML = '';
  let lastDay = '';
  msgs.forEach(m => {
    const dl = dayLabel(m.time);
    if (dl !== lastDay){ lastDay = dl; box.innerHTML += `<div class="date-sep">${esc(dl)}</div>`; }
    if (m.type === 'system'){
      const sys = document.createElement('div');
      sys.className = 'date-sep';
      sys.style.cssText = 'max-width:92%;text-align:center;line-height:1.5;white-space:normal';
      sys.textContent = m.text;
      box.appendChild(sys);
      return;
    }
    const mine = m.senderId === me.id;
    const peer = contactById(m.senderId);
    const row = document.createElement('div');
    row.className = 'msg-row' + (mine ? ' me' : '');
    row.id = 'msg-' + m.id;
    let inner = '';
    if (!mine && peer) inner += `<span class="avatar" style="background:${peer.color}">${initials(peer.name)}</span>`;
    let bubbleContent;
    if (m.recalled) bubbleContent = '<i>🚫 Tin nhắn đã thu hồi</i>';
    else if (m.type === 'image') bubbleContent = `<img src="${m.image}" alt="ảnh">` + (m.text ? `<div style="margin-top:6px">${esc(m.text).replace(/\n/g,'<br>')}</div>` : '');
    else if (m.type === 'audio') bubbleContent = `<audio controls src="${m.image}"></audio>`;
    else bubbleContent = esc(m.text).replace(/\n/g,'<br>');
    const replyHtml = m.replyToId && msgById(activePeerId, m.replyToId) ? (() => {
      const r = msgById(activePeerId, m.replyToId);
      return `<div class="reply-quote">${esc(lastMsgPreview(r))}</div>`;
    })() : '';
    const myReaction = m.reactions?.[me.id];
    const anyReaction = Object.values(m.reactions||{})[0];
    const ticks = mine ? (m.status === 'seen' ? '<span class="seen">✓✓ đã xem</span>' : (isOnline(contactById(activePeerId)) ? '✓✓' : '✓')) : '';
    inner += `<div class="bubble-wrap">${replyHtml}<div class="bubble" data-msg="${m.id}">${bubbleContent}</div>
      ${anyReaction ? `<span class="reaction-badge">${esc(anyReaction)}</span>` : ''}
      <div class="msg-meta"><span>${fmtTime(m.time)}</span>${ticks}</div></div>`;
    inner += `<div class="msg-actions">
      <button data-act="react" data-id="${m.id}" title="Thả ❤️">❤️</button>
      <button data-act="reply" data-id="${m.id}" title="Trả lời">↩️</button>
      <button data-act="menu" data-id="${m.id}" title="Thêm">⋯</button></div>`;
    row.innerHTML = inner;
    if (m.recalled) row.classList.add('msg', 'deleted');
    box.appendChild(row);
  });
  box.scrollTop = box.scrollHeight;
  updatePeerStatus();
}
$('#messages').addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (btn){
    const m = msgById(activePeerId, btn.dataset.id);
    if (!m) return;
    if (btn.dataset.act === 'react') toggleReaction(m);
    if (btn.dataset.act === 'reply') startReply(m);
    if (btn.dataset.act === 'menu') showContextMenu(btn.getBoundingClientRect(), m);
    e.stopPropagation();
    return;
  }
  const imgEl = e.target.closest('.bubble img');
  if (imgEl){ openImageViewer(imgEl.getAttribute('src')); return; }
  const bubble = e.target.closest('.bubble');
  if (bubble){
    const m = msgById(activePeerId, bubble.dataset.msg);
    if (m && e.detail === 2) toggleReaction(m); // double-click thả tim
  }
});
$('#messages').addEventListener('contextmenu', e => {
  const bubble = e.target.closest('.bubble');
  if (!bubble) return;
  e.preventDefault();
  const m = msgById(activePeerId, bubble.dataset.msg);
  if (m) showContextMenu(bubble.getBoundingClientRect(), m);
});

/* ---------- Gửi tin ---------- */
function pushMessage(peerId, msg){
  const k = convKey(me.id, peerId);
  allMessages[k] = allMessages[k] || [];
  allMessages[k].push(msg);
  saveJSON(K.msgs, allMessages);
  bc?.postMessage({ type:'message', from:me.id, to:peerId, msg });
  if (JSON.stringify(msg).length < 200000) publishToPeer(peerId, relayMsg('msg', { msg }));
  else toast('⚠️ Tin quá lớn (ảnh nặng) nên chỉ lưu trên máy này, chưa gửi qua relay công cộng được');
}
function sendText(text, type='text', extra={}){
  if (!activePeerId) return;
  const peer = contactById(activePeerId);
  if (peer?.deleted) return toast('🚫 Tài khoản này đã bị xoá — toàn bộ đoạn chat đã bị xoá');
  const msg = {
    id:uid(), senderId:me.id, type, text:text||'', time:Date.now(),
    status: 'sent',
    reactions:{}, deletedFor:[], replyToId: replyToMsg?.id || null, ...extra
  };
  pushMessage(activePeerId, msg);
  replyToMsg = null; updateReplyBar();
  renderMessages(); renderChatList();
  markRead(activePeerId);
}
function mutedPeers(){
  return loadJSON('chatx_muted_' + me.id, []);
}
function notifyIncoming(peer, text){
  if (mutedPeers().includes(peer.id)) return;
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden){
    try { new Notification(peer.name + ' đã nhắn tin', { body:text.slice(0,120), icon:'' }); } catch(e){}
  }
}
const msgInput = $('#msgInput');
msgInput.addEventListener('input', () => {
  msgInput.style.height = 'auto';
  msgInput.style.height = Math.min(msgInput.scrollHeight, 120) + 'px';
  if (activePeerId){
    bc?.postMessage({ type:'typing', from:me.id, to:activePeerId });
    const now = Date.now();
    if (now - lastTypingSent > 1500){ lastTypingSent = now; publishToPeer(activePeerId, relayMsg('typing')); }
  }
});
msgInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey){
    e.preventDefault();
    sendCurrent();
  }
});
$('#sendBtn').onclick = sendCurrent;
function sendCurrent(){
  const text = msgInput.value.trim();
  if (!text) return;
  msgInput.value = ''; msgInput.style.height = 'auto';
  sendText(text);
}

/* Emoji + ảnh + ghi âm */
const EMOJIS = ['😊','😂','❤️','👍','🎉','😍','🤔','😮','😢','🙏','🔥','💯','👏','🥰','😴','🤣','✨','☕','🍜','🧋','⚽','🎵','📸','🌸','🚀','💬','👋','🙌','😎','🤗','💪','🎂'];
(function buildEmoji(){
  const p = $('#emojiPicker');
  EMOJIS.forEach(em => {
    const b = document.createElement('button');
    b.textContent = em; b.type = 'button';
    b.onclick = () => { msgInput.value += em; msgInput.focus(); msgInput.dispatchEvent(new Event('input')); };
    p.appendChild(b);
  });
})();
$('#emojiBtn').onclick = e => { e.stopPropagation(); $('#emojiPicker').classList.toggle('hidden'); };
document.addEventListener('click', e => {
  if (!e.target.closest('#emojiPicker') && !e.target.closest('#emojiBtn')) $('#emojiPicker').classList.add('hidden');
});
$('#imageBtn').onclick = () => $('#imageInput').click();
$('#imageInput').onchange = e => {
  const file = e.target.files[0];
  if (!file || !activePeerId) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 1100, scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width*scale); canvas.height = Math.round(img.height*scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      sendText('', 'image', { image: canvas.toDataURL('image/jpeg', .85) });
    };
    img.onerror = () => sendText('', 'image', { image: reader.result });
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
};
$('#micBtn').onclick = async () => {
  if (recording){ mediaRecorder?.stop(); return; }
  try{
    const stream = await navigator.mediaDevices.getUserMedia({ audio:true });
    mediaRecorder = new MediaRecorder(stream);
    recChunks = [];
    mediaRecorder.ondataavailable = ev => recChunks.push(ev.data);
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      recording = false; $('#micBtn').classList.remove('recording'); $('#micBtn').textContent = '🎙️';
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      const r = new FileReader();
      r.onload = () => sendText('', 'audio', { image: r.result });
      r.readAsDataURL(blob);
    };
    mediaRecorder.start();
    recording = true;
    $('#micBtn').classList.add('recording'); $('#micBtn').textContent = '⏹️';
    toast('🎙️ Đang ghi âm... bấm lại nút mic để gửi');
  }catch(err){
    toast('Không mở được mic. Hãy cho phép quyền ghi âm trong trình duyệt nhé!');
  }
};

/* ---------- Trả lời, cảm xúc, menu ---------- */
function updateReplyBar(){
  const bar = $('#replyBar');
  if (!replyToMsg){ bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  $('#replyText').textContent = lastMsgPreview(replyToMsg);
}
$('#cancelReply').onclick = () => { replyToMsg = null; updateReplyBar(); };
function startReply(m){ replyToMsg = m; updateReplyBar(); msgInput.focus(); }
function openImageViewer(src){
  const m = $('#imageModal'), im = $('#lightboxImg');
  if (!m || !im || !src) return;
  im.src = src;
  m.classList.remove('hidden');
}
$('#imageModal')?.addEventListener('click', () => $('#imageModal').classList.add('hidden'));
function toggleReaction(m){
  const arr = allMessages[convKey(me.id, activePeerId)] || [];
  const target = arr.find(x => x.id === m.id);
  if (!target) return;
  target.reactions = target.reactions || {};
  if (target.reactions[me.id]) delete target.reactions[me.id];
  else target.reactions[me.id] = '❤️';
  saveJSON(K.msgs, allMessages);
  bc?.postMessage({ type:'reaction', from:me.id, to:activePeerId, msgId:m.id, emoji:target.reactions[me.id]||null });
  publishToPeer(activePeerId, relayMsg('reaction', { msgId:m.id, emoji:target.reactions[me.id]||null }));
  renderMessages();
}
function showContextMenu(rect, m){
  closeContextMenu();
  const menu = document.createElement('div');
  menu.className = 'context-menu'; menu.id = 'contextMenu';
  const mine = m.senderId === me.id;
  menu.innerHTML = `<div class="r-row">${['❤️','😂','😮','😢','👍'].map(e=>`<button data-r="${e}">${e}</button>`).join('')}</div>
    <button data-a="reply">↩️ Trả lời</button>
    <button data-a="copy">📋 Sao chép</button>
    ${mine && !m.recalled ? '<button data-a="recall">🚫 Thu hồi tin nhắn</button>' : ''}
    <button data-a="delete" class="danger">🗑️ Xoá phía tôi</button>`;
  document.body.appendChild(menu);
  const x = Math.min(rect.left, window.innerWidth - 210), y = Math.min(rect.bottom + 6, window.innerHeight - 230);
  menu.style.left = Math.max(8,x) + 'px';
  menu.style.top = Math.max(8,y) + 'px';
  menu.onclick = e => {
    const r = e.target.closest('[data-r]'), a = e.target.closest('[data-a]');
    if (r){
      const arr = allMessages[convKey(me.id, activePeerId)] || [];
      const t = arr.find(x => x.id === m.id);
      if (t){ t.reactions = t.reactions||{}; t.reactions[me.id] = r.dataset.r; saveJSON(K.msgs, allMessages);
        bc?.postMessage({ type:'reaction', from:me.id, to:activePeerId, msgId:m.id, emoji:r.dataset.r }); publishToPeer(activePeerId, relayMsg('reaction', { msgId:m.id, emoji:r.dataset.r })); renderMessages(); }
    }
    if (a){
      const act = a.dataset.a;
      if (act === 'reply') startReply(m);
      if (act === 'copy'){ navigator.clipboard?.writeText(lastMsgPreview(m)); toast('📋 Đã sao chép tin nhắn'); }
      if (act === 'recall'){
        const arr = allMessages[convKey(me.id, activePeerId)] || [];
        const t = arr.find(x => x.id === m.id);
        if (t){ t.recalled = true; t.text = ''; saveJSON(K.msgs, allMessages);
          bc?.postMessage({ type:'recall', from:me.id, to:activePeerId, msgId:m.id }); publishToPeer(activePeerId, relayMsg('recall', { msgId:m.id })); renderMessages(); renderChatList(); }
      }
      if (act === 'delete'){
        const arr = allMessages[convKey(me.id, activePeerId)] || [];
        const t = arr.find(x => x.id === m.id);
        if (t){ t.deletedFor = [...(t.deletedFor||[]), me.id]; saveJSON(K.msgs, allMessages); renderMessages(); renderChatList(); }
      }
    }
    closeContextMenu();
  };
  setTimeout(() => document.addEventListener('pointerdown', outsideMenu, { once:true }), 0);
}
function outsideMenu(e){ if (!e.target.closest('.context-menu')) closeContextMenu(); }
function closeContextMenu(){ $$('.context-menu').forEach(el => el.remove()); }
document.addEventListener('keydown', e => { if (e.key === 'Escape'){ closeContextMenu(); $('#emojiPicker').classList.add('hidden'); } });

/* ---------- BroadcastChannel: chat người thật giữa các tab ---------- */
function broadcastPresence(){
  if (!me) return;
  bc?.postMessage({ type:'presence', userId:me.id, name:me.name });
}
if (bc){
  bc.onmessage = ev => {
    const d = ev.data || {};
    if (!me) return;
    if (d.type === 'presence'){
      if (d.userId === me.id) return;
      realLastSeen[d.userId] = Date.now();
      renderOnlineRow(); renderChatList();
      if (activePeerId === d.userId) updatePeerStatus();
      return;
    }
    if (d.to !== me.id) return;
    if (['friend-request','friend-accepted','friend-declined','friend-removed','account-deleted'].includes(d.type)){
      if (d.type === 'account-deleted'){ applyAccountDeleted(d.from, contactById(d.from)?.username); return; }
      friendsDB = loadJSON(K.friends, friendsDB);
      const other = contactById(d.from);
      if (d.type === 'friend-request') toast('👥 ' + (other?.name || 'Ai đó') + ' gửi lời mời kết bạn — bấm nút Kết bạn (có chấm đỏ) để chấp nhận nhé');
      if (d.type === 'friend-accepted') toast('🎉 ' + (other?.name || 'Bạn bè') + ' đã chấp nhận kết bạn!');
      if (d.type === 'friend-removed'){ wipeConversation(d.from); if (activePeerId === d.from) $('#backBtn').click(); }
      refreshFriendsUI();
    }
    if (d.type === 'message'){
      allMessages = loadJSON(K.msgs, allMessages);
      if (activePeerId === d.from){ renderMessages(); markRead(d.from); }
      else { notifyIncoming(contactById(d.from) || {id:d.from, name:'Bạn bè'}, d.msg?.text || 'Tin nhắn mới'); ding(); }
      renderChatList();
    }
    if (d.type === 'typing'){
      typingUntil[d.from] = Date.now() + 2500;
      if (activePeerId === d.from) updatePeerStatus();
    }
    if (d.type === 'read'){
      const arr = allMessages[convKey(me.id, d.from)] || [];
      arr.forEach(m => { if (m.senderId === me.id) m.status = 'seen'; });
      saveJSON(K.msgs, allMessages);
      if (activePeerId === d.from) renderMessages();
    }
    if (d.type === 'reaction' || d.type === 'recall'){
      allMessages = loadJSON(K.msgs, allMessages);
      if (activePeerId === d.from){ renderMessages(); renderChatList(); }
    }
    if (d.type === 'clear'){
      allMessages = loadJSON(K.msgs, allMessages);
      if (activePeerId === d.from){ renderMessages(); }
      renderChatList();
    }
  };
}
/* Native (Android) gọi khi phát hiện chụp màn hình: thông báo ngay cho người đang chat */
window.onScreenshotDetected = function(){
  try {
    ding();
    toast('📸 Phát hiện chụp màn hình — đã thông báo cho người đang chat với bạn');
    if (!me || !activePeerId) return;
    const now = new Date().toLocaleTimeString('vi-VN', { hour:'2-digit', minute:'2-digit' });
    const k = convKey(me.id, activePeerId);
    allMessages[k] = allMessages[k] || [];
    allMessages[k].push({ id:uid(), type:'system', systemKind:'screenshot', senderId:me.id,
      text:'📸 Bạn vừa chụp màn hình lúc ' + now + ' — đối phương đã được thông báo',
      time:Date.now(), status:'seen', reactions:{}, deletedFor:[] });
    saveJSON(K.msgs, allMessages);
    renderMessages();
    publishToPeer(activePeerId, relayMsg('screenshot', { at:now }));
  } catch(e){}
};

/* ---------- Admin: cấm người dùng / IP / quốc gia qua relay ---------- */
let myGeo = { ip:'', country:'' };
function loadBans(){
  const b = loadJSON(K.bans, { users:[], ips:[], countries:[] });
  b.users = b.users || []; b.ips = b.ips || []; b.countries = b.countries || [];
  return b;
}
function publishBanList(){
  if (!mqttClient || !isAdminUser(me)) return;
  try { mqttClient.publish(RT + '/admin/bans', JSON.stringify({ kind:'banlist', bans:loadBans() }), { qos:1, retain:true }); } catch(e){}
}
async function fetchGeoInfo(){
  try {
    const r = await fetch('https://ipapi.co/json/');
    if (r.ok){ const j = await r.json(); myGeo = { ip:j.ip || '', country:j.country_code || '' }; }
  } catch(e){}
  if (!myGeo.ip){
    try { const r2 = await fetch('https://api.ipify.org?format=json'); const j2 = await r2.json(); myGeo.ip = j2.ip || ''; } catch(e){}
  }
  evaluateBan();
  renderAdminPanel();
}
function evaluateBan(){
  if (isAdminUser(me)) return;
  const bans = loadBans();
  const reasons = [];
  if (me?.username && bans.users.includes(String(me.username).toLowerCase())) reasons.push('người dùng @' + me.username);
  if (myGeo.ip && bans.ips.includes(myGeo.ip)) reasons.push('địa chỉ IP ' + myGeo.ip);
  const cc = String(myGeo.country || '').toUpperCase();
  if (cc && bans.countries.includes(cc)) reasons.push('quốc gia ' + cc);
  if (reasons.length) showBannedScreen(reasons.join(', '));
}
function showBannedScreen(reason){
  const rs = $('#bannedReason');
  if (rs) rs.textContent = 'Thiết bị/tài khoản của bạn bị cấm vì: ' + reason + '. Nếu bạn nghĩ đây là nhầm lẫn, hãy liên hệ quản trị viên.';
  $('#bannedScreen')?.classList.remove('hidden');
  $('#appScreen')?.classList.add('hidden');
  $('#authScreen')?.classList.add('hidden');
}
function renderAdminPanel(){
  if (!isAdminUser(me)) return;
  const g = $('#adminGeoNote');
  if (g) g.textContent = '🌐 IP của bạn: ' + (myGeo.ip || 'đang kiểm tra...') + ' • Quốc gia: ' + (myGeo.country || '...');
  const el = $('#banList'); if (!el) return;
  const bans = loadBans();
  const row = (val, type, label) => `<div class="friend-sec-row"><span class="fmain"><b>${esc(label)}</b><small>${esc(type === 'users' ? '@' + val : val)}</small></span><button class="fact-btn fact-ghost fact-remove" data-unban="${esc(val)}" data-unban-type="${type}">Gỡ cấm</button></div>`;
  let h = '';
  bans.users.forEach(v => { h += row(v, 'users', 'Người dùng bị cấm'); });
  bans.ips.forEach(v => { h += row(v, 'ips', 'IP bị cấm'); });
  bans.countries.forEach(v => { h += row(v, 'countries', 'Quốc gia bị cấm'); });
  el.innerHTML = h || '<p class="modal-note">Chưa cấm ai.</p>';
}
function addBan(type, raw){
  let val = String(raw || '').trim();
  if (type === 'users') val = val.replace(/^@/, '').toLowerCase();
  if (type === 'countries') val = val.toUpperCase();
  if (type === 'ips') val = val.toLowerCase();
  if (!val) return toast('Hãy nhập giá trị cần cấm');
  if (type === 'countries' && !/^[A-Z]{2}$/.test(val)) return toast('Mã quốc gia gồm 2 chữ cái, ví dụ VN, US, CN');
  const bans = loadBans();
  if (bans[type].includes(val)) return toast('Đã có trong danh sách cấm rồi');
  bans[type].push(val);
  saveJSON(K.bans, bans);
  publishBanList();
  renderAdminPanel();
  toast('⛔ Đã cấm ' + (type === 'users' ? '@' + val : type === 'ips' ? 'IP ' + val : 'quốc gia ' + val) + ' — đồng bộ qua relay ngay');
}
function removeBan(type, val){
  const bans = loadBans();
  bans[type] = bans[type].filter(v => v !== val);
  saveJSON(K.bans, bans);
  publishBanList();
  renderAdminPanel();
  toast('✅ Đã gỡ cấm ' + val);
}
$('#adminBtn')?.addEventListener('click', () => { renderAdminPanel(); openModal('adminModal'); });
$('#banUserBtn')?.addEventListener('click', () => addBan('users', $('#banUserInput').value));
$('#banIpBtn')?.addEventListener('click', () => addBan('ips', $('#banIpInput').value));
$('#banCountryBtn')?.addEventListener('click', () => addBan('countries', $('#banCountryInput').value));
$('#adminModal')?.addEventListener('click', e => {
  const b = e.target.closest('[data-unban]');
  if (b) removeBan(b.dataset.unbanType, b.dataset.unban);
});

/* ---------- Relay qua mạng (MQTT công cộng) — kết bạn & nhắn xuyên máy ---------- */
let mqttClient = null, mqttConnected = false, lastTypingSent = 0;
const RELAY_URL = 'wss://broker.hivemq.com:8884/mqtt';
const RT = 'chatx1';
function relayMsg(kind, extra = {}){ return { kind, fromId:me.id, handle:me.username, name:me.name, color:me.color, isAdmin:isAdminUser(me), ...extra }; }
function pairTopic(h1, h2){ return RT + '/c/' + [String(h1||'').toLowerCase(), String(h2||'').toLowerCase()].sort().join('~'); }
function userTopic(h){ return RT + '/u/' + String(h||'').toLowerCase(); }
function setRelayStatus(t){ const el = $('#relayStatus'); if (el) el.textContent = t; }
function mqttPublish(topic, payload){
  if (!mqttClient) return false;
  try { mqttClient.publish(topic, JSON.stringify(payload), { qos:0 }); return true; } catch(e){ return false; }
}
function publishToUserHandle(handle, kind){
  if (!me || !handle) return false;
  return mqttPublish(userTopic(handle), relayMsg(kind));
}
function publishToUserTopic(userId, kind){
  const u = contactById(userId);
  if (!u?.username) return false;
  return publishToUserHandle(u.username, kind);
}
function publishToPeer(peerId, payload){
  const u = contactById(peerId);
  if (!u?.username) return false;
  return mqttPublish(pairTopic(me.username, u.username), payload);
}
function subscribePair(peerId){
  if (!me) return;
  const u = contactById(peerId);
  if (u?.username && mqttClient){ try { mqttClient.subscribe(pairTopic(me.username, u.username)); } catch(e){} }
}
function saveRemoteUser(p){
  if (!p || !p.fromId || p.fromId === me.id) return;
  if (users.some(u => u.id === p.fromId)) return;
  remoteUsers[p.fromId] = { id:p.fromId, name:p.name || p.handle || 'Bạn bè', username:p.handle || '', color:p.color || '#666', isRemote:true, isAdmin:!!p.isAdmin };
  saveJSON(K.remote, remoteUsers);
}
function publishPresence(){
  if (!me || !mqttConnected) return;
  friendIds().forEach(id => publishToPeer(id, relayMsg('presence')));
}
function cancelRemoteRequest(handle){
  const mine = fEntry(me.id);
  mine.out = mine.out.filter(r => r.handle !== handle);
  saveFriendsDB();
  publishToUserHandle(handle, 'friend-declined');
  refreshFriendsUI();
}
function connectMqtt(){
  if (mqttClient || !me) return;
  if (!window.mqtt){ setRelayStatus('💾 Lưu trên máy này'); return; }
  try {
    mqttClient = window.mqtt.connect(RELAY_URL, {
      clientId: 'chatx-' + String(me?.username || 'guest').replace(/[^a-zA-Z0-9-_]/g, '-') + '-' + uid(),
      reconnectPeriod: 5000, connectTimeout: 12000, keepalive: 30, queueQoSZero: true
    });
  } catch(e){ setRelayStatus('🌐 Relay: không khả dụng'); return; }
  mqttClient.on('connect', () => {
    mqttConnected = true;
    setRelayStatus('🌐 Relay qua mạng: đã kết nối');
    try { mqttClient.subscribe(RT + '/admin/bans'); } catch(e){}
    if (me){ try { mqttClient.subscribe(userTopic(me.username)); } catch(e){} }
    if (me) friendIds().forEach(subscribePair);
    publishPresence();
    if (isAdminUser(me)) publishBanList();
  });
  mqttClient.on('offline', () => { mqttConnected = false; setRelayStatus('🌐 Relay: mất kết nối, đang thử lại...'); });
  mqttClient.on('error', () => setRelayStatus('🌐 Relay: đang kết nối lại...'));
  mqttClient.on('message', (topic, payload) => handleRelayMessage(topic, payload));
  setInterval(() => { if (me && mqttConnected) publishPresence(); }, 15000);
}
function handleRelayMessage(topic, payload){
  let d;
  try { d = JSON.parse(typeof payload === 'string' ? payload : new TextDecoder().decode(payload)); } catch(e){ return; }
  if (topic === RT + '/admin/bans'){
    const bans = d.bans || d;
    if (bans && (Array.isArray(bans.users) || Array.isArray(bans.ips) || Array.isArray(bans.countries))){
      saveJSON(K.bans, { users:bans.users||[], ips:bans.ips||[], countries:bans.countries||[] });
      evaluateBan();
      renderAdminPanel();
    }
    return;
  }
  if (!me || !d || d.fromId === me.id) return;
  saveRemoteUser(d);
  const fromId = d.fromId;
  if (d.kind === 'presence'){
    realLastSeen[fromId] = Date.now();
    if (activePeerId === fromId) updatePeerStatus();
    renderChatList();
    return;
  }
  if (d.kind === 'friend-request'){
    const mine = fEntry(me.id);
    if (mine.friends.includes(fromId)){ publishToUserTopic(fromId, 'friend-accepted'); subscribePair(fromId); return; }
    // Dọn lời mời đã gửi cũ còn sót để lần kết bạn lại này hiện thông báo tử tế thay vì tự chấp nhận ngầm
    mine.out = mine.out.filter(r => !(r.to === fromId || r.handle === d.handle));
    saveFriendsDB();
    if (!mine.in.some(r => r.from === fromId)) mine.in.push({ from:fromId, ts:Date.now() });
    saveFriendsDB();
    refreshFriendsUI();
    toast('👥 ' + (d.name || 'Ai đó') + ' (@' + (d.handle || '') + ') gửi lời mời kết bạn qua mạng — bấm nút Kết bạn để chấp nhận');
    ding();
    return;
  }
  if (d.kind === 'friend-accepted'){
    const mine = fEntry(me.id);
    mine.out = mine.out.filter(r => r.to !== fromId && r.handle !== d.handle);
    if (!mine.friends.includes(fromId)) mine.friends.push(fromId);
    saveFriendsDB();
    subscribePair(fromId);
    refreshFriendsUI();
    toast('🎉 ' + (d.name || 'Bạn bè') + ' đã chấp nhận kết bạn qua mạng!');
    ding();
    return;
  }
  if (d.kind === 'friend-declined'){
    const mine = fEntry(me.id);
    mine.out = mine.out.filter(r => r.to !== fromId && r.handle !== d.handle);
    saveFriendsDB();
    refreshFriendsUI();
    return;
  }
  if (d.kind === 'friend-removed'){
    const mine = fEntry(me.id);
    mine.friends = mine.friends.filter(id => id !== fromId);
    saveFriendsDB();
    wipeConversation(fromId);
    mine.in = mine.in.filter(r => r.from !== fromId);
    mine.out = mine.out.filter(r => r.to !== fromId && r.handle !== d.handle);
    saveFriendsDB();
    if (activePeerId === fromId) $('#backBtn').click();
    refreshFriendsUI();
    return;
  }
  if (d.kind === 'account-deleted'){ applyAccountDeleted(fromId, d.handle); return; }
  if (d.kind === 'screenshot'){
    const kk = convKey(me.id, fromId);
    allMessages[kk] = allMessages[kk] || [];
    allMessages[kk].push({ id:uid(), type:'system', systemKind:'screenshot', senderId:fromId,
      text:'📸 Đối phương vừa chụp màn hình đoạn chat này lúc ' + (d.at || '') + ' — bạn nên xoá lịch sử tin nhắn nếu cần',
      time:Date.now(), status:'seen', reactions:{}, deletedFor:[] });
    saveJSON(K.msgs, allMessages);
    if (activePeerId === fromId) renderMessages();
    toast('📸 ' + (d.name || 'Đối phương') + ' vừa chụp màn hình đoạn chat này');
    ding();
    refreshFriendsUI();
    return;
  }
  const k = convKey(me.id, fromId);
  if (d.kind === 'msg' && d.msg){
    allMessages[k] = allMessages[k] || [];
    if (allMessages[k].some(m => m.id === d.msg.id)) return;
    allMessages[k].push(d.msg);
    saveJSON(K.msgs, allMessages);
    if (activePeerId === fromId){ renderMessages(); markRead(fromId); }
    else { notifyIncoming(contactById(fromId) || { name:d.name || 'Bạn bè' }, d.msg.text || 'Tin nhắn mới'); ding(); }
    renderChatList();
  } else if (d.kind === 'typing'){
    typingUntil[fromId] = Date.now() + 2500;
    if (activePeerId === fromId) updatePeerStatus();
  } else if (d.kind === 'read'){
    (allMessages[k] || []).forEach(m => { if (m.senderId === me.id) m.status = 'seen'; });
    saveJSON(K.msgs, allMessages);
    if (activePeerId === fromId) renderMessages();
  } else if (d.kind === 'reaction'){
    const m = (allMessages[k] || []).find(x => x.id === d.msgId);
    if (m){ m.reactions = m.reactions || {}; if (d.emoji) m.reactions[fromId] = d.emoji; else delete m.reactions[fromId]; saveJSON(K.msgs, allMessages); if (activePeerId === fromId) renderMessages(); }
  } else if (d.kind === 'recall'){
    const m = (allMessages[k] || []).find(x => x.id === d.msgId);
    if (m){ m.recalled = true; m.text = ''; saveJSON(K.msgs, allMessages); if (activePeerId === fromId) renderMessages(); renderChatList(); }
  } else if (d.kind === 'clear'){
    delete allMessages[k];
    saveJSON(K.msgs, allMessages);
    if (activePeerId === fromId) renderMessages();
    renderChatList();
  }
}

// Tab khác ghi localStorage -> tải lại (dự phòng khi không có BroadcastChannel)
window.addEventListener('storage', e => {
  if (!me) return;
  if (e.key === K.msgs){
    const before = JSON.stringify(allMessages);
    allMessages = loadJSON(K.msgs, allMessages);
    if (JSON.stringify(allMessages) !== before){
      const peer = activePeerId;
      const incoming = peer ? visibleMsgs(peer).filter(m => m.senderId === peer && m.time > lastReadTs(peer)) : [];
      renderChatList();
      if (peer){ renderMessages(); if (incoming.length){ markRead(peer); renderChatList(); } }
      if (incoming.length && (!peer || peer !== incoming[0].senderId)){ ding(); }
    }
  }
  if (e.key === K.users){ users = loadJSON(K.users, users); renderChatList(); renderOnlineRow(); }
  if (e.key === K.friends){ friendsDB = loadJSON(K.friends, friendsDB); refreshFriendsUI(); }
});

/* ---------- Thông tin hội thoại ---------- */
function fillInfoPanel(){
  const c = contactById(activePeerId);
  if (!c) return;
  $('#infoAvatar').textContent = initials(c.name);
  $('#infoAvatar').style.background = c.color;
  $('#infoName').textContent = displayName(c);
  $('#infoUsername').textContent = '@' + c.username + ' · người dùng trên máy này';
  $('#infoBio').textContent = c.bio || '';
  const imgs = visibleMsgs(activePeerId).filter(m => m.type === 'image' && m.image);
  $('#sharedImages').innerHTML = imgs.length ? imgs.map(m => `<img src="${m.image}" data-full="${m.id}">`).join('') : '<small style="color:var(--muted)">Chưa có ảnh nào</small>';
  const muted = mutedPeers().includes(c.id);
  $('#muteBtn').textContent = muted ? '🔔 Đã tắt — bấm để bật lại' : '🔕 Tắt thông báo đoạn chat này';
}
$('#peerInfoBtn').onclick = () => { fillInfoPanel(); $('#infoPanel').classList.toggle('hidden'); };
$('#infoBtn').onclick = () => { fillInfoPanel(); $('#infoPanel').classList.toggle('hidden'); };
$('#closeInfo').onclick = () => $('#infoPanel').classList.add('hidden');
$('#sharedImages').addEventListener('click', e => {
  const img = e.target.closest('img[data-full]');
  if (!img) return;
  const m = msgById(activePeerId, img.dataset.full);
  if (m){ const el = document.getElementById('msg-' + m.id); el?.scrollIntoView({ behavior:'smooth', block:'center' }); }
});
$('#muteBtn').onclick = () => {
  const c = contactById(activePeerId); if (!c) return;
  let m = mutedPeers();
  m = m.includes(c.id) ? m.filter(x => x !== c.id) : [...m, c.id];
  saveJSON('chatx_muted_' + me.id, m);
  fillInfoPanel();
  toast(m.includes(c.id) ? '🔕 Đã tắt thông báo với ' + c.name : '🔔 Đã bật lại thông báo');
};
$('#removeFriendBtn').onclick = () => {
  const c = contactById(activePeerId); if (!c) return;
  if (!confirm('Huỷ kết bạn với ' + c.name + '?\n\nToàn bộ đoạn chat với họ sẽ bị XOÁ khỏi máy bạn.')) return;
  removeFriend(c.id);
  toast('👋 Đã huỷ kết bạn với ' + c.name);
};
$('#clearConvBtn').onclick = () => {
  const c = contactById(activePeerId); if (!c) return;
  if (!confirm('Xoá toàn bộ tin nhắn với ' + c.name + '? Hành động này không hoàn tác được.')) return;
  delete allMessages[convKey(me.id, c.id)];
  saveJSON(K.msgs, allMessages);
  bc?.postMessage({ type:'clear', from:me.id, to:c.id });
  publishToPeer(c.id, relayMsg('clear'));
  renderMessages(); renderChatList(); fillInfoPanel();
  toast('🗑️ Đã xoá đoạn chat');
};
$('#searchInChatBtn').onclick = () => {
  const kw = prompt('Tìm từ khoá trong đoạn chat:');
  if (!kw) return;
  const msgs = visibleMsgs(activePeerId);
  const hits = msgs.filter(m => (m.text||'').toLowerCase().includes(kw.toLowerCase()));
  if (!hits.length) return toast('Không tìm thấy tin nhắn nào chứa "' + kw + '"');
  toast('🔍 Tìm thấy ' + hits.length + ' tin nhắn — đang nhảy tới tin đầu tiên');
  document.getElementById('msg-' + hits[0].id)?.scrollIntoView({ behavior:'smooth', block:'center' });
};

/* ---------- Cuộc trò chuyện mới ---------- */
function openModal(id){ $('#' + id).classList.remove('hidden'); }
function closeModal(id){ $('#' + id).classList.add('hidden'); }
$$('[data-close]').forEach(b => b.onclick = () => closeModal(b.dataset.close));
['emptyNewBtn','addFriendBtn'].forEach(id => { const el = $('#'+id); if (el) el.onclick = openFriendModal; });
$('#notifBtn').onclick = () => { renderFriendSections(); openModal('notifModal'); };
const friendModalClick = e => {
  const t = e.target.closest('[data-fact]');
  if (!t) return;
  const act = t.dataset.fact, fid = t.dataset.factId;
  if (act === 'add') sendFriendRequest(fid);
  else if (act === 'accept') acceptFriendRequest(fid);
  else if (act === 'decline') declineFriendRequest(fid);
  else if (act === 'cancel') cancelFriendRequest(fid);
  else if (act === 'cancel-remote') cancelRemoteRequest(fid);
  else if (act === 'chat'){ closeModal('newChatModal'); openConversation(fid); }
};
['newChatModal','notifModal'].forEach(mid => document.getElementById(mid)?.addEventListener('click', friendModalClick));
$('#addByUsernameBtn').onclick = () => {
  const un = $('#addUsername').value.trim().toLowerCase().replace(/^@/,'');
  if (!un) return;
  const c = users.find(x => x.id !== me.id && x.username.toLowerCase() === un);
  if (c){
    if (isFriend(c.id)){ closeModal('newChatModal'); openConversation(c.id); return; }
    sendFriendRequest(c.id);
    return;
  }
  // Không có trên máy này -> kết bạn qua mạng theo @handle, ở bất cứ đâu
  const existingFriend = friendIds().find(id => contactById(id)?.username === un);
  if (existingFriend){ closeModal('newChatModal'); openConversation(existingFriend); return; }
  const mine = fEntry(me.id);
  if (mine.out.some(r => r.handle === un)) return toast('Đã gửi lời mời tới @' + un + ' rồi, chờ họ chấp nhận nhé');
  mine.out.push({ handle:un, ts:Date.now() });
  saveFriendsDB();
  if (!publishToUserHandle(un, 'friend-request')){
    mine.out = mine.out.filter(r => r.handle !== un);
    saveFriendsDB(); refreshFriendsUI();
    return toast('🌐 Chưa gửi được qua relay — kiểm tra mạng rồi thử lại nhé');
  }
  refreshFriendsUI();
  toast('✅ Đã gửi lời mời qua mạng tới @' + un + ' — chờ họ chấp nhận');
};

/* ---------- Trang cá nhân / cài đặt ---------- */
$('#meMini').onclick = () => {
  const anon = me.isAnon || IS_APP;
  $('#editPassword').style.display = anon ? 'none' : '';
  $('#editPassLabel').style.display = anon ? 'none' : '';
  $('#anonProfileNote').classList.toggle('hidden', !anon);
  if (anon) $('#anonHandle').textContent = '@' + me.username;
  $('#deleteAccountBtn').textContent = anon ? '🕶️ Huỷ danh tính & xoá hết dữ liệu trên máy này' : '⚠️ Xoá tài khoản & dữ liệu của tôi';
  $('#editName').value = me.name;
  $('#editBio').value = me.bio || '';
  $('#editPassword').value = '';
  editColor = me.color;
  renderMe();
  const row = $('#colorRow'); row.innerHTML = '';
  COLORS.forEach(col => {
    const d = document.createElement('span');
    d.className = 'color-dot' + (col === editColor ? ' sel' : '');
    d.style.background = col;
    d.onclick = () => { editColor = col; $$('.color-dot').forEach(x => x.classList.remove('sel')); d.classList.add('sel');
      $('#editAvatar').style.background = col; };
    row.appendChild(d);
  });
  openModal('profileModal');
};
$('#saveProfileBtn').onclick = () => {
  const name = $('#editName').value.trim();
  if (name.length < 2) return toast('Hãy nhập họ tên hợp lệ');
  const pw = $('#editPassword').value;
  if (pw && pw.length < 6) return toast('Mật khẩu mới phải có ít nhất 6 ký tự');
  const idx = users.findIndex(u => u.id === me.id);
  if (idx >= 0){
    users[idx].name = name; users[idx].bio = $('#editBio').value.trim(); users[idx].color = editColor;
    if (pw) users[idx].pass = hashPass(pw);
  }
  saveJSON(K.users, users);
  me = users.find(u => u.id === me.id) || me;
  renderMe(); renderChatList(); closeModal('profileModal');
  toast('✅ Đã lưu thay đổi');
};
$('#exportBtn').onclick = () => {
  const data = { app:'ChatX', exportedAt:new Date().toISOString(), user:{...me, pass:undefined}, messages:allMessages, read:readMap };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'chatx-du-lieu-' + me.username + '.json';
  a.click(); URL.revokeObjectURL(a.href);
  toast('⬇️ Đã tải xuống dữ liệu của bạn');
};
$('#notifyBtn').onclick = async () => {
  if (!('Notification' in window)) return toast('Trình duyệt này không hỗ trợ thông báo');
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? '🔔 Đã bật thông báo trình duyệt' : 'Chưa được cấp quyền thông báo');
};
$('#deleteAccountBtn').onclick = () => {
  if (!confirm('Xoá vĩnh viễn tài khoản và toàn bộ dữ liệu của bạn trên máy này?\n\nBạn bè từng kết bạn sẽ nhận thông báo và toàn bộ tin nhắn với bạn sẽ bị xoá luôn ở máy họ.')) return;
  notifyAccountDeleted();
  setTimeout(() => {
    users = users.filter(u => u.id !== me.id);
    saveJSON(K.users, users);
    Object.keys(allMessages).forEach(k => {
      if (k.split('__').includes(me.id)) delete allMessages[k];
    });
    saveJSON(K.msgs, allMessages);
    toast('Đã xoá tài khoản');
    logout(true);
  }, 1200);
};

/* ---------- Khởi tạo ---------- */
applyAppMode();
purgeDemoAccount();
connectMqtt();
fetchGeoInfo();
const savedId = localStorage.getItem(K.session);
if (savedId){
  const u = users.find(x => x.id === savedId);
  if (u) enterApp(u); else localStorage.removeItem(K.session);
}
