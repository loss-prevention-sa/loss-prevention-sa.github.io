import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, reauthenticateWithCredential, EmailAuthProvider, updatePassword } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, getDocs, onSnapshot, arrayUnion, collection, query, orderBy, limit, where, writeBatch } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

/* ================= helpers ================= */
const LANG = document.documentElement.lang === 'ar' ? 'ar' : 'en';
const LANG_BTN = () => `<button class="btn2 langb" data-act="lang">${LANG === 'ar' ? 'English' : '\u0639\u0631\u0628\u064a'}</button>`;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } } };
const fT = new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const fD = new Intl.DateTimeFormat('ar-u-nu-latn-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fTe = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const fDe = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
const tm = ms => ms ? fT.format(new Date(ms)).replace(/\s?م$/, ' مساءً').replace(/\s?ص$/, ' صباحاً') : '—';
const tme = ms => ms ? fTe.format(new Date(ms)) : '—';
const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
const fDay = s => fD.format(parseDay(s));
const fDayE = s => fDe.format(parseDay(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dur = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? m + ' د' : Math.floor(m / 60) + ' س ' + (m % 60) + ' د' };
const mmss = ms => { const neg = ms < 0; ms = Math.abs(ms); const s = Math.floor(ms / 1000); return (neg ? '+' : '') + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') };
const shiftDate = (type, now) => { const d = new Date(now); if (type === 'night' && d.getHours() < 12) d.setDate(d.getDate() - 1); return dayStr(d) };
const EARLY_START = 60 * 60000;
const hmin = str => { const p = String(str || '').trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i); if (!p) return null; let h = +p[1] % 12; if ((p[3] || '').toUpperCase() === 'PM') h += 12; return h * 60 + +p[2] };
function shiftWin(type, now = Date.now()) {
  const hrs = String(S.cfg?.shiftTypes?.[type]?.hours || '').split(/[–-]/); const a = hmin(hrs[0]), b = hmin(hrs[hrs.length - 1]); if (a == null || b == null) return null;
  const dur = ((b - a + 1440) % 1440 || 1440) * 60000;
  for (const off of [-1, 0, 1]) { const d = new Date(now); d.setHours(0, a, 0, 0); d.setDate(d.getDate() + off); const st = d.getTime(); if (now >= st - EARLY_START && now < st + dur) return { st, en: st + dur } }
  return null;
}
const canStart = type => testOn() || !!shiftWin(type) || !S.cfg?.shiftTypes?.[type]?.hours;
const guessType = () => { try { if (S.cfg) { const ok = TYPES.filter(k => shiftWin(k)); if (ok.length) return ok.sort((x, y) => shiftWin(y).st - shiftWin(x).st)[0] } } catch (e) { } const h = new Date().getHours(); return h >= 8 && h < 16 ? 'am' : h >= 16 ? 'pm' : 'night' };
const norm = s => String(s || '').trim().toLowerCase();
const lines = v => v.split('\n').map(x => x.trim()).filter(Boolean);
const TYPES = ['am', 'pm', 'night'];
const KIND = { normal: 'عادية', pantry: 'بانتري', night: 'نايت فقط' };
const ST = { active: ['جارية', 'ok'], overdue: ['متأخرة', 'warn'], completed: ['مكتملة', 'ok'], late: ['مكتملة بتأخير', 'warn'], incomplete: ['غير مكتملة', 'bad'], ended: ['انتهى الشفت', 'mute'], between: ['بين الجولات', 'mute'], cr: ['غرفة التحكم', 'ok'], Open: ['Open', 'bad'], 'In Progress': ['In Progress', 'warn'], Closed: ['Closed', 'ok'], Completed: ['Completed', 'ok'], Pending: ['Pending', 'mute'], open: ['مفتوح', 'bad'], closed: ['تم الحل', 'ok'] };
const pill = s => { const [t, c] = ST[s] || [s, 'mute']; return `<span class="pill ${c}">${esc(t)}</span>` };
const SHIELD = (w = 30) => `<svg width="${w}" height="${Math.round(w * 54 / 46)}" viewBox="0 0 46 54" fill="none" aria-hidden="true"><path d="M23 2l19 7v15c0 13-8.5 23-19 27C12.5 47 4 37 4 24V9z" stroke="#B8934F" stroke-width="2.5" stroke-linejoin="round"/><rect x="15" y="24" width="16" height="13" rx="2" fill="#B8934F"/><path d="M18 24v-4a5 5 0 0 1 10 0v4" stroke="#B8934F" stroke-width="2.5"/><circle cx="23" cy="30" r="1.8" fill="#F5F1EA"/></svg>`;
const IC = {
  chat: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  alert: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="7" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17.5"/></svg>',
  dash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="12" x2="16" y2="12"/></svg>',
  play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  shield: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
  flag: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>',
  grid: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  key: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/></svg>',
  dl: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
};

/* ================= defaults ================= */
const P = (zid, names) => names.map((n, i) => ({ id: zid + '-' + (i + 1), name: n }));
const DEFAULT_CFG = {
  shiftTypes: {
    am: { label: 'AM', name: 'Morning Shift', hours: '08:00 AM – 04:00 PM', rounds: 3, minutes: 60 },
    between: { label: 'Between', name: 'Between Shift', hours: '12:00 PM – 08:00 PM', rounds: 3, minutes: 60 },
    pm: { label: 'PM', name: 'PM Shift', hours: '02:00 PM – 11:00 PM', rounds: 3, minutes: 60 },
    night: { label: 'Night', name: 'Night Shift', hours: '11:00 PM – 08:00 AM', rounds: 4, minutes: 60 }
  },
  staff: ['Alaa', 'Zain', 'Rawan', 'Noor', 'Amira', 'Ahmed', 'Mohamed', 'Rayan', 'Kareem', 'Faris', 'Ammar', 'Samer', 'Jumanna', 'Judy', 'Ziad', 'Muhannad', 'Basil', 'Faisal', 'Naif', 'Saleh'],
  equipment: ['Phones', 'Keys', 'Room key cards', 'Door access cards', 'Walkie-talkies'],
  taskTypes: ['Door Programming', 'Safety Box Inspection', 'Access Control', 'Key Management', 'Fire Extinguisher Inspection', 'First Aid Inspection', 'CCTV Observations', 'Work Permit Inspection', 'Maintenance Follow-up', 'Card Programming', 'Lost & Found', 'Buggy License', 'Evacuation Drill', 'Other'],
  depts: ['Engineering', 'Housekeeping', 'IT', 'F&B', 'Front Office', 'RSG', 'Other'],
  zones: [
    { id: 'v100', name: 'Villas 100', kind: 'normal', points: P('v100', ['Villas 100 – Point 1', 'Villas 100 – Point 2', 'Villas 100 – Point 3']) },
    { id: 'v200', name: 'Villas 200', kind: 'normal', points: P('v200', ['Villas 200 – Point 1', 'Villas 200 – Point 2', 'Villas 200 – Point 3']) },
    { id: 'v300', name: 'Villas 300', kind: 'normal', points: P('v300', ['Villas 300 – Point 1', 'Villas 300 – Point 2', 'Villas 300 – Point 3', 'Villas 300 – Point 4']) },
    { id: 'v400', name: 'Villas 400', kind: 'normal', points: P('v400', ['Villas 400 – Point 1', 'Villas 400 – Point 2', 'Villas 400 – Point 3']) },
    { id: 'beach', name: 'Beach Areas', kind: 'normal', points: P('beach', ['Beach – Point 1', 'Beach – Point 2', 'Beach – Point 3']) },
    { id: 'spiaggia', name: 'Spiaggia', kind: 'normal', points: P('spiaggia', ['Spiaggia Pool', 'Spiaggia Bar', 'Spiaggia Kitchen Back Door']) },
    { id: 'club', name: 'Clubhouse', kind: 'normal', points: P('club', ['Clubhouse Restaurant', 'Clubhouse Basement']) },
    { id: 'kids', name: 'Kids Club', kind: 'normal', points: P('kids', ['Kids Club Pantry Door', 'Kids Club Office Door']) },
    { id: 'fitness', name: 'Fitness Center', kind: 'normal', points: P('fitness', ['Fitness Center Main Door', 'Fitness Center Side Door']) },
    { id: 'lobby', name: 'Lobby', kind: 'normal', points: P('lobby', ['Lobby']) },
    { id: 'tennis', name: 'Tennis Shop', kind: 'normal', points: P('tennis', ['Tennis Shop']) },
    { id: 'gate', name: 'Gate', kind: 'normal', points: P('gate', ['Gate']) },
    { id: 'eng', name: 'Engineering Department', kind: 'normal', points: P('eng', ['Engineering – Point 1', 'Engineering – Point 2']) },
    { id: 'pantry', name: 'Service Building Pantries', kind: 'pantry', points: P('pantry', ['Pantry 7001', 'Pantry 7003', 'Pantry 7004', 'Pantry 7101', 'Pantry 7104', 'Pantry 7105', 'Pantry 7106', 'Pantry 7107']) },
    { id: 'blevel', name: 'B Level', kind: 'night', points: P('blevel', ['B Level – Corridors', 'B Level – Staff Areas']) }
  ]
};

const CLOSING = [{"id": "cl-spiaggia", "name": "مطعم سبياجه · Spiaggia", "items": [{"id": "cl-spiaggia-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-spiaggia-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-spiaggia-3", "name": "التشييك على منطقة المطبخ والتأكد من سلامتها", "en": "Kitchen area checked – safe"}, {"id": "cl-spiaggia-4", "name": "التأكد من نظافة المنطقة المحيطة بالمطعم وترتيبها", "en": "Surrounding area clean and tidy"}, {"id": "cl-spiaggia-5", "name": "التشييك على جميع الأجهزة والآلات والأفران والتأكد من إطفائها", "en": "All equipment, machines and ovens switched off"}]}, {"id": "cl-beachpool", "name": "بيتش بول · Beach Pool", "items": [{"id": "cl-beachpool-1", "name": "التشييك على منطقة المسبح والتأكد من سلامتها", "en": "Pool area checked – safe"}, {"id": "cl-beachpool-2", "name": "التشييك على البوابات والأبواب والتأكد من إغلاقها", "en": "Gates and doors checked – closed and secure"}, {"id": "cl-beachpool-3", "name": "التأكد من نظافة المنطقة وترتيبها", "en": "Area clean and tidy"}, {"id": "cl-beachpool-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}, {"id": "cl-beachbar", "name": "بيتش بار · Beach Bar", "items": [{"id": "cl-beachbar-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-beachbar-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-beachbar-3", "name": "التشييك على جميع الأجهزة والآلات والتأكد من إطفائها", "en": "All equipment and machines switched off"}, {"id": "cl-beachbar-4", "name": "التأكد من نظافة المنطقة وترتيبها", "en": "Area clean and tidy"}]}, {"id": "cl-alforn", "name": "مطعم الفرن · Al Forn", "items": [{"id": "cl-alforn-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-alforn-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-alforn-3", "name": "التشييك على منطقة المطبخ والتأكد من سلامتها", "en": "Kitchen area checked – safe"}, {"id": "cl-alforn-4", "name": "التأكد من نظافة المنطقة المحيطة بالمطعم وترتيبها", "en": "Surrounding area clean and tidy"}, {"id": "cl-alforn-5", "name": "التشييك على جميع الأجهزة والآلات والأفران والتأكد من إطفائها", "en": "All equipment, machines and ovens switched off"}]}, {"id": "cl-seagrain", "name": "سي قرين · Sea Green", "items": [{"id": "cl-seagrain-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-seagrain-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-seagrain-3", "name": "التشييك على منطقة المطبخ والتأكد من سلامتها", "en": "Kitchen area checked – safe"}, {"id": "cl-seagrain-4", "name": "التأكد من نظافة المنطقة المحيطة بالمطعم وترتيبها", "en": "Surrounding area clean and tidy"}, {"id": "cl-seagrain-5", "name": "التشييك على جميع الأجهزة والآلات والأفران والتأكد من إطفائها", "en": "All equipment, machines and ovens switched off"}]}, {"id": "cl-vivi", "name": "مطعم فيفي · Vivi", "items": [{"id": "cl-vivi-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-vivi-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-vivi-3", "name": "التشييك على منطقة المطبخ والتأكد من سلامتها", "en": "Kitchen area checked – safe"}, {"id": "cl-vivi-4", "name": "التأكد من نظافة المنطقة المحيطة بالمطعم وترتيبها", "en": "Surrounding area clean and tidy"}, {"id": "cl-vivi-5", "name": "التشييك على جميع الأجهزة والآلات والأفران والتأكد من إطفائها", "en": "All equipment, machines and ovens switched off"}]}, {"id": "cl-lobbylounge", "name": "لوبي لاونج · Lobby Lounge", "items": [{"id": "cl-lobbylounge-1", "name": "التشييك على الباب الأمامي والتأكد من إغلاقه وسلامته", "en": "Front door checked – closed and secure"}, {"id": "cl-lobbylounge-2", "name": "التشييك على الباب الخلفي والتأكد من إغلاقه وسلامته", "en": "Back door checked – closed and secure"}, {"id": "cl-lobbylounge-3", "name": "التشييك على منطقة المطبخ والتأكد من سلامتها", "en": "Kitchen area checked – safe"}, {"id": "cl-lobbylounge-4", "name": "التأكد من نظافة المنطقة المحيطة بالمطعم وترتيبها", "en": "Surrounding area clean and tidy"}, {"id": "cl-lobbylounge-5", "name": "التشييك على جميع الأجهزة والآلات والأفران والتأكد من إطفائها", "en": "All equipment, machines and ovens switched off"}]}, {"id": "cl-clubhouse", "name": "كلوب هاوس · Clubhouse", "items": [{"id": "cl-clubhouse-1", "name": "التشييك على جميع المطابخ والتأكد من سلامتها", "en": "All kitchens checked – safe"}, {"id": "cl-clubhouse-2", "name": "التشييك على جميع الأبواب والتأكد من إغلاقها وسلامتها", "en": "All doors checked – closed and secure"}]}, {"id": "cl-spa", "name": "السبا · Spa", "items": [{"id": "cl-spa-1", "name": "التشييك على الأبواب والتأكد من إغلاقها وسلامتها", "en": "Doors checked – closed and secure"}, {"id": "cl-spa-2", "name": "التشييك على جميع المرافق والتأكد من سلامتها", "en": "All facilities checked – safe"}, {"id": "cl-spa-3", "name": "التأكد من نظافة وترتيب المنطقة", "en": "Area clean and tidy"}, {"id": "cl-spa-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر", "en": "No observations or hazards"}]}, {"id": "cl-fitness", "name": "الفيتنس · Fitness Center", "items": [{"id": "cl-fitness-1", "name": "التشييك على الأبواب والتأكد من إغلاقها وسلامتها", "en": "Doors checked – closed and secure"}, {"id": "cl-fitness-2", "name": "التشييك على الأجهزة والمعدات الرياضية والتأكد من سلامتها", "en": "Gym machines and equipment checked – safe"}, {"id": "cl-fitness-3", "name": "التأكد من نظافة وترتيب المنطقة", "en": "Area clean and tidy"}, {"id": "cl-fitness-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر", "en": "No observations or hazards"}]}, {"id": "cl-mainhub", "name": "المين هب · Main Hub", "items": [{"id": "cl-mainhub-1", "name": "التشييك على جميع مناطق المطابخ والتأكد من نظافتها وسلامتها", "en": "All kitchen areas checked – clean and safe"}, {"id": "cl-mainhub-2", "name": "التشييك على لمة الكانتين (Lamma Canteen) والتأكد من نظافته وترتيبه", "en": "Lamma Canteen checked – clean and tidy"}, {"id": "cl-mainhub-3", "name": "التشييك على مكاتب الموارد البشرية (HR Offices) والتأكد من إغلاقها وسلامتها", "en": "HR Offices checked – closed and secure"}, {"id": "cl-mainhub-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}, {"id": "cl-loading", "name": "اللودينق ايريا · Loading Area", "items": [{"id": "cl-loading-1", "name": "التشييك على جميع أبواب المنطقة والتأكد من إغلاقها وسلامتها", "en": "All area doors checked – closed and secure"}, {"id": "cl-loading-2", "name": "التأكد من نظافة المنطقة وترتيبها", "en": "Area clean and tidy"}, {"id": "cl-loading-3", "name": "التشييك على البقيات والتأكد من وقوفها في الأماكن المخصصة لها", "en": "Buggies parked in their designated spots"}, {"id": "cl-loading-4", "name": "التأكد من ترتيب البقيات وعدم وجود أي عوائق في المنطقة", "en": "Buggies arranged, no obstructions in the area"}]}, {"id": "cl-kids", "name": "كيدز كلوب · Kids Club", "items": [{"id": "cl-kids-1", "name": "التشييك على جميع الأبواب والتأكد من إغلاقها وسلامتها", "en": "All doors checked – closed and secure"}, {"id": "cl-kids-2", "name": "التشييك على منطقة المطبخ والتأكد من نظافتها وسلامتها", "en": "Kitchen area checked – clean and safe"}, {"id": "cl-kids-3", "name": "التشييك على المكتب والتأكد من إغلاقه وسلامته", "en": "Office checked – closed and secure"}, {"id": "cl-kids-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}, {"id": "cl-teen", "name": "تين سنتر · Teen Center", "items": [{"id": "cl-teen-1", "name": "التشييك على جميع الأبواب والتأكد من إغلاقها وسلامتها", "en": "All doors checked – closed and secure"}, {"id": "cl-teen-2", "name": "التشييك على الكهرباء والتوصيلات والأجهزة الكهربائية والتأكد من سلامتها", "en": "Electrical connections and appliances checked – safe"}, {"id": "cl-teen-3", "name": "التشييك على منطقة المطبخ والتأكد من نظافتها وسلامتها", "en": "Kitchen area checked – clean and safe"}, {"id": "cl-teen-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}, {"id": "cl-tennis", "name": "محل التنس والملاعب · Tennis", "items": [{"id": "cl-tennis-1", "name": "التشييك على كشافات إنارة الملعب والتأكد من سلامتها", "en": "Court floodlights checked – working"}, {"id": "cl-tennis-2", "name": "التشييك على الزجاج المحيط بالملعب والتأكد من عدم وجود كسور أو تلفيات", "en": "Glass around the courts checked – no breaks or damage"}, {"id": "cl-tennis-3", "name": "التأكد من نظافة الملعب وترتيبه", "en": "Courts clean and tidy"}, {"id": "cl-tennis-4", "name": "التشييك على محل التنس والتأكد من إغلاق الأبواب وسلامتها", "en": "Tennis Shop doors checked – closed and secure"}, {"id": "cl-tennis-5", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}, {"id": "cl-beach", "name": "الشاطئ · Beach Area", "items": [{"id": "cl-beach-1", "name": "التشييك على الشاطئ من خلف فئة الـ 100", "en": "Beach checked behind Villas 100"}, {"id": "cl-beach-2", "name": "التشييك على الشاطئ من خلف فئة الـ 300", "en": "Beach checked behind Villas 300"}, {"id": "cl-beach-3", "name": "التأكد من نظافة الشاطئ وترتيبه", "en": "Beach clean and tidy"}, {"id": "cl-beach-4", "name": "التأكد من عدم وجود أي ملاحظات أو مخاطر في المنطقة", "en": "No observations or hazards in the area"}]}];
/* ================= firebase ================= */
let app, auth, db, fbCfg;
const OWNER_UID = 'WB18MDKFzxR8VKsVutVHmWQIQyQ2';
const ADMIN_DOMAIN = '@admins.loss-prevention-sa.github.io';
const idEmail = id => String(id).trim() + ADMIN_DOMAIN;
async function loadConfig() {
  const r = await fetch('firebase-config.txt?v=' + Date.now(), { cache: 'no-store' });
  const t = await r.text();
  const m = t.match(/firebaseConfig\s*=\s*(\{[\s\S]*?\})/);
  if (!m) throw new Error('config');
  const json = m[1].replace(/\/\/.*$/gm, '').replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/,\s*}/, '}');
  return JSON.parse(json);
}

const S = {
  mode: 'loading', user: null, isAdmin: false, me: '', member: null, req: null, loginMsg: '', loginBusy: false,
  cfg: null, cfgReady: false, shifts: [], incidents: [], tasks: [], handovers: [],
  members: [], employees: [], requests: [], blocked: [], admins: [], secret: null, loginLog: [],
  view: LS.get('lp_view') || 'shift', sup: 'board', startStep: 'type', pickType: guessType(), pickRole: 'patrol', equip: {},
  openZ: null, incF: 'open', taskF: 'mine', supDate: shiftDate(guessType(), Date.now()), supType: guessType(),
  ck: null, form: null, sheetOpen: false, canWrite: true, chat: [], chatCh: null, chatDraft: '', chatPhoto: null
};
let unsubs = [];
const clearSubs = () => { unsubs.forEach(u => { try { u() } catch (e) { } }); unsubs = [] };

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800) }
const QUEUED = 'انحفظ في الجوال · بينرسل لحاله لمن يرجع النت';
async function W(fn, ok) { try { const p = fn(); let done = false; p.then(() => { done = true }, () => { });
  const r = await Promise.race([p, new Promise(res => setTimeout(() => res(W), navigator.onLine ? 6000 : 300))]);
  if (r === W && !done) { toast(QUEUED); p.catch(e => { console.error(e); toast('تعذر الحفظ، حاول مرة ثانية') }); return }
  if (ok) toast(ok); return r } catch (e) { console.error(e); toast(e && e.code === 'permission-denied' ? 'ما عندك صلاحية لهذي العملية' : 'تعذر الحفظ، حاول مرة ثانية'); throw e } }

/* ================= shift helpers ================= */
const pts = sh => (sh.zones || []).flatMap(z => (z.points || []).map(p => ({ id: p.id, name: p.name, zone: z.name, zid: z.id, kind: z.kind })));
const key = (n, id) => 'r' + n + '_' + id;
const doneIn = (sh, n, checks) => pts(sh).filter(p => (checks || sh.checks || {})[key(n, p.id)]).length;
const curRound = sh => { const r = (sh.rounds || []).at(-1); return r && r.status === 'active' ? r : null };
const rStat = (sh, r) => r.status === 'active' ? (Date.now() > r.startAt + sh.minutes * 60000 ? 'overdue' : 'active') : r.status;
const isStale = s => { const e = shiftEnd(s); return !s.endAt && e && Date.now() > e };
const myShift = () => S.shifts.find(s => s.staffUid === S.user?.uid && !s.endAt && !isStale(s));
const OLD_NIGHT = ['rest', 'spa', 'loading'];
const zonesFor = type => (S.cfg?.zones || []).filter(z => !OLD_NIGHT.includes(z.id) && (z.kind !== 'night' || type === 'night'));
const clItems = sh => (sh.closingList || []).flatMap(a => a.items.map(i => ({ ...i, area: a.name, aid: a.id })));
const clAreaDone = (sh, a) => a.items.filter(i => sh.closing?.[i.id]).length;
const CLST = { pending: ['Pending', 'pend'], accepted: ['Accepted', 'acc'], progress: ['In Progress', 'prog'], issue: ['Issue Found', 'iss'], done: ['Completed', 'done'] };
function clEvents(date, aid) { return (S.chat || []).filter(m => m.kind === 'clev' && m.date === date && m.aid === aid).sort((a, b) => a.at - b.at) }
function clState(date, aid) {
  const all = clEvents(date, aid); let k = -1; all.forEach((m, i) => { if (m.st === 'released') k = i });
  const E = all.slice(k + 1); const acc = E.find(m => m.st === 'accepted'); const done = E.find(m => m.st === 'done');
  const iss = E.filter(m => m.st === 'issue'); const prog = E.find(m => m.st === 'progress');
  const st = done ? (iss.length || done.ok === false ? 'issue' : 'done') : iss.length ? 'issue' : prog ? 'progress' : acc ? 'accepted' : 'pending';
  return { st, E, all, acc, done, prog, iss, owner: acc ? acc.uid : null, ownerName: acc ? acc.by : '' };
}
const testOn = () => !!S.review || (!!S.isAdmin && LS.get('lp_test') === '1');
const addChat = m => addDoc(collection(db, 'chat'), testOn() ? { ...m, test: true } : m);
const chatFilt = () => { S.chat = (S.chatAll || []).filter(m => !!m.test === testOn()) };
const testIds = () => new Set(S.shifts.filter(x => x.test).map(x => x.id));
const openHandovers = () => { const T = testIds(), on = testOn(); return S.handovers.filter(h => h.status === 'open' && T.has(h.shiftId) === on) };

/* ================= photos ================= */
const photoCache = new Map();
async function compress(file) {
  const bmp = await createImageBitmap(file);
  const tryEnc = (max, q) => { const sc = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q) };
  let d = tryEnc(1280, 0.62); if (d.length > 850000) d = tryEnc(960, 0.5); if (d.length > 850000) d = tryEnc(720, 0.45);
  return d;
}
async function savePhoto(file) {
  const data = await compress(file);
  const ref = doc(collection(db, 'photos')); photoCache.set(ref.id, data);
  const p = setDoc(ref, { data, at: Date.now(), by: S.me }); p.catch(e => console.error(e));
  await Promise.race([p, new Promise(res => setTimeout(res, navigator.onLine ? 8000 : 200))]);
  return ref.id;
}
const imgTag = (id, cls = '', alt = 'صورة مرفقة') => `<img class="${cls}" alt="${alt}" data-ph="${esc(id)}">`;
function hydrate(root = document) {
  root.querySelectorAll('img[data-ph]:not([src])').forEach(async im => {
    const id = im.dataset.ph;
    if (photoCache.has(id)) { im.src = photoCache.get(id); return }
    try { const s = await getDoc(doc(db, 'photos', id)); if (s.exists()) { photoCache.set(id, s.data().data); document.querySelectorAll(`img[data-ph="${CSS.escape(id)}"]`).forEach(x => x.src = s.data().data) } } catch (e) { }
  });
}
async function photoData(id) { if (photoCache.has(id)) return photoCache.get(id); try { const s = await getDoc(doc(db, 'photos', id)); if (s.exists()) { photoCache.set(id, s.data().data); return s.data().data } } catch (e) { } return null }

/* ================= TOTP-style code (every 5 s) ================= */
const STEP = 10000;
let hmacKey = null, hmacFor = null;
async function getKey() {
  const k = S.secret?.k; if (!k) return null;
  if (hmacFor === k && hmacKey) return hmacKey;
  const raw = Uint8Array.from(atob(k), c => c.charCodeAt(0));
  hmacKey = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']); hmacFor = k; return hmacKey;
}
async function codeAt(step) {
  const key = await getKey(); if (!key) return null;
  const buf = new ArrayBuffer(8); const dv = new DataView(buf); dv.setUint32(0, Math.floor(step / 4294967296)); dv.setUint32(4, step >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf)); const o = h[19] & 15;
  const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000;
  return String(n).padStart(6, '0');
}
async function ensureSecret() {
  if (S.secret?.k) return;
  const raw = crypto.getRandomValues(new Uint8Array(20));
  await setDoc(doc(db, 'secret', 'totp'), { k: btoa(String.fromCharCode(...raw)), at: Date.now() });
}
const processing = new Set();
async function processRequests() {
  if (!S.isMgr || !S.secret?.k) return;
  for (const r of S.requests) {
    if (r.status !== 'pending' || processing.has(r.id + r.at)) continue;
    processing.add(r.id + r.at);
    const nowStep = Math.floor(Date.now() / STEP), reqStep = Math.floor((r.at || Date.now()) / STEP);
    const steps = new Set(); for (let s = reqStep - 9; s <= reqStep + 3; s++) steps.add(s); for (let s = nowStep - 9; s <= nowStep + 3; s++) steps.add(s);
    const valid = []; for (const s of steps) valid.push(await codeAt(s));
    const emp = S.employees.find(e => e.id === String(r.name || '').trim()); const staff = emp && emp.name;
    const blocked = emp && S.blocked.some(b => b.id === emp.id);
    const okCode = valid.includes(r.code);
    const fresh = Math.abs(Date.now() - (r.at || 0)) < 300000;
    let status = 'rejected', why = 'رمز خطأ';
    if (!staff) why = 'رقم وظيفي غير مسجل'; else if (blocked) why = 'مطرود'; else if (!fresh) why = 'طلب قديم'; else if (okCode) { status = 'approved'; why = 'بالرمز الصحيح' }
    try {
      const b = writeBatch(db);
      if (status === 'approved') b.set(doc(db, 'members', r.id), { name: staff, empId: emp.id, active: true, joinedAt: Date.now(), approvedBy: S.me });
      b.update(doc(db, 'requests', r.id), { status });
      await b.commit();
      S.loginLog.unshift({ name: staff ? staff + ' · ' + r.name : r.name, status, why, at: Date.now() }); S.loginLog = S.loginLog.slice(0, 12);
      if (S.view === 'code' && !S.sheetOpen) render();
    } catch (e) { console.error(e) }
  }
}

/* ================= auth & data ================= */
const APP_V = '104';
async function checkVersion() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }); const v = (await r.text()).trim();
    if (v && v !== APP_V) { const k = 'lp_reload_' + v; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); location.replace(location.pathname + '?v=' + v) } }
  } catch (e) { }
}
async function boot() {
  checkVersion(); setInterval(checkVersion, 5 * 60000);
  let cfg;
  try { cfg = await loadConfig() } catch (e) { $('#root').innerHTML = `<div class="wrap"><div class="card"><b>الموقع لسه ما تجهز</b><span class="mute">ملف إعدادات قاعدة البيانات ناقص.</span></div></div>`; return }
  fbCfg = cfg; app = initializeApp(cfg);
  auth = getAuth(app);
  try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }) } catch (e) { db = initializeFirestore(app, {}) }
  onAuthStateChanged(auth, onUser);
}

