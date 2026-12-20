/* ChatX - chat qua mạng (BroadcastChannel giữa các tab) + lưu dữ liệu trên máy khách (localStorage) */
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hashPass(p){ let h = 5381; const s = 'chatx::' + p; for(let i=0;i<s.length;i++) h = ((h<<5)+h+s.charCodeAt(i))|0; return (h>>>0).toString(16); }
function initials(name){ const parts = String(name||'?').trim().split(/\s+/); return (parts[parts.length-1][0]||'?').toUpperCase(); }
const COLORS = ['#4f46e5','#9333ea','#db2777','#ea580c','#059669','#0284c7','#d97706','#16a34a','#0891b2','#65a30d'];
function contactByHandle(h){ const x = String(h || '').toLowerCase(); if (!x) return null; return users.find(u => String(u.username || '').toLowerCase() === x) || Object.values(remoteUsers).find(u => String(u.username || '').toLowerCase() === x) || null; }
function avatarInner(u){
  if (!u) return '?';
  if (u.avatar) return `<img src="${esc(u.avatar)}" alt="">`;
  return esc(initials(u.name || '?'));
}
function avatarHTML(u, cls = ''){
  const safe = u || { name:'?', color:'#666' };
  const tap = safe.id ? ` data-avatar-user="${esc(safe.id)}" title="Bấm để xem hồ sơ"` : '';
  return `<span class="avatar ${cls}" style="background:${esc(safe.color || '#666')}"${tap}>${avatarInner(safe)}</span>`;
}
function paintAvatar(el, u, tap = true){
  if (!el || !u) return;
  el.innerHTML = avatarInner(u);
  el.style.background = u.color || '#666';
  if (tap && u.id){ el.dataset.avatarUser = u.id; el.title = (me && u.id === me.id) ? 'Bấm để sửa hồ sơ' : 'Bấm để xem hồ sơ'; }
  else delete el.dataset.avatarUser;
}
/* Chạy trong APK Android (MainActivity gắn bridge AndroidApp + hậu tố ChatXApp ở User-Agent) */
const IS_APP = !!(window.AndroidApp || /ChatXApp/.test(navigator.userAgent || ''));

const K = { users:'chatx_users_v1', msgs:'chatx_messages_v1', read:'chatx_read_v1', friends:'chatx_friends_v1', remote:'chatx_remote_v1', session:'chatx_session', groups:'chatx_groups_v1', groupPosts:'chatx_groupposts_v1' };
const loadJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch(e){ return fb; } };
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){ toast('⚠️ Bộ nhớ trình duyệt đã đầy — hãy xoá bớt ảnh cũ.'); } };

/* ---------- State ---------- */
let me = null;
let users = loadJSON(K.users, []);
let allMessages = loadJSON(K.msgs, {});
let readMap = loadJSON(K.read, {});
let friendsDB = loadJSON(K.friends, {});
let remoteUsers = loadJSON(K.remote, {});
let groupsDB = loadJSON(K.groups, {});
let postsDB = loadJSON(K.groupPosts, {});
let activePeerId = null;
let replyToMsg = null;
let pendingChatImage = '';
let pendingChatImageName = '';
let lastRenderedMsgKey = '';
let searchQuery = '';
let editAvatarData = '', editCoverData = '', peerProfileUserId = null;
let typingUntil = {};              // peerId -> timestamp
let realLastSeen = {};             // userId -> timestamp (presence qua BroadcastChannel)
let bc = null;
try { bc = new BroadcastChannel('chatx_channel_v1'); } catch(e){ bc = null; }
let mediaRecorder = null, recChunks = [], recording = false;