function onUser(u) {
  clearSubs(); S.user = u; S.isAdmin = false; S.review = false; S.isSuper = false; S.canAdmins = false; S.isMgr = false; S.role = ''; S.member = null; S.cfgReady = false;
  if (!u) { S.mode = 'login'; render(); return }
  if (u.isAnonymous) {
    S.mode = 'login';
    unsubs.push(onSnapshot(doc(db, 'members', u.uid), s => {
      const m = s.exists() ? s.data() : null; S.member = m;
      if (m && m.active) { if (S.mode !== 'app') { S.me = m.name; S.mode = 'app'; startData(); setTimeout(() => pushSync(), 4000); setTimeout(pushAsk, 2500) } }
      else { if (S.mode === 'app') { clearData(); S.loginMsg = m ? 'تم إيقاف دخولك من المسؤول.' : '' } S.mode = 'login'; render() }
    }, () => { S.mode = 'login'; render() }));
    unsubs.push(onSnapshot(doc(db, 'requests', u.uid), s => {
      S.req = s.exists() ? s.data() : null;
      if (S.mode === 'login') { if (S.req?.status === 'rejected' && !S.adminForm) { S.loginBusy = false; S.loginMsg = 'الرقم الوظيفي أو الرمز غير صحيح. اطلب رمز جديد وحاول مرة ثانية.' } render() }
    }, () => { }));
    render();
  } else {
    S.mode = 'checking'; render();
    (async () => {
      let ok = norm(u.email) === 'baselbadawood17@gmail.com' && u.emailVerified, name = u.displayName || u.email, role = 'owner';
      try { const a = await getDoc(doc(db, 'admins', u.uid)); if (a.exists()) { ok = true; name = a.data().name || name; role = a.data().role || 'owner'; S.canAdmins = !!a.data().canAdmins } } catch (e) { }
      if (!ok) { try { const rv = await getDoc(doc(db, 'members', u.uid)); if (rv.exists() && rv.data().active && rv.data().review) { S.review = true; S.me = rv.data().name || 'App Review'; S.mode = 'app'; startData(); return } } catch (e) { } S.mode = 'notadmin'; render(); return }
      S.isAdmin = true; S.role = role; S.isSuper = role === 'owner' || !!S.canAdmins; S.isMgr = role === 'owner' || role === 'management'; S.me = name; S.mode = 'app'; setTimeout(() => pushSync(), 4000); setTimeout(pushAsk, 2500);
      if (S.view === 'shift' && u.uid !== OWNER_UID) S.view = 'sup';
      if (role === 'management') { S.view = ['sup', 'code'].includes(S.view) ? S.view : 'sup'; if (!['assign', 'mgmt', 'issues', 'board', 'report', 'arch', 'perf', 'staff', 'settings'].includes(S.sup)) S.sup = 'mgmt' }
      startData();
    })();
  }
}
let dataSubs = [];
function clearData() { dataSubs.forEach(u => { try { u() } catch (e) { } }); dataSubs = [] }
function startData() {
  clearData();
  const sub = (q, fn) => dataSubs.push(onSnapshot(q, fn, e => console.warn(e)));
  sub(doc(db, 'config', 'main'), s => { S.cfg = s.exists() ? s.data() : null; S.cfgReady = true; migrateCfg(); rer() });
  sub(query(collection(db, 'shifts'), orderBy('startAt', 'desc'), limit(800)), s => { S.shifts = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
  sub(query(collection(db, 'incidents'), orderBy('at', 'desc'), limit(600)), s => { const A = s.docs.map(d => ({ ...d.data(), id: d.id })); S.risks = A.filter(i => i.cat === 'risk'); S.incidents = A.filter(i => i.cat !== 'risk'); rer() });
  sub(query(collection(db, 'tasks'), orderBy('startAt', 'desc'), limit(300)), s => { S.tasks = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
  sub(query(collection(db, 'handovers'), orderBy('at', 'desc'), limit(300)), s => { S.handovers = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
  sub(query(collection(db, 'chat'), orderBy('at', 'desc'), limit(400)), s => { S.chatAll = s.docs.map(d => ({ ...d.data(), id: d.id })).reverse(); chatFilt(); chatUpdate() });
  if (S.isMgr) {
    sub(collection(db, 'members'), s => { S.members = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
    sub(collection(db, 'employees'), s => { S.employees = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (a.name || '').localeCompare(b.name || '')); rer() });
    sub(collection(db, 'blocked'), s => { S.blocked = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
    sub(collection(db, 'admins'), s => { S.admins = s.docs.map(d => ({ ...d.data(), id: d.id })); rer() });
    sub(doc(db, 'secret', 'totp'), s => { S.secret = s.exists() ? s.data() : null; if (!S.secret) ensureSecret().catch(() => { }); processRequests() });
    sub(query(collection(db, 'requests'), where('status', '==', 'pending')), s => { S.requests = s.docs.map(d => ({ ...d.data(), id: d.id })); processRequests() });
  }
  render();
}
const DIRTY = new Set();
document.addEventListener('input', e => { const t = e.target; if (t && t.id && t.closest && t.closest('main')) DIRTY.add(t.id) }, true);
document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('[data-act]')) DIRTY.clear() }, true);
function renderKeep() {
  const keep = {}; document.querySelectorAll('main input[id], main textarea[id]').forEach(e => { if (DIRTY.has(e.id) && !['checkbox', 'radio', 'file'].includes(e.type) && e.value) keep[e.id] = e.value });
  const foc = document.activeElement && document.activeElement.closest && document.activeElement.closest('main') ? document.activeElement.id : '';
  render();
  for (const id in keep) { const e = document.getElementById(id); if (e && !e.value) e.value = keep[id] }
  if (foc) { const e = document.getElementById(foc); if (e) { e.focus(); try { const n = e.value.length; e.setSelectionRange(n, n) } catch (x) { } } }
}
const rer = () => { if (!S.sheetOpen && !(S.view === 'chat' && $('#chatList'))) renderKeep(); else renderNav() };

/* ================= render ================= */
function render() {
  const sx = [...document.querySelectorAll('.subtabs')].map(e => e.scrollLeft);
  _render();
  document.querySelectorAll('.subtabs').forEach((e, i) => {
    if (sx[i] != null) e.scrollLeft = sx[i];
    const on = e.querySelector('.on'); if (!on) return;
    const a = on.getBoundingClientRect(), b = e.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
}
function _render() {
  const root = $('#root');
  if (S.mode === 'loading' || S.mode === 'checking') { root.innerHTML = loginShell(`<span class="mute">جاري التحميل…</span>`); return }
  if (S.mode === 'login') { root.innerHTML = S.adminForm ? vAdminLogin() : vLogin(); return }
  if (S.mode === 'notadmin') { root.innerHTML = loginShell(`<b>هذا الحساب غير مسجل كمسؤول</b><span class="mute">${esc(S.user?.email || '')}</span><button class="btn" data-act="logout">تسجيل خروج</button>`); return }
  let body;
  if (!S.cfgReady) body = `<div class="wrap"><div class="card"><span class="mute">جاري التحميل…</span></div></div>`;
  else if (S.view === 'chat') body = vChat();
  else if (S.view === 'inc') body = vInc();
  else if (S.view === 'arch2') body = vArch2();
  else if (S.view === 'dispatch') body = vDispatch();
  else if (S.view === 'risk') body = vRisk();
  else if (S.view === 'safe' || S.view === 'door') body = vLog(S.view);
  else if (S.view === 'ho') { S.view = 'inc'; S.incF = 'ho'; body = vInc() }
  else if (S.view === 'task') body = vTask();
  else if (S.view === 'sup' && S.isAdmin) body = vSup();
  else if (S.view === 'code' && S.isMgr) body = vCode();
  else if (S.role === 'management') body = vSup();
  else body = vShift();
  root.innerHTML = `<header class="top"><div class="top-in"><div class="brand">${SHIELD(26)}<b class="serif">LOSS PREVENTION</b></div><div class="who"><span>${esc(S.me)}</span>${testOn() ? '<span class="pill warn">🧪 تجربة</span>' : ''}${S.role === 'management' ? '<span class="pill" style="background:#B8934F;color:#141414">الإدارة</span>' : S.role === 'supervisor' ? '<span class="pill mute">مشرف</span>' : S.isAdmin ? '<span class="pill mute">مسؤول</span>' : ''}${LANG_BTN()}<button class="btn2" data-act="logout-ask" style="min-height:36px;padding:0 10px;font-size:13px">خروج</button></div></div><a href="tel:5555" aria-label="رقم الطوارئ 5555" style="max-width:1120px;margin:10px auto 0;display:flex;align-items:center;justify-content:center;gap:10px;background:#A32D2D;color:#fff;border-radius:10px;padding:9px 12px;text-decoration:none;font-weight:700">📞 <span>رقم الطوارئ</span><span dir="ltr" style="font-size:20px;letter-spacing:2px">5555</span></a></header><main>${body}</main><nav class="tabs" aria-label="الأقسام"><div class="in" id="tabs"></div></nav>`;
  renderNav(); hydrate();
}
function renderNav() {
  setTimeout(checkCodeOv, 0);
  const el = $('#tabs'); if (!el) return;
  const un = CHS.reduce((n, c) => n + chatUnread(c), 0);
  const CH = ['chat', 'الدردشة' + (un ? ` <b class="nb">${un > 9 ? '9+' : un}</b>` : ''), IC.chat];
  const hn = openHandovers().length;
  let t = [['shift', 'الشفت', IC.shield], CH, ['inc', 'الملاحظات والمهام' + (hn ? ` <b class="nb">${hn > 9 ? '9+' : hn}</b>` : ''), IC.flag]];
  if (S.role === 'management') t = [['sup', 'الإدارة', IC.grid], CH, ['code', 'الرمز', IC.key]];
  else if (S.isMgr) t.push(['sup', 'الإدارة', IC.grid], ['code', 'الرمز', IC.key]);
  else if (S.isAdmin) t.push(['sup', 'المشرف', IC.grid]);
  el.innerHTML = t.map(([v, l, i]) => `<button data-act="go" data-v="${v}" class="${S.view === v ? 'on' : ''}" aria-current="${S.view === v ? 'page' : 'false'}">${i}<span>${l}</span></button>`).join('');
}
const loginShell = inner => `<div class="login"><div class="frame"><div style="display:flex;justify-content:flex-end">${LANG_BTN()}</div><div class="mark"><div class="rule"><i></i>${SHIELD(46)}<i></i></div><h1 class="wordmark serif">LOSS PREVENTION</h1></div><div style="display:flex;flex-direction:column;gap:14px;flex:1">${inner}</div></div></div>`;
function vLogin() {
  const waiting = S.loginBusy && S.req?.status === 'pending';
  const slow = waiting && Date.now() - (S.req.at || 0) > 20000;
  return loginShell(`${installCard()}<h2 style="font-size:19px">تسجيل الدخول</h2>
  ${S.loginMsg ? `<div class="note">${esc(S.loginMsg)}</div>` : ''}
  <div class="field"><label for="lgName">الرقم الوظيفي (ID)</label><input id="lgName" dir="ltr" inputmode="numeric" autocomplete="username" value="${esc(LS.get('lp_id') || '')}"></div>
  <div class="field"><label for="lgD0">رمز الدخول</label><div class="digits">${[0, 1, 2, 3, 4, 5].map(i => `<input id="lgD${i}" inputmode="numeric" maxlength="1" aria-label="رقم ${i + 1}" data-dg="${i}" autocomplete="one-time-code">`).join('')}</div></div>
  <span class="mute">اطلب الرمز من المسؤول. يتغير كل 10 ثواني، فاكتبه على طول.</span>
  ${waiting ? `<div class="note">${slow ? 'ما وصل رد… تأكد إن المسؤول فاتح صفحة الرمز، وحاول مرة ثانية.' : 'جاري التحقق…'}</div>` : ''}
  <div style="flex:1"></div>
  <button class="btn" data-act="login" ${S.loginBusy && !slow ? 'disabled' : ''}>دخول</button>
  <span class="mute" style="text-align:center">بعد الدخول تظل مسجّل على هذا الجهاز</span>
  <button class="btn2" data-act="adm-open" style="border:0;background:none;color:var(--goldInk)">دخول المسؤول</button>`);
}
function vAdminLogin() {
  return loginShell(`<h2 style="font-size:19px">دخول المسؤول</h2>
  ${S.loginMsg ? `<div class="note">${esc(S.loginMsg)}</div>` : ''}
  <div class="field"><label for="adId">الرقم الوظيفي (ID)</label><input id="adId" inputmode="numeric" dir="ltr" autocomplete="username"></div>
  <div class="field"><label for="adPw">الرقم السري</label><input id="adPw" type="password" dir="ltr" autocomplete="current-password"></div>
  <div style="flex:1"></div>
  <button class="btn" data-act="adm-login" ${S.loginBusy ? 'disabled' : ''}>دخول</button>
  <button class="btn2" data-act="adm-close" style="border:0;background:none;color:var(--goldInk)">رجوع لدخول الموظفين</button>`);
}
async function adminLogin() {
  const id = $('#adId').value.trim(), pw = $('#adPw').value;
  if (!/^\d{3,12}$/.test(id)) { toast('اكتب الرقم الوظيفي'); return }
  if (!pw) { toast('اكتب الرقم السري'); return }
  S.loginBusy = true; S.loginMsg = ''; render();
  try { if (auth.currentUser) await signOut(auth); await signInWithEmailAndPassword(auth, idEmail(id), pw); S.adminForm = false }
  catch (e) { S.loginMsg = 'الرقم الوظيفي أو الرقم السري غير صحيح.' }
  S.loginBusy = false; render();
}
async function addAdmin() {
  const n = $('#admName').value.trim(), id = $('#admId').value.trim(), pw = $('#admPw').value;
  if (!n) { toast('اكتب الاسم'); return } if (!/^\d{3,12}$/.test(id)) { toast('اكتب الرقم الوظيفي'); return } if (pw.length < 6) { toast('الرقم السري 6 خانات على الأقل'); return }
  try {
    const sec = initializeApp(fbCfg, 'sec' + Date.now()); const sa = getAuth(sec);
    let cred;
    try { cred = await createUserWithEmailAndPassword(sa, idEmail(id), pw) }
    catch (e) { if (e && e.code === 'auth/email-already-in-use') { try { cred = await signInWithEmailAndPassword(sa, idEmail(id), pw) } catch (e2) { throw { code: 'old-pw' } } } else throw e }
    if ($('#admRole').value === 'review') await setDoc(doc(db, 'members', cred.user.uid), { name: n, empId: id, active: true, review: true, at: Date.now(), by: S.me });
    else await setDoc(doc(db, 'admins', cred.user.uid), { name: n, empId: id, role: $('#admRole').value, at: Date.now(), by: S.me });
    await signOut(sa); toast('تمت إضافة ' + n);
    $('#admName').value = ''; $('#admId').value = ''; $('#admPw').value = '';
  } catch (e) { console.error(e); toast(e && e.code === 'old-pw' ? 'هذا الرقم كان مسؤول من قبل. اكتب نفس رقمه السري القديم، أو كلمني أمسحه' : 'تعذر الإضافة') }
}
async function doLogin() {
  const name = $('#lgName').value.trim();
  const code = [0, 1, 2, 3, 4, 5].map(i => $('#lgD' + i).value.trim()).join('');
  if (!/^\d{2,12}$/.test(name)) { toast('اكتب رقمك الوظيفي'); return }
  if (!/^\d{6}$/.test(code)) { toast('اكتب الرمز كامل (6 أرقام)'); return }
  LS.set('lp_id', name);
  S.loginBusy = true; S.loginMsg = ''; render();
  try {
    if (!auth.currentUser) await signInAnonymously(auth);
    await setDoc(doc(db, 'requests', auth.currentUser.uid), { name, code, at: Date.now(), status: 'pending' });
    setTimeout(() => { if (S.mode === 'login') render() }, 21000);
  } catch (e) { console.error(e); S.loginBusy = false; S.loginMsg = 'تعذر الاتصال، تأكد من الإنترنت.'; render() }
}


function cfgMissing() {
  return `<div class="wrap"><div class="card"><b>النظام لسه ما تجهز</b><span class="mute">المسؤول يجهز الموظفين والمناطق والنقاط.</span>${S.isAdmin ? '<button class="btn" data-act="seed">تجهيز الإعدادات الأساسية</button>' : ''}</div></div>`;
}

/* ---------- shift ---------- */
function vShift() {
  if (!S.cfg) return cfgMissing();
  for (const x of S.shifts) if (x.staffUid === S.user?.uid && isStale(x) && !x._closing) { x._closing = 1; updateDoc(doc(db, 'shifts', x.id), { endAt: shiftEnd(x), autoClosed: true }).catch(() => { }) }
  const sh = myShift();
  if (!sh && S.isAdmin && S.user?.uid !== OWNER_UID && !testOn()) return vAdminNoShift();
  if (!sh) return S.startStep === 'handover' ? vHandoverIn() : vStart();
  if (sh.role === 'cr') return vCR(sh);
  const tabs = `<div class="wrap" style="padding-bottom:0"><div class="chips"><button class="chip ${S.shTab !== 'cr' ? 'on' : ''}" data-act="shtab" data-v="p">الجولات والتشييك</button><button class="chip ${S.shTab === 'cr' ? 'on' : ''}" data-act="shtab" data-v="cr">غرفة التحكم (CR)</button></div></div>`;
  return tabs + (S.shTab === 'cr' ? vCR(sh) : vRound(sh));
}
async function pwSave(btn) {
  const o = $('#pwOld').value, n = $('#pwNew').value, n2 = $('#pwNew2').value, u = auth.currentUser;
  if (!u || !u.email) return toast('هذا الحساب ما له رقم سري');
  if (!o) return toast('اكتب الرقم السري الحالي');
  if (n.length < 8) return toast('الرقم السري الجديد 8 خانات على الأقل');
  if (n !== n2) return toast('الرقمين الجديدين مو متطابقين');
  if (n === o) return toast('اختار رقم سري مختلف عن الحالي');
  btn.disabled = true; btn.textContent = 'جاري الحفظ…';
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, o)); await updatePassword(u, n); closeSheet(); toast('تم تغيير الرقم السري ✅') }
  catch (e) { const c = e?.code || ''; toast(c.includes('wrong-password') || c.includes('invalid-credential') ? 'الرقم السري الحالي غلط' : c.includes('too-many') ? 'محاولات كثيرة، جرب بعد شوي' : c.includes('weak') ? 'الرقم السري ضعيف، اختار أقوى' : 'ما قدرنا نغيّر الرقم السري، جرب مرة ثانية'); btn.disabled = false; btn.textContent = 'حفظ الرقم السري الجديد' }
}
function vAdminNoShift() {
  return `<div class="wrap fit"><div class="card" style="align-items:center;text-align:center;gap:10px;padding:22px 16px"><div style="font-size:40px">🔒</div><b style="font-size:19px">حساب المسؤول للإدارة بس</b><button class="btn" style="width:100%" data-act="go" data-v="sup">${IC.grid || ''} الذهاب للإدارة</button><button class="btn2" style="width:100%" data-act="test-start">🧪 شفت تجربة</button><button class="btn2" style="width:100%" data-act="logout-ask">خروج والدخول كموظف</button></div></div>`
}
function vStart() {
  const T = S.cfg.shiftTypes || {};
  if (!canStart(S.pickType)) S.pickType = guessType();
  const t = T[S.pickType] || {};
  const np = zonesFor(S.pickType).reduce((a, z) => a + (z.points || []).length, 0);
  const night = zonesFor('night').filter(z => z.kind === 'night').map(z => z.name);
  return `<div class="wrap fit">${isStandalone() ? pushCard() : installCard()}
  <div class="hero"><span class="sub">${new Date().getHours() < 12 ? 'صباح الخير' : 'مساء الخير'}</span><b style="font-size:24px">${esc(S.me)}</b><span class="sub">${esc(fD.format(new Date()))}</span></div>
  <h1 style="font-size:18px">اختر الشفت</h1>
  ${TYPES.map(k => { const ok = canStart(k); return `<button class="opt ${S.pickType === k ? 'on' : ''}${ok ? '' : ' off'}" data-act="ptype" data-v="${k}" aria-pressed="${S.pickType === k}"><span style="display:flex;flex-direction:column"><b>${esc(T[k]?.name || k)}</b><span class="mute" dir="ltr" style="text-align:start">${esc(T[k]?.hours || '')}</span>${ok ? '' : '<span class="mute" style="font-size:12px">تقدر تبدأه قبل وقته بساعة</span>'}</span><span class="dot"></span></button>` }).join('')}
  ${S.pickType !== 'night' ? `<label class="check"><input type="checkbox" id="pBetween" ${S.pickBetween ? 'checked' : ''}> دوامي Between (من 12 الظهر إلى 8 المساء)</label>` : ''}
  ${S.pickType === 'night' && night.length && S.pickRole === 'patrol' ? `<div class="note">شفت النايت يضيف نقاط إضافية: ${esc(night.join('، '))}</div>` : ''}
  ${S.pickRole === 'patrol' ? `<div class="grid3"><div class="stat"><b>${t.rounds || 0}</b><span>جولات</span></div><div class="stat"><b>${np}</b><span>نقطة بالجولة</span></div><div class="stat"><b>${t.minutes || 0}</b><span>دقيقة للجولة</span></div></div>` : ''}
  ${S.isAdmin ? `<label class="check" style="background:${testOn() ? 'var(--warnBg)' : 'transparent'};border-radius:4px;padding:0 8px"><input type="checkbox" data-act="test-tg" ${testOn() ? 'checked' : ''}> <span style="display:flex;flex-direction:column;line-height:1.3">🧪 وضع تجربة<span class="mute" style="font-size:12px;font-weight:400">ما يدخل التقارير ولا يرسل إشعارات</span></span></label>` : ''}
  <button class="btn" data-act="next-start">التالي</button></div>`;
}
const eqTaker = (type, date) => S.shifts.filter(x => x.type === type && x.date === date && !!x.test === testOn() && x.eqTaker && !isStale(x)).sort((a, b) => a.startAt - b.startAt)[0];
function vHandoverIn() {
  const H = openHandovers(); const tk = eqTaker(S.pickType, shiftDate(S.pickType, Date.now())); const eq = tk ? [] : (S.cfg.equipment || []);
  return `<div class="wrap">
  <div class="hero"><span class="sub">${esc(S.cfg.shiftTypes[S.pickType]?.name || '')}${S.pickBetween ? ' · Between' : ''}</span><b style="font-size:22px">استلام الشفت</b></div>
  <div class="row"><h2 style="font-size:16px">بنود التسليم المفتوحة</h2>${H.length ? `<span class="pill bad">${H.length} مفتوحة</span>` : '<span class="pill ok">لا يوجد</span>'}</div>
  ${H.map(hoCard).join('')}
  ${tk ? `<div class="note">العهدة استلمها ${esc(tk.staff)} الساعة ${tm(tk.startAt)}</div>` : ''}
  ${eq.length ? `<h2 style="font-size:16px">استلام العهدة</h2><span class="mute">أنت أول واحد في الشفت، فاستلام العهدة عليك</span><div class="grid2">${eq.map((e, i) => `<label class="check card" style="padding:8px 12px;flex-direction:row"><input type="checkbox" data-eq="${i}" ${S.equip[i] ? 'checked' : ''}> ${esc(e)}</label>`).join('')}</div>` : ''}
  <div class="row" style="flex-wrap:nowrap"><button class="btn2" style="flex:1" data-act="back-start">رجوع</button><button class="btn" style="flex:2" data-act="start">${IC.play} استلمت · ابدأ الشفت</button></div></div>`;
}
const hoCard = h => `<div class="card" style="gap:8px"><b style="font-size:15px">${esc(h.text)}</b><span class="mute" style="font-size:12px">${esc(h.by)} · ${esc(S.cfg?.shiftTypes?.[h.type]?.label || '')} · ${tm(h.at)} · ${esc(h.date ? fDay(h.date) : '')}</span>${h.status === 'open' ? `<button class="btn2" data-act="ho-close" data-v="${esc(h.id)}" style="background:var(--okBg);color:var(--okInk);border-color:var(--okBg)">تم الحل</button>` : `<span class="mute" style="font-size:12px">تم الحل: ${esc(h.closedBy || '')} · ${tm(h.closedAt)}</span>`}</div>`;

const EARLY = 15 * 60000;
const chgBtn = sh => (!sh.endAt && Date.now() - sh.startAt < 3600000) ? `<button class="btn2" style="border:0;background:none;color:var(--goldInk);min-height:40px" data-act="sh-chg">اخترت شفت غلط؟ غيّره</button>` : '';
function shChgOpen() { const sh = myShift(); if (!sh) return; const T = S.cfg.shiftTypes || {}; openSheet(`${head2('تغيير الشفت')}<span class="mute">اختر الشفت الصح. كل اللي سجلته ينتقل معك.</span>${(L => L.length ? L : ['__none']).call(0, TYPES.filter(k => (k !== sh.type || sh.between) && canStart(k))).map(k => k === '__none' ? '<div class="note">ما فيه شفت ثاني وقته الحين</div>' : `<button class="btn2" data-act="sh-chg-go" data-v="${k}" style="justify-content:space-between"><b>${esc(T[k]?.name || k)}</b><span class="mute" dir="ltr">${esc(T[k]?.hours || '')}</span></button>`).join('')}`) }
async function shChgGo(type) {
  const sh = myShift(); const t = S.cfg.shiftTypes?.[type]; if (!sh || !t) return;
  if (Date.now() - sh.startAt > 3600000) { closeSheet(); toast('تغيير الشفت متاح أول ساعة بس'); return }
  if (!canStart(type)) { closeSheet(); toast('مو وقت هالشفت · اختر الشفت الصح'); return }
  const date = shiftDate(type, sh.startAt); const other = S.shifts.find(x => x.id !== sh.id && x.type === type && x.date === date && !!x.test === !!sh.test && x.eqTaker && !isStale(x));
  const d = { type, typeLabel: t.name, hours: t.hours, date, between: false, roundsRequired: sh.role === 'cr' ? 0 : t.rounds, minutes: t.minutes, zones: sh.role === 'cr' ? [] : zonesFor(type).map(z => ({ id: z.id, name: z.name, kind: z.kind, points: z.points })), eqTaker: !other };
  if (sh.role === 'patrol') { d.closingList = type === 'night' ? (S.cfg.closing || CLOSING) : null; if (type === 'night' && !sh.closing) d.closing = {} }
  closeSheet(); try { await W(() => updateDoc(doc(db, 'shifts', sh.id), d), 'تم تغيير الشفت إلى ' + t.name); setTimeout(() => pushSync(), 2000) } catch (e) { }
}
function endBtn(sh) {
  const e = shiftEnd(sh);
  const n = `<div class="note" style="margin:0">الشفت ينتهي لحاله${e ? ' الساعة ' + tm(e) : ''}</div>`;
  return S.isAdmin ? `<div class="grid2" style="grid-column:1/-1">${n}<button class="btn2" data-act="end-shift">إنهاء الشفت (أدمن)</button></div>` : n;
}
async function postReport(type, date) {
  try {
    const { G, inc, tsk, ids } = group(date, type); const P = G.filter(x => x.role !== 'cr');
    const rd = P.reduce((n, x) => n + (x.rounds || []).filter(r => r.endAt).length, 0), rq = P.reduce((n, x) => n + (x.roundsRequired || 0), 0);
    const ph = [...inc, ...tsk].reduce((n, x) => n + (x.photos || []).length + (x.afterPhotos || []).length, 0);
    const sum = { staff: [...new Set(G.map(x => x.staff))].slice(0, 12), rounds: rd + '/' + rq, notes: inc.length, tasks: tsk.length, veh: (S.chat || []).filter(m => m.kind === 'vehicle' && ids.has(m.shiftId)).length, photos: ph };
    await setDoc(doc(db, 'chat', 'rep_' + date + '_' + type), { ch: type, kind: 'report', date, type, sum, text: 'Shift report', photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() });
    notify('admins', 'تقرير الشفت جاهز', (S.cfg.shiftTypes?.[type]?.name || type) + ' · ' + date);
  } catch (e) { }
}
async function autoEnd() {
  if (!S.user || !S.cfg) return; const now = Date.now();
  for (const x of S.shifts) if (x.staffUid === S.user.uid && isStale(x) && !x._closing) {
    x._closing = 1; const e = shiftEnd(x); const d = { endAt: e, autoClosed: true }; const rows = endRoundRows(x); if (rows) d.rounds = rows;
    updateDoc(doc(db, 'shifts', x.id), d).catch(() => { });
    if (!x.between && now - e < 10 * 60000 && document.visibilityState === 'visible') openReport(x.date, x.type);
    setTimeout(() => pushSync(), 2500);
  }
  const G = {};
  for (const x of S.shifts) { if (x.between || x.test) continue; const e = shiftEnd(x); if (!e || now < e || now - e > 6 * 3600000) continue; G[x.type + '_' + x.date] = x }
  for (const k in G) {
    const x = G[k];
    if (S.shifts.some(y => y.type === x.type && y.date === x.date && !y.between && !y.test && !y.endAt && !isStale(y))) continue;
    if (LS.get('rp_' + k)) continue; LS.set('rp_' + k, '1');
    postReport(x.type, x.date);
  }
}
function shiftEnd(sh) {
  const p = String((!sh.between && S.cfg?.shiftTypes?.[sh.type]?.hours) || sh.hours || '').split(/[–-]/).pop().trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i); if (!p) return null;
  let h = +p[1] % 12; if ((p[3] || '').toUpperCase() === 'PM') h += 12;
  const d = new Date(sh.startAt); d.setHours(h, +p[2], 0, 0); if (d.getTime() <= sh.startAt) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const hhmm = ms => { if (ms <= 0) return 'انتهى الدوام'; const m = Math.ceil(ms / 60000); return Math.floor(m / 60) + ' ساعة و ' + (m % 60) + ' دقيقة' };
function shiftHead(sh, extra) {
  const e = shiftEnd(sh);
  return `<div class="row"><span class="sub">${esc(({ am: 'شفت الصباح', between: 'شفت Between', pm: 'شفت PM', night: 'شفت النايت' })[sh.type] || sh.typeLabel)}${sh.between ? ' (Between)' : ''} · بدأ الساعة ${tm(sh.startAt)}</span>${extra || ''}</div>${e ? `<div class="row"><span class="sub">باقي على نهاية الدوام</span><b data-shend="${e}">${hhmm(e - Date.now())}</b></div>` : ''}`;
}
function shiftHeadOld(sh, extra) {
  return `<div class="row"><span class="sub">${esc(({ am: 'شفت الصباح', between: 'شفت Between', pm: 'شفت PM', night: 'شفت النايت' })[sh.type] || sh.typeLabel)} · بدأ الساعة ${tm(sh.startAt)}</span>${extra || ''}</div>`;
}
function nextStep(sh, r, n, H) {
  const B = (act, v, big, sub, cls = '') => `<button class="next ${cls}" data-act="${act}"${v ? ` data-v="${esc(v)}"` : ''}><b>${big}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
  const st = sh.closingList ? clStart(sh) : null;
  if (st && Date.now() >= st && Date.now() < st + CL_DUR && !S.clOpen) { const L = sh.closingList; const full = L.filter(a => clAreaDone(sh, a) === a.items.length).length; if (full < L.length) return B('cl-toggle', '', '🔔 تشييك الإغلاق', `باقي ${L.length - full} منطقة`, 'warn') }
  if (r) {
    const z = (sh.zones || []).find(z => (z.points || []).some(p => !sh.checks?.[key(r.n, p.id)]));
    if (!z) return B('end-round', '', '✓ إنهاء الجولة ' + r.n, 'كل النقاط تمام', 'ok');
    const left = pts(sh).length - doneIn(sh, r.n);
    return S.openZ === z.id ? '' : B('zone', z.id, '▶ كمّل الجولة: ' + esc(z.name), `باقي ${left} نقطة`);
  }
  if (n < sh.roundsRequired) return B('start-round', '', '▶ ابدأ الجولة ' + (n + 1), `من ${sh.roundsRequired} جولات`);
  if (H.length) return B('incf-ho', '', 'بنود التسليم', `${H.length} بند مفتوح`, 'warn');
  return `<div class="next done"><b>✓ كل شي تمام</b><span>خلصت الجولات المطلوبة</span></div>`;
}
function vRound(sh) {
  const r = curRound(sh); const Pp = pts(sh); const n = r ? r.n : (sh.rounds || []).length;
  const done = r ? doneIn(sh, r.n) : 0; const pct = Pp.length ? Math.round(done / Pp.length * 100) : 0;
  const left = r ? r.startAt + sh.minutes * 60000 - Date.now() : 0;
  const H = openHandovers();
  let h = `<div class="wrap">${pushCard()}<div class="hero">${shiftHead(sh, `<span class="pill" style="background:#3A352C;color:#F5F1EA">الجولة ${r ? r.n : Math.min(n + 1, sh.roundsRequired)} من ${sh.roundsRequired}</span>`)}`;
  if (r) h += `<div class="row" style="align-items:flex-end"><div style="display:flex;flex-direction:column"><span class="sub" id="tl">${left < 0 ? 'تجاوزت الوقت المحدد' : 'الوقت المتبقي للجولة'}</span><span class="big" data-deadline="${r.startAt + sh.minutes * 60000}" style="${left < 0 ? 'color:#E9C77B' : ''}">${mmss(left)}</span></div><div style="display:flex;flex-direction:column;align-items:flex-end"><b style="font-size:26px">${done} / ${Pp.length}</b><span class="sub">نقطة مكتملة</span></div></div><div class="bar"><i style="width:${pct}%"></i></div>`;
  else h += `<b style="font-size:20px">${n >= sh.roundsRequired ? 'أكملت كل الجولات المطلوبة' : 'لا توجد جولة جارية'}</b><span class="sub">الجولات المنتهية: ${n} من ${sh.roundsRequired}</span>`;
  h += `</div>`;
  h += nextStep(sh, r, n, H);
  const AS = myAssigned(); if (AS.length) h += `<button class="item" data-act="go" data-v="task"><span class="tx"><b>مهام من الإدارة</b><span class="mute">اضغط للعرض</span></span><span class="pill warn">${AS.length}</span></button>`;
  if (H.length) h += `<button class="item" data-act="ho-list"><span class="tx"><b>بنود التسليم المفتوحة</b><span class="mute">اضغط للعرض</span></span><span class="pill bad">${H.length}</span></button>`;
  if (r) {
    h += `<h2 style="font-size:16px">المناطق</h2><div class="list">` + (sh.zones || []).map(z => {
      const zp = z.points || []; const d = zp.filter(p => sh.checks?.[key(r.n, p.id)]).length;
      const bad = zp.some(p => sh.checks?.[key(r.n, p.id)]?.ok === false);
      const cls = d === zp.length ? 'ok' : d ? 'warn' : 'mute'; const open = S.openZ === z.id;
      return `<div class="zone"><button class="zh" data-act="zone" data-v="${esc(z.id)}" aria-expanded="${open}"><span class="badge ${cls}">${d === zp.length ? IC.check : d ? IC.alert : IC.dash}</span><span class="nm"><b>${esc(z.name)}</b><span>${z.kind !== 'normal' ? KIND[z.kind] + ' · ' : ''}${d === zp.length ? 'مكتملة' : d ? 'باقي ' + (zp.length - d) : 'لم تبدأ'}${bad ? ' · فيها ملاحظة' : ''}</span></span><b class="mute">${d}/${zp.length}</b></button>${open ? `<div class="pts">${zp.map(p => { const c = sh.checks?.[key(r.n, p.id)]; return `<button class="pt" data-act="pt" data-v="${esc(p.id)}"><span>${esc(p.name)}</span>${c ? (c.ok ? `<span class="pill ok">${tm(c.at)}</span>` : `<span class="pill bad">ملاحظة · ${tm(c.at)}</span>`) : '<span class="pill mute">تشييك</span>'}</button>` }).join('')}</div>` : ''}</div>`;
    }).join('') + `</div>`;
    h += `<div class="row" style="flex-wrap:nowrap"><button class="btn2" style="flex:1" data-act="end-round">إنهاء الجولة</button><button class="btn2 btn-bad" data-act="new-inc">+ ملاحظة</button></div>`;
  } else {
    if (n >= sh.roundsRequired) h += `<button class="btn2" data-act="start-round">جولة إضافية</button>`;
    if (n) h += `<div class="card"><b>الجولات</b>${(sh.rounds || []).map(x => `<div class="row"><span>الجولة ${x.n} · ${tm(x.startAt)} – ${tm(x.endAt)}</span><span>${doneIn(sh, x.n)}/${Pp.length} ${pill(x.status)}</span></div>`).join('')}</div>`;
    h += `<button class="btn2 btn-bad" data-act="new-inc">+ ملاحظة / مشكلة</button>`;
  }
  if (sh.closingList && sh.type === 'night') h += vClosing(sh);
  h += `<div class="grid2"><button class="btn2" data-act="new-ho">+ بند تسليم</button>${endBtn(sh)}</div>${chgBtn(sh)}</div>`;
  return h;
}
const CL_DUR = 90 * 60000;
const clStart = sh => { if (sh.type !== 'night') return null; const d = parseDay(sh.date); d.setDate(d.getDate() + 1); d.setHours(1, 0, 0, 0); return d.getTime() };
let AC = null; const unlockAudio = () => { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume() } catch (e) { } };
document.addEventListener('click', unlockAudio, { capture: true });
function bell() {
  try { unlockAudio(); const t0 = AC.currentTime; [0, .35, .7].forEach((o, k) => { const g = AC.createGain(), osc = AC.createOscillator(); osc.type = 'sine'; osc.frequency.value = k === 2 ? 1175 : 880; g.gain.setValueAtTime(0.0001, t0 + o); g.gain.exponentialRampToValueAtTime(0.4, t0 + o + .02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o + .3); osc.connect(g).connect(AC.destination); osc.start(t0 + o); osc.stop(t0 + o + .32) }) } catch (e) { }
  try { navigator.vibrate && navigator.vibrate([300, 150, 300]) } catch (e) { }
}
function clAlarmTick() {
  const sh = myShift(); if (!sh || !sh.closingList) return; const st = clStart(sh); if (!st || Date.now() < st || Date.now() > st + CL_DUR) return;
  const k = 'lp_clalarm_' + sh.id; if (LS.get(k)) return; LS.set(k, '1');
  bell(); S.clOpen = true; S.view = 'shift';
  try { if (window.Notification && Notification.permission === 'granted') new Notification('تشييك الإغلاق', { body: 'بدأ وقت تشييك الإغلاق – عندك ساعة ونص', tag: k }) } catch (e) { }
  if (!S.sheetOpen) render(); toast('بدأ وقت تشييك الإغلاق – عندك ساعة ونص');
}
function vClosing(sh) {
  const L = sh.closingList; const full = L.filter(a => clAreaDone(sh, a) === a.items.length || (!sh.test && clState(sh.date, a.id).done)).length;
  const st = clStart(sh);
  if (st && Date.now() < st && !S.isAdmin) return `<div class="item"><span class="tx"><b>تشييك الإغلاق</b><span class="mute">يبدأ الساعة ${tm(st)} · يطلع لك تنبيه وجرس</span></span><span class="pill mute">${L.length} منطقة</span></div>`;
  const tline = st && Date.now() >= st ? (Date.now() < st + CL_DUR ? `<span class="mute">باقي على نهاية وقت التشييك: <b data-cldl="${st + CL_DUR}">${hhmm(st + CL_DUR - Date.now())}</b></span>` : `<span class="mute" style="color:var(--bad,#A32D2D)">انتهى الوقت المحدد للتشييك (${tm(st + CL_DUR)})</span>`) : '';
  if (!S.clOpen) return `<button class="item" data-act="cl-toggle"><span class="tx"><b>تشييك الإغلاق</b>${tline || '<span class="mute">بعد إغلاق المطاعم والمرافق · اضغط للفتح</span>'}</span><span class="pill ${full === L.length ? 'ok' : full ? 'warn' : 'mute'}">${full} / ${L.length}</span></button>`;
  let h = `<button class="btn2" data-act="cl-toggle">إخفاء تشييك الإغلاق</button>`; h += `<div class="hero" style="margin-top:6px"><span class="sub">بعد التأكد من إغلاق جميع المطاعم والمرافق</span><div class="row" style="align-items:flex-end"><b style="font-size:20px">تشييك الإغلاق</b><b style="font-size:22px">${full} / ${L.length}</b></div><div class="bar"><i style="width:${Math.round(full / L.length * 100)}%"></i></div><span class="sub">مرة وحدة في الشفت · المناطق المكتملة</span></div><div class="list">`;
  h += L.map(a => {
    const d = clAreaDone(sh, a), n = a.items.length; const bad = a.items.some(i => sh.closing?.[i.id]?.ok === false);
    const c = sh.test ? null : clState(sh.date, a.id); const mine = sh.test || c.owner === S.user.uid;
    const stK = sh.test ? (d === n ? (bad ? 'issue' : 'done') : d ? 'progress' : 'pending') : c.st; const [lbl, pc] = CLST[stK];
    const cls = stK === 'done' ? 'ok' : stK === 'pending' ? 'mute' : 'warn'; const open = S.openZ === a.id && mine;
    let who = '';
    if (c) who = c.owner ? `${mine ? 'أنت' : esc(c.ownerName)} · استلم ${tm(c.acc.at)}${c.prog ? ' · بدأ ' + tm(c.prog.at) : ''}${c.done ? ' · خلّص ' + tm(c.done.at) : ''}` : 'ما أحد استلمها';
    else who = d === n ? 'مكتملة' : d ? 'باقي ' + (n - d) : 'لم تبدأ';
    const head = `<span class="badge ${cls}">${stK === 'done' ? IC.check : stK === 'pending' ? IC.dash : IC.alert}</span><span class="nm"><b>${esc(a.name)}</b><span>${who}</span></span><span class="clst ${pc}">${lbl}</span>`;
    let body = '';
    if (c && !c.owner) body = `<div class="pts" style="padding:10px"><button class="btn" style="min-height:44px;width:100%" data-act="cl-accept" data-v="${esc(a.id)}">✋ استلم المهمة</button></div>`;
    else if (c && !mine) {
      const notes = c.iss.map(m => `<div class="clnote">⚠️ ${esc(m.item || '')}${m.note ? ' – ' + esc(m.note) : ''}</div>${m.photo ? `<div class="photos">${imgTag(m.photo)}</div>` : ''}`).join('');
      body = `<div class="pts" style="padding:10px;display:flex;flex-direction:column;gap:8px">${c.done ? '' : `<div class="cllock">🔒 مستلمة من ${esc(c.ownerName)} – ما تقدر تستلمها</div>`}${notes}${S.isAdmin && !c.done ? `<button class="btn2" data-act="cl-release" data-v="${esc(a.id)}">فك الاستلام</button>` : ''}</div>`;
    } else if (open) body = `<div class="pts">${a.items.map(i => clRow(sh, i)).join('')}${c && !c.done && !d ? `<div style="padding:10px"><button class="btn2" style="width:100%" data-act="cl-release" data-v="${esc(a.id)}">تراجع عن الاستلام</button></div>` : ''}</div>`;
    return `<div class="zone">${mine ? `<button class="zh" data-act="zone" data-v="${esc(a.id)}" aria-expanded="${open}">${head}</button>` : `<div class="zh">${head}</div>`}${body}</div>`;
  }).join('');
  return h + `</div><button class="btn2" style="border-color:var(--gold);color:var(--goldInk)" data-act="cl-print" data-v="${esc(sh.id)}">طباعة تشييك الإغلاق</button>`;
}
function clRow(sh, i) {
  const c = sh.closing?.[i.id]; const ed = S.ck?.cl && S.ck.pid === i.id;
  const okOn = c?.ok === true, badOn = ed || c?.ok === false;
  let h = `<div class="clrow${badOn ? ' bad' : ''}"><div class="clline"><span class="cltx">${esc(i.name)}${c ? `<small>${tm(c.at)}</small>` : ''}</span><button class="clb ok${okOn ? ' on' : ''}" data-act="cl-ok" data-v="${esc(i.id)}" aria-pressed="${okOn}">✓ صح</button><button class="clb bad${badOn ? ' on' : ''}" data-act="cl-note" data-v="${esc(i.id)}" aria-pressed="${badOn}">ملاحظة</button></div>`;
  if (ed) h += `<div class="field"><label for="clNote">النوت</label><textarea id="clNote" placeholder="اكتب الملاحظة">${esc(S.ck.note || '')}</textarea></div>${photoField('ck', S.ck.photo ? [S.ck.photo] : [], 'الصورة (إلزامية)')}<div class="row" style="flex-wrap:nowrap"><button class="btn2" style="flex:1" data-act="cl-cancel">إلغاء</button><button class="btn" style="flex:1;min-height:44px" data-act="cl-save">حفظ الملاحظة</button></div>`;
  else if (c && !c.ok) h += `<div class="clnote">${esc(c.note || '')}</div>${c.photo ? `<div class="photos">${imgTag(c.photo)}</div>` : ''}`;
  return h + `</div>`;
}
const VILLAS = [['v100', 'Villas 100', ['Villa 101', 'Villa 110', 'Villa 120']], ['v200', 'Villas 200', ['Villa 201', 'Villa 220', 'Villa 252']], ['v300', 'Villas 300', ['Villa 301', 'Villa 322', 'Villa 342']], ['v400', 'Villas 400', ['Villa 401', 'Villa 416']], ['v500', 'Villas 500', ['Villa 501', 'Villa 520', 'Villa 542']]];
let migBusy = false;
async function migrateCfg() {
  if (migBusy || !S.isAdmin || !S.cfg || (S.cfg.cfgV || 0) >= 4) return; migBusy = true;
  if ((S.cfg.cfgV || 0) === 3) { try { const cur = (S.cfg.closing || CLOSING).filter(a => a.id !== 'cl-clubhouse'); const add = CLOSING.filter(a => a.id === 'cl-clubhouse'); const k = cur.findIndex(a => a.id === 'cl-lobbylounge') + 1; cur.splice(k || cur.length, 0, ...add); await updateDoc(doc(db, 'config', 'main'), { closing: cur, cfgV: 4 }); console.log('[LP] cfg v4') } catch (e) { console.log('[LP] migrate', e); migBusy = false } return }
  if ((S.cfg.cfgV || 0) === 2) { try { const cur = (S.cfg.closing || CLOSING).filter(a => a.id !== 'cl-beachpool' && a.id !== 'cl-beachbar'); const add = CLOSING.filter(a => a.id === 'cl-beachpool' || a.id === 'cl-beachbar'); const k = cur.findIndex(a => a.id === 'cl-spiaggia') + 1; cur.splice(k || cur.length, 0, ...add); await updateDoc(doc(db, 'config', 'main'), { closing: cur, cfgV: 3 }); console.log('[LP] config migrated to v3') } catch (e) { console.log('[LP] migrate3', e); migBusy = false } return }
  try {
    const keep = (S.cfg.zones || []).filter(z => !/^villa/i.test(String(z.name || '')) && !/^v\d/.test(String(z.id || '')));
    const vz = VILLAS.map(([id, name, pts]) => ({ id, name, kind: 'normal', points: pts.map((n, k) => ({ id: id + '-' + (k + 1), name: n })) }));
    await updateDoc(doc(db, 'config', 'main'), { zones: [...vz, ...keep], closing: CLOSING, cfgV: 4 });
    console.log('[LP] config migrated to v2');
  } catch (e) { console.log('[LP] migrate', e); migBusy = false }
}
function clPost(sh, id, rec) {
  const L = sh.closingList || []; const a = L.find(x => x.items.some(i => i.id === id)); if (!a) return;
  const cl = { ...(sh.closing || {}), [id]: rec };
  if (a.items.some(i => !cl[i.id])) return;
  const iss = a.items.filter(i => cl[i.id] && !cl[i.id].ok).map(i => ({ t: i.en || i.name, n: cl[i.id].note, ph: cl[i.id].photo }));
  const ch = sh.between ? 'am' : sh.type; const nm = a.name.split('·').pop().trim();
  const text = ('Closing check – ' + nm + ': ' + (iss.length ? iss.map(x => x.t + ' – ' + x.n).join('; ') : 'all OK')).slice(0, 1000);
  addChat({ ch, kind: 'clev', st: 'done', date: sh.date, aid: a.id, area: nm, n: a.items.length, ok: !iss.length, issues: iss.map(x => ({ t: x.t, n: x.n })), text, by: S.me, uid: S.user.uid, role: '', at: Date.now() }).catch(e => console.error(e));
  notify('ch:' + ch, (iss.length ? '⚠️ ' : '✅ ') + 'After Closing – ' + nm, (iss.length ? 'Issue Found' : 'Completed') + ' · ' + S.me);
}
function clEv(sh, a, st, extra = {}) {
  const ch = sh.between ? 'am' : sh.type; const nm = a.name.split('·').pop().trim();
  const T = { accepted: 'accepted this task', progress: 'started checking', released: 'task released' };
  return addChat({ ch, kind: 'clev', st, date: sh.date, aid: a.id, area: nm, ...extra, text: ('After Closing – ' + nm + ': ' + S.me + ' ' + (T[st] || st) + (extra.note ? ' – ' + extra.note : '')).slice(0, 1000), by: S.me, uid: S.user.uid, role: '', at: Date.now() });
}
function clProgress(sh, id) {
  const a = (sh.closingList || []).find(x => x.items.some(i => i.id === id)); if (!a || sh.test) return;
  const c = clState(sh.date, a.id); if (!c.prog && !c.done) clEv(sh, a, 'progress').catch(() => { });
}
async function clAccept(aid) {
  const sh = myShift(); if (!sh || !sh.closingList) return; const a = sh.closingList.find(x => x.id === aid); if (!a) return;
  const c = clState(sh.date, aid); if (c.owner && c.owner !== S.user.uid) { toast('مستلمة من ' + c.ownerName); return } if (c.owner) { S.openZ = aid; render(); return }
  const ch = sh.between ? 'am' : sh.type; const nm = a.name.split('·').pop().trim();
  try { await W(() => sh.test ? Promise.resolve() : clEv(sh, a, 'accepted'), 'استلمت ' + nm); if (!sh.test) notify('ch:' + ch, '✋ After Closing – ' + nm, S.me + ' استلم المهمة'); S.openZ = aid; render() } catch (e) { }
}
async function clRelease(aid) {
  const sh = myShift(); const L = sh?.closingList || S.cfg.closing || CLOSING; const a = L.find(x => x.id === aid); if (!a) return;
  const date = sh?.date || S.clRelDate; if (!date) return; const c = clState(date, aid);
  if (!c.owner || c.done) return; if (c.owner !== S.user.uid && !S.isAdmin) return;
  if (!confirm('فك استلام ' + a.name.split('·').pop().trim() + '؟')) return;
  try { await W(() => clEv(sh || { type: 'night', date }, a, 'released'), 'انفك الاستلام'); render() } catch (e) { }
}
async function clOk(id) {
  const sh = myShift(); if (!sh) return; if (S.ck?.cl) S.ck = null;
  const rec = { at: Date.now(), ok: true, note: '', photo: null, by: S.me };
  if (!clMine(sh, id)) return;
  try { await W(() => updateDoc(doc(db, 'shifts', sh.id), { ['closing.' + id]: rec })); if (!sh.test) { clProgress(sh, id); clPost(sh, id, rec) } } catch (e) { }
  render();
}
function clMine(sh, id) {
  if (sh.test) return true; const a = (sh.closingList || []).find(x => x.items.some(i => i.id === id)); if (!a) return false;
  const c = clState(sh.date, a.id); if (!c.owner) { toast('استلم المهمة أول'); return false } if (c.owner !== S.user.uid) { toast('مستلمة من ' + c.ownerName); return false } return true;
}
function clNoteOpen(id) {
  const sh = myShift(); if (!sh) return; const ex = sh.closing?.[id];
  S.ck = { pid: id, cl: true, ok: false, note: ex && !ex.ok ? ex.note : '', photo: ex && !ex.ok ? ex.photo : null }; render();
  setTimeout(() => $('#clNote')?.focus(), 50);
}
async function clSave() {
  const sh = myShift(); const c = S.ck; if (!sh || !c) return;
  c.note = ($('#clNote')?.value || '').trim();
  if (c.uploading) { toast('انتظر رفع الصورة'); return }
  if (!c.note) { toast('اكتب النوت'); return }
  if (!c.photo) { toast('أرفق صورة'); return }
  const rec = { at: Date.now(), ok: false, note: c.note, photo: c.photo, by: S.me };
  S.ck = null;
  if (!clMine(sh, c.pid)) return;
  try {
    await W(() => updateDoc(doc(db, 'shifts', sh.id), { ['closing.' + c.pid]: rec }), 'تم حفظ الملاحظة');
    if (!sh.test) { const a = sh.closingList.find(x => x.items.some(i => i.id === c.pid)); const it = a.items.find(i => i.id === c.pid); clProgress(sh, c.pid); await clEv(sh, a, 'issue', { item: it.en || it.name, note: c.note, photo: c.photo }).catch(() => { }); notify('ch:' + (sh.between ? 'am' : sh.type), '⚠️ After Closing – ' + a.name.split('·').pop().trim(), c.note + ' · ' + S.me); clPost(sh, c.pid, rec) }
  } catch (e) { }
  render();
}
async function printClosing(list) {
  list = list.filter(s => s.closingList); if (!list.length) { toast('ما فيه تشييك إغلاق لهذا الشفت'); return }
  const T = S.cfg.shiftTypes || {}; const en = t => String(t || '').split(' · ').pop();
  const dEn = d => { try { return new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) } catch (e) { return d } };
  const tE = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let h = '';
  for (const s of list) {
    const L = s.closingList; const full = L.filter(a => clAreaDone(s, a) === a.items.length).length;
    const notes = L.reduce((n, a) => n + a.items.filter(i => s.closing?.[i.id]?.ok === false).length, 0);
    const left = L.reduce((n, a) => n + a.items.filter(i => !s.closing?.[i.id]).length, 0);
    h += `<section class="pr-sh" dir="ltr"><div class="pr-brand">LOSS PREVENTION</div><h1>${esc(T[s.type]?.name || 'Shift')} – Closing Checklist</h1><div class="pr-meta">${esc(dEn(s.date))} · ${esc(s.staff)} · ${esc(s.hours || T[s.type]?.hours || '')}${s.between ? ' (Between)' : ''}</div>
    <div class="pr-sum"><span>Areas completed: <b>${full} / ${L.length}</b></span><span>Observations: <b>${notes}</b></span><span>Not checked: <b>${left}</b></span></div>`;
    L.forEach((a, k) => {
      h += `<div class="pr-area"><h2>${k + 1}. ${esc(en(a.name))} <small>${clAreaDone(s, a)}/${a.items.length}</small></h2>`;
      for (const i of a.items) {
        const c = s.closing?.[i.id];
        h += `<div class="pr-it ${c ? (c.ok ? 'ok' : 'bad') : 'no'}"><span class="pr-mk">${c ? (c.ok ? '✓' : '✗') : '–'}</span><span class="pr-tx">${esc(i.en || i.name)}${c && !c.ok ? `<span class="pr-note">Observation: <bdi>${esc(c.note || '')}</bdi></span>` : ''}${!c ? '<span class="pr-note">Not checked</span>' : ''}</span><span class="pr-tm">${c ? tE(c.at) : ''}</span></div>`;
        if (c && !c.ok && c.photo) h += `<div class="pr-ph">${imgTag(c.photo)}</div>`;
      }
      h += `</div>`;
    });
    h += `<div class="pr-sign"><span>Officer signature: ____________</span><span>Supervisor signature: ____________</span></div></section>`;
  }
  let el = $('#printArea'); if (!el) { el = document.createElement('div'); el.id = 'printArea'; document.body.appendChild(el) }
  el.innerHTML = `<div class="pr-bar"><button class="btn2" data-act="pr-close">رجوع</button><button class="btn" data-act="pr-go">طباعة / PDF</button></div>${h}`;
  el.hidden = false; document.body.classList.add('printing'); ($('#root')||{}).scrollTop = 0;
  const ids = [...el.querySelectorAll('img[data-ph]')].map(i => i.dataset.ph);
  await Promise.all(ids.map(async id => { const d = await photoData(id); el.querySelectorAll(`img[data-ph="${CSS.escape(id)}"]`).forEach(x => { if (d) x.src = d }) }));
}
/* ---------- chat ---------- */
const chatSeen = c => +(LS.get('lp_chat_' + c) || 0);
const chatUnread = c => (S.chat || []).filter(m => m.ch === c && m.kind !== 'vgo' && m.kind !== 'ack' && m.at > chatSeen(c) && m.uid !== S.user?.uid).length;
const chatCur = () => { const t = S.chatCh || myShift()?.type || guessType(); return t === 'between' ? 'am' : t };
const CAR_SVG = '<svg viewBox="0 0 240 90" width="2.9em" height="1.1em" style="vertical-align:-0.15em" aria-hidden="true"> <path d="M10 62c-2-9 2-15 12-17l34-6c20-17 44-27 74-27 28 0 50 9 70 24l22 4c9 2 14 8 14 16v6c0 3-2 5-5 5h-12a22 22 0 0 0-43 0H78a22 22 0 0 0-43 0H16c-4 0-6-2-6-5z" fill="#15171b"/> <path d="M62 40c18-14 40-22 68-22 24 0 42 7 58 20z" fill="#2c3440"/> <path d="M62 40c18-14 40-22 68-22 24 0 42 7 58 20" fill="none" stroke="#c9ccd1" stroke-width="2.2"/> <path d="M126 19v20" stroke="#15171b" stroke-width="3"/> <path d="M20 58h196" stroke="#c9ccd1" stroke-width="1.4" opacity=".7"/> <path d="M210 48h16" stroke="#e9eef5" stroke-width="3.5" stroke-linecap="round"/> <path d="M14 52h8" stroke="#b03030" stroke-width="3" stroke-linecap="round"/> <g fill="#0d0d0d" stroke="#b9a98a" stroke-width="2.5"><circle cx="56" cy="73" r="15"/><circle cx="200" cy="73" r="15"/></g> <g stroke="#b9a98a" stroke-width="1.2" opacity=".9"><path d="M56 60v26M43 73h26M47 64l18 18M65 64 47 82"/><path d="M200 60v26M187 73h26M191 64l18 18M209 64l-18 18"/></g> <g fill="#15171b"><circle cx="56" cy="73" r="3"/><circle cx="200" cy="73" r="3"/></g></svg>';
const VAN_SVG = '<svg viewBox="0 0 240 100" width="2.9em" height="1.2em" style="vertical-align:-0.2em" aria-hidden="true"> <path d="M8 78V58c0-6 3-10 9-13l34-22c5-4 11-6 18-6h135c9 0 15 4 18 12l6 20c2 6 4 12 4 18v11c0 3-2 5-5 5h-13a22 22 0 0 0-43 0H80a22 22 0 0 0-43 0H13c-3 0-5-2-5-5z" fill="#15171b"/> <path d="M60 22h150" stroke="#9aa3b5" stroke-width="2.5" stroke-linecap="round"/> <path d="M56 46 74 28h26v18z" fill="#2c3440"/> <path d="M104 28h46v18h-46zM154 28h46c4 0 7 2 8 5l4 13h-58z" fill="#2c3440"/> <path d="M100 28v50M152 28v50" stroke="#15171b" stroke-width="2"/> <path d="M12 64h214" stroke="#c9ccd1" stroke-width="1.4" opacity=".6"/> <path d="M10 54h14" stroke="#e9eef5" stroke-width="3.5" stroke-linecap="round"/> <path d="M226 56v10" stroke="#b03030" stroke-width="3" stroke-linecap="round"/> <g fill="#0d0d0d" stroke="#c9ccd1" stroke-width="2.5"><circle cx="58" cy="83" r="15"/><circle cx="198" cy="83" r="15"/></g> <g stroke="#c9ccd1" stroke-width="2" opacity=".9"><path d="M58 70v26M45 83h26M49 74l18 18M67 74 49 92"/><path d="M198 70v26M185 83h26M189 74l18 18M207 74l-18 18"/></g> <g fill="#15171b"><circle cx="58" cy="83" r="3"/><circle cx="198" cy="83" r="3"/></g></svg>';
const VT = { mobility: ['🚘', 'Mobility', CAR_SVG], van: ['🚐', 'Van', VAN_SVG] };
const vIc = v => v[2] || v[0];
const vGone = () => { const M = new Map(); for (const x of (S.chat || [])) if (x.kind === 'vgo' && x.vid && !M.has(x.vid)) M.set(x.vid, x); return M };
function vehCard(m, me) { const v = VT[m.vtype] || ['🚗', m.vtype]; return `<div class="msg posts veh"><b>${vIc(v)} تسليم مركبة · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b><div class="prow"><span>Type</span><span class="pill">${esc(v[1])}</span></div><div class="prow"><span>Plate</span><b dir="ltr">${esc(m.plate)}</b></div><div class="prow"><span>Assigned To</span><b>${esc(m.guest)}</b></div><button class="btn" style="min-height:44px;background:#2F7D4E;border-color:#2F7D4E" data-act="veh-go" data-id="${esc(m.id)}">GO 🚀</button></div>` }
async function vehGo(id) {
  const m = (S.chat || []).find(x => x.id === id && x.kind === 'vehicle'); if (!m || !S.user) return;
  if (vGone().has(id)) { toast('المركبة مسجلة كمغادرة'); return }
  const d = { ch: m.ch, shiftId: myShift()?.id || m.shiftId || null, kind: 'vgo', vid: id, vtype: m.vtype, plate: m.plate, text: ('Vehicle departed (GO) – ' + m.plate).slice(0, 1000), photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() };
  try { await W(() => addChat(d), 'تم تسجيل مغادرة المركبة ✅') } catch (e) { }
}
const RLV = ['Low', 'Medium', 'High', 'Critical'], RLK = ['Low', 'Medium', 'High'], RST = ['Open', 'In Progress', 'Resolved'];
const rlvCls = l => ({ Low: 'ok', Medium: 'warn', High: 'hi', Critical: 'bad' }[l] || '');
function riskCard(m, me) { return `<div class="msg posts risk ${rlvCls(m.level)}"><b>⚠️ خطر جديد · ${esc(m.level)} · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b><span style="font-weight:700">${esc(m.title)}</span>${m.desc ? `<span>${esc(m.desc)}</span>` : ''}<span>Location: ${esc(m.location || '-')} · Likelihood: ${esc(m.likely)}</span>${m.action ? `<span>Action: ${esc(m.action)}</span>` : ''}${m.photo ? imgTag(m.photo, 'cimg') : ''}<span class="mute" style="font-size:12px">${esc(fDayE(dayStr(new Date(m.at))))} · ${tm(m.at)}</span></div>` }
function vRisk() {
  const f = RST.includes(S.riskF) ? S.riskF : 'open'; const all = S.risks || [];
  const L = all.filter(r => f === 'open' ? (r.status || 'Open') !== 'Resolved' : (r.status || 'Open') === f).sort((a, b) => RLV.indexOf(b.level) - RLV.indexOf(a.level) || b.at - a.at);
  const cnt = k => all.filter(r => k === 'open' ? (r.status || 'Open') !== 'Resolved' : (r.status || 'Open') === k).length;
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px;margin:0">Risk Management</h1><button class="btn" data-act="risk-new" style="min-height:44px">+ New risk</button></div>
  <div class="subtabs">${[['open', 'مفتوحة'], ['Open', 'Open'], ['In Progress', 'In progress'], ['Resolved', 'Resolved']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="risk-f" data-v="${k}">${l} <b class="mute">${cnt(k)}</b></button>`).join('')}</div>
  ${L.length ? L.map(riskItem).join('') : '<div class="empty">ما فيه مخاطر هنا</div>'}</div>`;
}
function riskItem(r) {
  const st = r.status || 'Open';
  return `<div class="card risk-item" style="gap:6px"><div class="row" style="align-items:flex-start"><b style="font-size:15px">${esc(r.title)}</b><span class="pill rl ${rlvCls(r.level)}">${esc(r.level)}</span></div>
  ${r.desc ? `<span style="font-size:14px">${esc(r.desc)}</span>` : ''}
  <span class="mute" style="font-size:12px">${esc(r.location || '-')} · Likelihood ${esc(r.likely)} · ${esc(r.staff)} · ${esc(fDayE(dayStr(new Date(r.at))))} ${tm(r.at)}</span>
  ${r.action ? `<span style="font-size:13px">Action: ${esc(r.action)}</span>` : ''}
  ${(r.photos || []).length ? `<div class="photos">${r.photos.map(ph => imgTag(ph)).join('')}</div>` : ''}
  ${S.isAdmin ? `<div class="chips">${RST.map(x => `<button class="chip ${st === x ? 'on' : ''}" data-act="risk-st" data-id="${esc(r.id)}" data-v="${x}">${x}</button>`).join('')}</div>` : `<span class="pill ${st === 'Resolved' ? 'ok' : st === 'In Progress' ? 'warn' : 'bad'}" style="align-self:flex-start">${st}</span>`}</div>`;
}
function riskForm() {
  const sh = myShift(); S.form = { kind: 'risk', level: '', likely: '', photos: [], loc: '' };
  const locs = [...new Set([...INC_LOCS, ...(S.cfg.zones || []).map(z => z.name)])];
  const seg = (k, arr) => `<div class="cat-grid">${arr.map(v => `<button class="chip seg ${k === 'level' ? rlvCls(v) : ''}" data-act="risk-pick" data-k="${k}" data-v="${v}">${v}</button>`).join('')}</div>`;
  openSheet(`${head2('New risk')}
  <div class="field"><label for="rTitle">Risk title</label><input id="rTitle" maxlength="120"></div>
  <div class="field"><label for="rDesc">Risk description</label><textarea id="rDesc" rows="2"></textarea></div>
  <span class="lbl">Location</span><div class="chips" id="rLocChips" dir="ltr">${INC_LOCS.map(l => `<button class="chip" data-act="risk-loc" data-v="${esc(l)}">${esc(l)}</button>`).join('')}<button class="chip" data-act="risk-loc" data-v="">Other…</button></div>
  <div class="field" id="rLocOther" hidden><input id="rLoc" list="rlocs" placeholder="Location"><datalist id="rlocs">${locs.map(l => `<option value="${esc(l)}">`).join('')}</datalist></div>
  <span class="lbl">Risk level</span><div id="rLevel">${seg('level', RLV)}</div>
  <span class="lbl">Likelihood</span><div id="rLikely">${seg('likely', RLK)}</div>
  <div class="field"><label for="rAct">Action taken</label><textarea id="rAct" rows="2"></textarea></div>
  ${photoField('form', [], 'Photo (optional)')}
  <span class="mute" style="font-size:12px">Reported by: ${esc(S.me)} · ${esc(fDayE(dayStr(new Date())))} ${tm(Date.now())}${sh ? '' : ' · ابدأ الشفت عشان يوصل البلاغ لشات شفتك'}</span>
  <div class="sticky-save"><button class="btn" data-act="risk-save" style="width:100%">Submit</button></div>`);
}
async function riskSave() {
  const f = S.form; if (!f || f.kind !== 'risk') return;
  const title = $('#rTitle').value.trim(), desc = $('#rDesc').value.trim(), action = $('#rAct').value.trim(), location = $('#rLoc').value.trim();
  if (!title) { toast('اكتب عنوان الخطر'); $('#rTitle').focus(); return }
  if (!location) { toast('اختر موقع الخطر'); return }
  if (!f.level) { toast('اختر مستوى الخطورة'); return } if (!f.likely) { toast('اختر الاحتمالية'); return }
  if (f.uploading) { toast('انتظر رفع الصورة'); return }
  const sh = myShift(); const ch = sh ? (sh.between ? 'am' : sh.type) : chatCur(); const at = Date.now();
  const d = { cat: 'risk', title: title.slice(0, 120), desc: desc.slice(0, 600), location, level: f.level, likely: f.likely, action: action.slice(0, 400), photos: f.photos || [], staff: S.me, uid: S.user.uid, at, status: 'Open', shiftId: sh?.id || null, date: sh?.date || dayStr(new Date()), type: sh?.type || ch, ch, test: !!(sh?.test) };
  closeSheet();
  try {
    const ref = doc(collection(db, 'incidents')); await W(() => setDoc(ref, d), 'تم إرسال البلاغ للشات');
    await W(() => addChat({ ch, kind: 'risk', riskId: ref.id, title: d.title, desc: d.desc, location, level: d.level, likely: d.likely, action: d.action, photo: d.photos[0] || null, text: ('Risk: ' + d.title).slice(0, 1000), by: S.me, uid: S.user.uid, role: '', at }));
    notify('ch:' + ch, '⚠️ Risk · ' + d.level, d.title + ' – ' + location + ' (' + S.me + ')');
    if (d.level === 'High' || d.level === 'Critical') notify('admins', '⚠️ ' + d.level + ' risk', d.title + ' – ' + location);
  } catch (e) { }
}
async function riskStatus(id, st) {
  const r = (S.risks || []).find(x => x.id === id); if (!r || !S.isAdmin || (r.status || 'Open') === st) return;
  try {
    await W(() => updateDoc(doc(db, 'incidents', id), { status: st, statusBy: S.me, statusAt: Date.now() }), 'تم تحديث الحالة');
    if (st !== 'Open') await W(() => addChat({ ch: r.ch || r.type || 'all', kind: 'risk-up', riskId: id, title: r.title, status: st, text: ('Risk ' + st + ': ' + r.title).slice(0, 1000), photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() }));
    if (st === 'Resolved') notify('ch:' + (r.ch || r.type), '✓ Risk resolved', r.title);
  } catch (e) { }
}
const LOGK = { safe: { ic: '🔐', name: 'Safety Box', ar: 'صندوق الأمانات' }, door: { ic: '🚪', name: 'Door Programming', ar: 'برمجة الأبواب' } };
function vLog(k) {
  const K = LOGK[k]; const today = dayStr(new Date()); const f = (S.lg && S.lg.k === k) ? S.lg : (S.lg = { k });
  const L = (S.chat || []).filter(m => m.kind === 'log' && m.lk === k && dayStr(new Date(m.at)) === today).sort((a, b) => b.at - a.at);
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px;margin:0">${K.ic} ${K.name}</h1><span class="mute">${K.ar}</span></div>
  <div class="field"><label for="lgVilla">Villa number</label><input id="lgVilla" dir="ltr" inputmode="numeric" placeholder="112" value="${esc(f.villa || '')}"></div>
  <div class="field"><label for="lgNotes">Notes</label><textarea id="lgNotes" rows="3">${esc(f.notes || '')}</textarea></div>
  <button class="btn" data-act="lg-send" data-v="${k}">Submit</button>
  <span class="lbl" style="margin-top:6px">اليوم (${L.length})</span>
  ${L.length ? L.map(m => `<div class="item" style="cursor:default"><span class="tx"><b>Villa <span dir="ltr">${esc(m.villa)}</span></b><span class="mute">${m.notes ? esc(m.notes) + ' · ' : ''}${tm(m.at)} · ${esc(m.by)}</span></span></div>`).join('') : '<div class="empty">ما فيه شي مسجل اليوم</div>'}</div>`;
}
async function lgSend(k) {
  const K = LOGK[k]; const villa = ($('#lgVilla')?.value || '').trim(), notes = ($('#lgNotes')?.value || '').trim();
  S.lg = { k, villa, notes };
  if (!villa) { toast('اكتب رقم الفيلا'); $('#lgVilla')?.focus(); return }
  const sh = myShift(); const ch = sh ? (sh.between ? 'am' : sh.type) : chatCur();
  const m = { ch, shiftId: sh?.id || null, kind: 'log', lk: k, villa: villa.slice(0, 20), notes: notes.slice(0, 500), text: `${K.name} – Villa ${villa}${notes ? ' – ' + notes : ''}`.slice(0, 1000), photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() };
  try { await W(() => addChat(m), 'تم الحفظ وإرساله لشات الشفت'); notify('ch:' + ch, K.ic + ' ' + K.name, 'Villa ' + villa + (notes ? ' – ' + notes : '') + ' (' + S.me + ')'); S.lg = { k }; render() } catch (e) { }
}
const myCh = () => { const sh = myShift(); return { sh, ch: sh ? (sh.between ? 'am' : sh.type) : chatCur() } };
const CATN = { obs: '📝 Note', task: '✅ Task', maint: '🛠️ Maintenance / Safety', lost: '🔎 Lost & Found', injury: '🔵 Code Blue' };
function incChat(d, ch) {
  const L = [];
  if (d.cat === 'task') { L.push('Type: ' + d.type); if (d.location) L.push('Location: ' + d.location); if (d.notes) L.push(d.notes) }
  else {
    L.push(d.desc); const loc = [d.location, d.villa ? 'Villa/Room ' + d.villa : ''].filter(Boolean).join(' – '); if (loc) L.push('Location: ' + loc);
    if (d.dept && d.dept !== 'Other') L.push('Reported to: ' + d.dept);
    if (d.lost) { const o = d.lost; L.push('Owner: ' + (o.own === 'guest' ? 'Guest' : o.own === 'emp' ? 'Employee' : 'Unknown') + (o.name ? ' – ' + o.name : '')); if (o.by) L.push('Found by: ' + o.by); if (o.kept) L.push('Kept at: ' + o.kept) }
    if (d.inj) { const j = d.inj; L.push((j.who === 'guest' ? 'Guest: ' : 'Employee: ') + (j.name || '-') + (j.id ? ' (ID ' + j.id + ')' : '') + (j.dept ? ' – ' + j.dept : '')); if (j.sec) L.push('Security attended: ' + j.sec); if (j.oth) L.push('Others attended: ' + j.oth) }
    if (d.actions) L.push('Action taken: ' + d.actions.split(/\n+/).filter(Boolean).join(', '));
  }
  addChat({ ch, kind: 'inc', cat: d.cat === 'task' ? 'task' : d.cat, lines: L.map(x => String(x).slice(0, 400)), photos: (d.photos || []).slice(0, 6), photo: (d.photos || [])[0] || null, shiftId: d.shiftId || null, text: (CATN[d.cat] || 'Note') + ': ' + L.join(' | ').slice(0, 900), by: S.me, uid: S.user.uid, role: '', at: Date.now() }).catch(e => console.error(e));
}
const CODES = [['White', 'All Clear', '#FFFFFF', '#333'], ['Black', 'Lock Down', '#141414', '#fff'], ['Yellow', 'Fire Alarm', '#F2C94C', '#3A2A05'], ['Red', 'Fire or Smoke', '#C0392B', '#fff'], ['Green', 'Bomb Threat', '#2F7D4E', '#fff'], ['Blue', 'Medical Emergency', '#1F5FAD', '#fff'], ['Grey', 'Death on Property', '#8A8A8A', '#fff'], ['Orange', 'Safety Hazard', '#E67E22', '#fff'], ['Brown', 'Elevator Emergency', '#7B4B2A', '#fff'], ['1', 'Person in Danger', '#F5F1EA', '#141414'], ['13', 'Suspicious Activity', '#F5F1EA', '#141414']];
function codesSheet() { openSheet(`${head2('📟 Emergency Codes')}<span class="mute">اضغط على الكود عشان تطلق تنبيه لكل الشفت، وتصير أنت المستلم للمهمة.</span><div class="codes" dir="ltr">${CODES.map(([c, m, bg, fg], i) => `<button class="code-row" data-act="code-pick" data-v="${i}" style="width:100%;cursor:pointer;font:inherit;color:inherit;text-align:left"><span class="code-chip" style="background:${bg};color:${fg}">Code ${c}</span><b>${m}</b></button>`).join('')}</div>`) }
function codePick(i) { const [c, m, bg, fg] = CODES[+i] || []; if (!c) return; openSheet(`${head2('🚨 إطلاق Code ' + esc(c) + '؟')}<div class="code-row" dir="ltr"><span class="code-chip" style="background:${bg};color:${fg}">Code ${esc(c)}</span><b>${esc(m)}</b></div><div class="field"><label for="cdLoc">الموقع (اختياري)</label><input id="cdLoc" dir="ltr" placeholder="Villa 112"></div><span class="mute">بيوصل إشعار لكل موظفين الشفت والإدارة، وينكتب اسمك كمستلم للمهمة.</span><button class="btn" data-act="code-go" data-v="${+i}" style="background:${bg};color:${fg};border:1px solid rgba(0,0,0,.15)">إطلاق التنبيه للشفت</button><button class="btn2" data-act="codes">رجوع</button>`) }
async function codeGo(i) {
  const [c, m] = CODES[+i] || []; if (!c || !S.user) return;
  const loc = ($('#cdLoc')?.value || '').trim().slice(0, 80); const { sh, ch } = myCh(); const now = Date.now();
  const t = { shiftId: sh?.id || null, date: sh?.date || dayStr(new Date()), shiftType: sh?.type || ch, type: `Code ${c} – ${m}`, staff: S.me, location: loc, notes: '', photos: [], startAt: now, endAt: null, status: 'In Progress', urgent: true, code: c };
  if (testOn() || sh?.test) t.test = true;
  closeSheet();
  try {
    const ref = doc(collection(db, 'tasks')); W(() => setDoc(ref, t), `تم إطلاق Code ${c}`).catch(() => { });
    await addChat({ ch, kind: 'code', code: c, meaning: m, location: loc, taskId: ref.id, shiftId: sh?.id || null, text: `🚨 Code ${c} – ${m}${loc ? ' – ' + loc : ''} (Receiver: ${S.me})`, by: S.me, uid: S.user.uid, role: '', at: now });
    notify(['ch:' + ch, 'admins'], `${CODE_DOT[c] || '🚨'} CODE ${c.toUpperCase()}${loc ? ' – ' + loc : ''}`, `${m} · ${S.me}`, 'code', { code: c, meaning: m, loc, by: S.me, color: (CODES[+i] || [])[2], fg: hex6((CODES[+i] || [])[3]) });
  } catch (e) { console.error(e) }
}
const CODE_DOT = { White: '⚪', Black: '⚫', Yellow: '🟡', Red: '🔴', Green: '🟢', Blue: '🔵', Grey: '🩶', Orange: '🟠', Brown: '🟤' };
const codeAcks = m => (S.chat || []).filter(x => x.kind === 'ack' && x.ref === m.id);
function activeCodeForMe() {
  if (!S.user || S.mode !== 'app') return null; const now = Date.now();
  return (S.chat || []).filter(m => m.kind === 'code' && m.uid !== S.user.uid && now - m.at < 60 * 60000 && m.code !== 'White').filter(m => { const tk = S.tasks.find(x => x.id === m.taskId); return !(tk && tk.status === 'Completed') && !codeAcks(m).some(a => a.uid === S.user.uid) && !LS.get('lp_ack_' + m.id) }).sort((a, b) => b.at - a.at)[0] || null;
}
let beepCtx = null, beepTimer = null;
function beepStart() {
  if (beepTimer) return; try { beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)() } catch (e) { return }
  const one = t0 => { for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const t = t0 + r * 1.14 + k * 0.23, o = beepCtx.createOscillator(), g = beepCtx.createGain(); o.frequency.value = 1050; o.connect(g); g.connect(beepCtx.destination); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01); g.gain.setValueAtTime(0.5, t + 0.15); g.gain.linearRampToValueAtTime(0, t + 0.16); o.start(t); o.stop(t + 0.17) } };
  const go = () => { try { beepCtx.resume(); one(beepCtx.currentTime + 0.05) } catch (e) { } }; go(); beepTimer = setInterval(go, 5000);
  try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]) } catch (e) { }
}
function beepStop() { clearInterval(beepTimer); beepTimer = null }
document.addEventListener('pointerdown', () => { try { beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)(); beepCtx.resume() } catch (e) { } }, { once: true, capture: true });
function checkCodeOv() {
  const m = activeCodeForMe(); let ov = document.getElementById('codeOv');
  if (!m) { if (ov) ov.remove(); beepStop(); return }
  if (ov && ov.dataset.id === m.id) return;
  const C = CODES.find(x => x[0] === m.code) || ['', '', '#C0392B', '#fff']; const light = C[2] === '#F5F1EA' || C[2] === '#FFFFFF';
  if (!ov) { ov = document.createElement('div'); ov.id = 'codeOv'; document.body.appendChild(ov) }
  ov.dataset.id = m.id;
  ov.style.cssText = `position:fixed;inset:0;z-index:9999;background:${C[2]};color:${C[3]};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:30px;text-align:center;${light ? 'border:10px solid #C0392B;' : ''}`;
  ov.innerHTML = `<div style="font-size:72px">🚨</div><div dir="ltr" style="font-size:48px;font-weight:800;letter-spacing:2px">CODE ${esc(String(m.code).toUpperCase())}</div><div dir="ltr" style="font-size:20px">${esc(m.meaning || '')}</div><div style="font-size:18px;background:rgba(0,0,0,.18);border-radius:14px;padding:12px 18px;line-height:1.8">${m.location ? '📍 ' + esc(m.location) + '<br>' : ''}👮 ${esc(m.by || '')} · ${tm(m.at)}</div><button data-act="code-ack" data-v="${esc(m.id)}" style="margin-top:18px;background:${light ? '#141414' : '#fff'};color:${light ? '#fff' : C[2]};font-weight:800;font-size:22px;border:0;border-radius:40px;padding:14px 56px;font-family:inherit">استلمت ✓</button>`;
  beepStart();
}
async function codeAck(id) {
  const m = (S.chat || []).find(x => x.id === id); LS.set('lp_ack_' + id, '1'); beepStop(); const ov = document.getElementById('codeOv'); if (ov) ov.remove();
  if (m && S.user) { try { await addChat({ ch: m.ch, kind: 'ack', ref: id, text: 'ack', by: S.me, uid: S.user.uid, role: '', at: Date.now() }) } catch (e) { } }
  checkCodeOv();
}
const codeCard = (m, me) => { const C = CODES.find(x => x[0] === m.code) || ['', '', '#C0392B', '#fff']; const tk = S.tasks.find(x => x.id === m.taskId); const done = tk?.status === 'Completed'; return `<div class="msg posts" style="border:2px solid ${C[2] === '#FFFFFF' || C[2] === '#F5F1EA' ? '#141414' : C[2]}"><b dir="ltr" style="text-align:right">🚨 <span class="code-chip" style="background:${C[2]};color:${C[3]};padding:2px 8px;min-width:0">Code ${esc(m.code)}</span> · ${tm(m.at)}</b><span dir="ltr" style="text-align:right">${esc(m.meaning || '')}${m.location ? ' · ' + esc(m.location) : ''}</span><span class="mute">المستلم والمسؤول: ${me ? 'أنت' : esc(m.by)}</span>${(() => { const A = codeAcks(m); return A.length ? `<span class="mute" style="color:var(--ok,#2E7D32)">✓ استلم التنبيه: ${esc([...new Set(A.map(a => a.by))].join('، '))}</span>` : '' })()}${done ? '<span class="pill">✓ تم الإنهاء</span>' : (me && tk ? `<button class="btn2" style="min-height:40px" data-act="task" data-v="${esc(m.taskId)}">تم الإنهاء / تحديث</button>` : '<span class="pill warn">جاري</span>')}</div>` };
function menuOpen() {
  const it = (act, ic, l, v = '') => `<button class="mitem" data-act="${act}"${v ? ` data-v="${v}"` : ''}><span class="mic">${ic}</span><b>${l}</b></button>`;
  openSheet(`${head2('القائمة')}<span class="mute">${esc(S.me)}</span><div class="mlist">
  ${it('go', '🚐', 'Dispatcher · تسليم المركبات', 'dispatch')}
  ${it('go', '⚠️', 'Risk Management · المخاطر', 'risk')}
  ${it('go', '🔐', 'Safety Box · صندوق الأمانات', 'safe')}
  ${it('go', '🚪', 'Door Programming · برمجة الأبواب', 'door')}
  ${it('go', '🗂️', 'الأرشيف', 'arch2')}
  ${it('push-on', '🔔', pushOn() ? 'الإشعارات مفعّلة ✓' : 'تفعيل الإشعارات')}
  ${isStandalone() ? '' : it('install', '📲', 'ثبّت التطبيق')}
  ${it('lang', '🌐', LANG === 'ar' ? 'English' : 'عربي')}
  ${it('logout-ask', '↩︎', 'تسجيل خروج')}</div>`);
}
function vDispatch() {
  const f = S.dv || (S.dv = { type: 'mobility' }); const today = dayStr(new Date());
  const L = (S.chat || []).filter(m => m.kind === 'vehicle' && dayStr(new Date(m.at)) === today).sort((a, b) => b.at - a.at); const GN = vGone();
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px;margin:0">Dispatcher</h1><span class="mute">تسليم المركبات</span></div>
  <span class="lbl">Vehicle type</span>
  <div class="cat-grid">${Object.entries(VT).map(([k, [ic, l, sv]]) => `<button class="cat-tile${f.type === k ? ' sel' : ''}" data-act="dv-type" data-v="${k}"><span class="ic"${sv && f.type === k ? ' style="background:#F2EDE4;border-radius:8px;padding:4px 6px"' : ''}>${sv || ic}</span><b>${l}</b></button>`).join('')}</div>
  <div class="field"><label for="dvPlate">Vehicle plate number</label><input id="dvPlate" dir="ltr" autocapitalize="characters" placeholder="1234 ABC" value="${esc(f.plate || '')}"></div>
  <div class="field"><label for="dvGuest">Assigned To</label><input id="dvGuest" placeholder="Name" value="${esc(f.guest || '')}"></div>
  <button class="btn" data-act="dv-send">Submit</button>
  ${(() => { const sh = myShift(); const R = sh ? (S.chat || []).filter(m => m.kind === 'vehicle' && m.shiftId === sh.id) : L; const ids = new Set(R.map(m => m.id)); const gone = [...vGone().values()].filter(g => sh ? g.shiftId === sh.id : ids.has(g.vid)).length; return `<div class="card" style="gap:6px"><b>Dispatcher – Shift Summary</b><div class="row" style="justify-content:space-between"><span>Total Vehicles Registered</span><b dir="ltr">${String(ids.size).padStart(2, '0')}</b></div><div class="row" style="justify-content:space-between"><span>Total Vehicles Departed (GO)</span><b dir="ltr">${String(gone).padStart(2, '0')}</b></div></div>` })()}
  <span class="lbl" style="margin-top:6px">اليوم (${L.length})</span>
  ${L.length ? L.map(m => { const g = GN.get(m.id); return `<div class="item" style="cursor:default"><span class="tx"><b>${vIc(VT[m.vtype] || ['🚗'])} ${esc((VT[m.vtype] || [, m.vtype])[1])} · <span dir="ltr">${esc(m.plate)}</span></b><span class="mute">${esc(m.guest)} · ${tm(m.at)} · ${esc(m.by)}${g ? ' · غادرت ' + tm(g.at) : ''}</span></span>${g ? '<span class="pill ok">GO ✓</span>' : `<button class="btn" style="min-height:40px;padding:0 14px;background:#2F7D4E;border-color:#2F7D4E" data-act="veh-go" data-id="${esc(m.id)}">GO</button>`}</div>` }).join('') : '<div class="empty">ما فيه مركبات مسلّمة اليوم</div>'}</div>`;
}
async function dvSend() {
  const f = S.dv || {}; const plate = ($('#dvPlate')?.value || '').trim().toUpperCase(), guest = ($('#dvGuest')?.value || '').trim();
  f.plate = plate; f.guest = guest;
  if (!plate) { toast('اكتب رقم اللوحة'); $('#dvPlate')?.focus(); return } if (!guest) { toast('اكتب اسم الضيف'); $('#dvGuest')?.focus(); return }
  const v = VT[f.type] || ['🚗', f.type];
  const { sh: dsh, ch: dch } = myCh();
  const m = { ch: dch, shiftId: dsh?.id || null, kind: 'vehicle', vtype: f.type, plate: plate.slice(0, 30), guest: guest.slice(0, 80), text: `Vehicle assigned – ${v[1]} – ${plate} – ${guest}`.slice(0, 1000), photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() };
  try { await W(() => addChat(m), 'تم تسجيل المركبة وإرسالها للشات'); notify('ch:' + dch, v[0] + ' Vehicle assigned', `${v[1]} · ${plate} · ${guest} (${S.me})`); S.dv = { type: f.type }; render() } catch (e) { }
}
function clCard(m, all) {
  const c = clState(m.date, m.aid); const [lbl] = CLST[c.st]; const ic = { pending: '↩️', accepted: '✋', progress: '⏳', issue: '⚠️', done: '✅' }[c.st];
  const W2 = { accepted: 'Accepted', progress: 'In Progress', issue: 'Issue Found', done: 'Completed', released: 'Released' };
  const line = x => `<span>${tm(x.at)} ${W2[x.st] || x.st} – ${esc(x.by)}${x.st === 'issue' ? ': ' + esc(x.item || '') + (x.note ? ' – ' + esc(x.note) : '') : x.st === 'done' ? (x.ok ? ' · ' + x.n + '/' + x.n + ' ✓ No issues found' : ' · with observations') : ''}</span>`;
  const ph = all.filter(x => x.photo).map(x => imgTag(x.photo, 'cimg')).join('');
  return `<div class="msg posts ${c.st === 'issue' ? 'risk' : c.st === 'done' ? 'rku ok' : 'veh'}"><b dir="ltr" style="text-align:left">After Closing – ${esc(m.area)}</b><b dir="ltr" style="text-align:left">${ic} ${c.st === 'pending' ? 'Pending' : lbl}${c.owner ? ' · ' + esc(c.ownerName) : ''}</b><div dir="ltr" style="display:flex;flex-direction:column;gap:2px;border-left:2px solid var(--gold);padding-left:8px;text-align:left;font-size:13px">${all.map(line).join('')}</div>${ph}</div>`;
}
function chatMsgs(c) {
  const L = (S.chat || []).filter(m => m.ch === c && m.kind !== 'ack'); if (!L.length) return '<div class="empty">ابدأ الدردشة مع الشفت</div>';
  let last = ''; const GONE = vGone();
  return L.map(m => {
    const d = fDay(dayStr(new Date(m.at))); const sep = d !== last ? `<div class="cday">${esc(d)}</div>` : ''; last = d;
    const me = m.uid === S.user?.uid;
    if (m.kind === 'report') { const T = S.cfg.shiftTypes?.[m.type] || {}; const u = m.sum; const st = (n, l) => `<div style="flex:1;min-width:64px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:6px 4px;text-align:center"><b style="font-size:18px;display:block">${esc(String(n))}</b><span class="mute" style="font-size:12px">${l}</span></div>`; return sep + `<div class="msg posts"><b>📋 تقرير الشفت جاهز · ${tm(m.at)}</b><span>${esc(T.name || m.type)} · ${esc(fDayE(m.date))}</span>${u ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">${st(u.rounds, 'جولات')}${st(u.notes, 'ملاحظات')}${st(u.tasks, 'مهام')}${st(u.veh, 'سيارات')}</div>${u.staff?.length ? `<span class="mute">👮 ${esc(u.staff.join('، '))}</span>` : ''}${u.photos ? `<span class="mute">📷 ${u.photos} صور داخل التقرير</span>` : ''}` : ''}<button class="btn" style="min-height:44px" data-act="rep-open" data-d="${esc(m.date)}" data-t="${esc(m.type)}">عرض التقرير كامل</button></div>` }
    if (m.kind === 'vgo') return '';
    if (m.kind === 'vehicle') return GONE.has(m.id) ? '' : sep + vehCard(m, me);
    if (m.kind === 'code') return sep + codeCard(m, me);
    if (m.kind === 'inc') return sep + `<div class="msg posts ${m.cat === 'injury' ? 'risk bad' : 'veh'}"><b>${CATN[m.cat] || '📝 Note'} · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b>${(m.lines || []).map(x => `<span>${esc(x)}</span>`).join('')}${(m.photos || (m.photo ? [m.photo] : [])).map(ph => imgTag(ph, 'cimg')).join('')}</div>`;
    if (m.kind === 'log') { const k = LOGK[m.lk] || LOGK.safe; return sep + `<div class="msg posts veh"><b>${k.ic} ${k.name} · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b><div class="prow"><span>Villa</span><b dir="ltr">${esc(m.villa)}</b></div>${m.notes ? `<span>${esc(m.notes)}</span>` : ''}</div>` }
    if (m.kind === 'clev') { const all = clEvents(m.date, m.aid); if (all[all.length - 1] !== m) return ''; return sep + clCard(m, all) }
    if (m.kind === 'closing') return sep + `<div class="msg posts ${m.ok ? 'rku ok' : 'risk'}"><b>🔒 Closing check · ${esc(m.area)} · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b>${m.ok ? '<span>All OK ✓</span>' : (m.issues || []).map(x => `<span>⚠️ ${esc(x.t)} – ${esc(x.n)}</span>`).join('')}${m.photo ? imgTag(m.photo, 'cimg') : ''}</div>`;
    if (m.kind === 'risk') return sep + riskCard(m, me);
    if (m.kind === 'risk-up') return sep + `<div class="msg posts rku ${m.status === 'Resolved' ? 'ok' : ''}"><b>${m.status === 'Resolved' ? '✓ Risk resolved' : '⏳ Risk in progress'} · ${tm(m.at)} · ${me ? 'أنت' : esc(m.by)}</b><span>${esc(m.title)}</span></div>`;
    if (m.kind === 'posts') return sep + `<div class="msg posts"><b>التقسيمة · ${tm(m.at)} · من ${me ? 'أنت' : esc(m.by)}</b>${(m.posts || []).map(p => `<div class="prow"><span>${esc(fName(p.name))}</span><span class="pill">${esc(p.post)}</span></div>`).join('')}</div>`;
    return sep + `<div class="msg${me ? ' me' : ''}"><b>${me ? 'أنت' : esc(m.by)}${m.role ? ' · ' + esc(m.role) : ''} · ${tm(m.at)}</b>${m.text ? `<span>${esc(m.text)}</span>` : ''}${m.photo ? imgTag(m.photo, 'cimg') : ''}${m.rep ? '<i class="reptag">📋 في التقرير</i>' : ''}</div>`;
  }).join('');
}
const CHS = ['all', ...TYPES];
function chatTabs() { const T = { ...(S.cfg.shiftTypes || {}), all: { label: '📢 الكل' } }, c = chatCur(); return CHS.map(k => { const u = chatUnread(k); return `<button class="chip ${c === k ? 'on' : ''}" data-act="chat-ch" data-v="${k}">${esc(T[k]?.label || k)}${u && k !== c ? ` <b class="nb">${u}</b>` : ''}</button>` }).join('') }
function chatTop(c) {
  const T = { ...(S.cfg.shiftTypes || {}), all: { label: '📢 الكل' } }; const other = CHS.filter(k => k !== c).reduce((n, k) => n + chatUnread(k), 0); const due = c !== 'all' && postsDue(c);
  return `<div class="chtop">${c !== 'all' ? `<button class="btn2 chpost ${due ? 'due' : ''}" data-act="posts-open">${due ? '⏰ ' : '+ '}التقسيمة${due ? ' · صار وقتها' : ''}</button>` : '<span style="flex:1"></span>'}<div class="chmenu"><button class="chmb" data-act="chat-menu" aria-expanded="${!!S.chMenu}"><span>${esc(T[c]?.label || c)}</span><span class="hb">☰</span>${other ? `<b class="nb">${other}</b>` : ''}</button>${S.chMenu ? `<div class="chpop" id="chatTabs">${CHS.map(k => { const u = chatUnread(k); return `<button class="${c === k ? 'on' : ''}" data-act="chat-ch" data-v="${k}"><span>${esc(T[k]?.label || k)}</span>${u && k !== c ? `<b class="nb">${u}</b>` : ''}</button>` }).join('')}</div>` : ''}</div></div>`;
}
function vChat() {
  const c = chatCur(); LS.set('lp_chat_' + c, Date.now());
  return `<div class="wrap chatw">${chatTop(c)}
  <div class="clist" id="chatList" data-c="${c}">${chatMsgs(c)}</div>
  <div class="cbox">${S.chatPhoto ? `<div class="photos">${imgTag(S.chatPhoto)}<button class="btn2" data-act="chat-unph" style="min-height:36px">شيل الصورة</button></div>` : ''}<div class="crow"><textarea id="chatIn" rows="1" placeholder="اكتب رسالة…">${esc(S.chatDraft)}</textarea><button class="cph crep${S.chatRep ? ' on' : ''}" data-act="chat-rep" aria-pressed="${!!S.chatRep}" title="يدخل تقرير الشفت">📋</button><label class="cph" aria-label="إرفاق صورة">صورة<input type="file" accept="image/*" data-up="chat"></label><button class="btn" data-act="chat-send" style="min-height:44px">إرسال</button></div></div></div>`;
}
const POSTS = ['Patrolling', 'Control Room (CR)', 'B Level', 'Gate', 'Lobby', 'Loading Area', 'Task', 'Break'];
const lastPosts = c => [...(S.chat || [])].reverse().find(m => m.ch === c && m.kind === 'posts');
const postsDue = c => { const l = lastPosts(c); const live = S.shifts.some(x => !x.endAt && (x.type === c || (c === 'am' && x.type === 'between'))); return live && (!l || Date.now() - l.at > 2 * 3600000) };
const hm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
function postsOpen() {
  const c = chatCur(); S.chatDraft = $('#chatIn')?.value || '';
  S.form = { kind: 'posts', ch: c, sel: null, map: {} }; drawPosts();
}
const fName = n => String(n || '').trim().split(/\s+/)[0] || '';
const POST_IC = { 'Patrolling': '🚶', 'Control Room (CR)': '🖥️', 'B Level': '🅱️', 'Gate': '🚧', 'Lobby': '🛎️', 'Loading Area': '📦', 'Task': '📝', 'Break': '☕' };
function drawPosts() {
  const f = S.form; f.tn = f.tn || {}; document.querySelectorAll('[data-tn]').forEach(i => f.tn[i.dataset.tn] = i.value); const T = S.cfg.shiftTypes || {};
  const srt = a => [...a].sort((x, y) => x.localeCompare(y));
  const onShift = [...new Set(S.shifts.filter(x => !x.endAt && (x.type === f.ch || (f.ch === 'am' && x.type === 'between'))).map(x => String(x.staff || '').trim()))].filter(Boolean);
  const dd = {}; (S.review ? [S.me] : onShift).forEach(n => { const k = fName(n).toLowerCase(); if (!dd[k] || n.length > dd[k].length) dd[k] = n });
  const all = Object.values(dd); const SN = {}; all.forEach(n => SN[n] = fName(n)); all.sort((x, y) => SN[x].localeCompare(SN[y]));
  const n = Object.keys(f.map).length;
  const card = x => `<button class="pocard${f.sel === x ? ' on' : ''}${f.map[x] ? ' set' : ''}" data-act="po-name" data-v="${esc(x)}"><b>${esc(SN[x] || x)}</b><small>${f.map[x] ? (POST_IC[f.map[x]] || '') + ' ' + esc(f.map[x]) : 'بدون مكان'}</small></button>`;
  const sum = POSTS.map(p => [p, Object.keys(f.map).filter(k => f.map[k] === p)]).filter(x => x[1].length);
  openSheet(`${head2('التقسيمة · ' + esc(T[f.ch]?.label || f.ch))}
  <span class="lbl">1. اختر الموظف</span>
  ${all.length ? `<div class="pogrid">${all.map(card).join('')}</div>` : '<div class="mute">ما فيه أحد مسجّل في الشفت الحين</div>'}
  <span class="lbl">2. اختر مكانه${f.sel ? ': <b>' + esc(SN[f.sel] || f.sel) + '</b>' : ''}</span>
  <div class="pogrid po3">${POSTS.map(p => `<button class="popost${f.sel && f.map[f.sel] === p ? ' on' : ''}${f.sel ? '' : ' dim'}" data-act="po-post" data-v="${esc(p)}"><span>${POST_IC[p] || '📍'}</span>${esc(p)}</button>`).join('')}</div>
  ${Object.keys(f.map).filter(k => f.map[k] === 'Task').map(k => `<div class="field"><label>📝 مهمة ${esc(SN[k] || k)}</label><input data-tn="${esc(k)}" maxlength="80" placeholder="وش المهمة؟ (اختياري)" value="${esc(f.tn[k] || '')}"></div>`).join('')}
  ${sum.length ? `<div class="posum">${sum.map(([p, ns]) => `<div><span>${POST_IC[p] || ''} ${esc(p)}</span><b>${ns.map(x => esc(SN[x] || x)).join('، ')}</b></div>`).join('')}</div>` : ''}
  <button class="btn" data-act="posts-send">إرسال${n ? ' (' + n + ')' : ''}</button>`);
}
async function postsSend() {
  const f = S.form; if (!f) return;
  f.tn = f.tn || {}; document.querySelectorAll('[data-tn]').forEach(i => f.tn[i.dataset.tn] = i.value.trim());
  const rows = Object.entries(f.map).map(([name, post]) => ({ name, post: post === 'Task' && f.tn[name] ? 'Task – ' + f.tn[name] : post }));
  if (!rows.length) { toast('اختر الأسماء وأماكنهم أول'); return }
  const m = { ch: f.ch, kind: 'posts', posts: rows, text: rows.map(r => r.name + ': ' + r.post).join(' | ').slice(0, 1000), photo: null, by: S.me, uid: S.user.uid, role: S.role === 'management' ? 'الإدارة' : '', at: Date.now() };
  closeSheet();
  try { await W(() => addChat(m), 'انرسلت التقسيمة'); notify('ch:' + m.ch, 'تقسيمة جديدة', rows.map(r => r.name + ': ' + r.post).join(' · ')) } catch (e) { }
  chatScroll();
}
function chatScroll() { const l = $('#chatList'); if (l) l.scrollTop = l.scrollHeight }
function chatUpdate() {
  if (S.view === 'chat' && $('#chatList')) { const c = chatCur(); if ($('#chatList').dataset.c !== c) { render(); chatScroll(); renderNav(); return } LS.set('lp_chat_' + c, Date.now()); $('#chatList').innerHTML = chatMsgs(c); { const t = $('.chtop'); if (t) t.outerHTML = chatTop(c) } hydrate($('#chatList')); chatScroll() }
  renderNav();
}
async function chatSend() {
  const t = ($('#chatIn')?.value || '').trim(); if (!t && !S.chatPhoto) return;
  if (S.chatUploading) { toast('انتظر رفع الصورة'); return }
  const m = { ch: chatCur(), text: t.slice(0, 1000), photo: S.chatPhoto || null, ...(S.chatRep ? { rep: true, shiftId: myShift()?.id || null } : {}), by: S.me, uid: S.user.uid, role: S.role === 'management' ? 'الإدارة' : '', at: Date.now() };
  S.chatDraft = ''; S.chatPhoto = null; S.chatRep = false; const inp = $('#chatIn'); if (inp) inp.value = '';
  try { await W(() => addChat(m)); notify(m.ch === 'all' ? 'all' : 'ch:' + m.ch, m.ch === 'all' ? '📢 رسالة للكل' : 'دردشة ' + (S.cfg.shiftTypes?.[m.ch]?.label || m.ch), S.me + ': ' + (t || 'صورة')) } catch (e) { S.chatDraft = t; }
  render(); chatScroll();
}
const hasCR = s => s.role === 'cr' || (s.cr && ((s.cr.code && s.cr.code !== 'none') || (s.cr.log || []).length || Object.values(s.cr.lobby || {}).some(v => v !== '' && v != null)));
function vCR(sh) {
  const cr = sh.cr || {}; const lb = cr.lobby || {}; const H = openHandovers();
  return `<div class="wrap"><div class="hero">${shiftHead(sh)}<b style="font-size:22px">غرفة التحكم · Control Room</b></div>
  ${H.length ? `<button class="item" data-act="ho-list"><span class="tx"><b>بنود التسليم المفتوحة</b><span class="mute">اضغط للعرض</span></span><span class="pill bad">${H.length}</span></button>` : ''}
  <button class="btn" style="background:#A32D2D;border-color:#A32D2D" data-act="codes">🚨 Emergency Codes</button>
  <span class="lbl">سجل الكاميرات والإنذارات</span>
  <div class="card" style="gap:8px">${(cr.log || []).length ? cr.log.map(l => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="mute" style="flex:none;width:64px">${tm(l.at)}</span><span style="flex:1">${esc(l.text)}</span></div>`).join('') : '<span class="mute">لا يوجد</span>'}
   <div class="field"><label for="crText">إضافة</label><textarea id="crText" placeholder="مثال: مراجعة كاميرات Spiaggia بخصوص الثلاجة رقم 5"></textarea></div><button class="btn2" data-act="crlog">+ إضافة للسجل</button></div>
  <span class="lbl">أرقام اللوبي</span>
  <div class="grid3">${[['occ', 'الإشغال %'], ['rooms', 'الغرف'], ['inh', 'النزلاء'], ['arr', 'الوصول'], ['dep', 'المغادرة']].map(([k, l]) => `<div class="field"><label for="lb-${k}" style="font-size:12px">${l}</label><input id="lb-${k}" inputmode="decimal" value="${esc(lb[k] ?? '')}"></div>`).join('')}</div>
  <button class="btn2" data-act="crlobby">حفظ أرقام اللوبي</button>
  <div class="grid2"><button class="btn2 btn-bad" data-act="new-inc">+ ملاحظة</button><button class="btn2" data-act="new-ho">+ بند تسليم</button></div>
  ${endBtn(sh)}${chgBtn(sh)}</div>`;
}

/* ---------- incidents & tasks ---------- */
function incCard(i) {
  return `<button class="item" data-act="inc" data-v="${esc(i.id)}">${i.photos?.[0] ? imgTag(i.photos[0], 'thumb') : '<span class="thumb"></span>'}<span class="tx"><b>${esc(i.desc || 'بدون وصف')}</b><span class="mute">${esc([i.location, i.villa ? 'فيلا ' + i.villa : ''].filter(Boolean).join(' · '))}</span><span class="mute">${esc(i.staff)} · ${tm(i.at)}${i.dept ? ' · ' + esc(i.dept) : ''}</span></span><span class="pill ok">${esc((INC_CAT.find(c => c[0] === (i.cat || 'obs')) || INC_CAT[0])[1])}</span></button>`;
}
function vInc() {
  const sh = myShift(); const AS = myAssigned();
  let inc = [], tsk = [];
  if (sh) { const g = group(sh.date, sh.type); inc = g.inc; tsk = g.tsk }
  const f = ['all', 'notes', 'tasks', 'ho'].includes(S.incF) ? S.incF : 'all'; const H = openHandovers();
  const items = [...(f !== 'tasks' ? inc.map(i => ({ at: i.at, h: incCard(i) })) : []), ...(f !== 'notes' ? tsk.map(t => ({ at: t.startAt, h: taskCard(t) })) : [])].sort((x, y) => y.at - x.at);
  return `<div class="wrap">${AS.length ? `<button class="item" data-act="go" data-v="task"><span class="tx"><b>مهام من الإدارة</b><span class="mute">اضغط للعرض</span></span><span class="pill warn">${AS.length}</span></button>` : ''}
  <div class="row"><h1 style="font-size:20px">الملاحظات والمهام</h1><button class="btn" style="min-height:44px" data-act="new-inc">+ جديدة</button></div>
  <span class="mute">${sh ? 'اللي انسجل في الشفت الحالي' : 'ابدأ الشفت عشان تشوف ملاحظات ومهام شفتك'}</span>
  <div class="subtabs">${[['all', 'الكل'], ['notes', 'الملاحظات'], ['tasks', 'المهام'], ['ho', 'التسليم' + (H.length ? ` <b class="nb">${H.length}</b>` : '')]].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="incf" data-v="${k}">${l}</button>`).join('')}<button class="chip" data-act="go" data-v="arch2">الأرشيف</button><button class="chip" data-act="codes">📟 الأكواد</button></div>
  ${f === 'ho' ? `<span class="mute">البنود اللي تحتاج متابعة من الشفت اللي قبل. اضغط «تم الحل» لما تخلص.</span><button class="btn2" data-act="new-ho">+ بند تسليم</button>${H.length ? H.map(hoCard).join('') : '<div class="empty">ما فيه بنود تسليم مفتوحة</div>'}</div>` :
  `<div class="list">${items.length ? items.map(x => x.h).join('') : '<div class="empty">ما فيه شي مسجل في هالشفت</div>'}</div></div>`}`;
}
function vArch2() {
  const T = S.cfg.shiftTypes || {}; const m = new Map();
  for (const s of S.shifts) { const k = s.date + '|' + s.type; if (!m.has(k)) m.set(k, { date: s.date, type: s.type, names: new Set() }); m.get(k).names.add(s.staff) }
  const L = [...m.values()].sort((a, b) => b.date.localeCompare(a.date) || TYPES.indexOf(b.type) - TYPES.indexOf(a.type)).slice(0, 90);
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px">الأرشيف</h1><button class="btn2" data-act="go" data-v="inc">رجوع</button></div>
  <span class="mute">كل شفت بتاريخه: التقرير كامل مع الملاحظات والمهام</span>
  <div class="list">${L.length ? L.map(g => { const { inc, tsk } = group(g.date, g.type); return `<button class="item" data-act="rep-open" data-d="${esc(g.date)}" data-t="${esc(g.type)}"><span class="tx"><b>${esc(T[g.type]?.name || g.type)} · ${esc(fDay(g.date))}</b><span class="mute">${esc([...g.names].join('، '))}</span><span class="mute">${inc.length} ملاحظة · ${tsk.length} مهمة</span></span><span class="pill mute">التقرير</span></button>` }).join('') : '<div class="empty">ما فيه شي بالأرشيف للحين</div>'}</div></div>`;
}
function vHo() {
  const H = openHandovers();
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px">التسليم Handover</h1><button class="btn" style="min-height:44px" data-act="new-ho">+ بند تسليم</button></div>
  <span class="mute">البنود اللي تحتاج متابعة من الشفت اللي قبل. اضغط «تم الحل» لما تخلص.</span>
  ${H.length ? H.map(hoCard).join('') : '<div class="empty">ما فيه بنود تسليم مفتوحة</div>'}</div>`;
}
const taskCard = t => `<button class="item" data-act="task" data-v="${esc(t.id)}"><span class="tx"><b>${esc(t.type)}${t.urgent && t.status !== 'Completed' ? ' <span class="pill bad">عاجل</span>' : ''}</b>${t.assignedBy ? `<span class="mute">تكليف من ${esc(t.assignedBy)}${t.due ? ' · الموعد ' + esc(t.due.replace('T', ' ')) : ''}</span>` : ''}<span class="mute">${esc(t.location || '')}</span><span class="mute">${esc(t.staff)} · ${tm(t.startAt)} – ${t.endAt ? tm(t.endAt) : 'جارية'}</span></span>${pill(t.status)}</button>`;
function vTask() {
  const F = { mine: x => x.staff === S.me, open: x => x.status !== 'Completed', all: () => true };
  const L = S.tasks.filter(F[S.taskF] || F.all).slice(0, 80);
  const AS = myAssigned();
  return `<div class="wrap"><div class="row"><h1 style="font-size:20px">المهام</h1><button class="btn" style="min-height:44px" data-act="new-task">+ مهمة</button></div>
  ${AS.length ? `<h2 style="font-size:16px">مكلّف فيها من الإدارة</h2><div class="list">${AS.map(taskCard).join('')}</div><h2 style="font-size:16px">كل المهام</h2>` : ''}
  <div class="chips">${[['mine', 'مهامي'], ['open', 'الجارية'], ['all', 'الكل']].map(([k, l]) => `<button class="chip ${S.taskF === k ? 'on' : ''}" data-act="taskf" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="list">${L.length ? L.map(taskCard).join('') : '<div class="empty">ما فيه مهام هنا</div>'}</div></div>`;
}

/* ---------- supervisor ---------- */
function group(date = S.supDate, type = S.supType) {
  const G = S.shifts.filter(s => s.date === date && !!s.test === testOn() && (s.type === type || (s.between && (type === 'am' || type === 'pm')))).sort((a, b) => a.startAt - b.startAt);
  const ids = new Set(G.map(s => s.id));
  const inc = S.incidents.filter(i => ids.has(i.shiftId));
  const tsk = S.tasks.filter(t => ids.has(t.shiftId));
  const hov = S.handovers.filter(h => ids.has(h.shiftId));
  const risk = (S.risks || []).filter(r => ids.has(r.shiftId));
  return { G, inc, tsk, hov, ids, risk };
}
const staffStatus = s => s.endAt ? 'ended' : s.role === 'cr' ? 'cr' : (curRound(s) ? rStat(s, curRound(s)) : 'between');
function missed(G) { const out = []; for (const s of G) for (const r of s.rounds || []) { const st = rStat(s, r); if (st !== 'incomplete' && st !== 'overdue') continue; for (const p of pts(s)) if (!s.checks?.[key(r.n, p.id)]) out.push({ s: s.staff, n: r.n, p }) } return out }
function pointStats(G, kind) {
  const m = new Map();
  for (const s of G) for (const z of s.zones || []) { if (kind && z.kind !== kind) continue; for (const p of z.points || []) { const k = z.id + '|' + p.id; if (!m.has(k)) m.set(k, { zone: z.name, kind: z.kind, name: p.name, n: 0, exp: 0, last: null, iss: [] }); const o = m.get(k); for (const r of s.rounds || []) { o.exp++; const c = s.checks?.[key(r.n, p.id)]; if (c) { o.n++; if (!c.ok) o.iss.push(c); if (!o.last || c.at > o.last.at) o.last = { ...c } } } } }
  return [...m.values()];
}
function supFilters() {
  const T = S.cfg?.shiftTypes || {};
  return `<div class="filters"><label>التاريخ<input type="date" id="supDate" value="${esc(S.supDate)}"></label><label>الشفت<select id="supType">${TYPES.map(k => `<option value="${k}" ${S.supType === k ? 'selected' : ''}>${esc(T[k]?.name || k)}</option>`).join('')}</select></label></div>`;
}
function vSup() {
  if (!S.cfg) return cfgMissing();
  const tabs = S.isMgr ? [['mgmt', 'الملخص'], ['issues', 'المشاكل'], ['assign', 'تكليف المهام'], ['board', 'لوحة الشفت'], ['report', 'التقرير'], ['arch', 'الأرشيف'], ['staff', 'الموظفين'], ['settings', 'الإعدادات'], ['instr', 'Instructions']] : [['board', 'لوحة الشفت'], ['report', 'التقرير'], ['arch', 'الأرشيف'], ['instr', 'Instructions']];
  if (!tabs.some(t => t[0] === S.sup)) S.sup = tabs[0][0];
  const head = `<div class="subtabs">${tabs.map(([k, l]) => `<button class="chip ${S.sup === k ? 'on' : ''}" data-act="sup" data-v="${k}">${l}</button>`).join('')}</div>`;
  const V = { assign: vAssign, mgmt: vMgmt, issues: vIssues, board: vBoard, report: vReport, arch: vArch, perf: vPerf, staff: vStaff, settings: vSettingsHint, instr: vInstr };
  return `<div class="wrap wide">${head}${(V[S.sup] || vBoard)()}</div>`;
}

const RESTO = [['Sea Green Breakfast', '7:30 AM – 11:00 AM', ''], ['Spiaggia', '12:30 PM – 9:30 PM (Sun–Wed)', '12:30 PM – 10:30 PM (Thu–Sat)'], ['Al Forn Dinner', '6:00 PM – 12:00 AM', 'Tue–Sat']];
function vInstr() { return `<div class="card" style="gap:10px"><b style="font-size:18px">🍽️ <span>أوقات المطاعم</span></b>${RESTO.map(([n, h, d]) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;border-top:1px solid var(--line);padding-top:10px"><b dir="ltr">${n}</b><span dir="ltr" class="mute" style="text-align:left">${h}${d ? '<br>' + d : ''}</span></div>`).join('')}</div>` }
/* ---------- management ---------- */
const cutoffDay = () => { const d = new Date(); d.setDate(d.getDate() - (S.range === 'month' ? 30 : 7)); return dayStr(d) };
function rangeChips() { return `<div class="chips">${[['week', 'آخر 7 أيام'], ['month', 'آخر 30 يوم']].map(([k, l]) => `<button class="chip ${(S.range || 'week') === k ? 'on' : ''}" data-act="range" data-v="${k}">${l}</button>`).join('')}</div>` }
function liveAlerts() {
  const out = [];
  for (const s of S.shifts.filter(x => !x.endAt)) {
    if (s.role === 'cr') { if (s.cr?.code === 'red') out.push({ t: 'Code Red · غرفة التحكم · ' + s.staff, c: 'bad' }); else if (s.cr?.code === 'yellow') out.push({ t: 'Code Yellow · غرفة التحكم · ' + s.staff, c: 'warn' }); continue }
    const r = curRound(s); if (r && rStat(s, r) === 'overdue') out.push({ t: 'الجولة ' + r.n + ' متأخرة · ' + s.staff, c: 'warn', v: '+' + Math.round((Date.now() - r.startAt - s.minutes * 60000) / 60000) + ' د' });
    const last = {}; for (const p of pts(s)) { if (p.kind !== 'pantry') continue; for (const rr of s.rounds || []) { const c = s.checks?.[key(rr.n, p.id)]; if (c && (!last[p.id] || c.at > last[p.id].c.at)) last[p.id] = { p, c } } }
    for (const k in last) if (!last[k].c.ok) out.push({ t: last[k].p.name + ' مفتوح · ' + s.staff, c: 'bad', v: tm(last[k].c.at) });
  }
  return out;
}
function rangeStats() {
  const cut = cutoffDay(); const SH = S.shifts.filter(s => s.date >= cut && s.role !== 'cr');
  let ended = 0, onTime = 0, chk = 0, exp = 0; const byType = {};
  for (const s of SH) { const Pn = pts(s).length; for (const r of s.rounds || []) { if (r.status === 'active') continue; ended++; const ok = r.status === 'completed'; if (ok) onTime++; exp += Pn; chk += doneIn(s, r.n); const b = byType[s.type] || (byType[s.type] = { e: 0, o: 0 }); b.e++; if (ok) b.o++ } }
  return { SH, ended, onTime, chk, exp, byType, cut };
}
function vMgmt() {
  const A2 = liveAlerts(); const st = rangeStats(); const T = S.cfg.shiftTypes || {};
  const openInc = S.incidents.filter(i => i.status !== 'Closed').length; const openHo = openHandovers().length;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  return `<div class="row"><h1 style="font-size:22px">ملخص القسم</h1>${rangeChips()}</div>
  <div class="hero" style="gap:8px"><span class="sub">تنبيهات الحين</span>${A2.length ? A2.map(a => `<div class="row" style="flex-wrap:nowrap"><span>${esc(a.t)}</span>${a.v ? `<span class="pill ${a.c}">${esc(a.v)}</span>` : `<span class="pill ${a.c}">!</span>`}</div>`).join('') : '<span>لا يوجد تنبيهات</span>'}</div>
  <div class="kpis"><div class="kpi"><span>جولات في وقتها</span><b>${pct(st.onTime, st.ended)}</b></div><div class="kpi"><span>تغطية النقاط</span><b>${pct(st.chk, st.exp)}</b></div><div class="kpi"><span>مشاكل مفتوحة</span><b style="color:${openInc ? 'var(--bad)' : 'inherit'}">${openInc}</b></div><div class="kpi"><span>بنود تسليم مفتوحة</span><b>${openHo}</b></div></div>
  <section class="card"><h2 style="font-size:16px">الجولات في وقتها حسب الشفت</h2>${TYPES.map(k => { const b = st.byType[k]; const v = b && b.e ? Math.round(b.o / b.e * 100) : null; return `<div style="display:flex;align-items:center;gap:10px"><span style="width:110px;font-size:13px;flex:none">${esc(T[k]?.name || k)}</span><div style="flex:1;height:10px;background:#EFE8DB"><div style="height:10px;width:${v || 0}%;background:${v != null && v < 80 ? '#B7791F' : '#B8934F'}"></div></div><span style="width:44px;font-size:13px;font-weight:600;flex:none;text-align:left">${v == null ? '—' : v + '%'}</span></div>` }).join('')}<span class="mute">${st.ended} جولة منتهية في الفترة</span></section>
  <button class="btn" data-act="sup" data-v="issues">متابعة المشاكل</button>`;
}
function vIssues() {
  const open = S.incidents.filter(i => i.status !== 'Closed');
  const depts = [...new Set(open.map(i => i.dept || 'Other'))];
  const f = S.issDept || 'all'; const L = open.filter(i => f === 'all' || (i.dept || 'Other') === f);
  const days = i => Math.floor((Date.now() - i.at) / 86400000);
  return `<h1 style="font-size:22px">متابعة المشاكل المفتوحة</h1>
  <div class="chips"><button class="chip ${f === 'all' ? 'on' : ''}" data-act="issd" data-v="all">الكل ${open.length}</button>${depts.map(d => `<button class="chip ${f === d ? 'on' : ''}" data-act="issd" data-v="${esc(d)}">${esc(d)} ${open.filter(i => (i.dept || 'Other') === d).length}</button>`).join('')}</div>
  <div class="list">${L.length ? L.map(i => { const d = days(i); return `<div class="card" style="gap:8px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><b style="font-size:15px">${esc(i.desc)}</b><span class="pill ${d >= 3 ? 'bad' : d >= 1 ? 'warn' : 'ok'}">${d ? (LANG === 'ar' ? 'مفتوحة ' + d + ' يوم' : 'Open ' + d + (d === 1 ? ' day' : ' days')) : 'اليوم'}</span></div><span class="mute" style="font-size:12px">${esc(i.staff)} · ${esc(i.location || '')} · مبلَّغ ${esc(i.dept || '—')} · ${pill(i.status)}</span>${(i.notes || []).map(n => `<span class="mute" style="font-size:12px">• ${esc(n.by)}: ${esc(n.text)}</span>`).join('')}<div class="grid3"><button class="btn2" data-act="inc" data-v="${esc(i.id)}">التفاصيل</button><button class="btn2" data-act="inc-note" data-v="${esc(i.id)}">إضافة ملاحظة</button><button class="btn" style="min-height:46px" data-act="inc-close" data-v="${esc(i.id)}">إغلاق</button></div></div>` }).join('') : '<div class="empty">ما فيه مشاكل مفتوحة</div>'}</div>`;
}
const myAssigned = () => S.review ? [] : S.tasks.filter(t => t.assignedBy && t.status !== 'Completed' && (t.assignedTo === S.me || t.assignedTo === 'ALL'));
function vAssign() {
  const L = S.tasks.filter(t => t.assignedBy);
  const open = L.filter(t => t.status !== 'Completed'), done = L.filter(t => t.status === 'Completed').slice(0, 30);
  const card = t => `<button class="item" data-act="task" data-v="${esc(t.id)}"><span class="tx"><b>${esc(t.type)}${t.urgent ? ' <span class="pill bad">عاجل</span>' : ''}</b><span class="mute">إلى: ${esc(t.assignedTo === 'ALL' ? 'كل الموظفين' : t.assignedTo)} · ${esc(t.location || '')}</span><span class="mute">${esc(t.assignedBy)} · ${tm(t.startAt)}${t.due ? ' · الموعد ' + esc(t.due.replace('T', ' ')) : ''}${t.doneBy ? ' · نفّذها ' + esc(t.doneBy) : ''}</span></span>${pill(t.status)}</button>`;
  return `<div class="row"><h1 style="font-size:22px">تكليف المهام</h1><button class="btn gold" style="min-height:44px" data-act="assign-new">+ تكليف مهمة</button></div>
  <h2 style="font-size:16px">قيد التنفيذ (${open.length})</h2><div class="list">${open.length ? open.map(card).join('') : '<div class="empty">لا يوجد</div>'}</div>
  <h2 style="font-size:16px">المنتهية</h2><div class="list">${done.length ? done.map(card).join('') : '<div class="empty">لا يوجد</div>'}</div>`;
}
function assignForm() {
  S.form = { kind: 'assign', photos: [] };
  openSheet(`${head2('تكليف مهمة')}
  <div class="field"><label for="asTo">إلى</label><select id="asTo"><option value="ALL">كل الموظفين (أول واحد يستلمها)</option>${S.employees.map(e => `<option>${esc(e.name)}</option>`).join('')}</select></div>
  <div class="field"><label for="asType">نوع المهمة</label><select id="asType">${(S.cfg.taskTypes || []).map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
  <div class="field"><label for="asLoc">الموقع</label><input id="asLoc"></div>
  <div class="field"><label for="asNote">التفاصيل</label><textarea id="asNote"></textarea></div>
  <div class="field"><label for="asDue">الموعد (اختياري)</label><input id="asDue" type="datetime-local"></div>
  <label class="check"><input type="checkbox" id="asUrg"> عاجلة</label>
  ${photoField('form', [], 'صور (اختياري)')}
  <button class="btn" data-act="assign-save">إرسال التكليف</button>`);
}
async function saveAssign() {
  const f = S.form; if (f.uploading) { toast('انتظر رفع الصور'); return }
  const d = { assignedTo: $('#asTo').value, assignedBy: S.me, type: $('#asType').value, location: $('#asLoc').value.trim(), notes: $('#asNote').value.trim(), due: $('#asDue').value || '', urgent: $('#asUrg').checked, photos: f.photos, startAt: Date.now(), endAt: null, status: 'Pending', date: dayStr(new Date()), shiftId: null };
  d.staff = d.assignedTo === 'ALL' ? 'كل الموظفين' : d.assignedTo;
  closeSheet(); try { await W(() => addDoc(collection(db, 'tasks'), d), 'تم إرسال التكليف'); notify(d.assignedTo === 'ALL' ? 'onduty' : 'name:' + d.assignedTo, (d.urgent ? '⚠️ ' : '') + 'مهمة من الإدارة', d.type + (d.location ? ' – ' + d.location : '')) } catch (e) { }
}
function vPerf() {
  const cut = cutoffDay(); const m = new Map();
  const g = n => m.get(n) || (m.set(n, { n, e: 0, o: 0, inc: 0, tsk: 0 }), m.get(n));
  for (const s of S.shifts.filter(x => x.date >= cut && x.role !== 'cr')) for (const r of s.rounds || []) { if (r.status === 'active') continue; const o = g(s.staff); o.e++; if (r.status === 'completed') o.o++ }
  for (const i of S.incidents.filter(x => (x.date || '') >= cut)) g(i.staff).inc++;
  for (const t of S.tasks.filter(x => (x.date || '') >= cut)) g(t.staff).tsk++;
  const L = [...m.values()].sort((a, b) => (b.e ? b.o / b.e : -1) - (a.e ? a.o / a.e : -1));
  return `<div class="row"><h1 style="font-size:22px">أداء الموظفين</h1>${rangeChips()}</div>
  <div class="list">${L.length ? L.map(o => { const v = o.e ? Math.round(o.o / o.e * 100) : null; return `<div class="card" style="gap:6px"><div class="row"><b>${esc(o.n)}</b><b>${v == null ? '—' : v + '%'}</b></div><div style="height:6px;background:#EFE8DB"><div style="height:6px;width:${v || 0}%;background:${v != null && v < 80 ? '#B7791F' : '#B8934F'}"></div></div><span class="mute" style="font-size:12px">${o.e} جولة · ${o.inc} ملاحظة · ${o.tsk} مهمة</span></div>` }).join('') : '<div class="empty">ما فيه بيانات في الفترة</div>'}</div>`;
}
function vArch() {
  const T = S.cfg.shiftTypes || {}; const m = new Map();
  for (const s of S.shifts) { const k = s.date + '|' + s.type; if (!m.has(k)) m.set(k, { date: s.date, type: s.type, names: new Set() }); m.get(k).names.add(s.staff) }
  const L = [...m.values()].sort((a, b) => b.date.localeCompare(a.date) || TYPES.indexOf(b.type) - TYPES.indexOf(a.type));
  return `<h1 style="font-size:22px">أرشيف التقارير</h1>
  <div class="list">${L.length ? L.map(g => `<div class="item"><span class="tx"><b>${esc(T[g.type]?.name || g.type)}</b><span class="mute">${esc(fDay(g.date))} · ${esc([...g.names].join('، '))}</span></span><button class="btn2" data-act="arch-view" data-d="${esc(g.date)}" data-t="${esc(g.type)}">عرض</button><button class="btn2" style="border-color:var(--gold);color:var(--goldInk)" data-act="arch-pdf" data-d="${esc(g.date)}" data-t="${esc(g.type)}">PDF</button>${S.shifts.some(x => x.date === g.date && x.type === g.type && x.closingList) ? `<button class="btn2" data-act="cl-print-a" data-d="${esc(g.date)}" data-t="${esc(g.type)}">تشييك</button>` : ''}</div>`).join('') : '<div class="empty">ما فيه تقارير بعد</div>'}</div>`;
}
function vBoard() {
  const { G, inc, tsk, hov } = group(); const T = S.cfg.shiftTypes || {};
  let req = 0, fin = 0, chk = 0, exp = 0, bad = 0;
  for (const s of G) { if (s.role === 'cr') continue; req += s.roundsRequired; const Pn = pts(s).length; for (const r of s.rounds || []) { const st = rStat(s, r); if (st === 'completed' || st === 'late') fin++; if (st === 'late' || st === 'incomplete' || st === 'overdue') bad++; exp += Pn; chk += doneIn(s, r.n) } }
  const M = missed(G), PA = pointStats(G, 'pantry'), CR = G.filter(hasCR);
  return `<div class="row"><div style="display:flex;flex-direction:column"><h1 style="font-size:clamp(22px,3vw,28px)">${esc(T[S.supType]?.name || '')} · ${esc(fDay(S.supDate))}</h1><span class="mute" dir="ltr" style="text-align:start">${esc(T[S.supType]?.hours || '')}</span></div><div class="row">${G.some(s => s.closingList) ? `<button class="btn2" style="border-color:var(--gold);color:var(--goldInk)" data-act="cl-print-g">طباعة تشييك الإغلاق</button>` : ''}<button class="btn" data-act="sup" data-v="report">${IC.dl} التقرير</button></div></div>
  ${supFilters()}
  <div class="kpis"><div class="kpi"><span>موظفين بالشفت</span><b>${G.length}</b></div><div class="kpi"><span>جولات منتهية / مطلوبة</span><b>${fin} / ${req}</b></div><div class="kpi"><span>تغطية النقاط</span><b>${exp ? Math.round(chk / exp * 100) : 0}%</b></div><div class="kpi"><span>جولات متأخرة أو ناقصة</span><b style="color:${bad ? 'var(--warnInk)' : 'inherit'}">${bad}</b></div><div class="kpi"><span>مشاكل مفتوحة</span><b style="color:${inc.some(i => i.status !== 'Closed') ? 'var(--bad)' : 'inherit'}">${inc.filter(i => i.status !== 'Closed').length}</b></div></div>
  <section class="card" style="padding:8px 0"><h2 style="font-size:17px;padding:8px 16px">الموظفين والجولات</h2>
  ${G.length ? `<table class="stack"><thead><tr><th>الموظف</th><th>الشفت</th><th>الجولات</th><th>الجولة الحالية</th><th>الوقت</th><th>الحالة</th></tr></thead><tbody>${G.map(s => { const r = curRound(s); const Pn = pts(s).length; return `<tr><td data-l="الموظف"><b>${esc(s.staff)}</b></td><td class="n" data-l="الشفت">${tm(s.startAt)} – ${s.endAt ? tm(s.endAt) : 'جاري'}</td><td class="n" data-l="الجولات">${s.role === 'cr' ? '—' : (s.rounds || []).filter(x => x.status !== 'active').length + ' / ' + s.roundsRequired}</td><td class="n" data-l="الجولة الحالية">${r ? `ج${r.n}: ${doneIn(s, r.n)} / ${Pn}` : '—'}</td><td class="n" data-l="الوقت">${r ? dur(Date.now() - r.startAt) : '—'}</td><td data-l="الحالة">${pill(staffStatus(s))}</td></tr>` }).join('')}</tbody></table>` : '<div class="empty">ما أحد بدأ هذا الشفت</div>'}</section>
  <div class="two">
   <section class="card"><h2 style="font-size:17px">نقاط لم يتم المرور عليها</h2>${M.length ? M.slice(0, 40).map(m => `<div class="note row"><b>${esc(m.p.name)}</b><span>${esc(m.s)} · ج${m.n}</span></div>`).join('') : '<span class="mute">لا يوجد</span>'}</section>
   <section class="card"><h2 style="font-size:17px">حالة أبواب البانتري</h2>${PA.length ? PA.map(o => `<div class="row"><span>${esc(o.name)}</span>${o.last ? (o.last.ok ? `<span class="pill ok">مقفل · ${tm(o.last.at)}</span>` : `<span class="pill bad">مفتوح/مشكلة · ${tm(o.last.at)}</span>`) : '<span class="pill mute">لم يُفحص</span>'}</div>`).join('') : '<span class="mute">لا يوجد</span>'}</section>
  </div>
  <div class="two">
   <section class="card"><h2 style="font-size:17px">غرفة التحكم</h2>${CR.length ? CR.map(s => { const c = s.cr || {}; const lb = c.lobby || {}; return `<div style="display:flex;flex-direction:column;gap:6px"><div class="row"><b>${esc(s.staff)}</b>${c.code === 'red' ? '<span class="pill bad">Code Red</span>' : c.code === 'yellow' ? '<span class="pill warn">Code Yellow</span>' : '<span class="pill ok">لا يوجد</span>'}</div>${(c.log || []).map(l => `<span class="mute">${tm(l.at)} · ${esc(l.text)}</span>`).join('')}<span class="mute">الإشغال ${esc(lb.occ ?? '—')}% · الغرف ${esc(lb.rooms ?? '—')} · النزلاء ${esc(lb.inh ?? '—')} · الوصول ${esc(lb.arr ?? '—')} · المغادرة ${esc(lb.dep ?? '—')}</span></div>` }).join('') : '<span class="mute">ما أحد سجل في غرفة التحكم</span>'}</section>
   <section class="card"><h2 style="font-size:17px">بنود التسليم</h2>${hov.length ? hov.map(hoCard).join('') : '<span class="mute">لا يوجد</span>'}</section>
  </div>
  <div class="two">
   <section class="card"><h2 style="font-size:17px">الملاحظات والمشاكل</h2><div class="list">${inc.length ? inc.map(incCard).join('') : '<span class="mute">لا يوجد</span>'}</div></section>
   <section class="card"><h2 style="font-size:17px">المهام</h2><div class="list">${tsk.length ? tsk.map(taskCard).join('') : '<span class="mute">لا يوجد</span>'}</div></section>
  </div>`;
}

/* ---------- report ---------- */
const SLE = { completed: 'completed', late: 'completed late', incomplete: 'incomplete', active: 'in progress', overdue: 'overdue' };
function buildReport(date = S.supDate, type = S.supType) {
  const { G, inc, tsk, hov, risk } = group(date, type); const T = S.cfg.shiftTypes[type] || {};
  const out = []; const L = (t, o = {}) => out.push({ t, ...o });
  const patrol = G.filter(s => s.role !== 'cr');
  const area = t => { t = String(t || '').toLowerCase(); return /lobby|لوبي/.test(t) ? 'lobby' : /b[\s-]?level|بي ليفل/.test(t) ? 'blevel' : /load|لودينق|لودنق/.test(t) ? 'loading' : /club\s?house|كلوب/.test(t) ? 'club' : /control room|\bcr\b|كنترول/.test(t) ? 'cr' : '' };
  const iLine = i => i.desc + (i.location ? ' – ' + i.location : '') + (i.villa ? ' (Villa/Room ' + i.villa + ')' : '') + (i.dept && i.dept !== 'Other' ? '. Reported to ' + i.dept : '') + (i.actions ? '. Action taken: ' + i.actions.replace(/\n+/g, '; ') : '');
  const iPh = i => ({ photos: [...(i.photos || []), ...(i.afterPhotos || [])] });
  const B = { cr: [], lobby: [], blevel: [], loading: [], club: [], patrol: [], maint: [], lost: [], injury: [], notes: [] };
  for (const i of inc) { const c = i.cat || 'obs'; if (c === 'injury') B.injury.push(i); else if (c === 'lost') B.lost.push(i); else if (c === 'maint') B.maint.push({ t: '• ' + iLine(i), o: iPh(i) }); else { const a2 = area(i.location + ' ' + i.desc); (B[a2] || B.notes).push({ t: '• ' + iLine(i), o: iPh(i) }) } }
  const all = pointStats(patrol);
  for (const o of all) { if (o.kind === 'pantry') continue; for (const c of o.iss) { const a2 = area(o.zone + ' ' + o.name); (B[a2] || B.patrol).push({ t: '• ' + o.name + (c.note ? ': ' + c.note : ' – issue found'), o: { photos: c.photo ? [c.photo] : [] } }) } }
  L('Security Report', { b: 1, h: 1 });
  L('Date: ' + fDayE(date));
  L('Shift: ' + (T.name || type) + ' (' + (T.hours || '') + ')');
  const nm = s => s.staff + (s.between ? ' (Between)' : '');
  const names = [...new Set(G.map(nm))];
  if (names.length) { L(''); L('Security Officers:', { b: 1 }); for (const x of names) L('• ' + x) }
  let n = 1; const H = t => { L(''); L(n++ + '. ' + t, { b: 1 }) };
  const t0 = Math.min(...G.map(s => s.startAt), Infinity), t1 = Math.max(...G.map(s => s.endAt || Date.now()), 0);
  const crPeople = [...new Set((S.chat || []).filter(m => m.kind === 'posts' && m.ch === type && m.at >= t0 - 3600000 && m.at <= t1).flatMap(m => (m.posts || []).filter(p => /CR/.test(p.post)).map(p => p.name)))];
  const codes = G.map(s => s.cr || {}).filter(c => c.code === 'yellow' || c.code === 'red'); const crLog = G.flatMap(s => (s.cr?.log || []));
  if (crPeople.length || codes.length || crLog.length || B.cr.length) {
    H('Control Room (CR)');
    if (crPeople.length) L(crPeople.join(' and ') + ' covered the Control Room (CR) during the shift, monitoring the CCTV system.');
    for (const cd of [...new Set(codes.map(c => c.code))]) L(cd === 'red' ? 'Code Red 🔴 was reported during the shift.' : 'Code Yellow 🟡 was reported during the shift.');
    for (const l of crLog) L('• ' + tme(l.at) + ' – ' + l.text);
    for (const x of B.cr) L(x.t, x.o);
  }
  const lb = G.map(s => s.cr?.lobby || {}).reverse().find(o => Object.values(o).some(v => v !== '' && v != null)) || {};
  const lparts = [['Occ', lb.occ != null && lb.occ !== '' ? lb.occ + '%' : null], ['In-house', lb.inh], ['Rooms', lb.rooms], ['Arr', lb.arr], ['Dep', lb.dep]].filter(x => x[1] != null && x[1] !== '');
  if (lparts.length || B.lobby.length) { H('Lobby'); if (lparts.length) L('🏠 ' + lparts.map(x => x[0] + ': ' + x[1]).join(' | ')); for (const x of B.lobby) L(x.t, x.o) }
  if (B.blevel.length) { H('B Level'); for (const x of B.blevel) L(x.t, x.o) }
  if (B.loading.length) { H('Loading Area'); for (const x of B.loading) L(x.t, x.o) }
  if (B.club.length) { H('Clubhouse'); for (const x of B.club) L(x.t, x.o) }
  const roundsDone = patrol.reduce((a, s) => a + (s.rounds || []).length, 0);
  const pan = pointStats(patrol, 'pantry'); const openP = pan.filter(o => o.last && !o.last.ok);
  const clIss = []; const clLeft = [];
  for (const s of patrol.filter(x => x.closingList)) for (const a2 of s.closingList) { const d = clAreaDone(s, a2); if (d && d < a2.items.length) clLeft.push(a2.name.split(' · ').pop()); for (const i of a2.items) { const c = s.closing?.[i.id]; if (c && !c.ok) clIss.push({ t: '• ' + a2.name.split(' · ').pop() + ' – ' + (c.note || i.en || i.name), o: { photos: c.photo ? [c.photo] : [] } }) } }
  const clDone = patrol.some(s => s.closingList && Object.keys(s.closing || {}).length);
  if (roundsDone || openP.length || clIss.length || B.patrol.length || clDone) {
    H('Patrolling');
    if (roundsDone) L('Patrols were conducted throughout the resort (' + roundsDone + ' round' + (roundsDone > 1 ? 's' : '') + ').');
    if (pan.length && pan.every(o => o.last)) { if (!openP.length) L('All pantry doors were checked and found closed.') }
    for (const o of openP) L('• ' + o.name + ' was found open' + (o.last.note ? ' – ' + o.last.note : ''), { photos: o.last.photo ? [o.last.photo] : [] });
    if (clDone) L(clIss.length ? 'Closing checklist completed with the following observations:' : 'Closing checklist completed – all areas found closed and in good order.');
    for (const x of clIss) L(x.t, x.o);
    if (clLeft.length) L('Closing checklist not completed for: ' + clLeft.join(', ') + '.');
    { const dt = patrol.find(x => x.closingList)?.date; const W2 = { accepted: 'accepted', progress: 'started', issue: 'issue', done: 'completed', released: 'released' };
      const ids = dt ? [...new Set((S.chat || []).filter(m => m.kind === 'clev' && m.date === dt).map(m => m.aid))] : [];
      if (ids.length) { L('After closing – task log:'); for (const id of ids) { const ev = clEvents(dt, id); if (!ev.length) continue; L('• ' + ev[0].area + ': ' + ev.map(x => x.by + ' ' + (W2[x.st] || x.st) + ' ' + tm(x.at) + (x.st === 'issue' && x.note ? ' (' + x.note + ')' : '')).join(', ')) } } }
    for (const x of B.patrol) L(x.t, x.o);
  }
  if (B.maint.length) { H('Maintenance / Safety Observations'); for (const x of B.maint) L(x.t, x.o) }
  if (B.lost.length) { H('Lost & Found'); for (const i of B.lost) { const o = i.lost || {}; L('• ' + i.desc + (i.location ? ' – found at ' + i.location : '') + (i.villa ? ' (Villa/Room ' + i.villa + ')' : '') + '. Owner: ' + (o.own === 'guest' ? 'Guest' + (o.name ? ' – ' + o.name : '') : o.own === 'emp' ? 'Employee' + (o.name ? ' – ' + o.name : '') : 'Unknown') + (o.by ? '. Found by: ' + o.by : '') + (o.kept ? '. Kept at: ' + o.kept : ''), iPh(i)) } }
  for (const i of B.injury) {
    const j = i.inj || {}; H('Code Blue 🔵 – Incident Report');
    L('Date: ' + fDayE(dayStr(new Date(i.at)))); L('Time: ' + tme(i.at)); if (i.location || i.villa) L('Location: ' + [i.location, i.villa ? 'Villa/Room ' + i.villa : ''].filter(Boolean).join(' – '));
    if (j.who === 'guest') { L('Guest: ' + (j.name || 'Name not provided')) } else { if (j.name) L('Employee: ' + j.name); if (j.id) L('Employee ID: ' + j.id); if (j.dept) L('Department: ' + j.dept) }
    L(i.desc, iPh(i));
    if (i.actions) { L('Action taken:'); i.actions.split(/\n+/).filter(Boolean).forEach((a3, k) => L(k + 1 + '- ' + a3)) }
    if (j.sec) L('Security who attended: ' + j.sec); if (j.oth) L('Others who attended: ' + j.oth);
  }
  const ids2 = new Set(G.map(x => x.id)); const CM = (S.chat || []).filter(m => m.shiftId && ids2.has(m.shiftId));
  const VEH = CM.filter(m => m.kind === 'vehicle'), SAFE = CM.filter(m => m.kind === 'log' && m.lk === 'safe'), DOOR = CM.filter(m => m.kind === 'log' && m.lk === 'door');
  if (VEH.length) { const GG = vGone(); H('Dispatcher – Vehicle Assignment 🚐'); for (const m of VEH) { const g = GG.get(m.id); L('• ' + tme(m.at) + ' – ' + ((VT[m.vtype] || [, m.vtype])[1]) + ' ' + m.plate + ' – Assigned To: ' + m.guest + ' (' + m.by + ')' + (g ? ' – Departed ' + tme(g.at) : '')) } const dep = VEH.filter(m => GG.has(m.id)).length; L('Dispatcher – Shift Summary'); L('Total Vehicles Registered: ' + String(VEH.length).padStart(2, '0')); L('Total Vehicles Departed (GO): ' + String(dep).padStart(2, '0')) }
  { const REP = (S.chat || []).filter(m => m.rep && !m.kind && (m.ch === type || m.ch === 'all' || (m.shiftId && ids2.has(m.shiftId))) && m.at >= t0 && m.at <= t1).sort((a, b) => a.at - b.at);
    if (REP.length) { H('Important Updates from Chat 💬'); for (const m of REP) L('• ' + tme(m.at) + ' – ' + m.by + ': ' + (m.text || 'Photo'), { photos: m.photo ? [m.photo] : [] }) } }
  if (SAFE.length) { H('Safety Box 🔐'); for (const m of SAFE) L('• ' + tme(m.at) + ' – Villa ' + m.villa + (m.notes ? ': ' + m.notes : '') + ' (' + m.by + ')') }
  if (DOOR.length) { H('Door Programming 🚪'); for (const m of DOOR) L('• ' + tme(m.at) + ' – Villa ' + m.villa + (m.notes ? ': ' + m.notes : '') + ' (' + m.by + ')') }
  if (risk.length) { H('Risk Management ⚠️'); for (const r of risk) { L('• ' + r.title + ' – ' + (r.location || '') + ' | Level: ' + r.level + ' | Likelihood: ' + r.likely + ' | Status: ' + (r.status || 'Open'), { photos: r.photos || [] }); if (r.desc) L('  ' + r.desc); if (r.action) L('  Action taken: ' + r.action); L('  Reported by ' + r.staff + ' at ' + tme(r.at)) } }
  if (tsk.length) { H('Tasks'); for (const t of tsk) L('• ' + t.type + (t.location ? ' – ' + t.location : '') + (t.status === 'Completed' ? '' : ' (' + t.status + ')') + (t.notes ? '. ' + t.notes : ''), { photos: t.photos || [] }) }
  if (B.notes.length) { H('Notes'); for (const x of B.notes) L(x.t, x.o) }
  const stillOpen = openHandovers().filter(h => !hov.includes(h));
  const hv = [...hov.filter(h => h.status !== 'closed'), ...stillOpen];
  if (hv.length) { H('Handover ⛔️'); for (const h of hv) L('• ' + h.text) }
  return out;
}
const reportText = r => r.map(x => x.t).join('\n');
function vReport() {
  const r = buildReport(); const txt = reportText(r);
  return `${supFilters()}<div class="report" id="repText">${esc(txt)}</div>
  <div class="grid3"><button class="btn gold" data-act="copy">نسخ</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">واتساب</a><button class="btn2" data-act="pdf">${IC.dl} PDF</button></div>`;
}
function loadJs(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s) }) }
async function pdfDoc() {
    if (!window.jspdf) await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await Promise.all([document.fonts.load('400 24px "IBM Plex Sans Arabic"'), document.fonts.load('700 24px "IBM Plex Sans Arabic"'), document.fonts.load('700 40px "Cormorant Garamond"')]);
    const rep = buildReport();
    const Wd = 1240, Hd = 1754, M = 90, FW = Wd - 2 * M, pages = []; let ctx, y;
    const F = (sz, b) => `${b ? 700 : 400} ${sz}px "IBM Plex Sans Arabic", sans-serif`;
    const page = () => { const c = document.createElement('canvas'); c.width = Wd; c.height = Hd; ctx = c.getContext('2d'); ctx.fillStyle = '#F5F1EA'; ctx.fillRect(0, 0, Wd, Hd); ctx.strokeStyle = '#B8934F'; ctx.lineWidth = 3; ctx.strokeRect(36, 36, Wd - 72, Hd - 72); ctx.textBaseline = 'top'; pages.push(c); y = M };
    const need = h => { if (y + h > Hd - M - 30) { page(); return true } return false };
    const wrap = (t, w, f) => { ctx.font = f; const ws = String(t ?? '').split(/\s+/); const o = []; let l = ''; for (const x of ws) { const tt = l ? l + ' ' + x : x; if (ctx.measureText(tt).width > w && l) { o.push(l); l = x } else l = tt } o.push(l); return o };
    const isAr = s => /[؀-ۿ]/.test(s);
    page();
    ctx.font = '700 46px "Cormorant Garamond", serif'; ctx.fillStyle = '#141414'; ctx.textAlign = 'center'; ctx.fillText('LOSS PREVENTION', Wd / 2, y); y += 62;
    ctx.fillStyle = '#B8934F'; ctx.fillRect(Wd / 2 - 160, y, 320, 2); y += 28; ctx.textAlign = 'left';
    for (const ln of rep) {
      if (!ln.t) { y += 14; continue }
      const sz = ln.h ? 30 : ln.b ? 24 : 20; const f = F(sz, ln.b);
      for (const l of wrap(ln.t, FW, f)) { need(sz * 1.55); ctx.font = f; ctx.fillStyle = ln.b ? '#141414' : '#2A2620'; if (isAr(l)) { ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillText(l, Wd - M, y) } else { ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillText(l, M, y) } y += sz * 1.55 }
      if (ln.b && !ln.h) { ctx.fillStyle = '#B8934F'; ctx.fillRect(M, y, FW, 2); y += 10 }
      if (ln.photos && ln.photos.length) {
        let x = M; const w = 250, h = 188;
        for (const id of ln.photos) { const d = await photoData(id); if (!d) continue; const im = new Image(); im.src = d; await im.decode().catch(() => { }); if (x + w > Wd - M) { x = M; y += h + 12 } need(h + 12); const s = Math.max(w / im.width, h / im.height), sw = w / s, sh2 = h / s; ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh2) / 2, sw, sh2, x, y, w, h); x += w + 12 }
        y += h + 14;
      }
    }
    pages.forEach((c, i) => { const g = c.getContext('2d'); g.font = F(15, false); g.fillStyle = '#5A5346'; g.textAlign = 'left'; g.direction = 'ltr'; g.fillText('Loss Prevention · ' + fDayE(S.supDate), M, Hd - 70); g.textAlign = 'right'; g.fillText('Page ' + (i + 1) + ' of ' + pages.length, Wd - M, Hd - 70) });
    const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    pages.forEach((c, i) => { if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 595.28, 841.89) });
    return pdf;
}
async function makePdf(btn) {
  btn.disabled = true; const old = btn.innerHTML; btn.textContent = 'جاري التجهيز…';
  try { const pdf = await pdfDoc(); pdf.save(`Loss-Prevention-${S.supType}-${S.supDate}.pdf`) } catch (e) { console.error(e); toast('تعذر إنشاء الملف') }
  btn.disabled = false; btn.innerHTML = old;
}
let teamsFile = null;
async function repTeams(btn) {
  const key = S.supType + '|' + S.supDate; const name = `Loss-Prevention-${S.supType}-${S.supDate}.pdf`;
  if (teamsFile && teamsFile.key === key) {
    const f = teamsFile.file;
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: name }) } catch (e) { } return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); toast('نزل الملف، افتحه في تيمز وأرسله'); return
  }
  btn.disabled = true; btn.textContent = 'جاري تجهيز الـPDF…';
  try { const pdf = await pdfDoc(); const blob = pdf.output('blob'); teamsFile = { key, file: new File([blob], name, { type: 'application/pdf' }) }; btn.disabled = false; btn.innerHTML = '✅ جاهز · اضغط للإرسال في Teams'; btn.style.cssText = 'background:#2E7D32;border-color:#2E7D32;color:#fff' }
  catch (e) { console.error(e); toast('تعذر إنشاء الملف'); btn.disabled = false; btn.textContent = 'Teams' }
}

/* ---------- staff & admins ---------- */
function vStaff() {
  const owner = S.isSuper; const isOwnerRole = S.role === 'owner'; const isMe0 = S.user?.uid === OWNER_UID;
  const empRow = e => { const ms = S.members.filter(m => m.empId === e.id); const act = ms.filter(m => m.active); const blk = S.blocked.some(b => b.id === e.id); return `<div class="item" style="flex-wrap:wrap"><span class="badge mute">${esc((e.name || '?').slice(0, 1))}</span><span class="tx"><b>${esc(e.name)}</b><span class="mute"><span dir="ltr">ID ${esc(e.id)}</span> · ${blk ? 'مطرود' : act.length ? 'دخل ' + tm(act[0].joinedAt) + ' ' + fD.format(new Date(act[0].joinedAt)) : 'ما سجل دخول بعد'}</span></span>${blk ? `<button class="btn2" data-act="unblock" data-v="${esc(e.id)}">إرجاع</button>` : act.length ? `<button class="btn2 btn-bad" data-act="kick" data-v="${esc(e.id)}">طرد</button>` : `<button class="btn2 btn-bad" data-act="emp-del" data-v="${esc(e.id)}">حذف</button>`}</div>` };
  const legacy = S.members.filter(m => m.active && !m.empId);
  return `<div class="row"><h1 style="font-size:20px">الموظفين</h1><span class="mute">${S.employees.length} موظف</span></div>
  <div class="card"><b>إضافة موظف</b><span class="mute">بعد الإضافة يدخل الموظف برقمه الوظيفي والرمز اللي يتغير.</span><div class="choice"><div class="field"><label for="empName">الاسم</label><input id="empName" dir="ltr" placeholder="Faisal"></div><div class="field"><label for="empId">الرقم الوظيفي (ID)</label><input id="empId" inputmode="numeric" dir="ltr"></div></div><button class="btn" data-act="emp-add">إضافة</button></div>
  <div class="list">${S.employees.length ? S.employees.map(empRow).join('') : '<div class="empty">ما فيه موظفين، أضفهم من فوق</div>'}</div>
  ${legacy.length ? `<h2 style="font-size:16px">دخلوا بالنظام القديم (بالاسم)</h2><div class="list">${legacy.map(m => `<div class="item"><span class="tx"><b>${esc(m.name)}</b><span class="mute">دخل ${tm(m.joinedAt)}</span></span><button class="btn2 btn-bad" data-act="kick-uid" data-v="${esc(m.id)}">طرد</button></div>`).join('')}</div>` : ''}
  ${owner ? `<h2 style="font-size:17px">المسؤولين</h2>
  <div class="list">${S.admins.filter(a => a.empId).map(a => `<div class="item" style="flex-wrap:wrap"><span class="tx" style="min-width:170px"><b>${esc(a.name || '')}</b><span class="mute"><span dir="ltr">ID ${esc(a.empId)}</span> · ${a.role === 'management' ? 'الإدارة' : a.role === 'supervisor' ? 'مشرف' : 'مسؤول كامل'}${a.canAdmins ? ' · يقدر يضيف مسؤولين' : ''}</span></span>${a.id === S.user?.uid ? '<span class="pill mute">أنت</span>' : a.id === OWNER_UID ? '<span class="pill" style="background:#B8934F;color:#141414">المالك</span>' : `${isOwnerRole ? `<button class="btn2" data-act="adm-role" data-v="${esc(a.id)}">تغيير الصلاحية</button>` : ''}${isOwnerRole && a.role !== 'owner' ? `<button class="btn2" data-act="adm-perm" data-v="${esc(a.id)}">${a.canAdmins ? 'سحب صلاحية الإضافة' : 'إعطاء صلاحية الإضافة'}</button>` : ''}${(a.role !== 'owner' || isOwnerRole) ? `<button class="btn2 btn-bad" data-act="adm-del" data-v="${esc(a.id)}">حذف</button>` : ''}`}</div>`).join('') || '<div class="empty">لا يوجد</div>'}</div>` : ''}
  ${owner ? `<div class="card"><b>إضافة مسؤول</b><span class="mute">يدخل من "دخول المسؤول" برقمه الوظيفي والرقم السري.</span><div class="field"><label for="admName">الاسم</label><input id="admName" placeholder="Mr. Mohammed"></div><div class="field"><label for="admId">الرقم الوظيفي (ID)</label><input id="admId" inputmode="numeric" dir="ltr"></div><div class="field"><label for="admRole">الصلاحية</label><select id="admRole"><option value="management">الإدارة (مثل مستر محمد ومستر تركي)</option><option value="supervisor">مشرف (لوحة الشفت والتقارير بس)</option>${isMe0 ? '<option value="owner">مسؤول كامل</option><option value="review">حساب مراجعة آبل (تجربة فقط)</option>' : ''}</select></div><div class="field"><label for="admPw">الرقم السري (6 خانات أو أكثر)</label><input id="admPw" type="password" dir="ltr" autocomplete="new-password"></div><button class="btn" data-act="adm-add">إضافة</button></div>` : ''}
  <button class="btn2" data-act="logout">تسجيل خروج</button>`;
}
async function kick(empId) {
  const e = S.employees.find(x => x.id === empId); const name = e?.name || empId;
  const ms = S.members.filter(m => m.empId === empId);
  const b = writeBatch(db);
  ms.forEach(m => b.update(doc(db, 'members', m.id), { active: false, kickedAt: Date.now(), kickedBy: S.me }));
  b.set(doc(db, 'blocked', empId), { name, at: Date.now(), by: S.me });
  await W(() => b.commit(), 'تم طرد ' + name);
}