const convKey = (a,b) => [a,b].sort().join('__');
const contactById = id => users.find(u => u.id === id) || remoteUsers[id] || groupContactById(id);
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
function purgeLegacyAdminData(){
  localStorage.removeItem('chatx_bans_v1');
  const legacy = u => !!u && (u.isAdmin === true || u.name === '🔨 Admin');
  const purged = new Set();
  users.forEach(u => { if (legacy(u)) purged.add(u.id); });
  Object.values(remoteUsers).forEach(u => { if (legacy(u)) purged.add(u.id); });
  if (!purged.size) return;
  users = users.filter(u => !purged.has(u.id));
  saveJSON(K.users, users);
  Object.values(remoteUsers).forEach(u => { if (purged.has(u.id)) delete remoteUsers[u.id]; });
  saveJSON(K.remote, remoteUsers);
  Object.keys(allMessages).forEach(k => { if (k.split('__').some(id => purged.has(id))) delete allMessages[k]; });
  saveJSON(K.msgs, allMessages);
  Object.values(friendsDB).forEach(e => {
    e.friends = (e.friends || []).filter(id => !purged.has(id));
    e.in = (e.in || []).filter(r => !purged.has(r.from));
    e.out = (e.out || []).filter(r => !purged.has(r.to));
  });
  saveFriendsDB();
  const sid = localStorage.getItem(K.session);
  if (sid && purged.has(sid)) localStorage.removeItem(K.session);
}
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
  const base = slugifyName(name);
  let username, guard = 0;
  do { username = base + '-' + Math.floor(1000 + Math.random()*9000); guard++; }
  while (users.some(x => x.username === username) && guard < 50);
  const u = { id:'anon_' + uid(), name, username, pass:'', isAnon:true,
    color:COLORS[Math.floor(Math.random()*COLORS.length)], avatar:'', cover:'',
    bio:'🕶️ Tài khoản ẩn danh — không mật khẩu', created:Date.now() };
  users.push(u); saveJSON(K.users, users);
  localStorage.setItem(K.session, u.id);
  err.textContent = '';
  enterApp(u);
  toast('🕶️ Đã tạo danh tính ẩn danh @' + u.username + ' — không mật khẩu, xoá app là mất hết nhé!');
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
  const u = { id:'u_' + uid(), name, username:un, pass:hashPass(pw), color:COLORS[Math.floor(Math.random()*COLORS.length)], avatar:'', cover:'', bio:$('#regBio').value.trim(), created:Date.now() };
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
function purgeSelfFriendData(){
  if (!me) return;
  const mine = fEntry(me.id);
  const myHandleLower = String(me.username || '').toLowerCase();
  const friends = (mine.friends || []).filter(id => id !== me.id);
  const incoming = (mine.in || []).filter(r => r.from !== me.id);
  const outgoing = (mine.out || []).filter(r => r.to !== me.id && String(r.handle || '').toLowerCase() !== myHandleLower);
  if (friends.length !== (mine.friends || []).length || incoming.length !== (mine.in || []).length || outgoing.length !== (mine.out || []).length){
    mine.friends = friends; mine.in = incoming; mine.out = outgoing; saveFriendsDB();
  }
}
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
  if (!me) return;
  if (targetId === me.id){ toast('🚫 Bạn không thể gửi lời mời kết bạn tới chính mình'); return; }
  const mine = fEntry(me.id), theirs = fEntry(targetId);
  if (mine.friends.includes(targetId)){ toast('Đã là bạn bè rồi'); return; }
  if (mine.in.some(r => r.from === targetId)){ acceptFriendRequest(targetId); return; }
  if (!mine.out.some(r => r.to === targetId)) mine.out.push({ to:targetId, ts:Date.now() });
  if (!theirs.in.some(r => r.from === me.id)) theirs.in.push({ from:me.id, ts:Date.now() });
  saveFriendsDB();
  bc?.postMessage({ type:'friend-request', from:me.id, to:targetId });
  publishToUserTopic(targetId, 'friend-request', { qos:1, retain:true });
  refreshFriendsUI();
  toast('✅ Đã gửi lời mời kết bạn');
}
function acceptFriendRequest(fromId){
  if (!me || fromId === me.id) return;
  const mine = fEntry(me.id), theirs = fEntry(fromId);
  if (!mine.friends.includes(fromId)) mine.friends.push(fromId);
  if (!theirs.friends.includes(me.id)) theirs.friends.push(me.id);
  mine.in = mine.in.filter(r => r.from !== fromId);
  theirs.out = theirs.out.filter(r => r.to !== me.id);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-accepted', from:me.id, to:fromId });
  publishToUserTopic(fromId, 'friend-accepted', { qos:1, retain:true });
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
  publishToUserTopic(fromId, 'friend-declined', { qos:1, retain:true });
  refreshFriendsUI();
}
function cancelFriendRequest(toId){
  const mine = fEntry(me.id), theirs = fEntry(toId);
  mine.out = mine.out.filter(r => r.to !== toId);
  theirs.in = theirs.in.filter(r => r.from !== me.id);
  saveFriendsDB();
  bc?.postMessage({ type:'friend-declined', from:me.id, to:toId });
  publishToUserTopic(toId, 'friend-declined', { qos:1, retain:true });
  refreshFriendsUI();
}
function resendPendingFriendRequests(){
  if (!me || !mqttConnected) return;
  const mine = fEntry(me.id);
  [...(mine.out || [])].forEach(r => {
    if (r.handle){
      if (String(r.handle).toLowerCase() !== String(me.username || '').toLowerCase()) publishToUserHandle(r.handle, 'friend-request', { qos:1, retain:true });
    } else if (r.to && r.to !== me.id){
      publishToUserTopic(r.to, 'friend-request', { qos:1, retain:true });
    }
  });
}
function notifyAccountDeleted(){
  try {
    friendIds().forEach(fid => {
      publishToUserTopic(fid, 'account-deleted', { qos:1, retain:true });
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
  publishToUserTopic(otherId, 'friend-removed', { qos:1, retain:true });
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
    return `<div class="friend-sec-row">${avatarHTML(u)}<span class="fmain"><b>${esc(u.name)}</b><small>@${esc(u.username)}</small></span><button class="fact-btn fact-accept" data-fact="accept" data-fact-id="${u.id}">✓ Chấp nhận</button><button class="fact-btn fact-ghost fact-remove" data-fact="decline" data-fact-id="${u.id}">Từ chối</button></div>`;
  }).join('') : '';
  out.innerHTML = mine.out.length ? '<b class="sub-title">⏳ Đã gửi lời mời</b>' + mine.out.map(r => {
    const u = r.to ? contactById(r.to) : null;
    if (!u && !r.handle) return '';
    const label = u ? u.name : ('@' + r.handle);
    const sub = u ? ('@' + u.username + ' — đang chờ chấp nhận') : ('@' + r.handle + ' — đang chờ chấp nhận (qua mạng)');
    const fid = u ? u.id : r.handle;
    const fact = u ? 'cancel' : 'cancel-remote';
    return `<div class="friend-sec-row">${avatarHTML(u || { name:label, color:'#666' })}<span class="fmain"><b>${esc(label)}</b><small>${esc(sub)}</small></span><button class="fact-btn fact-ghost" data-fact="${fact}" data-fact-id="${fid}">Huỷ</button></div>`;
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
    if (String(a).startsWith('grp_') || String(b).startsWith('grp_')) return;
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
const ICON_MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const ICON_SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
function setThemeIcon(isDark){ $('#themeBtn').innerHTML = isDark ? ICON_SUN : ICON_MOON; }
const ICON_MIC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v2"/><path d="M12 19v3"/></svg>';
const ICON_STOP = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
function setMicIcon(isRecording){ $('#micBtn').innerHTML = isRecording ? ICON_STOP : ICON_MIC; }
function applyTheme(){
  const t = localStorage.getItem('chatx_theme_' + me.id) || 'light';
  if (t === 'dark') document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  setThemeIcon(t === 'dark');
}
function enterApp(user){
  me = user;
  users = loadJSON(K.users, users);
  me = users.find(u => u.id === user.id) || user;
  allMessages = loadJSON(K.msgs, allMessages);
  readMap = loadJSON(K.read, readMap);
  friendsDB = loadJSON(K.friends, friendsDB);
  groupsDB = loadJSON(K.groups, groupsDB);
  postsDB = loadJSON(K.groupPosts, postsDB);
  purgeOrphanConversations();
  purgeSelfFriendData();
  applyTheme();
  $('#authScreen').classList.add('hidden');
  $('#appScreen').classList.remove('hidden');
  renderMe(); renderChatList(); renderOnlineRow(); updateFriendBadge();
  broadcastPresence();
  connectMqtt();
  if (mqttConnected && me){ try { mqttClient.subscribe(userTopic(me.username)); } catch(e){} friendIds().forEach(subscribePair); Object.keys(groupsDB).forEach(subscribeGroup); }
  setInterval(broadcastPresence, 4000);
  toast('👋 Xin chào ' + me.name + '! Tin nhắn của bạn được lưu trên máy này.');
}
function renderMe(){
  const av = $('#meAvatar');
  paintAvatar(av, me, false);
  $('#meName').textContent = me.name;
  $('#meStatus').textContent = '@' + me.username;
  const pma = $('#postMeAvatar'); if (pma) paintAvatar(pma, me);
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
  setThemeIcon(!dark);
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
    d.innerHTML = `<span class="avatar-wrap">${avatarHTML(c)}<span class="dot on"></span></span><span>${esc(c.name.split(' ').pop())}</span>`;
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
  const userEntries = allContacts().map(c => {
    const msgs = visibleMsgs(c.id);
    return { type:'user', c, last: msgs[msgs.length-1] || null, unread: unreadCount(c.id) };
  }).filter(({c,last}) => !q || c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q) ||
    (last && last.text && last.text.toLowerCase().includes(q)));
  const groupEntries = Object.values(groupsDB).map(g => {
    const msgs = visibleMsgs('grp_' + g.id);
    const lastMsg = msgs[msgs.length-1] || null;
    const posts = postsDB[g.id] || [];
    const lastPost = posts.length ? posts.reduce((a,b) => (b.time > (a?.time || 0) ? b : a), null) : null;
    let last = lastMsg, lastKind = 'chat';
    if (lastPost && (!lastMsg || lastPost.time > lastMsg.time)){
      last = { ...lastPost, type: lastPost.image ? 'image' : 'text', senderName:lastPost.authorName, senderId:lastPost.senderId };
      lastKind = 'post';
    }
    return { type:'group', g, last, unread: unreadCount('grp_' + g.id) + unreadPosts(g), lastKind };
  }).filter(({g,last}) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase() === q.replace(/^#/,'') ||
    (last && last.text && last.text.toLowerCase().includes(q)));
  const pinnedSet = new Set(pinnedPeerIds());
  const peerKeyOf = en => en.type === 'group' ? 'grp_' + en.g.id : en.c.id;
  const entries = [...userEntries, ...groupEntries].sort((a,b) => {
    const pa = pinnedSet.has(peerKeyOf(a)) ? 1 : 0, pb = pinnedSet.has(peerKeyOf(b)) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return (b.last?.time||0) - (a.last?.time||0);
  });
  if (!entries.length){
    if (!q && friendIds().length === 0 && !Object.keys(groupsDB).length){
      listEl.innerHTML = `<div class="empty-friends">👥<b>Chưa có bạn nào</b><span>Bạn chưa kết bạn với ai nên danh sách trống.<br>Bấm nút Kết bạn ở thanh dưới, nhập @username của bạn bè để bắt đầu — hoặc tạo nhóm ở thanh dưới.</span></div>`;
    } else if (!q){
      listEl.innerHTML = '<p style="padding:16px;color:var(--muted);font-size:14px">Chưa có cuộc trò chuyện nào.</p>';
    } else {
      listEl.innerHTML = '<p style="padding:16px;color:var(--muted);font-size:14px">Không tìm thấy ai.</p>';
    }
    return;
  }
  entries.forEach(en => {
    const item = document.createElement('div');
    const isGrp = en.type === 'group';
    const peerId = isGrp ? 'grp_' + en.g.id : en.c.id;
    const last = en.last, unread = en.unread;
    item.className = 'chat-item' + (activePeerId === peerId ? ' active' : '');
    let prefix = '';
    if (last && last.senderId === me.id) prefix = 'Bạn: ';
    else if (isGrp && last && last.senderName) prefix = last.senderName.split(' ').pop() + ': ';
    if (isGrp){
      const g = en.g;
      item.innerHTML = `
        <span class="avatar-wrap"><span class="avatar" style="background:${esc(g.color)}">${g.logo ? `<img src="${esc(g.logo)}" alt="">` : initials(g.name)}</span><span class="dot on"></span></span>
        <div class="chat-item-main">
          <div class="chat-item-name"><b>${esc(g.name)} <span class="grp-tag">👥 Nhóm</span></b><time>${pinnedSet.has(peerId)?'📌 ':''}${last?fmtTime(last.time):''}</time></div>
          <div class="last-msg ${unread?'unread-txt':''}">${esc(prefix + (en.lastKind === 'post' ? '📝 ' : '') + lastMsgPreview(last))}</div>
        </div>
        ${unread?`<span class="unread">${unread}</span>`:''}`;
    } else {
      const c = en.c;
      item.innerHTML = `
        <span class="avatar-wrap">${avatarHTML(c)}<span class="dot ${isOnline(c)?'on':''}"></span></span>
        <div class="chat-item-main">
          <div class="chat-item-name"><b>${esc(c.name)}</b><time>${pinnedSet.has(peerId)?'📌 ':''}${last?fmtTime(last.time):''}</time></div>
          <div class="last-msg ${unread?'unread-txt':''}">${esc(prefix + lastMsgPreview(last))}</div>
        </div>
        ${unread?`<span class="unread">${unread}</span>`:''}`;
    }
    item.onclick = () => openConversation(peerId);
    listEl.appendChild(item);
  });
}
$('#searchInput').oninput = e => { searchQuery = e.target.value; renderChatList(); };

/* ---------- Mở cuộc trò chuyện ---------- */
function openConversation(peerId){
  if (isGroupId(peerId)) return openGroupConversation(peerId);
  activePeerId = peerId;
  resetGroupChrome();
  clearPendingChatImage();
  replyToMsg = null; updateReplyBar();
  const c = contactById(peerId);
  $('#emptyChat').classList.add('hidden');
  $('#chatView').classList.remove('hidden');
  $('#appScreen').classList.add('mobile-chat');
  paintAvatar($('#peerAvatar'), c);
  $('#peerName').textContent = c.name;
  paintAvatar($('#typingAvatar'), c);
  { const mi = $('#msgInput'); if (mi) mi.placeholder = 'Nhắn tin...'; }
  updatePeerStatus();
  renderMessages();
  renderChatList();
  markRead(peerId);
  renderChatList();
  fillInfoPanel();
  setTimeout(() => $('#msgInput').focus(), 50);
}
function updatePeerStatus(){
  if (isGroupId(activePeerId)){
    const g = groupsDB[grpIdOf(activePeerId)];
    if (!g) return;
    const el2 = $('#peerStatus'), dot2 = $('#peerDot');
    const typing2 = typingUntil[activePeerId] && typingUntil[activePeerId] > Date.now();
    dot2.className = 'dot on';
    if (typing2){ el2.textContent = 'Đang có người nhập bài...'; el2.className = 'on'; }
    else { el2.textContent = '👥 Nhóm · ' + g.members.length + ' thành viên' + (myRole(g) === 'owner' ? ' · 👑 Chủ nhóm' : myRole(g) === 'admin' ? ' · ⭐ Quản trị viên' : ''); el2.className = ''; }
    $('#typingRow').classList.toggle('hidden', !typing2);
    return;
  }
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
  resetGroupChrome();
  clearPendingChatImage();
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
    const peerBase = contactById(m.senderId) || (m.senderName ? { name:m.senderName, color:m.senderColor || '#666' } : null);
    const peer = peerBase ? { ...peerBase, id:peerBase.id || m.senderId, avatar:peerBase.avatar || m.senderAvatar || '' } : null;
    const row = document.createElement('div');
    row.className = 'msg-row' + (mine ? ' me' : '');
    row.id = 'msg-' + m.id;
    let inner = '';
    if (!mine && peer) inner += avatarHTML(peer);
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
    const senderHtml = isGroupId(activePeerId) && !mine && peer ? `<div class="msg-sender" style="color:${esc(peer.color || '#666')}">${esc(peer.name)}</div>` : '';
    inner += `<div class="bubble-wrap">${senderHtml}${replyHtml}<div class="bubble" data-msg="${m.id}">${bubbleContent}</div>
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
  { const lastReal = [...msgs].reverse().find(m => m.type !== 'system');
    const renderKey = activePeerId + ':' + (lastReal ? lastReal.id : '');
    if (lastReal && renderKey !== lastRenderedMsgKey && Date.now() - lastReal.time < 2000){
      document.getElementById('msg-' + lastReal.id)?.classList.add('msg-enter');
    }
    lastRenderedMsgKey = renderKey; }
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
    id:uid(), senderId:me.id, senderName:me.name, senderColor:me.color, senderAvatar:me.avatar || '', senderHandle:me.username, type, text:text||'', time:Date.now(),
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
function notifyIncoming(peer, text, title){
  if (mutedPeers().includes(peer.id)) return;
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden){
    try { new Notification(title || (peer.name + ' đã nhắn tin'), { body:text.slice(0,120), icon:'' }); } catch(e){}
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
  const imageData = pendingChatImage;
  if (!text && !imageData) return;
  msgInput.value = ''; msgInput.style.height = 'auto';
  if (imageData){
    clearPendingChatImage();
    sendText(text, 'image', { image:imageData });
  } else {
    sendText(text);
  }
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
function updatePendingChatImageBar(){
  const bar = $('#pendingImageBar'); if (!bar) return;
  bar.classList.toggle('hidden', !pendingChatImage);
  const thumb = $('#pendingImageThumb'), nameEl = $('#pendingImageName');
  if (pendingChatImage){ thumb.src = pendingChatImage; nameEl.textContent = pendingChatImageName || 'Ảnh đã chọn'; }
  else { thumb.removeAttribute('src'); nameEl.textContent = ''; }
}
function clearPendingChatImage(){
  pendingChatImage = ''; pendingChatImageName = '';
  updatePendingChatImageBar();
}
function setPendingChatImage(dataUrl, file){
  pendingChatImage = dataUrl || '';
  pendingChatImageName = file?.name || 'Ảnh đã chọn';
  updatePendingChatImageBar();
}
$('#removePendingImageBtn').onclick = () => { clearPendingChatImage(); msgInput.focus(); };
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
      setPendingChatImage(canvas.toDataURL('image/jpeg', .85), file); toast('🖼️ Đã thêm ảnh vào khung soạn — bấm nút Gửi để gửi nhé');
    };
    img.onerror = () => { setPendingChatImage(reader.result, file); toast('🖼️ Đã thêm ảnh vào khung soạn — bấm nút Gửi để gửi nhé'); };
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
      recording = false; $('#micBtn').classList.remove('recording'); setMicIcon(false);
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      const r = new FileReader();
      r.onload = () => sendText('', 'audio', { image: r.result });
      r.readAsDataURL(blob);
    };
    mediaRecorder.start();
    recording = true;
    $('#micBtn').classList.add('recording'); setMicIcon(true);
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
  bc?.postMessage({ type:'presence', userId:me.id, name:me.name, handle:me.username, color:me.color, avatar:me.avatar || '', cover:me.cover || '', bio:me.bio || '' });
}
if (bc){
  bc.onmessage = ev => {
    const d = ev.data || {};
    if (!me) return;
    if (d.type === 'presence'){
      if (d.userId === me.id) return;
      realLastSeen[d.userId] = Date.now();
      { const lu = users.find(u => u.id === d.userId);
        if (lu){ if (d.name) lu.name = d.name; if ('avatar' in d) lu.avatar = d.avatar || ''; if ('cover' in d) lu.cover = d.cover || ''; if ('bio' in d) lu.bio = d.bio || ''; saveJSON(K.users, users); }
        else if ('avatar' in d || 'cover' in d || 'bio' in d) saveRemoteUser({ fromId:d.userId, handle:d.handle, name:d.name, color:d.color, avatar:d.avatar, cover:d.cover, bio:d.bio }); }
      renderOnlineRow(); renderChatList();
      if (activePeerId === d.userId) updatePeerStatus();
      return;
    }
    if (d.to !== me.id && !(isGroupId(d.to) && groupsDB[grpIdOf(d.to)])) return;
    if (['friend-request','friend-accepted','friend-declined','friend-removed','account-deleted'].includes(d.type)){
      if (d.type === 'account-deleted'){ applyAccountDeleted(d.from, contactById(d.from)?.username); return; }
      friendsDB = loadJSON(K.friends, friendsDB);
      const other = contactById(d.from);
      if (d.type === 'friend-request'){ toast('👥 ' + (other?.name || 'Ai đó') + ' gửi lời mời kết bạn — bấm chuông 🔔 ở trên để chấp nhận nhé', 6000); notifyIncoming(other || {id:d.from, name:'Ai đó'}, 'Bạn có lời mời kết bạn mới — mở ChatX để chấp nhận', '👥 Lời mời kết bạn mới'); ding(); }
      if (d.type === 'friend-accepted') toast('🎉 ' + (other?.name || 'Bạn bè') + ' đã chấp nhận kết bạn!');
      if (d.type === 'friend-removed'){ wipeConversation(d.from); if (activePeerId === d.from) $('#backBtn').click(); }
      refreshFriendsUI();
    }
    if (d.type === 'message'){
      allMessages = loadJSON(K.msgs, allMessages);
      const convPeer = isGroupId(d.to) ? d.to : d.from;
      if (activePeerId === convPeer){ renderMessages(); markRead(convPeer); }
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

/* ---------- Relay qua mạng (MQTT công cộng) — kết bạn & nhắn xuyên máy ---------- */
let mqttClient = null, mqttConnected = false, lastTypingSent = 0;
const RELAY_URL = 'wss://broker.hivemq.com:8884/mqtt';
const RT = 'chatx1';
function relayMsg(kind, extra = {}){ return { kind, fromId:me.id, handle:me.username, name:me.name, color:me.color, avatar:me.avatar || '', cover:me.cover || '', bio:me.bio || '', ...extra }; }
function pairTopic(h1, h2){ return RT + '/c/' + [String(h1||'').toLowerCase(), String(h2||'').toLowerCase()].sort().join('~'); }
function userTopic(h){ return RT + '/u/' + String(h||'').toLowerCase(); }
function setRelayStatus(t){ const el = $('#relayStatus'); if (el) el.textContent = t; }
function mqttPublish(topic, payload, opts = {}){
  if (!mqttClient) return false;
  try { mqttClient.publish(topic, JSON.stringify(payload), { qos: opts.qos ?? 0, retain: !!opts.retain }); return true; } catch(e){ return false; }
}
function publishToUserHandle(handle, kind, opts = {}){
  if (!me || !handle) return false;
  if (String(handle).toLowerCase() === String(me.username || '').toLowerCase()) return false;
  return mqttPublish(userTopic(handle), relayMsg(kind), opts);
}
function publishToUserTopic(userId, kind, opts = {}){
  if (userId === me?.id) return false;
  const u = contactById(userId);
  if (!u?.username) return false;
  return publishToUserHandle(u.username, kind, opts);
}
function publishToPeer(peerId, payload){
  if (isGroupId(peerId)){
    if (!payload || payload.kind === 'clear') return false;
    const map = { msg:'g-post', reaction:'g-reaction', recall:'g-recall', typing:'g-typing', read:'g-read', screenshot:'g-screenshot' };
    const mapped = map[payload.kind];
    if (!mapped) return false;
    const rest = { ...payload }; delete rest.kind;
    return gPublish(grpIdOf(peerId), mapped, rest);
  }
  const u = contactById(peerId);
  if (!u?.username) return false;
  return mqttPublish(pairTopic(me.username, u.username), payload);
}
function subscribePair(peerId){
  if (!me) return;
  if (isGroupId(peerId)){ subscribeGroup(grpIdOf(peerId)); return; }
  const u = contactById(peerId);
  if (u?.username && mqttClient){ try { mqttClient.subscribe(pairTopic(me.username, u.username)); } catch(e){} }
}
function saveRemoteUser(p){
  if (!p || !p.fromId || p.fromId === me.id) return;
  if (users.some(u => u.id === p.fromId)) return;
  const prev = remoteUsers[p.fromId] || {};
  remoteUsers[p.fromId] = { ...prev, id:p.fromId, name:p.name || prev.name || p.handle || 'Bạn bè', username:p.handle || prev.username || '', color:p.color || prev.color || '#666', avatar:('avatar' in p ? (p.avatar || '') : (prev.avatar || '')), cover:('cover' in p ? (p.cover || '') : (prev.cover || '')), bio:('bio' in p ? (p.bio || '') : (prev.bio || '')), isRemote:true };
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
  publishToUserHandle(handle, 'friend-declined', { qos:1, retain:true });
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
    if (me){ try { mqttClient.subscribe(userTopic(me.username)); } catch(e){} }
    if (me) friendIds().forEach(subscribePair);
    if (me) Object.keys(groupsDB).forEach(subscribeGroup);
    publishPresence();
    setTimeout(resendPendingFriendRequests, 800);
  });
  mqttClient.on('offline', () => { mqttConnected = false; setRelayStatus('🌐 Relay: mất kết nối, đang thử lại...'); });
  mqttClient.on('error', () => setRelayStatus('🌐 Relay: đang kết nối lại...'));
  mqttClient.on('message', (topic, payload) => handleRelayMessage(topic, payload));
  setInterval(() => { if (me && mqttConnected) publishPresence(); }, 15000);
}
function handleRelayMessage(topic, payload){
  let d;
  try { d = JSON.parse(typeof payload === 'string' ? payload : new TextDecoder().decode(payload)); } catch(e){ return; }
  if (!me || !d || d.fromId === me.id) return;
  saveRemoteUser(d);
  const fromId = d.fromId;
  if (d.groupId || d.kind === 'g-code' || d.kind === 'g-code-dead' || topic.startsWith(RT + '/g/') || topic.startsWith(RT + '/code/')){ handleGroupMessage(topic, d); return; }
  if (d.kind === 'presence'){
    realLastSeen[fromId] = Date.now();
    if (activePeerId === fromId) updatePeerStatus();
    renderChatList();
    return;
  }
  if (d.kind === 'friend-request'){
    if (String(d.handle || '').toLowerCase() === String(me.username || '').toLowerCase()) return;
    const mine = fEntry(me.id);
    if (mine.friends.includes(fromId)){ subscribePair(fromId); clearRetained(userTopic(me.username)); return; }
    // Dọn lời mời đã gửi cũ còn sót để lần kết bạn lại này hiện thông báo tử tế thay vì tự chấp nhận ngầm
    mine.out = mine.out.filter(r => !(r.to === fromId || r.handle === d.handle));
    const alreadyIncoming = mine.in.some(r => r.from === fromId);
    if (!alreadyIncoming) mine.in.push({ from:fromId, ts:Date.now() });
    saveFriendsDB();
    clearRetained(userTopic(me.username));
    refreshFriendsUI();
    if (!alreadyIncoming){
      toast('👥 ' + (d.name || 'Ai đó') + ' (@' + (d.handle || '') + ') gửi lời mời kết bạn qua mạng — bấm chuông 🔔 ở trên để chấp nhận', 6000);
      notifyIncoming({ id:fromId, name:d.name || 'Ai đó' }, 'Bạn có lời mời kết bạn mới — mở ChatX để chấp nhận', '👥 Lời mời kết bạn mới');
      ding();
    }
    return;
  }
  if (d.kind === 'friend-accepted'){
    const mine = fEntry(me.id);
    const wasFriend = mine.friends.includes(fromId);
    mine.out = mine.out.filter(r => r.to !== fromId && r.handle !== d.handle);
    mine.in = mine.in.filter(r => r.from !== fromId);
    if (!wasFriend) mine.friends.push(fromId);
    saveFriendsDB();
    subscribePair(fromId);
    clearRetained(userTopic(me.username));
    refreshFriendsUI();
    if (!wasFriend){
      toast('🎉 ' + (d.name || 'Bạn bè') + ' đã chấp nhận kết bạn qua mạng!', 6000);
      notifyIncoming({ id:fromId, name:d.name || 'Bạn bè' }, 'Lời mời kết bạn đã được chấp nhận', '🎉 Kết bạn thành công');
      ding();
    }
    return;
  }
  if (d.kind === 'friend-declined'){
    const mine = fEntry(me.id);
    mine.out = mine.out.filter(r => r.to !== fromId && r.handle !== d.handle);
    mine.in = mine.in.filter(r => r.from !== fromId);
    saveFriendsDB();
    clearRetained(userTopic(me.username));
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
    clearRetained(userTopic(me.username));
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


/* ---------- Nhóm (Groups) kiểu Facebook: tạo nhóm, quản trị viên, mã mời, logo, bài viết ---------- */
function isGroupId(id){ return typeof id === 'string' && id.startsWith('grp_'); }
function grpIdOf(id){ return String(id || '').slice(4); }
function groupPid(gid){ return 'grp_' + gid; }
function myHandle(){ return me ? String(me.username || '').toLowerCase() : ''; }
function groupContactById(id){
  if (!isGroupId(id)) return null;
  const g = groupsDB[grpIdOf(id)];
  if (!g) return null;
  return { id, name:g.name, color:g.color, username:g.code, isGroup:true, groupId:g.id };
}
function roleOf(g, handle){
  if (!g || !handle) return null;
  const h = String(handle).toLowerCase();
  if (h === (g.owner || '')) return 'owner';
  if ((g.admins || []).includes(h)) return 'admin';
  return (g.members || []).some(m => m.handle === h) ? 'member' : null;
}
function myRole(g){ return roleOf(g, myHandle()); }
function groupTopic(gid){ return RT + '/g/' + gid; }
function codeTopic(code){ return RT + '/code/' + String(code || '').toUpperCase(); }
function subscribeGroup(gid){
  if (!mqttClient || !me || !gid) return;
  try { mqttClient.subscribe(groupTopic(gid)); } catch(e){}
}
function gPublish(gid, kind, extra = {}, opts = {}){
  if (!me || !gid) return false;
  return mqttPublish(groupTopic(gid), relayMsg(kind, { groupId:gid, ...extra }), opts);
}
function saveGroups(){ saveJSON(K.groups, groupsDB); }
function savePosts(){ saveJSON(K.groupPosts, postsDB); }
function normalizeMember(m){
  return { handle:String(m?.handle || '').toLowerCase(), name:m?.name || m?.handle || 'Thành viên', color:m?.color || '#666', avatar:m?.avatar || '' };
}
function publicGroup(g){
  return { id:g.id, name:g.name, logo:g.logo || '', color:g.color, code:g.code, owner:g.owner,
    admins:[...(g.admins || [])], members:(g.members || []).map(m => ({ ...m })),
    createdAt:g.createdAt, updatedAt:g.updatedAt };
}
function publishGroupCodeTopic(g){
  if (!g || !g.code) return;
  mqttPublish(codeTopic(g.code), relayMsg('g-code', { groupId:g.id, group:publicGroup(g) }), { retain:true, qos:1 });
}
function publishGroupSnapshot(g, kind = 'g-meta'){
  const extra = kind === 'g-sync' ? { posts: postsDB[g.id] || [] } : {};
  gPublish(g.id, kind, { group:publicGroup(g), ...extra }, { retain:true, qos:1 });
  publishGroupCodeTopic(g);
}
function clearRetained(topic){
  try { if (mqttClient) mqttClient.publish(topic, '', { retain:true, qos:1 }); } catch(e){}
}
function mergeMembers(g, incMembers){
  incMembers.forEach(m => {
    const ex = g.members.find(x => x.handle === m.handle);
    if (ex){ ex.name = m.name; ex.color = m.color; ex.avatar = m.avatar || ex.avatar || ''; }
    else g.members.push({ ...m });
  });
}
function applyGroupSnapshot(incoming, fromHandle, authoritative){
  if (!incoming || !incoming.id) return false;
  const gid = incoming.id;
  const incMembers = (incoming.members || []).map(normalizeMember).filter(m => m.handle);
  const sender = String(fromHandle || '').toLowerCase();
  const existing = groupsDB[gid];
  if (!existing){
    if (authoritative && sender !== myHandle() && !incMembers.some(m => m.handle === myHandle())) return false;
    groupsDB[gid] = { id:gid, name:incoming.name || 'Nhóm', logo:incoming.logo || '', color:incoming.color || COLORS[0],
      code:incoming.code || '', owner:String(incoming.owner || '').toLowerCase(),
      admins:(incoming.admins || []).map(h => String(h).toLowerCase()).filter(h => h && h !== String(incoming.owner || '').toLowerCase()),
      members:incMembers, createdAt:incoming.createdAt || Date.now(), updatedAt:incoming.updatedAt || Date.now() };
    subscribeGroup(gid);
    saveGroups();
    return true;
  }
  const incTs = incoming.updatedAt || 0;
  const iAmMemberNow = existing.members.some(m => m.handle === myHandle());
  const incHasMe = incMembers.some(m => m.handle === myHandle());
  if (incTs < (existing.updatedAt || 0)){
    mergeMembers(existing, incMembers);
    saveGroups();
    return false;
  }
  if (authoritative && incTs === (existing.updatedAt || 0) && iAmMemberNow && !incHasMe){
    mergeMembers(existing, incMembers);
    saveGroups();
    return false;
  }
  if (authoritative){
    const sr = roleOf(existing, sender);
    if (sr !== 'owner' && sr !== 'admin') return false;
    if (sender === myHandle()){ /* snapshot của chính mình */ }
  }
  const senderWasManager = (() => { const r = roleOf(existing, sender); return r === 'owner' || r === 'admin'; })();
  existing.name = incoming.name || existing.name;
  existing.logo = incoming.logo || '';
  existing.color = incoming.color || existing.color;
  existing.code = incoming.code || existing.code;
  existing.owner = String(incoming.owner || existing.owner).toLowerCase();
  existing.admins = (incoming.admins || []).map(h => String(h).toLowerCase()).filter(h => h && h !== existing.owner);
  if (authoritative || senderWasManager) existing.members = incMembers;
  else mergeMembers(existing, incMembers);
  existing.updatedAt = incTs || Date.now();
  const mine = existing.members.find(m => m.handle === myHandle());
  if (mine && me){ mine.name = me.name; mine.color = me.color; }
  saveGroups();
  return true;
}
function removeGroupLocal(gid){
  const g = groupsDB[gid];
  if (!g) return;
  delete groupsDB[gid];
  saveGroups();
  if (postsDB[gid]){ delete postsDB[gid]; savePosts(); }
  try { localStorage.removeItem('chatx_grouppostread_' + gid); } catch(e){}
  const k = convKey(me.id, groupPid(gid));
  if (allMessages[k]){ delete allMessages[k]; saveJSON(K.msgs, allMessages); }
  try { mqttClient?.unsubscribe?.(groupTopic(gid)); } catch(e){}
}
function groupSystemMsg(gid, text, aboutHandle){
  const k = convKey(me.id, groupPid(gid));
  allMessages[k] = allMessages[k] || [];
  const sysMsg = { id:uid(), type:'system', senderId:me.id, text, time:Date.now(), status:'seen', reactions:{}, deletedFor:[] };
  if (aboutHandle) sysMsg.about = String(aboutHandle).toLowerCase();
  allMessages[k].push(sysMsg);
  saveJSON(K.msgs, allMessages);
  if (activePeerId === groupPid(gid)) renderMessages();
}
/* Rời nhóm (hoặc bị mời ra) = mất dấu: xoá sạch bài viết/ảnh/thoại, tim cảm xúc và các dòng hệ thống nhắc tới người đó */
function wipeMemberContent(gid, handle){
  const h = String(handle || '').toLowerCase();
  if (!h) return;
  const g = groupsDB[gid];
  if (!g) return;
  wipeMemberPosts(gid, h);
  const k = convKey(me.id, groupPid(gid));
  const arr = allMessages[k];
  if (!arr || !arr.length) return;
  const ids = new Set();
  const remote = Object.values(remoteUsers).find(u => String(u.username || '').toLowerCase() === h);
  if (remote) ids.add(remote.id);
  const member = (g.members || []).find(m => m.handle === h);
  const viewName = member?.name || remote?.name || '';
  arr.forEach(m => { if (m.senderHandle && String(m.senderHandle).toLowerCase() === h && m.senderId) ids.add(m.senderId); });
  const kept = arr.filter(m => {
    if (m.type === 'system'){
      if (m.about && String(m.about).toLowerCase() === h) return false;
      const t = m.text || '';
      if (t.includes('@' + h)) return false;
      if (viewName && t.includes(viewName) && /tham gia|quản trị|bị mời|được thêm|rời nhóm/.test(t)) return false;
      return true;
    }
    if (m.senderHandle && String(m.senderHandle).toLowerCase() === h) return false;
    if (m.senderId && ids.has(m.senderId)) return false;
    return true;
  });
  let changed = kept.length !== arr.length;
  kept.forEach(m => { if (m.reactions) ids.forEach(id => { if (m.reactions[id]){ delete m.reactions[id]; changed = true; } }); });
  if (changed){
    allMessages[k] = kept;
    saveJSON(K.msgs, allMessages);
  }
}
function refreshGroupHeader(g){
  if (!g || activePeerId !== groupPid(g.id)) return;
  const av = $('#peerAvatar'), ta = $('#typingAvatar');
  av.innerHTML = g.logo ? `<img src="${esc(g.logo)}" alt="">` : esc(initials(g.name));
  av.style.background = g.color; delete av.dataset.avatarUser; av.title = '';
  ta.innerHTML = g.logo ? `<img src="${esc(g.logo)}" alt="">` : esc(initials(g.name));
  ta.style.background = g.color; delete ta.dataset.avatarUser; ta.title = '';
  $('#peerName').textContent = g.name;
}
function inviteUserToGroup(g, handle){
  const h = String(handle || '').toLowerCase();
  if (!h || h === myHandle()) return;
  mqttPublish(userTopic(h), relayMsg('g-invite', { groupId:g.id, group:publicGroup(g), posts: postsDB[g.id] || [] }));
}
function genGroupCode(){
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
}
function memberDisplayName(g, handle){
  const m = (g.members || []).find(x => x.handle === String(handle || '').toLowerCase());
  return m ? m.name : ('@' + handle);
}
function compressImageFile(file, maxDim, cb){
  if (!file) return cb('');
  const reader = new FileReader();
  reader.onload = () => {
    let done = false;
    const finish = v => { if (!done){ done = true; cb(v); } };
    const fallback = setTimeout(() => finish(reader.result), 2000);
    try {
      const img = new Image();
      img.onload = () => {
        clearTimeout(fallback);
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no ctx');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL('image/jpeg', 0.85));
        } catch(e){ finish(reader.result); }
      };
      img.onerror = () => { clearTimeout(fallback); finish(reader.result); };
      img.src = reader.result;
    } catch(e){ clearTimeout(fallback); finish(reader.result); }
  };
  reader.onerror = () => cb('');
  reader.readAsDataURL(file);
}

function compressCropImageFile(file, outW, outH, cb){
  if (!file) return cb('');
  const reader = new FileReader();
  reader.onload = () => {
    let done = false;
    const finish = v => { if (!done){ done = true; cb(v); } };
    const fallback = setTimeout(() => finish(reader.result), 2000);
    try {
      const img = new Image();
      img.onload = () => {
        clearTimeout(fallback);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = outW; canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no ctx');
          const targetRatio = outW / outH, srcRatio = img.width / Math.max(1, img.height);
          let sw = img.width, sh = img.height, sx = 0, sy = 0;
          if (srcRatio > targetRatio){ sw = Math.round(img.height * targetRatio); sx = Math.round((img.width - sw) / 2); }
          else { sh = Math.round(img.width / targetRatio); sy = Math.round((img.height - sh) / 2); }
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          finish(canvas.toDataURL('image/jpeg', 0.82));
        } catch(e){ finish(reader.result); }
      };
      img.onerror = () => { clearTimeout(fallback); finish(reader.result); };
      img.src = reader.result;
    } catch(e){ clearTimeout(fallback); finish(reader.result); }
  };
  reader.onerror = () => cb('');
  reader.readAsDataURL(file);
}
function mergePosts(gid, incoming){
  if (!incoming || !incoming.length) return;
  postsDB[gid] = postsDB[gid] || [];
  let changed = false;
  incoming.forEach(ip => {
    if (!ip || !ip.id) return;
    const ex = postsDB[gid].find(p => p.id === ip.id);
    if (!ex){ postsDB[gid].push(JSON.parse(JSON.stringify(ip))); changed = true; return; }
    ex.comments = ex.comments || [];
    (ip.comments || []).forEach(ic => { if (ic && ic.id && !ex.comments.some(c => c.id === ic.id)){ ex.comments.push(ic); changed = true; } });
    ex.reactions = ex.reactions || {};
    Object.entries(ip.reactions || {}).forEach(([k2, v]) => { if (ex.reactions[k2] !== v){ ex.reactions[k2] = v; changed = true; } });
    (ip.comments || []).forEach(ic => {
      const ec = ex.comments.find(c => c.id === ic.id);
      if (!ec) return;
      ec.reactions = ec.reactions || {};
      Object.entries(ic.reactions || {}).forEach(([k2, v]) => { if (ec.reactions[k2] !== v){ ec.reactions[k2] = v; changed = true; } });
    });
  });
  if (changed) savePosts();
}

/* ----- Mở nhóm ----- */
function openGroupConversation(grpId){
  const gid = grpIdOf(grpId);
  const g = groupsDB[gid];
  if (!g) return;
  activePeerId = grpId;
  clearPendingChatImage();
  replyToMsg = null; updateReplyBar();
  $('#emptyChat').classList.add('hidden');
  $('#chatView').classList.remove('hidden');
  $('#appScreen').classList.add('mobile-chat');
  refreshGroupHeader(g);
  const mi = $('#msgInput');
  if (mi) mi.placeholder = '💬 Nhắn tin vào nhóm...';
  const pma = $('#postMeAvatar');
  if (pma) paintAvatar(pma, me);
  updatePeerStatus();
  applyGroupTab();
  renderChatList();
  markRead(grpId);
  renderChatList();
  setTimeout(() => { (currentGroupTab(gid) === 'posts' ? $('#postInput') : $('#msgInput'))?.focus(); }, 50);
}

/* ----- Tạo nhóm ----- */
let createGroupLogoData = '';
function grpPickRowHTML(c, cls, withStar){
  const h = String(c.username || '').toLowerCase();
  return `<label class="grp-pick-row">
    <input type="checkbox" class="${cls}" data-handle="${esc(h)}" data-name="${esc(c.name)}" data-color="${esc(c.color || '#666')}">
    ${avatarHTML(c, 'sm')}
    <span class="fmain"><b>${esc(c.name)}</b><small>@${esc(c.username)}</small></span>
    ${withStar ? `<button type="button" class="grp-star-btn" data-handle="${esc(h)}" title="Đặt làm quản trị viên nhóm ☆">☆</button>` : ''}
  </label>`;
}
function openCreateGroupModal(){
  createGroupLogoData = '';
  const pv = $('#grpCreateLogoPreview');
  pv.innerHTML = '👥'; pv.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
  const list = $('#grpCreateMembers');
  const friends = allContacts();
  list.innerHTML = friends.length ? friends.map(c => grpPickRowHTML(c, 'grp-member-check', true)).join('')
    : '<p style="color:var(--muted);font-size:13px;padding:6px 2px">Chưa có bạn bè nào — cứ tạo nhóm, rồi gửi mã mời 🔑 cho mọi người vào sau nhé.</p>';
  openModal('createGroupModal');
}
function createGroupFromUI(){
  const name = $('#grpCreateName').value.trim();
  if (name.length < 2) return toast('Hãy đặt tên nhóm (ít nhất 2 ký tự) nhé');
  const checked = $$('#grpCreateMembers .grp-member-check:checked');
  const starred = new Set($$('#grpCreateMembers .grp-star-btn.on').map(b => b.dataset.handle));
  const members = [{ handle:myHandle(), name:me.name, color:me.color, avatar:me.avatar || '' }];
  const admins = [];
  checked.forEach(cb => {
    const h = cb.dataset.handle.toLowerCase();
    if (!h || members.some(m => m.handle === h)) return;
    members.push({ handle:h, name:cb.dataset.name || h, color:cb.dataset.color || '#666', avatar:contactByHandle(h)?.avatar || '' });
    if (starred.has(h)) admins.push(h);
  });
  const g = { id:uid(), name, logo:createGroupLogoData || '', color:COLORS[Math.floor(Math.random() * COLORS.length)],
    code:genGroupCode(), owner:myHandle(), admins, members, createdAt:Date.now(), updatedAt:Date.now() };
  groupsDB[g.id] = g;
  saveGroups();
  subscribeGroup(g.id);
  publishGroupSnapshot(g, 'g-create');
  g.members.forEach(m => { if (m.handle !== myHandle()) inviteUserToGroup(g, m.handle); });
  const welcome = { id:uid(), senderId:me.id, senderName:me.name, senderColor:me.color, senderHandle:me.username,
    type:'text', text:'🎉 Nhóm "' + name + '" đã được tạo! Mọi người đăng bài trong nhóm này nhé. Mã mời vào nhóm: ' + g.code,
    time:Date.now(), status:'sent', reactions:{}, deletedFor:[], replyToId:null };
  pushMessage(groupPid(g.id), welcome);
  $('#grpCreateName').value = '';
  closeModal('createGroupModal');
  renderChatList();
  openGroupConversation(groupPid(g.id));
  toast('🎉 Đã tạo nhóm "' + name + '"! Mã mời: ' + g.code + ' — gửi mã này cho bạn bè để họ vào nhóm từ bất cứ đâu 🔑');
}

/* ----- Vào nhóm bằng mã mời ----- */
let pendingCodeJoin = null;
function joinGroupByCode(codeRaw){
  const code = String(codeRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (code.length < 4) return toast('Hãy nhập mã mời nhóm nhé');
  const existing = Object.values(groupsDB).find(g => g.code === code);
  if (existing){ closeModal('joinGroupModal'); openGroupConversation(groupPid(existing.id)); return toast('Bạn đã ở trong nhóm "' + existing.name + '" rồi'); }
  if (!mqttClient || !mqttConnected) return toast('🌐 Chưa kết nối được relay — chờ vài giây có mạng rồi thử lại nhé');
  toast('🔑 Đang tìm nhóm theo mã ' + code + '...');
  pendingCodeJoin = { code, resolve:(meta, dead) => {
    pendingCodeJoin = null;
    try { mqttClient.unsubscribe?.(codeTopic(code)); } catch(e){}
    if (dead){ toast('🚫 Mã mời này đã bị thay đổi — xin chủ nhóm mã mới nhất nhé'); return; }
    if (!meta || !meta.id){ toast('Không tìm thấy nhóm với mã này — kiểm tra lại mã nhé'); return; }
    const gid = meta.id;
    applyGroupSnapshot(meta, meta.owner, false);
    const g = groupsDB[gid];
    if (!g) return toast('Không tìm thấy nhóm với mã này');
    if (!g.members.some(m => m.handle === myHandle())) g.members.push({ handle:myHandle(), name:me.name, color:me.color, avatar:me.avatar || '' });
    g.updatedAt = Date.now();
    saveGroups();
    subscribeGroup(gid);
    gPublish(gid, 'g-join');
    gPublish(gid, 'g-sync-request');
    setTimeout(() => gPublish(gid, 'g-sync-request'), 900);
    groupSystemMsg(gid, '📝 Bạn đã vào nhóm "' + g.name + '" bằng mã mời');
    closeModal('joinGroupModal');
    renderChatList();
    openGroupConversation(groupPid(gid));
    toast('🎉 Đã vào nhóm "' + g.name + '"!');
  }};
  try { mqttClient.subscribe(codeTopic(code)); } catch(e){}
  setTimeout(() => {
    if (pendingCodeJoin && pendingCodeJoin.code === code){
      pendingCodeJoin = null;
      try { mqttClient.unsubscribe?.(codeTopic(code)); } catch(e){}
      toast('🔍 Không tìm thấy nhóm mã ' + code + ' — mã sai, đã hết hạn thay mã, hoặc nhóm chưa publish mã. Kiểm tra lại nhé');
    }
  }, 5000);
}

/* ----- Thông tin nhóm: đổi tên / logo / mã / quản trị viên / thành viên ----- */
let currentGroupInfoGid = null;
function openGroupInfo(gid){
  renderGroupInfo(gid);
  openModal('groupInfoModal');
}
function renderGroupInfo(gid){
  const g = groupsDB[gid];
  if (!g) return;
  currentGroupInfoGid = gid;
  const role = myRole(g);
  const canManage = role === 'owner' || role === 'admin';
  const membersHtml = g.members.map(m => {
    const r = roleOf(g, m.handle);
    const isMe = m.handle === myHandle();
    const mc = contactByHandle(m.handle);
    const badge = r === 'owner' ? '👑 Chủ nhóm' : r === 'admin' ? '⭐ Quản trị viên' : 'Thành viên';
    let acts = '';
    if (!isMe){
      if (role === 'owner'){
        acts += r === 'admin'
          ? `<button data-gact="demote" data-handle="${esc(m.handle)}">⬇️ Hạ xuống thành viên</button>`
          : `<button data-gact="promote" data-handle="${esc(m.handle)}">⭐ Đặt làm QT</button>`;
      }
      if (canManage && r !== 'owner' && !(r === 'admin' && role !== 'owner')){
        acts += `<button data-gact="kick" data-handle="${esc(m.handle)}" class="danger-link">⛔ Mời ra khỏi nhóm</button>`;
      }
    }
    return `<div class="grp-member-row">${avatarHTML({ id:isMe ? '' : (mc?.id || ''), name:m.name, color:m.color, avatar:mc?.avatar || m.avatar || '' }, 'sm')}<span class="fmain"><b>${esc(m.name)}${isMe ? ' (bạn)' : ''}</b><small>@${esc(m.handle)} · ${badge}</small></span><span class="grp-member-acts">${acts}</span></div>`;
  }).join('');
  $('#giBody').innerHTML = `
    <div class="grp-logo-big" style="background:${esc(g.color)}">${g.logo ? `<img src="${esc(g.logo)}" alt="">` : esc(initials(g.name))}</div>
    <div class="grp-name-row"><b>${esc(g.name)}</b>${canManage ? '<button class="icon-btn" data-gact="rename" title="Đổi tên nhóm">✏️</button>' : ''}</div>
    <p class="modal-note" style="text-align:center;margin-top:2px">👥 ${g.members.length} thành viên · Bạn là: <b>${role === 'owner' ? '👑 Chủ nhóm' : role === 'admin' ? '⭐ Quản trị viên' : 'Thành viên'}</b></p>
    ${canManage ? '<button class="info-action" data-gact="logo">🖼️ Đổi logo nhóm</button>' : ''}
    <button class="info-action" data-gact="pin">${isPinnedPeer(groupPid(gid)) ? '📌 Đã ghim nhóm — bấm để bỏ ghim' : '📌 Ghim nhóm này lên đầu danh sách'}</button>
    <label>🔑 Mã mời vào nhóm — chia sẻ cho bạn bè ở bất cứ đâu</label>
    <div class="grp-code">${esc(g.code)}</div>
    <div class="grp-code-row"><button class="btn-primary small" data-gact="copy-code">📋 Sao chép mã mời</button>${role === 'owner' ? '<button class="btn-primary small" data-gact="regen-code">🔄 Tạo mã mới</button>' : ''}</div>
    ${canManage ? '<button class="info-action" data-gact="add-member">➕ Thêm bạn bè vào nhóm</button>' : ''}
    <b class="sub-title">Thành viên nhóm</b>
    <div>${membersHtml}</div>
    <hr>
    <button class="info-action danger" data-gact="leave">👋 Rời nhóm</button>
    ${canManage ? '<button class="info-action danger" data-gact="delete">🗑️ Giải tán nhóm</button>' : ''}`;
}
function touchGroup(g){ g.updatedAt = Date.now(); saveGroups(); }
function renameGroup(gid, name){
  const g = groupsDB[gid]; if (!g) return;
  g.name = name; touchGroup(g);
  publishGroupSnapshot(g, 'g-meta');
  groupSystemMsg(gid, '✏️ Tên nhóm đã đổi thành "' + name + '"');
  refreshGroupHeader(g); renderChatList(); renderGroupInfo(gid);
  toast('✅ Đã đổi tên nhóm thành "' + name + '"');
}
function setGroupLogo(gid, logo){
  const g = groupsDB[gid]; if (!g) return;
  g.logo = logo || ''; touchGroup(g);
  publishGroupSnapshot(g, 'g-meta');
  groupSystemMsg(gid, '🖼️ Logo nhóm đã được thay đổi');
  refreshGroupHeader(g); renderChatList(); renderGroupInfo(gid);
  toast('✅ Đã đổi logo nhóm');
}
function regenGroupCode(gid){
  const g = groupsDB[gid]; if (!g) return;
  if (myRole(g) !== 'owner') return toast('Chỉ chủ nhóm 👑 mới tạo mã mời mới được');
  const old = g.code;
  g.code = genGroupCode(); touchGroup(g);
  if (old && old !== g.code) mqttPublish(codeTopic(old), relayMsg('g-code-dead', { groupId:gid }), { retain:true, qos:1 });
  publishGroupSnapshot(g, 'g-meta');
  groupSystemMsg(gid, '🔑 Mã mời nhóm đã được tạo mới');
  renderGroupInfo(gid);
  toast('🔑 Mã mời mới của nhóm: ' + g.code);
}
function setGroupAdmin(gid, handle, isAdmin){
  const g = groupsDB[gid]; if (!g) return;
  if (myRole(g) !== 'owner') return toast('Chỉ chủ nhóm 👑 mới đặt/xoá quản trị viên được');
  const h = String(handle || '').toLowerCase();
  if (h === g.owner) return;
  g.admins = isAdmin ? [...new Set([...(g.admins || []), h])] : (g.admins || []).filter(x => x !== h);
  touchGroup(g);
  publishGroupSnapshot(g, 'g-meta');
  groupSystemMsg(gid, isAdmin ? '⭐ ' + memberDisplayName(g, h) + ' đã trở thành quản trị viên nhóm' : '⬇️ ' + memberDisplayName(g, h) + ' không còn là quản trị viên', h);
  renderGroupInfo(gid);
  toast(isAdmin ? '⭐ Đã đặt ' + memberDisplayName(g, h) + ' làm quản trị viên' : '⬇️ Đã hạ ' + memberDisplayName(g, h) + ' xuống thành viên');
}
function kickMember(gid, handle){
  const g = groupsDB[gid]; if (!g) return;
  const h = String(handle || '').toLowerCase();
  const tr = roleOf(g, h), mr = myRole(g);
  if (mr !== 'owner' && mr !== 'admin') return toast('Chỉ chủ nhóm/quản trị viên mới mời thành viên ra được');
  if (tr === 'owner') return toast('👑 Không mời được chủ nhóm ra khỏi nhóm');
  if (tr === 'admin' && mr !== 'owner') return toast('Chỉ chủ nhóm 👑 mới mời được quản trị viên ra');
  const name = memberDisplayName(g, h);
  if (!confirm('Mời ' + name + ' ra khỏi nhóm "' + g.name + '"?')) return;
  g.members = g.members.filter(m => m.handle !== h);
  g.admins = (g.admins || []).filter(x => x !== h);
  touchGroup(g);
  gPublish(gid, 'g-kick', { targetHandle:h });
  publishGroupSnapshot(g, 'g-meta');
  wipeMemberContent(gid, h);
  groupSystemMsg(gid, '⛔ Một thành viên đã bị mời ra khỏi nhóm', h);
  renderGroupInfo(gid); renderChatList();
  toast('⛔ Đã mời ' + name + ' ra khỏi nhóm');
}
function leaveGroup(gid){
  const g = groupsDB[gid]; if (!g) return;
  const name = g.name;
  if (!confirm('Rời khỏi nhóm "' + name + '"?\n\nToàn bộ bài viết, ảnh và cảm xúc của bạn trong nhóm sẽ bị xoá sạch khỏi máy mọi người — như chưa từng ở trong nhóm, và không ai nhận được thông báo rời nhóm.')) return;
  const role = myRole(g);
  const remaining = g.members.filter(m => m.handle !== myHandle());
  if (role === 'owner' && remaining.length){
    const successor = (g.admins || []).find(h => remaining.some(m => m.handle === h)) || remaining[0].handle;
    g.owner = successor;
    g.admins = (g.admins || []).filter(h => h !== successor && h !== myHandle());
    g.members = remaining;
    touchGroup(g);
    publishGroupSnapshot(g, 'g-meta');
    gPublish(gid, 'g-leave');
  } else if (role === 'owner'){
    gPublish(gid, 'g-deleted');
    clearRetained(groupTopic(gid));
    if (g.code) mqttPublish(codeTopic(g.code), relayMsg('g-code-dead', { groupId:gid }), { retain:true, qos:1 });
    gPublish(gid, 'g-leave');
  } else {
    gPublish(gid, 'g-leave');
  }
  removeGroupLocal(gid);
  closeModal('groupInfoModal');
  if (activePeerId === groupPid(gid)) $('#backBtn').click();
  renderChatList();
  toast('👋 Đã rời nhóm "' + name + '"');
}
function deleteGroup(gid){
  const g = groupsDB[gid]; if (!g) return;
  { const mr = myRole(g); if (mr !== 'owner' && mr !== 'admin') return toast('Chỉ chủ nhóm/quản trị viên mới giải tán nhóm được'); }
  if (!confirm('Giải tán nhóm "' + g.name + '"?\n\nToàn bộ nhóm, bài viết, ảnh và cảm xúc trong nhóm sẽ bị xoá sạch ở máy mọi thành viên, kể cả chủ nhóm.')) return;
  const name = g.name, code = g.code;
  gPublish(gid, 'g-deleted');
  clearRetained(groupTopic(gid));
  if (code) mqttPublish(codeTopic(code), relayMsg('g-code-dead', { groupId:gid }), { retain:true, qos:1 });
  removeGroupLocal(gid);
  closeModal('groupInfoModal');
  if (activePeerId === groupPid(gid)) $('#backBtn').click();
  renderChatList();
  toast('🗑️ Đã giải tán nhóm "' + name + '" — xoá sạch ở máy mọi người');
}
let currentAddGroupGid = null;
function openAddGroupMembers(gid){
  const g = groupsDB[gid]; if (!g) return;
  currentAddGroupGid = gid;
  const inGroup = new Set(g.members.map(m => m.handle));
  const cand = allContacts().filter(c => !inGroup.has(String(c.username || '').toLowerCase()));
  $('#gamList').innerHTML = cand.length ? cand.map(c => grpPickRowHTML(c, 'grp-add-check', false)).join('')
    : '<p style="color:var(--muted);font-size:13px;padding:6px 2px">Tất cả bạn bè đã ở trong nhóm. Bạn bè chưa kết bạn có thể vào bằng mã mời 🔑 ở trên.</p>';
  closeModal('groupInfoModal');
  openModal('addGroupMembersModal');
}
function addGroupMembersFromUI(){
  const g = groupsDB[currentAddGroupGid];
  if (!g) return closeModal('addGroupMembersModal');
  const checked = $$('#addGroupMembersModal .grp-add-check:checked');
  if (!checked.length) return toast('Hãy tick chọn ít nhất một người bạn');
  const added = [];
  checked.forEach(cb => {
    const h = cb.dataset.handle.toLowerCase();
    if (!h || g.members.some(m => m.handle === h)) return;
    const entry = { handle:h, name:cb.dataset.name || h, color:cb.dataset.color || '#666', avatar:contactByHandle(h)?.avatar || '' };
    g.members.push(entry); added.push(entry);
  });
  if (!added.length) return toast('Những người này đã ở trong nhóm rồi');
  touchGroup(g);
  publishGroupSnapshot(g, 'g-meta');
  added.forEach(m => inviteUserToGroup(g, m.handle));
  groupSystemMsg(g.id, '➕ Đã thêm ' + added.map(m => m.name).join(', ') + ' vào nhóm', added.length === 1 ? added[0].handle : '');
  closeModal('addGroupMembersModal');
  renderChatList();
  openGroupInfo(g.id);
  toast('✅ Đã thêm ' + added.length + ' người vào nhóm "' + g.name + '"');
}

/* ----- Nhận tín hiệu nhóm qua relay ----- */
function handleGroupMessage(topic, d){
  const fromHandle = String(d.handle || '').toLowerCase();
  const fromId = d.fromId;
  if (topic.startsWith(RT + '/code/')){
    if (d.kind === 'g-code' && pendingCodeJoin) pendingCodeJoin.resolve(d.group, false);
    else if (d.kind === 'g-code-dead' && pendingCodeJoin) pendingCodeJoin.resolve(null, true);
    return;
  }
  const gid = d.groupId || String(topic).split('/').pop();
  if (!gid) return;
  const grpId = groupPid(gid);
  const k = convKey(me.id, grpId);
  if (d.kind === 'g-create' || d.kind === 'g-meta' || d.kind === 'g-sync' || d.kind === 'g-invite'){
    if (!d.group) return;
    const existed = !!groupsDB[gid];
    const oldName = existed ? groupsDB[gid].name : null;
    const wasMember = existed && groupsDB[gid].members.some(m => m.handle === myHandle());
    const applied = applyGroupSnapshot(d.group, fromHandle, d.kind !== 'g-sync' && d.kind !== 'g-invite');
    if (applied){
      const g = groupsDB[gid];
      if (wasMember && !g.members.some(m => m.handle === myHandle())){
        const kickedName = g.name;
        removeGroupLocal(gid);
        toast('⛔ Bạn đã bị mời ra khỏi nhóm "' + kickedName + '"');
        if (activePeerId === grpId) $('#backBtn').click();
        renderChatList();
        return;
      }
      refreshGroupHeader(g);
      if (oldName && oldName !== g.name) groupSystemMsg(gid, '✏️ Tên nhóm đã đổi thành "' + g.name + '"');
      if (d.kind === 'g-invite' && !existed){
        toast('👥 Bạn đã được thêm vào nhóm "' + g.name + '"!');
        groupSystemMsg(gid, '👋 ' + me.name + ' vừa tham gia nhóm');
      }
      if (activePeerId === grpId) renderMessages();
    }
    if (Array.isArray(d.posts) && d.posts.length){
      mergePosts(gid, d.posts);
      if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    }
    renderChatList();
    return;
  }
  if (d.kind === 'g-join'){
    const g = groupsDB[gid];
    if (!g) return;
    if (!g.members.some(m => m.handle === fromHandle)){
      g.members.push({ handle:fromHandle, name:d.name || fromHandle, color:d.color || '#666' });
      g.updatedAt = Date.now(); saveGroups();
      groupSystemMsg(gid, '👋 ' + (d.name || fromHandle) + ' vừa tham gia nhóm', fromHandle);
      toast('👥 ' + (d.name || 'Có người') + ' vừa tham gia nhóm "' + g.name + '"');
    }
    publishGroupSnapshot(g, 'g-sync');
    if (activePeerId === grpId) renderMessages();
    renderChatList();
    return;
  }
  if (d.kind === 'g-sync-request'){
    const g = groupsDB[gid];
    if (g) publishGroupSnapshot(g, 'g-sync');
    return;
  }
  if (d.kind === 'g-leave'){
    const g = groupsDB[gid];
    if (!g) return;
    const wasOwner = g.owner === fromHandle;
    const wasMember = g.members.some(m => m.handle === fromHandle);
    if (wasMember) wipeMemberContent(gid, fromHandle);
    g.members = g.members.filter(m => m.handle !== fromHandle);
    g.admins = (g.admins || []).filter(h => h !== fromHandle);
    if (wasOwner && g.members.length){
      const succ = (g.admins || []).find(h => g.members.some(m => m.handle === h)) || g.members[0].handle;
      g.owner = succ;
      g.admins = g.admins.filter(h => h !== succ);
    }
    if (!g.members.length){
      delete groupsDB[gid]; saveGroups();
      if (allMessages[k]){ delete allMessages[k]; saveJSON(K.msgs, allMessages); }
      if (activePeerId === grpId) $('#backBtn').click();
      renderChatList();
      return;
    }
    g.updatedAt = Date.now(); saveGroups();
    refreshGroupHeader(g);
    if (activePeerId === grpId) renderMessages();
    renderChatList();
    { const mr = myRole(g); if (wasMember && (mr === 'owner' || mr === 'admin')) publishGroupSnapshot(g, 'g-meta'); }
    return;
  }
  if (d.kind === 'g-kick'){
    const g = groupsDB[gid];
    if (!g) return;
    const target = String(d.targetHandle || '').toLowerCase();
    if (target === myHandle()){
      const n = g.name;
      removeGroupLocal(gid);
      toast('⛔ Bạn đã bị mời ra khỏi nhóm "' + n + '"');
      if (activePeerId === grpId) $('#backBtn').click();
      renderChatList();
      return;
    }
    g.members = g.members.filter(m => m.handle !== target);
    g.admins = (g.admins || []).filter(h => h !== target);
    g.updatedAt = Date.now(); saveGroups();
    wipeMemberContent(gid, target);
    groupSystemMsg(gid, '⛔ Một thành viên đã bị mời ra khỏi nhóm', target);
    renderChatList();
    return;
  }
  if (d.kind === 'g-deleted'){
    const g = groupsDB[gid];
    if (!g) return;
    { const sr = roleOf(g, fromHandle); if (sr !== 'owner' && sr !== 'admin') return; }
    const n = g.name;
    removeGroupLocal(gid);
    toast('🗑️ Nhóm "' + n + '" đã bị giải tán — toàn bộ bài viết đã bị xoá sạch');
    if (activePeerId === grpId) $('#backBtn').click();
    renderChatList();
    return;
  }
  if (d.kind === 'g-post-new'){
    const g = groupsDB[gid];
    if (!g || !d.post) return;
    postsDB[gid] = postsDB[gid] || [];
    if (postsDB[gid].some(p => p.id === d.post.id)) return;
    postsDB[gid].push(d.post);
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    else { notifyIncoming({ id:grpId, name:g.name }, '📝 Bài viết mới trong nhóm'); ding(); }
    renderChatList();
    return;
  }
  if (d.kind === 'g-post-react'){
    const post = (postsDB[gid] || []).find(p => p.id === d.postId);
    if (!post) return;
    post.reactions = post.reactions || {};
    if (d.emoji) post.reactions[fromId] = d.emoji; else delete post.reactions[fromId];
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    renderChatList();
    return;
  }
  if (d.kind === 'g-post-delete'){
    const g = groupsDB[gid];
    const post = (postsDB[gid] || []).find(p => p.id === d.postId);
    if (!g || !post) return;
    const sr = roleOf(g, fromHandle);
    if (post.authorHandle !== fromHandle && sr !== 'owner' && sr !== 'admin') return;
    postsDB[gid] = postsDB[gid].filter(p => p.id !== d.postId);
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    renderChatList();
    return;
  }
  if (d.kind === 'g-comment-new'){
    const post = (postsDB[gid] || []).find(p => p.id === d.postId);
    if (!post || !d.comment) return;
    post.comments = post.comments || [];
    if (post.comments.some(c => c.id === d.comment.id)) return;
    post.comments.push(d.comment);
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    return;
  }
  if (d.kind === 'g-comment-react'){
    const post = (postsDB[gid] || []).find(p => p.id === d.postId);
    const comment = post?.comments?.find(c => c.id === d.commentId);
    if (!comment) return;
    comment.reactions = comment.reactions || {};
    if (d.emoji) comment.reactions[fromId] = d.emoji; else delete comment.reactions[fromId];
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    return;
  }
  if (d.kind === 'g-comment-delete'){
    const g = groupsDB[gid];
    const post = (postsDB[gid] || []).find(p => p.id === d.postId);
    const comment = post?.comments?.find(c => c.id === d.commentId);
    if (!g || !comment) return;
    const sr = roleOf(g, fromHandle);
    if (comment.authorHandle !== fromHandle && sr !== 'owner' && sr !== 'admin') return;
    post.comments = post.comments.filter(c => c.id !== d.commentId);
    savePosts();
    if (activePeerId === grpId && currentGroupTab(gid) === 'posts') renderPosts(gid);
    return;
  }
  if (d.kind === 'g-post'){
    const g = groupsDB[gid];
    if (!g || !d.msg) return;
    allMessages[k] = allMessages[k] || [];
    if (allMessages[k].some(m => m.id === d.msg.id)) return;
    allMessages[k].push(d.msg);
    saveJSON(K.msgs, allMessages);
    if (activePeerId === grpId){ renderMessages(); markRead(grpId); }
    else { notifyIncoming({ id:grpId, name:g.name }, d.msg.text || 'Bài viết mới trong nhóm'); ding(); }
    renderChatList();
    return;
  }
  if (d.kind === 'g-typing'){
    typingUntil[grpId] = Date.now() + 2500;
    if (activePeerId === grpId) updatePeerStatus();
    return;
  }
  if (d.kind === 'g-read'){
    (allMessages[k] || []).forEach(m => { if (m.senderId === me.id) m.status = 'seen'; });
    saveJSON(K.msgs, allMessages);
    if (activePeerId === grpId) renderMessages();
    return;
  }
  if (d.kind === 'g-reaction'){
    const m = (allMessages[k] || []).find(x => x.id === d.msgId);
    if (m){ m.reactions = m.reactions || {}; if (d.emoji) m.reactions[fromId] = d.emoji; else delete m.reactions[fromId]; saveJSON(K.msgs, allMessages); if (activePeerId === grpId) renderMessages(); }
    return;
  }
  if (d.kind === 'g-recall'){
    const m = (allMessages[k] || []).find(x => x.id === d.msgId);
    if (m){ m.recalled = true; m.text = ''; saveJSON(K.msgs, allMessages); if (activePeerId === grpId) renderMessages(); renderChatList(); }
    return;
  }
  if (d.kind === 'g-screenshot'){
    allMessages[k] = allMessages[k] || [];
    allMessages[k].push({ id:uid(), type:'system', systemKind:'screenshot', senderId:fromId,
      text:'📸 ' + (d.name || 'Ai đó') + ' vừa chụp màn hình nhóm lúc ' + (d.at || '') + ' — mọi người lưu ý',
      time:Date.now(), status:'seen', reactions:{}, deletedFor:[] });
    saveJSON(K.msgs, allMessages);
    if (activePeerId === grpId) renderMessages();
    toast('📸 ' + (d.name || '') + ' vừa chụp màn hình nhóm');
    ding();
    return;
  }
}


/* ----- Nhóm: 2 mục riêng — Chat tổng (nhắn tin thường) và Bài viết (kiểu Facebook, bài mới lên đầu) ----- */
let groupTabs = loadJSON('chatx_group_tabs', {});
let pendingPostImage = '';
function currentGroupTab(gid){ return groupTabs[gid] === 'chat' ? 'chat' : 'posts'; }
function resetGroupChrome(){
  const tb = $('#grpTabBar');
  if (tb) tb.classList.add('hidden');
  const pp = $('#postsPane');
  if (pp) pp.classList.add('hidden');
  ['#messages', '#typingRow', '#replyBar', '#emojiPicker'].forEach(s => { const el = $(s); if (el) el.style.display = ''; });
  const comp = document.querySelector('.composer');
  if (comp) comp.style.display = '';
}
function applyGroupTab(){
  const gid = isGroupId(activePeerId) ? grpIdOf(activePeerId) : null;
  const tb = $('#grpTabBar');
  if (!gid){ if (tb) tb.classList.add('hidden'); return; }
  if (tb) tb.classList.remove('hidden');
  const tab = currentGroupTab(gid);
  $('#grpTabChat')?.classList.toggle('active', tab === 'chat');
  $('#grpTabPosts')?.classList.toggle('active', tab === 'posts');
  const isPosts = tab === 'posts';
  $('#postsPane')?.classList.toggle('hidden', !isPosts);
  ['#messages', '#typingRow', '#replyBar', '#emojiPicker'].forEach(s => { const el = $(s); if (el) el.style.display = isPosts ? 'none' : ''; });
  const comp = document.querySelector('.composer');
  if (comp) comp.style.display = isPosts ? 'none' : '';
  renderMessages();
  if (isPosts) renderPosts(gid);
}
function setGroupTab(tab){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  groupTabs[gid] = tab;
  saveJSON('chatx_group_tabs', groupTabs);
  applyGroupTab();
  setTimeout(() => { (tab === 'posts' ? $('#postInput') : $('#msgInput'))?.focus(); }, 50);
}
function unreadPosts(g){
  const ts = Number(localStorage.getItem('chatx_grouppostread_' + g.id) || 0);
  return (postsDB[g.id] || []).filter(p => p.time > ts && p.authorHandle !== myHandle()).length;
}
function markPostsRead(gid){
  try { localStorage.setItem('chatx_grouppostread_' + gid, String(Date.now())); } catch(e){}
}
function renderPosts(gid){
  const list = $('#postsList');
  if (!list || !gid) return;
  const g = groupsDB[gid];
  const posts = (postsDB[gid] || []).slice().sort((a,b) => b.time - a.time);
  if (!posts.length){
    list.innerHTML = '<div class="posts-empty">📝 Chưa có bài viết nào trong nhóm.<br>Hãy là người đầu tiên đăng bài!</div>';
    markPostsRead(gid);
    return;
  }
  const myR = myRole(g);
  list.innerHTML = posts.map(post => {
    const role = roleOf(g, post.authorHandle);
    const roleTag = role === 'owner' ? ' <span class="post-role">👑 Chủ nhóm</span>' : role === 'admin' ? ' <span class="post-role">⭐ Quản trị viên</span>' : '';
    const canDel = post.authorHandle === myHandle() || myR === 'owner' || myR === 'admin';
    const rc = Object.keys(post.reactions || {}).length;
    const iLiked = !!(post.reactions || {})[me.id];
    const comments = (post.comments || []).slice().sort((a,b) => a.time - b.time).map(cm => {
      const cCanDel = cm.authorHandle === myHandle() || myR === 'owner' || myR === 'admin';
      const cLiked = !!(cm.reactions || {})[me.id];
      const cCount = Object.keys(cm.reactions || {}).length;
      return `<div class="comment-row">
        ${avatarHTML({ id:cm.senderId || '', name:cm.authorName || '?', color:cm.authorColor || '#666', avatar:cm.authorAvatar || contactById(cm.senderId)?.avatar || '' })}
        <div class="comment-body">
          <b>${esc(cm.authorName || cm.authorHandle)}</b>
          <div class="ctext">${esc(cm.text).replace(/\n/g, '<br>')}</div>
          <div class="comment-meta">
            <button data-cact="react" data-post="${post.id}" data-comment="${cm.id}" class="${cLiked ? 'on' : ''}">❤️${cCount ? ' ' + cCount : ''}</button>
            <time>${fmtTime(cm.time)}</time>
            ${cCanDel ? `<button data-cact="del" data-post="${post.id}" data-comment="${cm.id}">🗑️ Xoá</button>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
    return `<div class="post-card" data-postid="${post.id}">
      <div class="post-head">
        ${avatarHTML({ id:post.senderId || '', name:post.authorName || '?', color:post.authorColor || '#666', avatar:post.authorAvatar || contactById(post.senderId)?.avatar || '' })}
        <div class="post-head-main"><b>${esc(post.authorName || post.authorHandle)}${roleTag}</b><small>${fmtTime(post.time)} · @${esc(post.authorHandle || '')}</small></div>
        ${canDel ? `<button class="post-menu-btn" data-postact="delpost" data-post="${post.id}" title="Xoá bài viết">🗑️</button>` : ''}
      </div>
      ${post.text ? `<div class="post-text">${esc(post.text).replace(/\n/g, '<br>')}</div>` : ''}
      ${post.image ? `<img class="post-img" src="${esc(post.image)}" alt="ảnh bài viết">` : ''}
      <div class="post-acts">
        <button data-postact="react" data-post="${post.id}" class="${iLiked ? 'on' : ''}">❤️ Thích${rc ? ' · ' + rc : ''}</button>
        <button data-postact="focuscomment" data-post="${post.id}">💬 Bình luận${post.comments?.length ? ' (' + post.comments.length + ')' : ''}</button>
      </div>
      <div class="post-comments">
        ${comments}
        <div class="comment-input-row">
          <input class="comment-input" data-post="${post.id}" type="text" placeholder="💬 Viết bình luận... (Enter gửi)">
          <button class="comment-send" data-cact="send" data-post="${post.id}" title="Gửi bình luận">➤</button>
        </div>
      </div>
    </div>`;
  }).join('');
  markPostsRead(gid);
}
function updatePostImagePreview(){
  const pv = $('#postImagePreview');
  if (!pv) return;
  if (pendingPostImage){ pv.src = pendingPostImage; pv.classList.remove('hidden'); }
  else { pv.classList.add('hidden'); pv.removeAttribute('src'); }
}
function submitPost(){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const text = $('#postInput').value.trim();
  if (!text && !pendingPostImage) return toast('Hãy viết gì đó hoặc thêm ảnh rồi đăng bài nhé');
  const post = { id:uid(), authorHandle:myHandle(), authorName:me.name, authorColor:me.color, authorAvatar:me.avatar || '', senderId:me.id,
    text, image:pendingPostImage || '', time:Date.now(), reactions:{}, comments:[] };
  postsDB[gid] = postsDB[gid] || [];
  postsDB[gid].push(post);
  savePosts();
  gPublish(gid, 'g-post-new', { post });
  if (JSON.stringify(post).length >= 200000) toast('⚠️ Bài quá lớn nên chỉ lưu trên máy này, chưa gửi qua relay được');
  $('#postInput').value = '';
  pendingPostImage = '';
  updatePostImagePreview();
  renderPosts(gid);
  document.querySelector('.post-card[data-postid="' + post.id + '"]')?.classList.add('post-enter');
  renderChatList();
  const pane = $('#postsPane');
  if (pane) pane.scrollTop = 0;
  toast('📝 Đã đăng bài vào nhóm');
}
function submitComment(postId, inputEl){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const text = inputEl.value.trim();
  if (!text) return;
  const post = (postsDB[gid] || []).find(p => p.id === postId);
  if (!post) return;
  const comment = { id:uid(), authorHandle:myHandle(), authorName:me.name, authorColor:me.color, authorAvatar:me.avatar || '', senderId:me.id, text, time:Date.now(), reactions:{} };
  post.comments = post.comments || [];
  post.comments.push(comment);
  savePosts();
  gPublish(gid, 'g-comment-new', { postId, comment });
  renderPosts(gid);
  const inp = document.querySelector('.comment-input[data-post="' + postId + '"]');
  inp?.focus();
}
function togglePostReaction(postId){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const post = (postsDB[gid] || []).find(p => p.id === postId);
  if (!post) return;
  post.reactions = post.reactions || {};
  let emoji = null;
  if (post.reactions[me.id]) delete post.reactions[me.id];
  else { post.reactions[me.id] = '❤️'; emoji = '❤️'; }
  savePosts();
  gPublish(gid, 'g-post-react', { postId, emoji });
  renderPosts(gid);
  renderChatList();
}
function toggleCommentReaction(postId, commentId){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const post = (postsDB[gid] || []).find(p => p.id === postId);
  const cm = post?.comments?.find(c => c.id === commentId);
  if (!cm) return;
  cm.reactions = cm.reactions || {};
  let emoji = null;
  if (cm.reactions[me.id]) delete cm.reactions[me.id];
  else { cm.reactions[me.id] = '❤️'; emoji = '❤️'; }
  savePosts();
  gPublish(gid, 'g-comment-react', { postId, commentId, emoji });
  renderPosts(gid);
}
function deletePostUI(postId){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const post = (postsDB[gid] || []).find(p => p.id === postId);
  if (!post) return;
  if (!confirm('Xoá bài viết này? Toàn bộ bình luận dưới bài cũng xoá theo, không hoàn tác được.')) return;
  postsDB[gid] = postsDB[gid].filter(p => p.id !== postId);
  savePosts();
  gPublish(gid, 'g-post-delete', { postId });
  renderPosts(gid);
  renderChatList();
  toast('🗑️ Đã xoá bài viết');
}
function deleteCommentUI(postId, commentId){
  if (!isGroupId(activePeerId)) return;
  const gid = grpIdOf(activePeerId);
  const post = (postsDB[gid] || []).find(p => p.id === postId);
  if (!post) return;
  if (!confirm('Xoá bình luận này?')) return;
  post.comments = (post.comments || []).filter(c => c.id !== commentId);
  savePosts();
  gPublish(gid, 'g-comment-delete', { postId, commentId });
  renderPosts(gid);
  toast('🗑️ Đã xoá bình luận');
}
function wipeMemberPosts(gid, handle){
  const h = String(handle || '').toLowerCase();
  if (!h) return;
  const arr = postsDB[gid];
  if (!arr) return;
  const ids = new Set();
  const remote = Object.values(remoteUsers).find(u => String(u.username || '').toLowerCase() === h);
  if (remote) ids.add(remote.id);
  let changed = false;
  arr.forEach(p => {
    if (String(p.authorHandle || '').toLowerCase() === h && p.senderId) ids.add(p.senderId);
    (p.comments || []).forEach(c => { if (String(c.authorHandle || '').toLowerCase() === h && c.senderId) ids.add(c.senderId); });
  });
  const kept = arr.filter(p => {
    if (String(p.authorHandle || '').toLowerCase() === h){ changed = true; return false; }
    return true;
  });
  kept.forEach(p => {
    if (p.reactions) ids.forEach(id => { if (p.reactions[id]){ delete p.reactions[id]; changed = true; } });
    const before = (p.comments || []).length;
    p.comments = (p.comments || []).filter(c => String(c.authorHandle || '').toLowerCase() !== h);
    if (p.comments.length !== before) changed = true;
    p.comments.forEach(c => { if (c.reactions) ids.forEach(id => { if (c.reactions[id]){ delete c.reactions[id]; changed = true; } }); });
  });
  if (changed){
    postsDB[gid] = kept;
    savePosts();
  }
}

/* ----- Gắn nút bấm mục Bài viết ----- */
$('#grpTabChat').onclick = () => setGroupTab('chat');
$('#grpTabPosts').onclick = () => setGroupTab('posts');
$('#postSubmitBtn').onclick = submitPost;
$('#postImageBtn').onclick = () => $('#postImageInput').click();
$('#postImageInput').onchange = e => {
  const f = e.target.files[0];
  if (f) compressImageFile(f, 1100, url => { pendingPostImage = url || ''; updatePostImagePreview(); if (url) toast('🖼️ Đã đính kèm ảnh vào bài — bấm Đăng bài nhé'); });
  e.target.value = '';
};
$('#postInput').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); submitPost(); }
});
$('#postsList').addEventListener('click', e => {
  if (!isGroupId(activePeerId)) return;
  const img = e.target.closest('.post-img');
  if (img){ openImageViewer(img.getAttribute('src')); return; }
  const pb = e.target.closest('[data-postact]');
  if (pb){
    const act = pb.dataset.postact, postId = pb.dataset.post;
    if (act === 'react') togglePostReaction(postId);
    else if (act === 'delpost') deletePostUI(postId);
    else if (act === 'focuscomment'){
      const inp = document.querySelector('.comment-input[data-post="' + postId + '"]');
      inp?.scrollIntoView({ behavior:'smooth', block:'center' });
      inp?.focus();
    }
    return;
  }
  const cb = e.target.closest('[data-cact]');
  if (cb){
    const act = cb.dataset.cact, postId = cb.dataset.post;
    if (act === 'send'){
      const inp = document.querySelector('.comment-input[data-post="' + postId + '"]');
      if (inp) submitComment(postId, inp);
    }
    else if (act === 'react') toggleCommentReaction(postId, cb.dataset.comment);
    else if (act === 'del') deleteCommentUI(postId, cb.dataset.comment);
  }
});
$('#postsList').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const inp = e.target.closest('.comment-input');
  if (inp){ e.preventDefault(); submitComment(inp.dataset.post, inp); }
});

/* ----- Gắn nút bấm nhóm ----- */
$('#createGroupBtn').onclick = openCreateGroupModal;
$('#joinGroupBtn').onclick = () => openModal('joinGroupModal');
$('#doCreateGroupBtn').onclick = createGroupFromUI;
$('#doJoinGroupBtn').onclick = () => joinGroupByCode($('#joinGroupCode').value);
$('#joinGroupCode').addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); joinGroupByCode(e.target.value); } });
$('#doAddGroupMembersBtn').onclick = addGroupMembersFromUI;
$('#grpCreateLogoBtn').onclick = () => $('#grpCreateLogoInput').click();
$('#grpCreateLogoInput').onchange = e => {
  const f = e.target.files[0];
  if (f) compressImageFile(f, 256, url => {
    createGroupLogoData = url || '';
    const pv = $('#grpCreateLogoPreview');
    if (url){ pv.innerHTML = `<img src="${url}" alt="">`; pv.style.background = ''; }
  });
  e.target.value = '';
};
$('#giLogoInput').onchange = e => {
  const f = e.target.files[0];
  if (f && currentGroupInfoGid) compressImageFile(f, 256, url => { if (url) setGroupLogo(currentGroupInfoGid, url); });
  e.target.value = '';
};
$('#grpCreateMembers').addEventListener('click', e => {
  const star = e.target.closest('.grp-star-btn');
  if (!star) return;
  e.preventDefault(); e.stopPropagation();
  star.classList.toggle('on');
  star.textContent = star.classList.contains('on') ? '★' : '☆';
});
$('#giBody').addEventListener('click', e => {
  const b = e.target.closest('[data-gact]');
  if (!b) return;
  const gid = currentGroupInfoGid;
  const g = groupsDB[gid];
  if (!g) return;
  const act = b.dataset.gact, handle = b.dataset.handle;
  if (act === 'pin'){ const nowPinned = togglePinPeer(groupPid(gid)); renderGroupInfo(gid); renderChatList(); toast(nowPinned ? '📌 Đã ghim nhóm lên đầu danh sách' : '📌 Đã bỏ ghim nhóm'); }
  else if (act === 'rename'){ const n = prompt('Tên nhóm mới:', g.name); if (n && n.trim() && n.trim() !== g.name) renameGroup(gid, n.trim()); }
  else if (act === 'logo') $('#giLogoInput').click();
  else if (act === 'copy-code'){ try { navigator.clipboard?.writeText(g.code); } catch(err){} toast('📋 Đã chép mã mời: ' + g.code + ' — gửi cho bạn bè để họ vào nhóm 🔑'); }
  else if (act === 'regen-code') regenGroupCode(gid);
  else if (act === 'add-member') openAddGroupMembers(gid);
  else if (act === 'promote') setGroupAdmin(gid, handle, true);
  else if (act === 'demote') setGroupAdmin(gid, handle, false);
  else if (act === 'kick') kickMember(gid, handle);
  else if (act === 'leave') leaveGroup(gid);
  else if (act === 'delete') deleteGroup(gid);
});

/* ---------- Ghim cuộc trò chuyện + xem hồ sơ khi bấm/đè avatar ---------- */
function pinnedPeerIds(){
  if (!me) return [];
  const arr = loadJSON('chatx_pinned_' + me.id, []);
  return Array.isArray(arr) ? arr : [];
}
function isPinnedPeer(id){ return !!id && pinnedPeerIds().includes(id); }
function togglePinPeer(id){
  if (!id || !me) return false;
  let arr = pinnedPeerIds();
  const has = arr.includes(id);
  arr = has ? arr.filter(x => x !== id) : [id, ...arr];
  saveJSON('chatx_pinned_' + me.id, arr);
  return !has;
}
function refreshPeerProfileActions(c){
  const friend = isFriend(c.id) && !c.deleted;
  ['peerProfileChatBtn','peerProfilePinBtn','peerProfileMuteBtn','peerProfileInfoBtn','peerProfileRemoveBtn'].forEach(id => { const el = $('#'+id); if (el) el.classList.toggle('hidden', !friend); });
  const note = $('#peerProfileNote');
  if (note){ note.classList.toggle('hidden', friend || c.deleted); note.textContent = c.deleted ? 'Tài khoản này đã bị xoá.' : 'Người này chưa kết bạn với bạn — hãy chấp nhận lời mời ở chuông 🔔 khi họ gửi nhé.'; }
  const pinBtn = $('#peerProfilePinBtn');
  if (pinBtn) pinBtn.textContent = isPinnedPeer(c.id) ? '📌 Đã ghim — bấm để bỏ ghim' : '📌 Ghim cuộc trò chuyện này';
  const muteBtn = $('#peerProfileMuteBtn');
  if (muteBtn) muteBtn.textContent = mutedPeers().includes(c.id) ? '🔔 Đã tắt — bấm để bật lại thông báo' : '🔕 Tắt thông báo đoạn chat này';
}
function openPeerProfile(userId){
  if (!userId || !me) return;
  if (isGroupId(userId)) return openGroupInfo(grpIdOf(userId));
  if (userId === me.id){ $('#meMini').click(); return; }
  const c = contactById(userId);
  if (!c || c.isGroup) return;
  peerProfileUserId = c.id;
  const cov = $('#peerCover');
  if (cov){ cov.innerHTML = c.cover ? `<img src="${esc(c.cover)}" alt="">` : '<span class="profile-cover-empty">Chưa có ảnh bìa</span>'; cov.classList.toggle('has-photo', !!c.cover); }
  paintAvatar($('#peerProfileAvatar'), c, false);
  $('#peerProfileName').textContent = c.name;
  $('#peerProfileHandle').textContent = '@' + (c.username || '');
  $('#peerProfileStatus').textContent = c.deleted ? 'Tài khoản đã bị xoá' : (isOnline(c) ? '● Đang hoạt động' : '● Ngoại tuyến — vẫn nằm trong danh sách bạn bè của bạn');
  $('#peerProfileBio').textContent = c.bio || 'Chưa có giới thiệu.';
  refreshPeerProfileActions(c);
  openModal('peerProfileModal');
}
$('#peerProfileChatBtn').onclick = () => { const id = peerProfileUserId; closeModal('peerProfileModal'); if (id) openConversation(id); };
$('#peerProfilePinBtn').onclick = () => {
  const id = peerProfileUserId; if (!id) return;
  const nowPinned = togglePinPeer(id);
  const c = contactById(id); if (c) refreshPeerProfileActions(c);
  renderChatList();
  toast(nowPinned ? '📌 Đã ghim cuộc trò chuyện lên đầu danh sách' : '📌 Đã bỏ ghim cuộc trò chuyện');
};
$('#peerProfileMuteBtn').onclick = () => {
  const id = peerProfileUserId; if (!id) return;
  let m = mutedPeers();
  m = m.includes(id) ? m.filter(x => x !== id) : [...m, id];
  saveJSON('chatx_muted_' + me.id, m);
  const c = contactById(id); if (c) refreshPeerProfileActions(c);
  toast(m.includes(id) ? '🔕 Đã tắt thông báo đoạn chat này' : '🔔 Đã bật lại thông báo');
};
$('#peerProfileInfoBtn').onclick = () => {
  const id = peerProfileUserId; closeModal('peerProfileModal');
  if (!id) return;
  openConversation(id); fillInfoPanel(); $('#infoPanel').classList.remove('hidden');
};
$('#peerProfileRemoveBtn').onclick = () => {
  const id = peerProfileUserId; if (!id) return;
  const c = contactById(id); if (!c) return;
  if (!confirm('Huỷ kết bạn với ' + c.name + '?\n\nToàn bộ đoạn chat với họ sẽ bị XOÁ khỏi máy bạn.')) return;
  closeModal('peerProfileModal');
  removeFriend(id);
  toast('👋 Đã huỷ kết bạn với ' + c.name);
};
$('#pinConvBtn').onclick = () => {
  if (!activePeerId || isGroupId(activePeerId)) return;
  const nowPinned = togglePinPeer(activePeerId);
  renderChatList(); fillInfoPanel();
  toast(nowPinned ? '📌 Đã ghim cuộc trò chuyện lên đầu danh sách' : '📌 Đã bỏ ghim cuộc trò chuyện');
};
let avatarPressTimer = null, avatarLongPressed = false;
function bindAvatarProfileEvents(){
  document.addEventListener('click', e => {
    const av = e.target.closest('[data-avatar-user]');
    if (!av) return;
    if (avatarLongPressed){ avatarLongPressed = false; e.preventDefault(); e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    openPeerProfile(av.dataset.avatarUser);
  }, true);
  document.addEventListener('pointerdown', e => {
    const av = e.target.closest('[data-avatar-user]');
    if (!av) return;
    avatarLongPressed = false;
    clearTimeout(avatarPressTimer);
    const id = av.dataset.avatarUser;
    avatarPressTimer = setTimeout(() => {
      avatarLongPressed = true;
      try { navigator.vibrate && navigator.vibrate(15); } catch(err){}
      openPeerProfile(id);
      setTimeout(() => { avatarLongPressed = false; }, 700);
    }, 450);
  }, true);
  ['pointerup','pointercancel'].forEach(ev => document.addEventListener(ev, () => clearTimeout(avatarPressTimer), true));
}
bindAvatarProfileEvents();

/* ---------- Thông tin hội thoại ---------- */
function fillInfoPanel(){
  if (isGroupId(activePeerId)) return;
  const c = contactById(activePeerId);
  if (!c) return;
  paintAvatar($('#infoAvatar'), c);
  const icov = $('#infoCover');
  if (icov){ icov.innerHTML = c.cover ? `<img src="${esc(c.cover)}" alt="">` : ''; icov.classList.toggle('has-photo', !!c.cover); }
  const pinBtn2 = $('#pinConvBtn'); if (pinBtn2) pinBtn2.textContent = isPinnedPeer(c.id) ? '📌 Đã ghim — bấm để bỏ ghim' : '📌 Ghim cuộc trò chuyện này';
  $('#infoName').textContent = c.name;
  $('#infoUsername').textContent = '@' + c.username + ' · người dùng trên máy này';
  $('#infoBio').textContent = c.bio || '';
  const imgs = visibleMsgs(activePeerId).filter(m => m.type === 'image' && m.image);
  $('#sharedImages').innerHTML = imgs.length ? imgs.map(m => `<img src="${m.image}" data-full="${m.id}">`).join('') : '<small style="color:var(--muted)">Chưa có ảnh nào</small>';
  const muted = mutedPeers().includes(c.id);
  $('#muteBtn').textContent = muted ? '🔔 Đã tắt — bấm để bật lại' : '🔕 Tắt thông báo đoạn chat này';
}
$('#peerInfoBtn').onclick = () => { if (isGroupId(activePeerId)) return openGroupInfo(grpIdOf(activePeerId)); fillInfoPanel(); $('#infoPanel').classList.toggle('hidden'); };
$('#infoBtn').onclick = () => { if (isGroupId(activePeerId)) return openGroupInfo(grpIdOf(activePeerId)); fillInfoPanel(); $('#infoPanel').classList.toggle('hidden'); };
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
['addFriendBtn'].forEach(id => { const el = $('#'+id); if (el) el.onclick = openFriendModal; });
$('#navChatsBtn').onclick = () => {
  const si = $('#searchInput'); if (si) si.value = '';
  searchQuery = ''; renderChatList();
  const cl = $('#chatList'); if (cl) cl.scrollTop = 0;
};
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
  if (un === String(me.username || '').toLowerCase()) return toast('🚫 Đó là mã @username của chính bạn — không thể kết bạn với chính mình');
  const c = users.find(x => x.id !== me.id && x.username.toLowerCase() === un);
  if (c){
    if (isFriend(c.id)){ closeModal('newChatModal'); openConversation(c.id); return; }
    sendFriendRequest(c.id);
    closeModal('newChatModal');
    return;
  }
  // Không có trên máy này -> kết bạn qua mạng theo @handle, ở bất cứ đâu
  const existingFriend = friendIds().find(id => contactById(id)?.username === un);
  if (existingFriend){ closeModal('newChatModal'); openConversation(existingFriend); return; }
  const mine = fEntry(me.id);
  if (mine.out.some(r => r.handle === un)) return toast('Đã gửi lời mời tới @' + un + ' rồi, chờ họ chấp nhận nhé');
  mine.out.push({ handle:un, ts:Date.now() });
  saveFriendsDB();
  if (!publishToUserHandle(un, 'friend-request', { qos:1, retain:true })){
    mine.out = mine.out.filter(r => r.handle !== un);
    saveFriendsDB(); refreshFriendsUI();
    return toast('🌐 Chưa gửi được qua relay — kiểm tra mạng rồi thử lại nhé');
  }
  closeModal('newChatModal');
  refreshFriendsUI();
  toast('✅ Đã gửi lời mời qua mạng tới @' + un + ' — chờ họ chấp nhận', 6000);
};

/* ---------- Trang cá nhân / cài đặt ---------- */
/* ---------- Trình cắt ảnh: kéo di chuyển + phóng to/thu nhỏ + xoay, theo đúng khung ---------- */
let cropState = null;
function cropStageSize(){
  const st = $('#cropStage');
  if (!st || !cropState) return { w:320, h:320 };
  const rect = st.getBoundingClientRect();
  return { w: rect.width || 320, h: rect.height || (cropState.mode === 'cover' ? 120 : 320) };
}
function cropDims(){
  const rotSwap = (cropState.rot % 180) !== 0;
  return { natW:cropState.imgW, natH:cropState.imgH, dispNatW: rotSwap ? cropState.imgH : cropState.imgW, dispNatH: rotSwap ? cropState.imgW : cropState.imgH };
}
function clampCropPan(){
  if (!cropState) return;
  const { w, h } = cropStageSize();
  const d = cropDims();
  cropState.baseScale = Math.max(w / d.dispNatW, h / d.dispNatH);
  const eff = cropState.baseScale * cropState.factor;
  const maxX = Math.max(0, (d.dispNatW * eff - w) / 2);
  const maxY = Math.max(0, (d.dispNatH * eff - h) / 2);
  cropState.panX = Math.max(-maxX, Math.min(maxX, cropState.panX || 0));
  cropState.panY = Math.max(-maxY, Math.min(maxY, cropState.panY || 0));
}
function renderCropper(){
  if (!cropState) return;
  clampCropPan();
  const { w, h } = cropStageSize();
  const eff = cropState.baseScale * cropState.factor;
  const img = $('#cropImg');
  img.style.width = cropState.imgW + 'px';
  img.style.height = cropState.imgH + 'px';
  img.style.transform = `translate(${w/2 + cropState.panX}px,${h/2 + cropState.panY}px) translate(-50%,-50%) rotate(${cropState.rot}deg) scale(${eff})`;
  const z = $('#cropZoom');
  if (z) z.value = Math.round(cropState.factor * 100);
}
function setCropZoom(f){
  if (!cropState) return;
  cropState.factor = Math.max(1, Math.min(3, f || 1));
  renderCropper();
}
function openImageCropper(file, mode, cb){
  if (!file){ cb(''); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      cropState = { mode, cb, dataUrl, imgEl:img, imgW:img.naturalWidth || img.width || 800, imgH:img.naturalHeight || img.height || 600,
        factor:1, baseScale:1, panX:0, panY:0, rot:0, pointers:new Map(), drag:null, lastDist:0, lastFactor:1 };
      $('#cropTitle').textContent = mode === 'cover' ? 'Cắt ảnh bìa' : 'Cắt ảnh đại diện';
      const stage = $('#cropStage');
      stage.classList.toggle('square', mode !== 'cover');
      stage.classList.toggle('wide', mode === 'cover');
      const ci = $('#cropImg');
      ci.src = dataUrl; ci.style.transform = '';
      openModal('imageCropModal');
      requestAnimationFrame(() => renderCropper());
      setTimeout(() => renderCropper(), 30);
    };
    img.onerror = () => cb(dataUrl);
    img.src = dataUrl;
  };
  reader.onerror = () => cb('');
  reader.readAsDataURL(file);
}
function applyImageCrop(){
  if (!cropState) return;
  renderCropper();
  const st = cropState;
  const outW = st.mode === 'cover' ? 720 : 256;
  const outH = st.mode === 'cover' ? 270 : 256;
  let url = st.dataUrl;
  try {
    const { w } = cropStageSize();
    const k = outW / w;
    const eff = st.baseScale * st.factor;
    const canvas = document.createElement('canvas');
    canvas.width = outW; canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no ctx');
    ctx.translate(outW/2 + st.panX * k, outH/2 + st.panY * k);
    ctx.rotate(st.rot * Math.PI / 180);
    ctx.scale(eff * k, eff * k);
    ctx.drawImage(st.imgEl, -st.imgW/2, -st.imgH/2, st.imgW, st.imgH);
    url = canvas.toDataURL('image/jpeg', 0.85);
  } catch(e){ /* máy không vẽ được canvas thì giữ ảnh gốc */ }
  closeModal('imageCropModal');
  cropState = null;
  if (st.cb) st.cb(url);
}
function bindCropperEvents(){
  const stage = $('#cropStage');
  if (!stage) return;
  stage.addEventListener('pointerdown', e => {
    if (!cropState) return;
    try { stage.setPointerCapture && stage.setPointerCapture(e.pointerId); } catch(err){}
    cropState.pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
    cropState.drag = { x:e.clientX, y:e.clientY, panX:cropState.panX, panY:cropState.panY };
    if (cropState.pointers.size === 2){
      const pts = [...cropState.pointers.values()];
      cropState.lastDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      cropState.lastFactor = cropState.factor;
    }
    e.preventDefault();
  });
  stage.addEventListener('pointermove', e => {
    if (!cropState || !cropState.pointers.has(e.pointerId)) return;
    cropState.pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (cropState.pointers.size === 2 && cropState.lastDist > 0){
      const pts = [...cropState.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setCropZoom((cropState.lastFactor || cropState.factor) * dist / cropState.lastDist);
    } else if (cropState.drag){
      cropState.panX = cropState.drag.panX + (e.clientX - cropState.drag.x);
      cropState.panY = cropState.drag.panY + (e.clientY - cropState.drag.y);
      renderCropper();
    }
  });
  const endPointer = e => {
    if (!cropState) return;
    cropState.pointers.delete(e.pointerId);
    if (cropState.pointers.size < 2) cropState.lastDist = 0;
    if (cropState.pointers.size === 0) cropState.drag = null;
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('wheel', e => {
    if (!cropState) return;
    e.preventDefault();
    setCropZoom(cropState.factor * (e.deltaY < 0 ? 1.1 : 0.9));
  }, { passive:false });
  $('#cropZoom').addEventListener('input', e => setCropZoom(Number(e.target.value) / 100));
  $('#cropZoomInBtn').onclick = () => setCropZoom((cropState ? cropState.factor : 1) + 0.25);
  $('#cropZoomOutBtn').onclick = () => setCropZoom((cropState ? cropState.factor : 1) - 0.25);
  $('#cropRotateBtn').onclick = () => { if (cropState){ cropState.rot = (cropState.rot + 90) % 360; renderCropper(); } };
  $('#cropApplyBtn').onclick = () => applyImageCrop();
}
bindCropperEvents();
function renderEditProfilePhotos(){
  const av = $('#editAvatar'); if (!av) return;
  av.innerHTML = editAvatarData ? `<img src="${esc(editAvatarData)}" alt="">` : esc(initials(me.name));
  av.style.background = me.color; delete av.dataset.avatarUser;
  const cov = $('#editCover');
  if (cov){ cov.innerHTML = editCoverData ? `<img src="${esc(editCoverData)}" alt="">` : '<span class="profile-cover-empty">Chưa có ảnh bìa</span>'; cov.classList.toggle('has-photo', !!editCoverData); }
  $('#removeAvatarBtn')?.classList.toggle('hidden', !editAvatarData);
  $('#removeCoverBtn')?.classList.toggle('hidden', !editCoverData);
}
$('#editAvatarBtn').onclick = () => $('#avatarInput').click();
$('#editCoverBtn').onclick = () => $('#coverInput').click();
$('#avatarInput').onchange = e => {
  const f = e.target.files[0];
  if (f) openImageCropper(f, 'avatar', url => { editAvatarData = url || ''; renderEditProfilePhotos(); if (url) toast('📷 Đã chọn ảnh đại diện — nhớ bấm Lưu thay đổi nhé'); });
  e.target.value = '';
};
$('#coverInput').onchange = e => {
  const f = e.target.files[0];
  if (f) openImageCropper(f, 'cover', url => { editCoverData = url || ''; renderEditProfilePhotos(); if (url) toast('🖼️ Đã chọn ảnh bìa — nhớ bấm Lưu thay đổi nhé'); });
  e.target.value = '';
};
$('#removeAvatarBtn').onclick = () => { editAvatarData = ''; renderEditProfilePhotos(); };
$('#removeCoverBtn').onclick = () => { editCoverData = ''; renderEditProfilePhotos(); };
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
  editAvatarData = me.avatar || '';
  editCoverData = me.cover || '';
  renderMe();
  renderEditProfilePhotos();
  openModal('profileModal');
};
$('#saveProfileBtn').onclick = () => {
  const name = $('#editName').value.trim();
  if (name.length < 2) return toast('Hãy nhập họ tên hợp lệ');
  const pw = $('#editPassword').value;
  if (pw && pw.length < 6) return toast('Mật khẩu mới phải có ít nhất 6 ký tự');
  const idx = users.findIndex(u => u.id === me.id);
  if (idx >= 0){
    users[idx].name = name; users[idx].bio = $('#editBio').value.trim(); users[idx].avatar = editAvatarData || ''; users[idx].cover = editCoverData || '';
    if (pw) users[idx].pass = hashPass(pw);
  }
  saveJSON(K.users, users);
  me = users.find(u => u.id === me.id) || me;
  renderMe(); renderChatList(); renderOnlineRow(); publishPresence(); closeModal('profileModal');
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
purgeLegacyAdminData();
connectMqtt();
const savedId = localStorage.getItem(K.session);
if (savedId){
  const u = users.find(x => x.id === savedId);
  if (u) enterApp(u); else localStorage.removeItem(K.session);
}