/* ---------- code screen ---------- */
function vCode() {
  return `<div class="wrap"><div class="row"><div style="display:flex;flex-direction:column"><span class="mute">للمسؤولين فقط</span><h1 style="font-size:22px">رمز دخول الموظفين</h1></div></div>
  <div class="codebox"><span class="code" id="codeNow">${S.secret?.k ? '••• •••' : 'جاري التجهيز'}</span><div class="bar" style="width:100%"><i id="codeBar" style="width:100%"></i></div><span style="color:#CFC3AE;font-size:14px" id="codeLeft">يتغير كل 10 ثواني</span></div>
  <span class="mute">اعرض الرمز للموظف وهو جنبك، وخل هذي الصفحة مفتوحة لين يدخل. الموظف يكتب رقمه الوظيفي والرمز. لازم يكون مضاف في قائمة الموظفين أول.</span>
  <h2 style="font-size:16px">آخر عمليات الدخول</h2>
  <div class="list">${S.loginLog.length ? S.loginLog.map(l => `<div class="item"><span class="tx"><b>${esc(l.name)}</b><span class="mute">${tm(l.at)} · ${esc(l.why)}</span></span>${l.status === 'approved' ? '<span class="pill ok">تم الدخول</span>' : '<span class="pill bad">مرفوض</span>'}</div>`).join('') : '<div class="empty">لا يوجد بعد</div>'}</div></div>`;
}
let lastStep = -1;
async function tickCode() {
  const el = $('#codeNow'); if (!el || !S.secret?.k) return;
  const now = Date.now(); const step = Math.floor(now / STEP); const ms = STEP - (now % STEP);
  if (step !== lastStep || el.textContent.includes('•')) { lastStep = step; const c = await codeAt(step); if (c) el.textContent = c.slice(0, 3) + ' ' + c.slice(3) }
  const bar = $('#codeBar'); if (bar) bar.style.width = (ms / STEP * 100) + '%';
  const lf = $('#codeLeft'); if (lf) lf.textContent = 'يتغير بعد ' + Math.ceil(ms / 1000) + ' ثواني';
}

/* ================= sheets ================= */
function openSheet(h) { $('#sheetBody').innerHTML = h; $('#sheet').hidden = false; S.sheetOpen = true; hydrate($('#sheetBody')); const f = $('#sheetBody').querySelector('h2'); if (f) { f.tabIndex = -1; f.focus() } }
function closeSheet() { $('#sheet').hidden = true; S.sheetOpen = false; S.ck = null; S.form = null; $('#sheetBody').innerHTML = ''; render() }
const head2 = t => `<div class="row"><h2 style="font-size:20px">${t}</h2><button class="btn2" data-act="close">إغلاق</button></div>`;
const photoField = (name, ids, label) => `<span class="lbl">${label}</span><div class="photos" id="ph-${name}">${(ids || []).map(id => imgTag(id)).join('')}<label class="addph">+ صورة<input type="file" accept="image/*" data-up="${name}"></label></div>`;
function refreshPhotos(name, ids) { const el = $('#ph-' + name); if (!el) return; el.querySelectorAll('img').forEach(i => i.remove()); const add = el.querySelector('.addph'); for (const id of ids) { const im = document.createElement('img'); im.alt = 'صورة مرفقة'; im.dataset.ph = id; el.insertBefore(im, add) } hydrate(el) }

function openCheck(pid, cl) {
  const sh = myShift(); const r = sh && curRound(sh); if (!sh || (!r && !cl)) return;
  const p = cl ? clItems(sh).map(i => ({ id: i.id, name: i.name, zone: i.area, kind: 'closing' })).find(x => x.id === pid) : pts(sh).find(x => x.id === pid); if (!p) return;
  const ex = cl ? sh.closing?.[pid] : sh.checks?.[key(r.n, pid)];
  S.ck = { pid, cl: !!cl, ok: ex ? ex.ok : true, photo: ex?.photo || null };
  const pan = p.kind === 'pantry';
  openSheet(`<div class="row"><div style="display:flex;flex-direction:column"><span class="mute">${esc(p.zone)} · ${cl ? 'تشييك الإغلاق' : 'الجولة ' + r.n}</span><h2 style="font-size:20px">${esc(p.name)}</h2></div><button class="btn2" data-act="close">إغلاق</button></div>
  <span class="lbl">${pan ? 'حالة باب البانتري' : 'الحالة'}</span>
  <div class="choice"><button class="ok ${S.ck.ok ? 'on' : ''}" data-act="ck" data-v="1">${pan ? 'مقفل ومؤمّن' : 'سليم'}</button><button class="bad ${S.ck.ok ? '' : 'on'}" data-act="ck" data-v="0">${pan ? 'مفتوح / فيه مشكلة' : 'فيه ملاحظة'}</button></div>
  <div class="field"><label for="ckNote">ملاحظة</label><textarea id="ckNote" placeholder="${pan ? 'مثال: الباب مفتوح وتم قفله' : 'اكتب الملاحظة إن وجدت'}">${esc(ex?.note || '')}</textarea></div>
  ${photoField('ck', S.ck.photo ? [S.ck.photo] : [], 'صورة (إلزامية عند وجود مشكلة)')}
  <div id="ckIncBox" ${S.ck.ok ? 'hidden' : ''}><label class="check"><input type="checkbox" id="ckInc"> سجّلها كمشكلة وبلّغ قسم</label><div class="field"><label for="ckDept">القسم</label><select id="ckDept">${(S.cfg.depts || []).map(d => `<option>${esc(d)}</option>`).join('')}</select></div></div>
  <span class="mute">يُسجَّل الوقت واسمك تلقائياً</span>
  <button class="btn" data-act="ck-save">تأكيد التشييك</button>`);
}
async function saveCheck() {
  const sh = myShift(); const r = sh && curRound(sh); const c = S.ck; if (!sh || !c) return;
  if (c.cl) return saveClosing(sh, c);
  if (!r) return;
  const note = $('#ckNote').value.trim();
  if (c.uploading) { toast('انتظر رفع الصورة'); return }
  if (!c.ok && !c.photo) { toast('أرفق صورة للمشكلة'); return }
  const mkInc = !c.ok && $('#ckInc')?.checked; const dept = $('#ckDept')?.value || '';
  const p = pts(sh).find(x => x.id === c.pid);
  const rec = { at: Date.now(), ok: c.ok, note, photo: c.photo || null, by: S.me };
  const k = key(r.n, c.pid); const ref = doc(db, 'shifts', sh.id);
  S.sheetOpen = false; $('#sheet').hidden = true; S.ck = null;
  try {
    await W(() => updateDoc(ref, { ['checks.' + k]: rec }));
    if (mkInc) await W(() => addDoc(collection(db, 'incidents'), { shiftId: sh.id, date: sh.date, type: sh.type, staff: S.me, at: rec.at, desc: note || ('ملاحظة في ' + p.name), location: p.zone + ' – ' + p.name, villa: '', dept, status: 'Open', actions: '', photos: c.photo ? [c.photo] : [], afterPhotos: [] }));
    const checks = { ...(sh.checks || {}), [k]: rec };
    if (doneIn(sh, r.n, checks) === pts(sh).length) {
      const st = Date.now() <= r.startAt + sh.minutes * 60000 ? 'completed' : 'late';
      await W(() => updateDoc(ref, { rounds: sh.rounds.map(x => x.n === r.n ? { ...x, endAt: Date.now(), status: st } : x) }), st === 'completed' ? 'الجولة ' + r.n + ' مكتملة' : 'الجولة ' + r.n + ' مكتملة بتأخير');
    }
  } catch (e) { }
  render();
}
async function saveClosing(sh, c) {
  const note = $('#ckNote').value.trim();
  if (c.uploading) { toast('انتظر رفع الصورة'); return }
  if (!c.ok && !c.photo) { toast('أرفق صورة للمشكلة'); return }
  const mkInc = !c.ok && $('#ckInc')?.checked; const dept = $('#ckDept')?.value || '';
  const p = clItems(sh).find(x => x.id === c.pid);
  const rec = { at: Date.now(), ok: c.ok, note, photo: c.photo || null, by: S.me };
  S.sheetOpen = false; $('#sheet').hidden = true; S.ck = null;
  try {
    await W(() => updateDoc(doc(db, 'shifts', sh.id), { ['closing.' + c.pid]: rec }));
    if (mkInc) await W(() => addDoc(collection(db, 'incidents'), { shiftId: sh.id, date: sh.date, type: sh.type, staff: S.me, at: rec.at, desc: note || ('ملاحظة في ' + p.area), location: p.area + ' – ' + p.name, villa: '', dept, status: 'Open', actions: '', photos: c.photo ? [c.photo] : [], afterPhotos: [] }));
  } catch (e) { }
  render();
}
const INC_CAT = [['obs', 'ملاحظة'], ['task', 'مهمة'], ['maint', 'صيانة / سلامة'], ['lost', 'مفقودات Lost & Found'], ['injury', 'Code Blue 🔵 إصابة / حالة طبية']];
const INC_IC = { obs: '📝', task: '✅', maint: '🛠️', lost: '🔎', injury: '🩺' };
const INC_Q = {
  obs: ['Door left open', 'Light not working', 'Suspicious person', 'Unattended bag', 'Guest complaint', 'Noise complaint'],
  task: ['Escort', 'Door opening', 'Key handover', 'Delivery check', 'Guest assistance'],
  maint: ['Water leak', 'Light not working', 'AC not working', 'Broken door lock', 'Wet floor', 'Fire exit blocked'],
  lost: ['Phone', 'Wallet', 'Keys', 'Sunglasses', 'Bag', 'Watch'],
  injury: ['Slip and fall', 'Minor cut', 'Feeling unwell', 'Fainted', 'Allergic reaction']
};
const INC_LOCS = ['Lobby', 'B Level', 'Gate', 'Loading Area', 'Clubhouse', 'Control Room'];
function incForm() {
  const sh = myShift(); S.form = { kind: 'inc', cat: 'obs', who: 'guest', own: 'unknown', photos: [], status: 'Open', shiftId: sh?.id || null, date: sh?.date || dayStr(new Date()), type: sh?.type || '' };
  const locs = [...new Set([...INC_LOCS, ...(S.cfg.zones || []).flatMap(z => [z.name, ...(z.points || []).map(p => p.name)])])];
  openSheet(`${head2('ملاحظة جديدة')}
  <div id="catStep" style="display:flex;flex-direction:column;gap:10px"><span class="lbl">وش تبي تسجل؟</span><div class="cat-grid">${INC_CAT.map(([k, l]) => `<button class="cat-tile${k === 'injury' ? ' blue' : ''}" data-act="fcat" data-v="${k}"><span class="ic">${INC_IC[k]}</span><b>${l}</b></button>`).join('')}
  ${[['codes', '📟', 'Emergency Codes · الأكواد'], ['dispatch', '🚐', 'Dispatcher · تسليم المركبات'], ['risk', '⚠️', 'Risk Management · المخاطر'], ['safe', '🔐', 'Safety Box · صندوق الأمانات'], ['door', '🚪', 'Door Programming · برمجة الأبواب']].map(([v, ic, l]) => `<button class="cat-tile" data-act="${v === 'codes' ? 'codes' : 'go'}" data-v="${v}"><span class="ic">${ic}</span><b>${l}</b></button>`).join('')}</div></div>
  <div id="formStep" hidden style="display:flex;flex-direction:column;gap:12px">
  <div class="row"><b id="catName" style="font-size:16px"></b><button class="chip" data-act="fcat-back">تغيير النوع</button></div>
  <div class="field"><label for="fDesc" id="fDescL">وصف المشكلة</label><textarea id="fDesc" rows="2"></textarea></div>
  <div class="chips qchips" id="qChips" dir="ltr"></div>
  <span class="lbl">الموقع</span>
  <div class="chips" id="locChips" dir="ltr">${INC_LOCS.map(l => `<button class="chip" data-act="floc" data-v="${esc(l)}">${esc(l)}</button>`).join('')}<button class="chip" data-act="floc" data-v="Villa">Villa / Room</button><button class="chip" data-act="floc" data-v="">Other…</button></div>
  <div class="field" id="locOther" hidden><input id="fLoc" list="locs" placeholder="Location"><datalist id="locs">${locs.map(l => `<option value="${esc(l)}">`).join('')}</datalist></div>
  <div class="field" id="villaBox" hidden><label for="fVilla">رقم الفيلا / الغرفة</label><input id="fVilla" inputmode="numeric"></div>
  <div id="lostBox" hidden class="card" style="gap:10px"><b>Lost & Found</b>
   <span class="lbl">الغرض يخص</span><div class="chips" id="ownChips"><button class="chip on" data-act="fown" data-v="unknown">غير معروف</button><button class="chip" data-act="fown" data-v="guest">ضيف Guest</button><button class="chip" data-act="fown" data-v="emp">موظف Employee</button></div>
   <div class="field" id="ownNameBox" hidden><label for="oName">اسمه (اختياري)</label><input id="oName"></div>
   <div class="field"><label for="oBy">مين لقاه</label><input id="oBy" placeholder="مثال: Housekeeping – Ali"></div>
   <div class="field"><label for="oKept">وين انحفظ</label><input id="oKept" placeholder="مثال: Security Office"></div></div>
  <div id="injBox" hidden class="card" style="gap:10px"><b>Code Blue · بيانات المصاب</b>
   <span class="lbl">المصاب</span><div class="chips" id="whoChips"><button class="chip on" data-act="fwho" data-v="guest">ضيف Guest</button><button class="chip" data-act="fwho" data-v="emp">موظف Employee</button></div>
   <div class="field"><label for="iName">اسم المصاب</label><input id="iName"></div>
   <div id="empBox" hidden><div class="choice"><div class="field"><label for="iId">رقمه الوظيفي</label><input id="iId" dir="ltr"></div><div class="field"><label for="iDept">قسمه</label><input id="iDept" list="deptl"><datalist id="deptl">${(S.cfg.depts || []).map(d => `<option value="${esc(d)}">`).join('')}</datalist></div></div></div>
   <div class="field"><label for="iSec">الأمن اللي حضروا</label><input id="iSec" placeholder="مثال: Rayan, Kareem"></div>
   <div class="field"><label for="iOth">حضر من الأقسام الثانية</label><input id="iOth" placeholder="مثال: Eng – Ahmed, Veshnu"></div></div>
  <div class="field" id="taskBox" hidden><label for="fTType">نوع المهمة</label><select id="fTType">${(S.cfg.taskTypes || []).map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
  ${photoField('form', [], 'صورة (اختياري)')}
  <details id="moreBox" class="more"><summary>تفاصيل إضافية</summary>
  <div class="field" id="deptBox"><label for="fDept">القسم المُبلَّغ</label><select id="fDept">${(S.cfg.depts || []).map(d => `<option>${esc(d)}</option>`).join('')}</select></div>
  <div class="field" id="actBox"><label for="fAct">الإجراءات المتخذة (إجراء بكل سطر)</label><textarea id="fAct" rows="2"></textarea></div></details>
  <span class="mute" style="font-size:12px">المُرسِل: ${esc(S.me)} · ${tm(Date.now())}</span>
  <div class="sticky-save"><button class="btn" data-act="inc-save" style="width:100%">إرسال</button></div></div>`);
}
function incCat(v) {
  const f = S.form; f.cat = v; const inj = v === 'injury', tk = v === 'task', lost = v === 'lost';
  $('#catStep').hidden = true; $('#formStep').hidden = false;
  $('#catName').textContent = INC_IC[v] + ' ' + (INC_CAT.find(x => x[0] === v) || [, ''])[1];
  $('#injBox').hidden = !inj; $('#lostBox').hidden = !lost; $('#taskBox').hidden = !tk;
  $('#actBox').hidden = tk; $('#deptBox').hidden = inj || tk; $('#moreBox').hidden = tk; $('#moreBox').open = inj;
  $('#fDescL').textContent = tk ? 'وش سويت (اختياري)' : inj ? 'وش صار (وصف الإصابة)' : lost ? 'وش الغرض اللي انلقى' : 'وصف المشكلة';
  $('#qChips').innerHTML = ((S.cfg.quick && S.cfg.quick[v]) || INC_Q[v] || []).map(q => `<button class="chip" data-act="fq" data-v="${esc(q)}">${esc(q)}</button>`).join('');
  $('#fDesc').focus({ preventScroll: true });
}
const locV = () => { const v = $('#fLoc').value.trim(); return v === 'Villa' ? '' : v };
async function saveInc() {
  const f = S.form; const desc = $('#fDesc').value.trim();
  if (f.cat === 'task') { if (f.uploading) { toast('انتظر رفع الصور'); return } const d = { shiftId: f.shiftId, date: f.date, shiftType: f.type, type: $('#fTType').value, staff: S.me, location: [locV(), $('#fVilla').value.trim() ? 'Villa/Room ' + $('#fVilla').value.trim() : ''].filter(Boolean).join(' – '), notes: desc, photos: f.photos, startAt: Date.now(), endAt: Date.now(), status: 'Completed' }; closeSheet(); try { await W(() => addDoc(collection(db, 'tasks'), d), 'تم تسجيل المهمة'); if (!myShift()?.test) incChat({ ...d, cat: 'task' }, myCh().ch) } catch (e) { } return }
  if (!desc) { toast('اكتب وصف المشكلة'); return } if (f.uploading) { toast('انتظر رفع الصور'); return }
  const d = { shiftId: f.shiftId, date: f.date, type: f.type, staff: S.me, at: Date.now(), cat: f.cat || 'obs', desc, location: locV(), villa: $('#fVilla').value.trim(), dept: f.cat === 'injury' ? '' : $('#fDept').value, status: 'Closed', actions: $('#fAct').value.trim(), photos: f.photos, afterPhotos: [] };
  if (f.cat === 'lost') d.lost = { own: f.own || 'unknown', name: f.own === 'unknown' ? '' : $('#oName').value.trim(), by: $('#oBy').value.trim(), kept: $('#oKept').value.trim() };
  if (f.cat === 'injury') { const g = f.who !== 'emp'; d.inj = { who: g ? 'guest' : 'emp', name: $('#iName').value.trim(), id: g ? '' : $('#iId').value.trim(), dept: g ? '' : $('#iDept').value.trim(), sec: $('#iSec').value.trim(), oth: $('#iOth').value.trim() }; if (!g && !d.inj.name) { toast('اكتب اسم الموظف المصاب'); return } }
  closeSheet(); try { await W(() => addDoc(collection(db, 'incidents'), d), 'تم الإرسال'); if (!myShift()?.test) incChat(d, myCh().ch); if (d.cat === 'injury') notify('all', 'Code Blue 🔵', (d.location || '') + (d.villa ? ' – ' + d.villa : '') + ' · ' + S.me) } catch (e) { }
}
function incDetail(id) {
  const i = S.incidents.find(x => x.id === id); if (!i) return;
  S.form = { kind: 'incEdit', id, status: i.status, after: [...(i.afterPhotos || [])] };
  openSheet(`${head2(esc(i.desc))}
  <div class="card" style="gap:4px"><span><b>الموقع:</b> ${esc(i.location || '—')}${i.villa ? ' · فيلا ' + esc(i.villa) : ''}</span><span><b>المُرسِل:</b> ${esc(i.staff)} · ${tm(i.at)} · ${esc(i.date ? fDay(i.date) : '')}</span><span><b>القسم:</b> ${esc(i.dept || '—')}</span></div>
  ${i.photos?.length ? `<span class="lbl">صور المشكلة</span><div class="photos">${i.photos.map(p => imgTag(p)).join('')}</div>` : ''}
  <span class="lbl">الحالة</span><div class="chips" id="stChips">${['Open', 'In Progress', 'Closed'].map(s => `<button class="chip ${s === i.status ? 'on' : ''}" data-act="fst" data-v="${s}">${s}</button>`).join('')}</div>
  <div class="field"><label for="fAct">الإجراءات المتخذة</label><textarea id="fAct">${esc(i.actions || '')}</textarea></div>
  ${(i.notes || []).length ? `<span class="lbl">ملاحظات المتابعة</span>${i.notes.map(n => `<span class="mute">• ${esc(n.by)} · ${tm(n.at)}: ${esc(n.text)}</span>`).join('')}` : ''}
  ${photoField('after', S.form.after, 'صور بعد المعالجة')}
  <button class="btn" data-act="inc-upd">حفظ</button>`);
}
async function updInc() { const f = S.form; if (f.uploading) { toast('انتظر رفع الصور'); return } const d = { status: f.status, actions: $('#fAct').value.trim(), afterPhotos: f.after, updatedAt: Date.now(), updatedBy: S.me }; closeSheet(); try { await W(() => updateDoc(doc(db, 'incidents', f.id), d), 'تم التحديث') } catch (e) { } }
function taskForm() {
  const sh = myShift(); S.form = { kind: 'task', photos: [], shiftId: sh?.id || null, date: sh?.date || dayStr(new Date()), type: sh?.type || '' };
  openSheet(`${head2('مهمة جديدة')}
  <div class="field"><label for="tType">نوع المهمة</label><select id="tType">${(S.cfg.taskTypes || []).map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
  <div class="field"><label for="tLoc">الموقع</label><input id="tLoc"></div>
  <div class="field"><label for="tNote">ملاحظات</label><textarea id="tNote"></textarea></div>
  ${photoField('form', [], 'الصور')}
  <button class="btn" data-act="task-save">تسجيل المهمة</button>`);
}
async function saveTask() { const f = S.form; if (f.uploading) { toast('انتظر رفع الصور'); return } const d = { shiftId: f.shiftId, date: f.date, type: f.type, staff: S.me, kind: $('#tType').value, location: $('#tLoc').value.trim(), notes: $('#tNote').value.trim(), photos: f.photos, startAt: Date.now(), endAt: Date.now(), status: 'Completed' }; d.type = d.kind; d.shiftType = f.type; delete d.kind; closeSheet(); try { await W(() => addDoc(collection(db, 'tasks'), d), 'تم تسجيل المهمة') } catch (e) { } }
function taskDetail(id) {
  const t = S.tasks.find(x => x.id === id); if (!t) return;
  S.form = { kind: 'taskEdit', id, status: t.status, photos: [...(t.photos || [])] };
  openSheet(`${head2(esc(t.type))}
  <div class="card" style="gap:4px">${t.assignedBy ? `<span><b>تكليف من:</b> ${esc(t.assignedBy)}${t.due ? ' · الموعد ' + esc(t.due.replace('T', ' ')) : ''}</span>` : ''}<span><b>الموظف:</b> ${esc(t.staff)}</span><span><b>الموقع:</b> ${esc(t.location || '—')}</span><span><b>الوقت:</b> ${tm(t.startAt)} – ${t.endAt ? tm(t.endAt) : 'جارية'}</span></div>
  <span class="lbl">الحالة</span><div class="chips" id="stChips">${['Pending', 'In Progress', 'Completed'].map(s => `<button class="chip ${s === t.status ? 'on' : ''}" data-act="fst" data-v="${s}">${s}</button>`).join('')}</div>
  <div class="field"><label for="tNote">ملاحظات</label><textarea id="tNote">${esc(t.notes || '')}</textarea></div>
  ${photoField('form', S.form.photos, 'الصور')}
  <button class="btn" data-act="task-upd">حفظ</button>`);
}
async function updTask() { const f = S.form; if (f.uploading) { toast('انتظر رفع الصور'); return } const t = S.tasks.find(x => x.id === f.id); const d = { status: f.status, notes: $('#tNote').value.trim(), photos: f.photos }; if (f.status === 'Completed' && !t?.endAt) d.endAt = Date.now(); if (f.status !== 'Completed') d.endAt = null; if (t?.assignedBy && f.status !== 'Pending' && !S.isMgr) { const sh = myShift(); if (sh && !t.shiftId) { d.shiftId = sh.id; d.date = sh.date; d.shiftType = sh.type } if (t.assignedTo === 'ALL') d.staff = S.me; if (f.status === 'Completed') d.doneBy = S.me } closeSheet(); try { await W(() => updateDoc(doc(db, 'tasks', f.id), d), 'تم الحفظ') } catch (e) { } }
function hoForm() { openSheet(`${head2('بند تسليم للشفت الجاي')}<div class="field"><label for="hoText">وش يحتاج متابعة؟</label><textarea id="hoText" placeholder="مثال: سيف غرفة 114 يحتاج فك ترميز، يُبلّغ RSG"></textarea></div><button class="btn" data-act="ho-save">إضافة</button>`) }
async function saveHo() { const sh = myShift(); const text = $('#hoText').value.trim(); if (!text) { toast('اكتب البند'); return } closeSheet(); try { await W(() => addDoc(collection(db, 'handovers'), { text, by: S.me, at: Date.now(), shiftId: sh?.id || null, date: sh?.date || dayStr(new Date()), type: sh?.type || '', status: 'open' }), 'تمت الإضافة'); notify('onduty', 'بند تسليم جديد', text) } catch (e) { } }
function hoList() { const H = openHandovers(); openSheet(`${head2('بنود التسليم المفتوحة')}${H.length ? H.map(hoCard).join('') : '<div class="empty">لا يوجد</div>'}`) }

/* ---------- settings ---------- */
function vSettingsHint() { return `<div class="card"><b>الإعدادات</b><span class="mute">الموظفين، المناطق والنقاط، الشفتات، المهام، الأقسام، والعهدة.</span><button class="btn" data-act="settings">فتح الإعدادات</button></div>` }
function openSettings() { S.form = { kind: 'set', cfg: JSON.parse(JSON.stringify(S.cfg || DEFAULT_CFG)) }; drawSettings() }
function drawSettings() {
  const c = S.form.cfg;
  openSheet(`${head2('الإعدادات')}
  <span class="lbl">الشفتات</span>${TYPES.map(k => { const t = c.shiftTypes[k] || {}; return `<div class="zrow"><b>${esc(k.toUpperCase())}</b><div class="choice"><div class="field"><label for="sn-${k}">الاسم</label><input id="sn-${k}" value="${esc(t.name || '')}"></div><div class="field"><label for="sh-${k}">الأوقات</label><input id="sh-${k}" dir="ltr" value="${esc(t.hours || '')}"></div><div class="field"><label for="sr-${k}">عدد الجولات</label><input id="sr-${k}" type="number" min="1" max="12" value="${t.rounds || 3}"></div><div class="field"><label for="sm-${k}">دقائق الجولة</label><input id="sm-${k}" type="number" min="5" max="480" value="${t.minutes || 60}"></div></div></div>` }).join('')}

  <span class="lbl">المناطق والنقاط</span><span class="mute">"نايت فقط" تظهر في شفت النايت بس. اكتب كل نقطة بسطر.</span>
  <div class="list" id="zl">${(c.zones || []).map((z, i) => `<div class="zrow" data-i="${i}"><div class="choice"><div class="field"><label for="zn-${i}">المنطقة</label><input id="zn-${i}" class="zn" value="${esc(z.name)}"></div><div class="field"><label for="zk-${i}">النوع</label><select id="zk-${i}" class="zk">${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${z.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div><div class="field"><label for="zp-${i}">النقاط</label><textarea id="zp-${i}" class="zp" dir="ltr">${esc((z.points || []).map(p => p.name).join('\n'))}</textarea></div><button class="btn2 btn-bad" data-act="zdel" data-v="${i}">حذف المنطقة</button></div>`).join('')}</div>
  <button class="btn2" data-act="zadd">+ إضافة منطقة</button>
  <div class="field"><label for="sEq">العهدة (بند بكل سطر)</label><textarea id="sEq" dir="ltr">${esc((c.equipment || []).join('\n'))}</textarea></div>
  <div class="field"><label for="sTasks">أنواع المهام (نوع بكل سطر)</label><textarea id="sTasks" dir="ltr" style="min-height:140px">${esc((c.taskTypes || []).join('\n'))}</textarea></div>
  <span class="lbl">الجمل الجاهزة في الملاحظات (جملة بكل سطر، بالإنجليزي)</span>
  ${INC_CAT.map(([k, l]) => `<div class="field"><label for="sq-${k}">${l}</label><textarea id="sq-${k}" dir="ltr" rows="3">${esc(((c.quick && c.quick[k]) || INC_Q[k]).join('\n'))}</textarea></div>`).join('')}
  <div class="field"><label for="sDepts">الأقسام (قسم بكل سطر)</label><textarea id="sDepts" dir="ltr">${esc((c.depts || []).join('\n'))}</textarea></div>
  <span class="mute">التعديل يطبق على الشفتات الجديدة، والشفتات الجارية تكمل بنقاطها.</span>
  <button class="btn" data-act="set-save">حفظ الإعدادات</button>`);
}
function readSettings() {
  const c = S.form.cfg; const st = {};
  for (const k of TYPES) { const o = c.shiftTypes[k] || {}; st[k] = { label: o.label || k.toUpperCase(), name: $('#sn-' + k).value.trim() || k, hours: $('#sh-' + k).value.trim(), rounds: Math.max(1, parseInt($('#sr-' + k).value) || 1), minutes: Math.max(5, parseInt($('#sm-' + k).value) || 60) } }
  const zones = [...document.querySelectorAll('#zl .zrow')].map(el => { const old = c.zones[+el.dataset.i] || {}; const zid = old.id || ('z' + uid()); return { id: zid, name: el.querySelector('.zn').value.trim() || 'Zone', kind: el.querySelector('.zk').value, points: lines(el.querySelector('.zp').value).map((n, j) => ({ id: zid + '-' + (j + 1), name: n })) } });
  const quick = {}; for (const [k] of INC_CAT) quick[k] = lines($('#sq-' + k).value).slice(0, 12);
  return { ...c, quick, shiftTypes: st, staff: c.staff || [], equipment: lines($('#sEq').value), taskTypes: lines($('#sTasks').value), depts: lines($('#sDepts').value), zones };
}

/* ---------- shift actions ---------- */
async function wipeTest() {
  if (S.user?.uid !== OWNER_UID) return;
  if (($('#wipeTxt')?.value || '').trim() !== 'DELETE') { toast('اكتب DELETE'); return }
  closeSheet(); let n = 0;
  for (const c of ['shifts', 'incidents', 'tasks', 'handovers', 'chat', 'photos']) {
    try { const q = await getDocs(collection(db, c)); for (const d of q.docs) { await deleteDoc(d.ref); n++ } } catch (e) { console.log('[LP] wipe', c, e) }
  }
  toast('انحذف ' + n); console.log('[LP] wiped', n);
}
function wipeSheet() { if (S.user?.uid !== OWNER_UID) return; openSheet(`${head2('حذف بيانات التجارب')}<span class="mute">يحذف كل الشفتات والملاحظات والمهام والتسليم والدردشة والصور. ما يرجع.</span><div class="field"><label for="wipeTxt">اكتب DELETE للتأكيد</label><input id="wipeTxt" dir="ltr"></div><button class="btn btn-bad" data-act="wipe-go">حذف نهائي</button>`) }
async function startShift() {
  if (myShift()) return;
  try { unlockAudio(); if (window.Notification && Notification.permission === 'default') Notification.requestPermission() } catch (e) { }
  const type = S.pickType; if (!canStart(type)) { toast('مو وقت هالشفت'); return } const t = S.cfg.shiftTypes[type]; const now = Date.now();
  if (!eqTaker(type, shiftDate(type, now)) && (S.cfg.equipment || []).some((e, i) => !S.equip[i])) { toast('أكّد استلام كل بنود العهدة'); return }
  const eq = (S.cfg.equipment || []).filter((e, i) => S.equip[i]);
  const tk0 = eqTaker(type, shiftDate(type, now));
  const d = { staff: S.me, staffUid: S.user.uid, type, typeLabel: t.name, hours: t.hours, role: S.pickRole, date: shiftDate(type, now), startAt: now, endAt: null, roundsRequired: S.pickRole === 'cr' ? 0 : t.rounds, minutes: t.minutes, zones: S.pickRole === 'cr' ? [] : zonesFor(type).map(z => ({ id: z.id, name: z.name, kind: z.kind, points: z.points })), rounds: [], checks: {}, equipIn: eq, equipOut: false, cr: { code: 'none', log: [], lobby: {} } };
  if (type !== 'night' && S.pickBetween) { d.between = true; d.hours = '12:00 PM – 08:00 PM' }
  S.pickBetween = false;
  if (tk0) d.equipIn = []; else d.eqTaker = true;
  if (testOn()) d.test = true;
  if (S.pickRole === 'patrol' && type === 'night') { d.closingList = S.cfg.closing || CLOSING; d.closing = {} }
  S.startStep = 'type'; S.equip = {};
  try { await W(() => addDoc(collection(db, 'shifts'), d), 'بدأ الشفت'); setTimeout(() => pushSync(), 2500) } catch (e) { }
}
async function startRound() { const sh = myShift(); if (!sh || curRound(sh)) return; const n = (sh.rounds || []).length + 1; try { await W(() => updateDoc(doc(db, 'shifts', sh.id), { rounds: [...(sh.rounds || []), { n, startAt: Date.now(), endAt: null, status: 'active' }] })); S.openZ = null } catch (e) { } }
function endRoundRows(sh) { const r = curRound(sh); if (!r) return null; const all = doneIn(sh, r.n) === pts(sh).length; const st = all ? (Date.now() <= r.startAt + sh.minutes * 60000 ? 'completed' : 'late') : 'incomplete'; return sh.rounds.map(x => x.n === r.n ? { ...x, endAt: Date.now(), status: st } : x) }
function confirmSheet(title, body, act, label, extra = '') { openSheet(`<h2 style="font-size:20px">${title}</h2><span class="mute">${body}</span>${extra}<div class="row" style="flex-wrap:nowrap"><button class="btn2" style="flex:1" data-act="close">رجوع</button><button class="btn" style="flex:1" data-act="${act}">${label}</button></div>`) }
async function endRound() { const sh = myShift(); closeSheet(); if (!sh) return; const rows = endRoundRows(sh); if (!rows) return; try { await W(() => updateDoc(doc(db, 'shifts', sh.id), { rounds: rows })) } catch (e) { } }
async function endShift() {
  const sh = myShift(); if (!sh) return;
  const text = $('#esHo')?.value.trim(); const eqOut = sh.eqTaker ? !!$('#esEq')?.checked : null;
  closeSheet();
  const rows = endRoundRows(sh); const d = { endAt: Date.now(), equipOut: eqOut }; if (rows) d.rounds = rows;
  try {
    if (text) for (const l of lines(text)) await addDoc(collection(db, 'handovers'), { text: l, by: S.me, at: Date.now(), shiftId: sh.id, date: sh.date, type: sh.type, status: 'open' });
    await W(() => updateDoc(doc(db, 'shifts', sh.id), d), 'انتهى الشفت – يعطيك العافية');
    const others = S.shifts.filter(x => x.id !== sh.id && x.type === sh.type && x.date === sh.date && !x.endAt && !x.between && !!x.test === !!sh.test && !isStale(x));
    if (!others.length && !sh.between && !sh.test) { LS.set('rp_' + sh.type + '_' + sh.date, '1'); postReport(sh.type, sh.date) }
    setTimeout(() => pushSync(), 2500);
    openReport(sh.date, sh.type);
  } catch (e) { }
}
function openReport(date, type) {
  S.supDate = date; S.supType = type; const txt = reportText(buildReport(date, type)); const mtxt = (txt + '\n\nBest regards,\n' + S.me + '\nLoss Prevention Department\nFour Seasons – Shura Island').split('\n').map(l => '\u200E' + l).join('\n'); const T = S.cfg.shiftTypes?.[type] || {};
  const subj = 'Security Report – ' + fDayE(date) + ' – ' + (T.name || type);
  openSheet(`${head2('تقرير الشفت')}<span class="mute">هذا تقرير الشفت كامل للتيم. أرسله على Outlook لمستر تركي ومستر محمد، واضغط Teams عشان ترسله PDF بالصور في شات RSS Loss Preventions.</span>
  <div class="report" id="repText" style="max-height:45vh;overflow:auto">${esc(txt)}</div>${(() => { const R = buildReport(date, type).filter(l => l.photos && l.photos.length); return R.length ? `<span class="lbl">📷 الصور</span>${R.map(l => `<div style="display:flex;flex-direction:column;gap:4px"><span class="mute" style="font-size:13px" dir="auto">${esc(l.t)}</span><div class="photos">${l.photos.map(id => imgTag(id)).join('')}</div></div>`).join('')}` : '' })()}
  <div class="grid2"><button class="btn gold" data-act="rep-teams">Teams</button><a class="btn" href="ms-outlook://compose?to=mohamed.ahmed%40fourseasons.com&cc=turki.alhamdi%40fourseasons.com&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(mtxt)}">Outlook</a></div>
  <a class="btn2" href="mailto:mohamed.ahmed@fourseasons.com?cc=turki.alhamdi%40fourseasons.com&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(mtxt)}" style="text-align:center">إيميل (تطبيق البريد)</a>
  <div class="grid3"><a class="btn2" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">واتساب</a><button class="btn2" data-act="pdf">${IC.dl} PDF</button><button class="btn2" data-act="rep-copy" data-d="${esc(date)}" data-t="${esc(type)}">نسخ</button></div>`);
}

/* ================= events ================= */
const A = {
  lang: () => { LS.set('lp_lang', LANG === 'ar' ? 'en' : 'ar'); location.reload() },
  go: b => { if (S.sheetOpen) closeSheet(); S.view = b.dataset.v; LS.set('lp_view', S.view); render(); ($('#root')||{}).scrollTop = 0; if (S.view === 'chat') chatScroll() },
  login: () => doLogin(),
  'adm-open': () => { S.adminForm = true; S.loginMsg = ''; render() },
  'adm-close': () => { S.adminForm = false; S.loginMsg = ''; render() },
  'adm-login': () => adminLogin(),
  'logout-ask': () => confirmSheet('تسجيل خروج؟', S.isAdmin ? 'تحتاج رقمك الوظيفي والرقم السري عشان ترجع تدخل.' : 'بعد الخروج تحتاج رمز جديد من المسؤول عشان ترجع تدخل.', 'logout', 'خروج', `<div class="row" style="gap:12px;font-size:13px;flex-wrap:wrap">${S.isAdmin && S.user?.email ? '<button class="chip" data-act="pw-open" style="font-size:12px">🔑 تغيير الرقم السري</button>' : ''}<a href="privacy.html" target="_blank" class="mute">سياسة الخصوصية</a><button class="chip" data-act="del-req" style="font-size:12px">طلب حذف حسابي</button></div>`),
  'del-req': () => confirmSheet('طلب حذف الحساب', 'بنرسل طلبك للإدارة، ويحذفون حسابك وبياناتك الشخصية. التقارير الرسمية اللي انرسلت تبقى عند الإدارة.', 'del-go', 'أرسل الطلب'),
  'del-go': async () => { closeSheet(); try { await pushPost('/notify', { to: 'admins', title: 'طلب حذف حساب', body: S.me + ' طلب حذف حسابه من التطبيق' }); await addChat({ ch: 'all', kind: 'text', text: 'Account deletion request – ' + S.me, photo: null, by: S.me, uid: S.user.uid, role: '', at: Date.now() }); toast('تم إرسال طلبك للإدارة') } catch (e) { toast('تعذر الإرسال') } },
  logout: async () => { if (S.sheetOpen) { $('#sheet').hidden = true; S.sheetOpen = false } clearData(); S.adminForm = false; await signOut(auth); S.view = 'shift' },
  seed: () => W(() => setDoc(doc(db, 'config', 'main'), { ...DEFAULT_CFG, updatedAt: Date.now() }), 'تم تجهيز الإعدادات'),
  ptype: b => { if (!canStart(b.dataset.v)) { toast('مو وقت هالشفت · تقدر تبدأه قبل وقته بساعة'); return } S.pickType = b.dataset.v; render() },
  prole: b => { S.pickRole = b.dataset.v; render() },
  shtab: b => { S.shTab = b.dataset.v; render() },
  'next-start': () => { if (!canStart(S.pickType)) { toast('مو وقت هالشفت · اختر الشفت الصح'); return } S.startStep = 'handover'; render(); ($('#root')||{}).scrollTop = 0 },
  'back-start': () => { S.startStep = 'type'; render() },
  'pw-open': () => openSheet(`${head2('تغيير الرقم السري')}<span class="mute">لأمان حسابك. بعد التغيير تدخل بالرقم السري الجديد من أي جهاز.</span>
  <label class="lbl" for="pwOld">الرقم السري الحالي</label><input id="pwOld" type="password" autocomplete="current-password" dir="ltr">
  <label class="lbl" for="pwNew">الرقم السري الجديد (8 خانات أو أكثر)</label><input id="pwNew" type="password" autocomplete="new-password" dir="ltr">
  <label class="lbl" for="pwNew2">أعد كتابة الرقم السري الجديد</label><input id="pwNew2" type="password" autocomplete="new-password" dir="ltr">
  <button class="btn" data-act="pw-save">حفظ الرقم السري الجديد</button>`),
  'pw-save': b => pwSave(b),
  'code-ack': b => codeAck(b.dataset.v),
  'test-start': () => { LS.set('lp_test', '1'); chatFilt(); render() },
  start: () => { if (S.isAdmin && S.user?.uid !== OWNER_UID && !testOn()) { toast('استلم الشفت من حساب الموظف'); return } startShift() },
  'start-round': () => startRound(),
  zone: b => { S.openZ = S.openZ === b.dataset.v ? null : b.dataset.v; render(); if (S.openZ && b.classList.contains('next')) setTimeout(() => document.querySelector(`.zh[data-v="${CSS.escape(S.openZ)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50) },
  'incf-ho': () => { S.view = 'inc'; S.incF = 'ho'; LS.set('lp_view', 'inc'); render() },
  pt: b => openCheck(b.dataset.v),
  ck: b => { if (!S.ck) return; S.ck.ok = b.dataset.v === '1'; document.querySelectorAll('.choice [data-act=ck]').forEach(x => x.classList.toggle('on', x === b)); $('#ckIncBox').hidden = S.ck.ok; if (!S.ck.ok) $('#ckInc').checked = true },
  'ck-save': () => saveCheck(),
  cl: b => openCheck(b.dataset.v, true),
  'cl-toggle': () => { S.clOpen = !S.clOpen; render() },
  'push-on': () => pushEnable(),
  'cl-ok': b => clOk(b.dataset.v),
  'cl-accept': b => clAccept(b.dataset.v),
  'cl-release': b => clRelease(b.dataset.v),
  'chat-ch': b => { S.chatDraft = $('#chatIn')?.value || ''; S.chatCh = b.dataset.v; S.chMenu = false; render(); chatScroll() },
  'chat-rep': () => { S.chatDraft = $('#chatIn')?.value || ''; S.chatRep = !S.chatRep; render(); if (S.chatRep) toast('الرسالة الجاية بتدخل تقرير الشفت') },
  'chat-menu': () => { S.chatDraft = $('#chatIn')?.value || ''; S.chMenu = !S.chMenu; render() },
  'chat-send': () => chatSend(),
  'posts-open': () => postsOpen(),
  'po-name': b => { const f = S.form; f.sel = f.sel === b.dataset.v ? null : b.dataset.v; drawPosts() },
  'po-post': b => { const f = S.form; if (!f.sel) { toast('اختر الاسم أول'); return } if (f.map[f.sel] === b.dataset.v) delete f.map[f.sel]; else f.map[f.sel] = b.dataset.v; f.sel = null; drawPosts() },
  'posts-send': () => postsSend(),
  'chat-unph': () => { S.chatDraft = $('#chatIn')?.value || ''; S.chatPhoto = null; render(); chatScroll() },
  'cl-note': b => clNoteOpen(b.dataset.v),
  'cl-cancel': () => { S.ck = null; render() },
  'cl-save': () => clSave(),
  'cl-print': b => printClosing(S.shifts.filter(x => x.id === b.dataset.v)),
  'cl-print-g': () => printClosing(group().G),
  'cl-print-a': b => printClosing(S.shifts.filter(x => x.date === b.dataset.d && x.type === b.dataset.t)),
  'pr-go': () => window.print(),
  'pr-close': () => { const el = $('#printArea'); if (el) { el.hidden = true; el.innerHTML = '' } document.body.classList.remove('printing') },
  'end-round': () => { const sh = myShift(); const r = sh && curRound(sh); if (!r) return; const left = pts(sh).length - doneIn(sh, r.n); confirmSheet('إنهاء الجولة ' + r.n + '؟', left ? `باقي ${left} نقطة، وبتنسجل الجولة غير مكتملة.` : 'كل النقاط مكتملة.', 'end-round-ok', 'إنهاء الجولة') },
  'end-round-ok': () => endRound(),
  'end-shift': () => { const sh = myShift(); if (!sh || !S.isAdmin) return; if (sh.between && !S.isAdmin) { toast('دوام Between ينقفل لحاله'); return } { const e = shiftEnd(sh); if (!S.isAdmin && e && Date.now() < e - EARLY) { toast('ما تقدر تنهي الشفت قبل الساعة ' + tm(e - EARLY)); return } } const n = (sh.rounds || []).filter(x => x.status !== 'active').length + (curRound(sh) ? 1 : 0); const clLeft = sh.closingList && sh.type === 'night' ? clItems(sh).filter(i => !sh.closing?.[i.id]).length : 0;
    confirmSheet('إنهاء الشفت؟', sh.role === 'cr' ? 'غرفة التحكم' : `الجولات المنفذة ${n} من ${sh.roundsRequired}.${curRound(sh) ? ' الجولة الجارية بتنتهي.' : ''}${clLeft ? ' باقي ' + clLeft + ' بند في تشييك الإغلاق ما انشيكت.' : ''}`, 'end-shift-ok', 'إنهاء الشفت', `<div class="field"><label for="esHo">بنود تسليم للشفت الجاي (بند بكل سطر، اختياري)</label><textarea id="esHo"></textarea></div>${sh.eqTaker ? '<label class="check"><input type="checkbox" id="esEq" checked> سلّمت العهدة كاملة</label>' : ''}`) },
  'end-shift-ok': () => endShift(),
  install: () => installApp(),
  menu: () => menuOpen(),
  'push-on': () => { closeSheet(); pushEnable() },
  'dv-type': b => { S.dv = { ...(S.dv || {}), type: b.dataset.v, plate: $('#dvPlate')?.value || '', guest: $('#dvGuest')?.value || '' }; render() },
  'dv-send': () => dvSend(), 'veh-go': b => vehGo(b.dataset.id),
  codes: () => codesSheet(), 'sh-chg': () => shChgOpen(), 'sh-chg-go': b => shChgGo(b.dataset.v), 'code-pick': b => codePick(b.dataset.v), 'code-go': b => codeGo(b.dataset.v),
  'lg-send': b => lgSend(b.dataset.v),
  'risk-new': () => riskForm(),
  'risk-save': () => riskSave(),
  'risk-f': b => { S.riskF = b.dataset.v; render() },
  'risk-st': b => riskStatus(b.dataset.id, b.dataset.v),
  'risk-pick': b => { S.form[b.dataset.k] = b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)) },
  'risk-loc': b => { const v = b.dataset.v; document.querySelectorAll('#rLocChips .chip').forEach(x => x.classList.toggle('on', x === b)); $('#rLocOther').hidden = v !== ''; $('#rLoc').value = v; if (v === '') $('#rLoc').focus() },
  'test-tg': () => { LS.set('lp_test', testOn() ? '0' : '1'); chatFilt(); render() },
  'wipe-go': () => wipeTest(),
  'new-inc': () => { if (S.cfg) incForm() }, fown: b => { S.form.own = b.dataset.v; document.querySelectorAll('#ownChips .chip').forEach(x => x.classList.toggle('on', x === b)); $('#ownNameBox').hidden = b.dataset.v === 'unknown' }, fwho: b => { S.form.who = b.dataset.v; document.querySelectorAll('#whoChips .chip').forEach(x => x.classList.toggle('on', x === b)); $('#empBox').hidden = b.dataset.v !== 'emp' }, fcat: b => incCat(b.dataset.v), 'fcat-back': () => { $('#catStep').hidden = false; $('#formStep').hidden = true },
  fq: b => { const t = $('#fDesc'); t.value = t.value.trim() ? t.value.trim().replace(/[.,]$/, '') + ', ' + b.dataset.v : b.dataset.v },
  floc: b => { const v = b.dataset.v; document.querySelectorAll('#locChips .chip').forEach(x => x.classList.toggle('on', x === b)); $('#locOther').hidden = v !== ''; $('#villaBox').hidden = v !== 'Villa'; $('#fLoc').value = v; if (v === '') $('#fLoc').focus(); if (v === 'Villa') $('#fVilla').focus() },
  'inc-save': () => saveInc(), inc: b => incDetail(b.dataset.v), 'inc-upd': () => updInc(), incf: b => { S.incF = b.dataset.v; render() },
  'new-task': () => { if (S.cfg) taskForm() }, 'task-save': () => saveTask(), task: b => taskDetail(b.dataset.v), 'task-upd': () => updTask(), taskf: b => { S.taskF = b.dataset.v; render() },
  'new-ho': () => hoForm(), 'ho-save': () => saveHo(), 'ho-list': () => hoList(),
  'ho-close': b => { const id = b.dataset.v; W(() => updateDoc(doc(db, 'handovers', id), { status: 'closed', closedBy: S.me, closedAt: Date.now() }), 'تم').then(() => { if (S.sheetOpen) hoList(); else render() }).catch(() => { }) },
  fst: b => { if (!S.form) return; S.form.status = b.dataset.v; document.querySelectorAll('#stChips .chip').forEach(x => x.classList.toggle('on', x === b)) },
  crcode: b => { const sh = myShift(); const v = b.dataset.v; if (sh) W(() => updateDoc(doc(db, 'shifts', sh.id), { 'cr.code': v })).then(() => { if (v === 'red' || v === 'yellow') notify('all', v === 'red' ? 'Code Red 🔴' : 'Code Yellow 🟡', 'أعلنه ' + S.me + ' من غرفة التحكم') }).catch(() => { }) },
  crlog: () => { const sh = myShift(); const t = $('#crText').value.trim(); if (!sh || !t) return; W(() => updateDoc(doc(db, 'shifts', sh.id), { 'cr.log': [...(sh.cr?.log || []), { at: Date.now(), text: t, by: S.me }] }), 'تمت الإضافة').catch(() => { }) },
  crlobby: () => { const sh = myShift(); if (!sh) return; const lb = {}; for (const k of ['occ', 'rooms', 'inh', 'arr', 'dep']) { const v = $('#lb-' + k).value.trim(); if (v !== '') lb[k] = v } W(() => updateDoc(doc(db, 'shifts', sh.id), { 'cr.lobby': lb }), 'تم الحفظ').catch(() => { }) },
  close: () => closeSheet(),
  'assign-new': () => assignForm(), 'assign-save': () => saveAssign(),
  range: b => { S.range = b.dataset.v; render() },
  issd: b => { S.issDept = b.dataset.v; render() },
  'inc-note': b => { S.form = { kind: 'note', id: b.dataset.v }; openSheet(`${head2('ملاحظة متابعة')}<div class="field"><label for="ntText">الملاحظة</label><textarea id="ntText"></textarea></div><button class="btn" data-act="note-save">حفظ</button>`) },
  'note-save': () => { const id = S.form?.id; const t = $('#ntText').value.trim(); if (!t) { toast('اكتب الملاحظة'); return } closeSheet(); W(() => updateDoc(doc(db, 'incidents', id), { notes: arrayUnion({ at: Date.now(), by: S.me, text: t }) }), 'تم الحفظ').catch(() => { }) },
  'inc-close': b => W(() => updateDoc(doc(db, 'incidents', b.dataset.v), { status: 'Closed', closedBy: S.me, closedAt: Date.now(), updatedAt: Date.now() }), 'تم إغلاق المشكلة').catch(() => { }),
  'arch-view': b => { S.supDate = b.dataset.d; S.supType = b.dataset.t; S.sup = 'report'; render(); ($('#root')||{}).scrollTop = 0 },
  'arch-pdf': b => { S.supDate = b.dataset.d; S.supType = b.dataset.t; makePdf(b) },
  sup: b => { S.sup = b.dataset.v; S.view = 'sup'; render(); ($('#root')||{}).scrollTop = 0 },
  settings: () => openSettings(),
  zadd: () => { S.form.cfg = readSettings(); S.form.cfg.zones.push({ id: 'z' + uid(), name: '', kind: 'normal', points: [] }); drawSettings(); const l = document.querySelectorAll('#zl .zn'); l[l.length - 1]?.focus() },
  zdel: b => { S.form.cfg = readSettings(); S.form.cfg.zones.splice(+b.dataset.v, 1); drawSettings() },
  'set-save': () => { const c = readSettings(); c.updatedAt = Date.now(); closeSheet(); W(() => setDoc(doc(db, 'config', 'main'), c), 'تم حفظ الإعدادات').catch(() => { }) },
  copy: async () => { const t = reportText(buildReport()); try { await navigator.clipboard.writeText(t); toast('تم النسخ') } catch (e) { const r = document.createRange(); r.selectNodeContents($('#repText')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('حدد النص وانسخه') } },
  pdf: b => makePdf(b),
  'rep-open': b => openReport(b.dataset.d, b.dataset.t),
  'rep-teams': b => repTeams(b),
  'rep-copy': async b => { const t = reportText(buildReport(b.dataset.d, b.dataset.t)); try { await navigator.clipboard.writeText(t); toast('تم النسخ') } catch (e) { const r = document.createRange(); r.selectNodeContents($('#repText')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('حدد النص وانسخه') } },
  'emp-add': () => { const n = $('#empName').value.trim(), id = $('#empId').value.trim(); if (!n) { toast('اكتب الاسم'); return } if (!/^\d{2,12}$/.test(id)) { toast('اكتب الرقم الوظيفي'); return } if (S.employees.some(e => e.id === id)) { toast('هذا الرقم مسجل من قبل'); return } W(() => setDoc(doc(db, 'employees', id), { name: n, at: Date.now(), by: S.me }), 'تمت إضافة ' + n).catch(() => { }) },
  'emp-del': b => W(() => deleteDoc(doc(db, 'employees', b.dataset.v)), 'تم الحذف').catch(() => { }),
  'kick-uid': b => W(() => updateDoc(doc(db, 'members', b.dataset.v), { active: false, kickedAt: Date.now(), kickedBy: S.me }), 'تم الطرد').catch(() => { }),
  kick: b => confirmSheet('طرد ' + esc(S.employees.find(e => e.id === b.dataset.v)?.name || b.dataset.v) + '؟', 'يطلع من الموقع على طول، وما يقدر يدخل مرة ثانية إلا إذا رجعتوه.', 'kick-ok" data-v="' + esc(b.dataset.v), 'طرد'),
  'kick-ok': b => { const n = b.dataset.v; closeSheet(); kick(n).catch(() => { }) },
  unblock: b => W(() => deleteDoc(doc(db, 'blocked', b.dataset.v)), 'تم الإرجاع – يحتاج يدخل برمز جديد').catch(() => { }),
  'adm-add': () => addAdmin(),
  'adm-perm': b => { const a = S.admins.find(x => x.id === b.dataset.v); if (a) W(() => updateDoc(doc(db, 'admins', a.id), { canAdmins: !a.canAdmins }), a.canAdmins ? 'تم سحب الصلاحية' : 'تم إعطاء الصلاحية').catch(() => { }) },
  'adm-del': b => W(() => deleteDoc(doc(db, 'admins', b.dataset.v)), 'تم الحذف').catch(() => { }),
  'adm-role': b => { const a = S.admins.find(x => x.id === b.dataset.v); if (!a || S.role !== 'owner' || a.id === S.user?.uid || a.id === OWNER_UID) return; const cur = a.role || 'owner'; openSheet(`${head2('صلاحية ' + esc(a.name || ''))}<span class="mute">اختار وش يشوف لما يدخل. يظل يدخل بنفس رقمه الوظيفي والرقم السري.</span>${[['management', 'الإدارة', 'صفحة الإدارة والدردشة والرمز بس (مثل مستر محمد ومستر تركي)'], ['supervisor', 'مشرف', 'لوحة الشفت والتقارير بس'], ['owner', 'مسؤول كامل', 'كل شي، حتى صفحات الموظفين']].map(([r, l, d]) => `<button class="item" data-act="adm-role-set" data-v="${esc(a.id)}" data-r="${r}" style="${cur === r ? 'border-color:var(--gold)' : ''}"><span class="tx"><b>${l}</b><span class="mute">${d}</span></span>${cur === r ? '<span class="pill ok">الحالية</span>' : ''}</button>`).join('')}`) },
  'adm-role-set': b => { const id = b.dataset.v, r = b.dataset.r; if (S.role !== 'owner' || id === S.user?.uid || id === OWNER_UID || !['management', 'supervisor', 'owner'].includes(r)) return; closeSheet(); W(() => updateDoc(doc(db, 'admins', id), { role: r }), 'تم تغيير الصلاحية').catch(() => { }) }
};
const NEED_SHIFT = new Set(['fcat', 'inc-save', 'new-task', 'task-save', 'new-ho', 'risk-new', 'risk-save', 'posts-open', 'posts-send', 'chat-send', 'lg-send', 'dv-send']);
const noShift = (act, b) => (NEED_SHIFT.has(act) || (act === 'go' && ['dispatch', 'risk', 'safe', 'door'].includes(b?.dataset.v))) && !S.isAdmin && !myShift();
function needShiftSheet() { openSheet(`${head2('ابدأ شفتك أول')}<span>عشان كل شي تسجله ينحسب في تقرير الشفت، لازم تبدأ شفتك قبل.</span><button class="btn" data-act="go" data-v="shift">ابدأ الشفت</button>`) }
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const f = A[b.dataset.act]; if (f) { e.preventDefault(); if (noShift(b.dataset.act, b)) { needShiftSheet(); return } f(b) } });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.matches('input[type=file][data-up]')) {
    const name = t.dataset.up; const file = t.files && t.files[0]; t.value = ''; if (!file) return;
    if (name === 'chat') { S.chatDraft = $('#chatIn')?.value || ''; S.chatUploading = true; toast('جاري رفع الصورة…'); try { S.chatPhoto = await savePhoto(file); render(); chatScroll() } catch (err) { toast('تعذر رفع الصورة') } S.chatUploading = false; return }
    const holder = name === 'ck' ? S.ck : S.form; if (!holder) return;
    holder.uploading = true; toast('جاري رفع الصورة…');
    try { const id = await savePhoto(file); if (name === 'ck') { S.ck.photo = id; refreshPhotos('ck', [id]); if (S.ck.cl) { const n = $('#clNote'); if (n) S.ck.note = n.value } } else if (name === 'after') { S.form.after.push(id); refreshPhotos('after', S.form.after) } else { S.form.photos.push(id); refreshPhotos('form', S.form.photos) } toast('تم رفع الصورة') } catch (err) { console.error(err); toast('تعذر رفع الصورة') }
    holder.uploading = false;
  } else if (t.dataset.eq != null) { S.equip[+t.dataset.eq] = t.checked }
  else if (t.id === 'pBetween') { S.pickBetween = t.checked }
  else if (t.id === 'supDate' && t.value) { S.supDate = t.value; render() }
  else if (t.id === 'supType') { S.supType = t.value; render() }
});
document.addEventListener('input', e => {
  const t0 = e.target;
  if ((t0.tagName === 'TEXTAREA' || (t0.tagName === 'INPUT' && !['password', 'number', 'date', 'time', 'file', 'checkbox'].includes(t0.type))) && t0.dataset.dg == null && t0.id !== 'chatIn') {
    const bad = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g; let w = t0.nextElementSibling?.classList?.contains('arwarn') ? t0.nextElementSibling : null;
    if (bad.test(t0.value)) { t0.value = t0.value.replace(bad, ''); if (!w) { w = document.createElement('small'); w.className = 'arwarn'; w.textContent = 'اكتب بالإنجليزي فقط'; t0.insertAdjacentElement('afterend', w) } clearTimeout(w._t); w._t = setTimeout(() => w.remove(), 3500) }
  }
  const t = e.target; if (t.id === 'clNote' && S.ck) { S.ck.note = t.value; return }
  if (t.id === 'chatIn') { S.chatDraft = t.value; return }
  if (t.dataset.dg == null) return;
  const i = +t.dataset.dg; const v = t.value.replace(/\D/g, '');
  if (v.length > 1) { [...v].slice(0, 6 - i).forEach((c, j) => { const el = $('#lgD' + (i + j)); if (el) el.value = c }); $('#lgD' + Math.min(5, i + v.length))?.focus(); return }
  t.value = v; if (v && i < 5) $('#lgD' + (i + 1)).focus();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.sheetOpen) closeSheet();
  const t = e.target; if (t.dataset?.dg != null && e.key === 'Backspace' && !t.value && +t.dataset.dg > 0) $('#lgD' + (+t.dataset.dg - 1)).focus();
  if (t.dataset?.dg != null && e.key === 'Enter') doLogin();
  if ((t.id === 'adPw' || t.id === 'adId') && e.key === 'Enter') adminLogin();
});


/* ================= push notifications ================= */
const PUSH = 'https://lp-push.baselbadawood17.workers.dev', PT = 'lp-7f3a9c21';
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
let DEFER = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); DEFER = e });
addEventListener('appinstalled', () => { DEFER = null; toast('تم تثبيت التطبيق ✅') });
const installCard = () => isStandalone() ? '' : `<button class="next" data-act="install" style="min-height:58px"><b>📲 ثبّت التطبيق</b><span>على الشاشة الرئيسية · يشتغل زي التطبيقات</span></button>`;
async function installApp() {
  if (DEFER) { try { DEFER.prompt(); const c = await DEFER.userChoice; DEFER = null; if (c.outcome === 'accepted') toast('تم تثبيت التطبيق ✅') } catch (e) { } return }
  const SH = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0A84FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-5px"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 11v9h14v-9"/></svg>`;
  if (isIOS) openSheet(`${head2('تثبيت التطبيق')}<span class="mute">الآيفون ما يسمح بالتثبيت بضغطة وحدة، بس هي ثلاث خطوات:</span>
  <div class="card" style="gap:14px;font-size:17px"><span>1. اضغط زر المشاركة ${SH} تحت في الشاشة</span><span>2. انزل واختر <b>«إضافة إلى الشاشة الرئيسية»</b> ➕</span><span>3. اضغط <b>«إضافة»</b> فوق</span></div>
  <span class="mute">بعدها افتح التطبيق من أيقونته في الشاشة الرئيسية وسجل دخول من هناك.</span><div class="install-arrow">⬇</div>`);
  else openSheet(`${head2('تثبيت التطبيق')}<div class="card" style="gap:12px;font-size:17px"><span>1. اضغط قائمة المتصفح ⋮ فوق</span><span>2. اختر <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b></span></div>`);
}
const IN_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const capPlug = n => IN_APP && !!(window.Capacitor.isPluginAvailable ? window.Capacitor.isPluginAvailable(n) : window.Capacitor.Plugins?.[n]);
const mCall = (m, o = {}) => window.Capacitor.nativePromise ? window.Capacitor.nativePromise('FirebaseMessaging', m, o) : window.Capacitor.Plugins.FirebaseMessaging[m](o);
const isStandalone = () => IN_APP || window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const pushOn = () => IN_APP ? (LS.get('lp_push') === '1' && !!LS.get('lp_fcm')) : (LS.get('lp_push') === '1' && window.Notification && Notification.permission === 'granted');
const pushPost = (path, b) => fetch(PUSH + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lp': PT }, body: JSON.stringify(b) }).then(r => r.json()).catch(() => null);
const b64ToU8 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)) };
async function getSub() { const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; return reg.pushManager.getSubscription() }
function pushSched(sh) {
  if (!sh) return [];
  const out = []; const e = shiftEnd(sh);
  if (e) out.push({ at: e - 15 * 60000, title: 'نهاية الشفت', body: 'باقي ربع ساعة والشفت ينقفل لحاله' });
  if (e) out.push({ at: e + 60000, title: 'انتهى الشفت', body: sh.between ? 'انتهى دوام Between – يعطيك العافية' : 'الشفت انقفل والتقرير في الشات – يعطيك العافية' });
  const st = sh.closingList ? clStart(sh) : null;
  if (st) { out.push({ at: st, title: 'تشييك الإغلاق', body: 'بدأ وقت تشييك الإغلاق – عندك ساعة ونص' }); out.push({ at: st + CL_DUR - 15 * 60000, title: 'تشييك الإغلاق', body: 'باقي ربع ساعة على نهاية وقت تشييك الإغلاق' }) }
  return out;
}
function pushAsk() {
  if (S.review || S.mode !== 'app' || pushOn() || S.sheetOpen) return;
  if (!IN_APP && !('PushManager' in window && window.Notification)) return;
  const today = new Date().toDateString(); if (LS.get('lp_push_ask') === today) return; LS.set('lp_push_ask', today);
  openSheet(`<div style="text-align:center;display:flex;flex-direction:column;gap:10px;padding-top:6px"><div style="width:64px;height:64px;border-radius:50%;background:#F6EBD6;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:30px">🔔</div><h2 style="font-size:19px">فعّل الإشعارات</h2><button class="btn" data-act="push-on">تفعيل</button><button class="btn2" data-act="close" style="border:0;background:none;color:var(--goldInk)">لاحقاً</button></div>`);
}
async function pushSync(test) {
  if (S.review) return;
  if (IN_APP) { if (!pushOn()) return; try { const sh = myShift(); await pushPost('/sub', { fcm: LS.get('lp_fcm'), uid: S.user?.uid, name: S.me, admin: !!S.isAdmin, ch: sh ? (sh.between ? 'between' : sh.type) : null, sched: pushSched(sh), test }) } catch (e) { } return }
  if (!pushOn() || !('serviceWorker' in navigator)) return;
  try { const sub = await getSub(); if (!sub) return; const sh = myShift(); await pushPost('/sub', { sub: sub.toJSON(), uid: S.user?.uid, name: S.me, admin: !!S.isAdmin, ch: sh ? (sh.between ? 'between' : sh.type) : null, sched: pushSched(sh), test }) } catch (e) { }
}
async function pushEnable() {
  if (IN_APP) {
    if (!capPlug('FirebaseMessaging')) { toast('الإشعارات مو متاحة في هالنسخة'); return }
    try {
      const p = await mCall('requestPermissions'); if (p?.receive !== 'granted') { toast('لازم تسمح بالإشعارات من الإعدادات'); return }
      const r = await mCall('getToken'); if (!r?.token) { toast('تعذر تفعيل الإشعارات'); return }
      LS.set('lp_fcm', r.token); LS.set('lp_push', '1'); await pushSync('تم تفعيل الإشعارات ✅'); toast('تم تفعيل الإشعارات'); render();
    } catch (e) { console.error(e); toast('تعذر تفعيل الإشعارات') }
    return;
  }
  if (isIOS && !isStandalone()) { openSheet(`${head2('تفعيل الإشعارات')}<span>عشان توصلك الإشعارات على الآيفون، لازم تضيف الموقع للشاشة الرئيسية أول:</span><div class="card" style="gap:8px"><span>1. اضغط زر المشاركة تحت في Safari</span><span>2. اختر «إضافة إلى الشاشة الرئيسية»</span><span>3. افتح التطبيق من الشاشة الرئيسية</span><span>4. اضغط «تفعيل الإشعارات» مرة ثانية</span></div><button class="btn" data-act="close">تمام</button>`); return }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.Notification) { toast('هذا الجهاز ما يدعم الإشعارات'); return }
  try {
    const p = await Notification.requestPermission(); if (p !== 'granted') { toast('لازم تسمح بالإشعارات من إعدادات الجوال'); return }
    const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    const k = await fetch(PUSH + '/key').then(r => r.json());
    let sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(k.key) });
    LS.set('lp_push', '1'); await pushSync('تم تفعيل الإشعارات ✅'); toast('تم تفعيل الإشعارات'); render();
  } catch (e) { console.error(e); toast('تعذر تفعيل الإشعارات') }
}
const hex6 = h => /^#[0-9a-f]{3}$/i.test(h || '') ? '#' + h.slice(1).split('').map(x => x + x).join('') : h;
const notify = (to, title, body, kind, la) => { if (!S.user || myShift()?.test || testOn()) return; pushPost('/notify', { to, title, body: String(body || '').slice(0, 180), except: S.user.uid, kind, la }) };
const pushCard = () => pushOn() ? '' : `<button class="item" data-act="push-on" style="border-color:var(--gold)"><span class="tx"><b>🔔 فعّل الإشعارات</b><span class="mute">عشان يوصلك تنبيه حتى لو الجوال مقفول</span></span><span class="pill warn">تفعيل</span></button>`;
/* ================= ticking ================= */
let lastSup = 0, lastAE = 0;
setInterval(() => {
  if (S.mode !== 'app') return;
  const el = document.querySelector('[data-deadline]');
  if (el) { const left = +el.dataset.deadline - Date.now(); el.textContent = mmss(left); if (left < 0 && !el.style.color) { el.style.color = '#E9C77B'; const tl = $('#tl'); if (tl) tl.textContent = 'تجاوزت الوقت المحدد' } }
  const se = document.querySelector('[data-shend]'); if (se) se.textContent = hhmm(+se.dataset.shend - Date.now());
  const cd = document.querySelector('[data-cldl]'); if (cd) cd.textContent = hhmm(+cd.dataset.cldl - Date.now());
  clAlarmTick();
  if (location.hash === '#wipe' && S.cfg && S.user) { history.replaceState(null, '', location.pathname + location.search); wipeSheet() }
  if (Date.now() - lastAE > 15000) { lastAE = Date.now(); autoEnd() }
  if (S.view === 'code') tickCode();
  if (S.view === 'sup' && S.sup === 'board' && !S.sheetOpen && Date.now() - lastSup > 30000 && !['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) { lastSup = Date.now(); render() }
}, 250);

function netBar() {
  let b = document.getElementById('offbar'); if (!b) { b = document.createElement('div'); b.id = 'offbar'; b.textContent = '📴 بدون نت · كل شي ينحفظ في الجوال وينرسل لحاله'; document.body.appendChild(b) }
  b.hidden = navigator.onLine; document.body.classList.toggle('offline', !navigator.onLine);
}
addEventListener('online', () => { netBar(); toast('رجع النت · جاري الإرسال') }); addEventListener('offline', netBar); netBar();
boot();
