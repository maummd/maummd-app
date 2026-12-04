import { EVAL_POINTS, PHQ9_BANDS, GAD7_BANDS, FAM_ITEMS, HW_TYPES } from "./curriculum.js";
import { PROGRAMS, programOf, ROLES, FOCUSES, randomAlias } from "./programs.js";
import { ring, phaseStrip, hbars, lineChart, radar, monthCols, donut, PHASE_COLORS, SERIES } from "./charts.js";
import { phaseIcon, gardenHero, journey, programIcon, emptyArt } from "./art.js";
import { firebaseStore, localStore } from "./store.js";
import { FIREBASE_CONFIG, COUNSELOR_EMAILS } from "./config.js";

// ---------- 기본 도구 ----------
const $ = s => document.querySelector(s);
const app = () => $("#app");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DAY = 864e5;
const todayIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const days = iso => Date.parse(iso + "T00:00:00Z") / DAY;
const addDays = (iso, n) => new Date((days(iso) + n) * DAY).toISOString().slice(0, 10);
const weekday = iso => new Date(iso + "T00:00:00Z").getUTCDay();
const fmt = iso => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${y}. ${Number(m)}. ${Number(d)}.`; };
const fmtShort = iso => { if (!iso) return ""; const [, m, d] = iso.split("-"); return `${Number(m)}/${Number(d)}`; };
const sessionDate = (fam, w) => addDays(fam.startDate, 7 * (w - 1));
const weekOf = (fam, iso = todayIso()) => Math.floor((days(iso) - days(fam.startDate)) / 7) + 1;
const WD = "일월화수목금토";
const wd = iso => iso ? WD[weekday(iso)] : "";
const meet = fam => `매주 ${WD[fam.meetDay != null ? fam.meetDay : weekday(fam.startDate)]}요일${fam.time ? " " + fam.time : ""}`;
const phasesFor = fam => ((fam && fam.phases) || programOf(fam && fam.program).phases).map((nm, i) => ({ n: i + 1, name: `${i + 1}단계 · ${nm}`, short: nm, weeks: [i * 13 + 1, i * 13 + 13], color: PHASE_COLORS[i] }));
const phaseOf = (w, fam) => phasesFor(fam)[Math.max(0, Math.min(3, Math.floor((w - 1) / 13)))];
const FAM_SHORT = ["감정 표현", "대화로 해결", "서로 존중", "함께 즐거움", "도움 요청", "의견 존중", "규칙 · 역할", "생각 바꾸기", "배운 것 실천", "희망"];
const band = (bands, total) => (bands.find(([a, b]) => total >= a && total <= b) || [0, 0, ""])[2];
const rid = (n = 8) => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint32Array(n); crypto.getRandomValues(r); return Array.from(r, x => a[x % a.length]).join(""); };
const memberName = (fam, id) => ((fam.members || []).find(m => m.id === id) || {}).alias || "구성원";

let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400); }
// 지우기 전에 한 번 묻는 창 (휴대폰 앱에서도 똑같이 보여요)
function confirmDel(msg, sub = "지우면 되돌릴 수 없어요.") {
  return new Promise(res => {
    const bg = document.createElement("div");
    bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
    bg.innerHTML = `<div style="background:#fff;border-radius:18px;padding:20px;max-width:360px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.2)"><p style="margin:0 0 6px;font-weight:700;font-size:16.5px">${esc(msg)}</p><p class="muted" style="margin:0 0 16px">${esc(sub)}</p><div class="row" style="justify-content:flex-end;gap:8px"><button data-no style="margin:0">취소</button><button data-yes style="margin:0;background:#C0392B;color:#fff;border-color:#C0392B">지우기</button></div></div>`;
    document.body.appendChild(bg);
    const done = v => { bg.remove(); res(v); };
    bg.querySelector("[data-no]").onclick = () => done(false);
    bg.querySelector("[data-yes]").onclick = () => done(true);
    bg.onclick = e => { if (e.target === bg) done(false); };
  });
}
const DEL_BTN = (id, label) => `<button id="${id}" style="width:100%;margin-top:4px;background:#FFF4F2;color:#B03A2E;border-color:#F2C9C3">🗑️ ${label}</button>`;
async function act(fn, ok) {
  try { await fn(); if (ok) toast(ok); return true; }
  catch (e) {
    console.error(e);
    if (e && e.code === "permission-denied" && S.user && S.user.role === "counselor") {
      // 이메일 인증 직후라면 권한 정보를 새로 받아 한 번 더 시도합니다.
      let verified = false;
      try { verified = await store.refresh(); } catch (x) { /* */ }
      if (verified) {
        S.user.verified = true;
        try { await fn(); if (ok) toast(ok); return true; } catch (e2) { console.error(e2); }
        toast("권한이 없어요. Firebase 콘솔 → Firestore → 규칙에 보안 규칙을 붙여 넣고 [게시]를 눌렀는지 확인해 주세요");
      } else {
        toast("상담자 이메일 인증이 아직 확인되지 않았어요. 홈의 [인증 메일 보내기] → 메일 링크 → [인증 완료 확인]을 눌러 주세요");
      }
      return false;
    }
    toast(e && e.code === "permission-denied" ? "권한이 없어요. 로그인 상태를 확인해 주세요" : (e && e.message) || "저장하지 못했어요");
    return false;
  }
}

// ---------- 상태 ----------
const store = FIREBASE_CONFIG ? firebaseStore(FIREBASE_CONFIG, COUNSELOR_EMAILS) : localStore();
if (store.mode === "demo") window.__mmd = { store, famData: fid => famData(fid) }; // 체험 모드 점검용
const S = { user: null, families: [], fam: {}, subs: [], famSubs: {}, route: "" };
function clearSubs() { S.subs.forEach(u => u && u()); S.subs = []; }
function famData(fid) { return S.fam[fid] || (S.fam[fid] = { info: null, sessions: [], homework: [], evals: [], notes: {}, invites: [] }); }

// 가족별 구독 (상담자: 전체, 내담자: 자기 가족 · 자기 자료)
function watchFamily(fid) {
  if (S.famSubs[fid]) return;
  const d = famData(fid), u = [], r = () => renderSafe();
  u.push(store.listenDoc("families/" + fid, v => { d.info = v; r(); }));
  u.push(store.listen(`families/${fid}/sessions`, null, v => { d.sessions = v.sort((a, b) => a.week - b.week); r(); }));
  if (S.user.role === "counselor") {
    u.push(store.listen(`families/${fid}/homework`, null, v => { d.homework = v; r(); }));
    u.push(store.listen(`families/${fid}/evals`, null, v => { d.evals = v; r(); }));
    u.push(store.listen(`families/${fid}/notes`, null, v => { d.notes = Object.fromEntries(v.map(n => [n.id, n])); r(); }));
    u.push(store.listen("invites", [["familyId", fid]], v => { d.invites = v; r(); }));
  } else {
    const mid = S.user.profile.memberId;
    u.push(store.listen(`families/${fid}/homework`, [["forMember", mid]], v => { d.homework = v; r(); }));
    let famE = [], selfE = [];
    u.push(store.listen(`families/${fid}/evals`, [["memberId", mid], ["kind", "FAM"]], v => { famE = v; d.evals = [...famE, ...selfE]; r(); }));
    u.push(store.listen(`families/${fid}/evals`, [["memberId", mid], ["kind", "TEST"], ["self", true]], v => { selfE = v; d.evals = [...famE, ...selfE]; r(); }, () => {}));
  }
  S.famSubs[fid] = u;
}
function stopAll() { Object.values(S.famSubs).flat().forEach(f => f && f()); S.famSubs = {}; S.fam = {}; clearSubs(); }

// ---------- 화면 틀 ----------
function shell(title, body, opts = {}) {
  const demo = store.mode === "demo" ? `<div class="demo">체험 모드 · 이 기기에만 저장돼요
      <span><button data-role="counselor" class="${S.user && S.user.role === "counselor" ? "on" : ""}">상담자</button><button data-role="client" class="${S.user && S.user.role !== "counselor" ? "on" : ""}">내담자</button><button data-reset>초기화</button></span></div>` : "";
  const back = opts.back ? `<a class="back" href="${opts.back}">‹</a>` : "";
  const nav = S.user && S.user.role === "counselor"
    ? `<nav><a href="#home" class="${S.route.startsWith("home") ? "on" : ""}">🏠<span>홈</span></a><a href="#families" class="${S.route.startsWith("fam") ? "on" : ""}">👨‍👩‍👧<span>가족</span></a><a href="#account" class="${S.route === "account" ? "on" : ""}">⚙️<span>설정</span></a></nav>`
    : S.user && S.user.role === "client"
      ? `<nav><a href="#home" class="${S.route === "home" ? "on" : ""}">🏠<span>홈</span></a><a href="#sched" class="${S.route === "sched" ? "on" : ""}">📅<span>일정</span></a><a href="#account" class="${S.route === "account" ? "on" : ""}">⚙️<span>설정</span></a></nav>` : "";
  app().innerHTML = `${demo}<header>${back}<div><p class="brand">마음엠디 · 마음재활정원</p><h1>${esc(title)}</h1></div></header><main>${body}</main>${nav}`;
  document.querySelectorAll("[data-role]").forEach(b => b.onclick = () => { stopAll(); store.switchRole(b.dataset.role); location.hash = "#home"; });
  const rs = document.querySelector("[data-reset]");
  if (rs) rs.onclick = () => { stopAll(); store.resetDemo(); toast("체험 데이터를 지웠어요"); location.hash = "#home"; render(); };
}

// ---------- 로그인 · 가입 ----------
// 초대 링크(…/maummd/?code=XXXXXXXX)로 들어오면 코드를 기억해 두었다가 가입 뒤 자동으로 채워요.
const INV_KEY = "mmd-invite";
(() => { try { const q = new URLSearchParams(location.search).get("code") || (location.hash.match(/code=([A-Za-z0-9]{8})/) || [])[1]; if (q) localStorage.setItem(INV_KEY, q.toUpperCase()); } catch (e) { /* */ } })();
const savedInvite = () => { try { return localStorage.getItem(INV_KEY) || ""; } catch (e) { return ""; } };
const AUTH_MSG = {
  "auth/email-already-in-use": "이미 가입된 이메일이에요. 위쪽 [로그인]으로 들어가 주세요. 비밀번호가 기억나지 않으면 [비밀번호를 잊었어요]를 눌러 주세요.",
  "auth/invalid-email": "이메일 주소 형식을 확인해 주세요 (예: name@naver.com).",
  "auth/missing-email": "이메일을 입력해 주세요.",
  "auth/weak-password": "비밀번호를 8자 이상으로 정해 주세요.",
  "auth/missing-password": "비밀번호를 입력해 주세요.",
  "auth/invalid-credential": "이메일 또는 비밀번호가 맞지 않아요. 처음이시면 [처음이에요 (가입)]을 눌러 주세요.",
  "auth/wrong-password": "비밀번호가 맞지 않아요.",
  "auth/user-not-found": "가입되지 않은 이메일이에요. [처음이에요 (가입)]을 눌러 주세요.",
  "auth/too-many-requests": "시도가 너무 많아요. 잠시 뒤 다시 해 주세요.",
  "auth/network-request-failed": "인터넷 연결을 확인해 주세요. 카카오톡 · 문자 안에서 열었다면 오른쪽 위 메뉴의 [다른 브라우저로 열기]를 눌러 주세요.",
  "auth/operation-not-allowed": "지금은 가입할 수 없어요. 상담 선생님께 알려 주세요 (이메일 가입 설정 필요).",
  "auth/web-storage-unsupported": "이 화면에서는 로그인할 수 없어요. 크롬이나 삼성 인터넷으로 열어 주세요.",
};
const authMsg = e => AUTH_MSG[e && e.code] || ((e && e.code) ? `가입 · 로그인하지 못했어요 (${e.code})` : "가입 · 로그인하지 못했어요. 다시 시도해 주세요.");
const inApp = () => /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|SamsungBrowser\/[\d.]+ .*CrossApp|; wv\)/i.test(navigator.userAgent) && !window.NativeDoc;
let authMode = "login", authRole = null; // authRole: "counsel" | "family"
const ALIAS_KEY = "mmd-alias";
const isCounselorEmail = e => COUNSELOR_EMAILS.map(x => x.toLowerCase()).includes(String(e || "").trim().toLowerCase());
function renderAuth() {
  const inv = savedInvite();
  if (!authRole && inv) { authRole = "family"; authMode = "signup"; }
  if (!authRole) {
    shell("마음엠디", `<div class="heroart">${gardenHero(140)}</div>
      <p class="center" style="margin:6px 0 14px"><b>가족이 함께 자라는 1년의 정원</b><br><span class="muted">어떤 분으로 들어오시나요?</span></p>
      <button class="rolecard" id="rcFam"><span class="ri">👨‍👩‍👧</span><span><b>내담자 · 가족</b><small>상담 선생님께 받은 <b>초대 코드</b>로 가입하고, 내 과제 · 일정 · 검사를 봐요.</small></span><span class="ra">›</span></button>
      <button class="rolecard co" id="rcCo"><span class="ri">🧑‍⚕️</span><span><b>상담자 선생님</b><small>가족 등록 · 회기 · 상담 기록 · 평가를 관리해요. 등록된 상담자 이메일만 쓸 수 있어요.</small></span><span class="ra">›</span></button>`);
    $("#rcFam").onclick = () => { authRole = "family"; authMode = "signup"; renderAuth(); };
    $("#rcCo").onclick = () => { authRole = "counsel"; authMode = "login"; renderAuth(); };
    return;
  }
  const fam = authRole === "family", su = authMode === "signup";
  const title = fam ? (su ? "내담자 · 가족 가입" : "내담자 · 가족 로그인") : (su ? "상담자 가입" : "상담자 로그인");
  shell(title, `<div class="rolebar ${fam ? "" : "co"}"><span>${fam ? "👨‍👩‍👧 내담자 · 가족" : "🧑‍⚕️ 상담자 선생님"}</span><button class="link" id="rcBack">다른 분으로 들어가기</button></div>
    ${inApp() ? `<div class="card" style="background:#FFF6E5;border:1px solid #F0D29B"><b>📱 앱 안의 화면에서 열렸어요</b><p class="muted" style="margin:4px 0 0">가입이 안 되면 오른쪽 위 ⋮ 메뉴 → <b>다른 브라우저로 열기</b>(크롬 · 삼성 인터넷)를 눌러 주세요.</p></div>` : ""}
    <div class="card">
    ${fam && su ? `<p><b>1. 초대 코드와 별칭</b></p>
      <label>초대 코드 (8자리)<input id="code" maxlength="8" style="text-transform:uppercase;letter-spacing:.12em" placeholder="예: 7KQ2M8XA" value="${esc(inv)}"></label>
      <label>앱에서 쓸 이름 (별칭)<input id="alias" maxlength="12" placeholder="예: 엄마, 큰딸" value="${esc((() => { try { return localStorage.getItem(ALIAS_KEY) || ""; } catch (e) { return ""; } })())}"></label>
      <p><b>2. 로그인에 쓸 이메일 · 비밀번호</b></p>` : `<p class="muted">${fam ? "가입할 때 정한 이메일과 비밀번호로 로그인해요." : su ? "상담자로 등록된 이메일로만 가입할 수 있어요. 가입 뒤 인증 메일의 링크를 눌러 주세요." : "상담자로 등록된 이메일로 로그인해요."}</p>`}
    <label>이메일<input id="em" type="email" inputmode="email" autocomplete="username" placeholder="예: name@naver.com"></label>
    <label>비밀번호${su ? " (8자 이상)" : ""}<input id="pw" type="password" autocomplete="${su ? "new-password" : "current-password"}" minlength="8"></label>
    ${su ? `<label>비밀번호 한 번 더<input id="pw2" type="password" autocomplete="new-password" minlength="8"></label>` : ""}
    <p id="authErr" role="alert" style="display:none;color:#B04A3A;background:#FBEDEA;border-radius:10px;padding:8px 10px;font-size:14px;margin:8px 0"></p>
    ${su ? `<button class="primary" id="signupGo" style="width:100%;padding:14px;font-size:16px">${fam ? "가입하고 가족과 연결하기" : "상담자 가입하기"}</button>
      <button class="link" id="toLogin" style="margin-top:10px">이미 가입했어요 → 로그인</button>`
    : `<button class="primary" id="login" style="width:100%;padding:14px;font-size:16px">로그인</button>
      <button id="toSignup" style="width:100%;padding:13px;font-size:15px;margin-top:8px">${fam ? "처음이에요 (초대 코드로 가입)" : "처음이에요 (상담자 가입)"}</button>
      <button class="link" id="forgot">비밀번호를 잊었어요</button>`}</div>`);
  const em = () => $("#em").value.trim(), pw = () => $("#pw").value;
  const err = m => { const e = $("#authErr"); if (!e) return; e.textContent = m || ""; e.style.display = m ? "block" : "none"; if (m) e.scrollIntoView({ block: "center", behavior: "smooth" }); };
  const busy = (b, on, label) => { b.disabled = on; b.dataset.l = b.dataset.l || b.textContent; b.textContent = on ? label : b.dataset.l; };
  const run = async (b, label, fn, ok) => { err(""); busy(b, true, label); try { await fn(); if (ok) toast(ok); } catch (e) { console.error(e); err(authMsg(e)); } finally { if (b.isConnected) busy(b, false); } };
  $("#rcBack").onclick = () => { authRole = null; try { localStorage.removeItem(INV_KEY); } catch (e) { /* */ } renderAuth(); };
  if (su) {
    $("#toLogin").onclick = () => { authMode = "login"; renderAuth(); };
    $("#signupGo").onclick = e => {
      if (fam) {
        const code = $("#code").value.trim().toUpperCase(), alias = $("#alias").value.trim();
        if (!/^[A-Z0-9]{8}$/.test(code)) return err("상담 선생님께 받은 초대 코드 8자리를 확인해 주세요.");
        if (!alias) return err("앱에서 쓸 이름(별칭)을 적어 주세요. 실명 대신 ‘엄마’ ‘큰딸’처럼 적어도 돼요.");
        try { localStorage.setItem(INV_KEY, code); localStorage.setItem(ALIAS_KEY, alias); } catch (x) { /* */ }
        if (isCounselorEmail(em())) return err("상담자 이메일이에요. 위의 [다른 분으로 들어가기] → 상담자 선생님으로 들어가 주세요.");
      } else if (!isCounselorEmail(em())) return err("상담자로 등록된 이메일이 아니에요. 내담자 · 가족이시면 [다른 분으로 들어가기]를 눌러 주세요. 상담자 등록은 운영자에게 요청해 주세요.");
      if (!/^\S+@\S+\.\S+$/.test(em())) return err("이메일 주소를 확인해 주세요 (예: name@naver.com).");
      if (pw().length < 8) return err("비밀번호를 8자 이상으로 정해 주세요.");
      if (pw() !== $("#pw2").value) return err("비밀번호 두 칸이 서로 달라요.");
      run(e.currentTarget, "가입 중…", async () => { await store.signUp(em(), pw()); if (!fam && store.verify) { try { await store.verify(); } catch (x) { /* */ } } }, fam ? "가입했어요 — 가족과 연결하는 중…" : "가입했어요 — 메일함의 인증 링크를 눌러 주세요");
    };
  } else {
    $("#toSignup").onclick = () => { authMode = "signup"; renderAuth(); scrollTo(0, 0); };
    $("#login").onclick = e => {
      if (!em() || !pw()) return err("이메일과 비밀번호를 입력해 주세요.");
      if (!fam && !isCounselorEmail(em())) return err("상담자로 등록된 이메일이 아니에요. 내담자 · 가족이시면 [다른 분으로 들어가기]를 눌러 주세요.");
      run(e.currentTarget, "로그인 중…", () => store.signIn(em(), pw()));
    };
    $("#forgot").onclick = e => { if (!em()) return err("이메일을 먼저 입력해 주세요."); run(e.currentTarget, "보내는 중…", () => store.reset(em()), "비밀번호 재설정 메일을 보냈어요"); };
  }
}
let autoJoinTried = false;
function renderJoin() {
  const inv = savedInvite();
  shell("가족 연결하기", `<div class="card">
    <p>상담 선생님께 받은 <b>초대 코드</b>를 입력해 주세요. 코드는 가족 구성원마다 다릅니다.</p>
    <label>초대 코드<input id="code" maxlength="8" style="text-transform:uppercase" placeholder="예: 7KQ2M8XA" value="${esc(inv)}"></label>
    <label>앱에서 쓸 이름 (별칭)<input id="alias" maxlength="12" placeholder="예: 엄마, 큰딸" value="${esc((() => { try { return localStorage.getItem(ALIAS_KEY) || ""; } catch (e) { return ""; } })())}"></label>
    <p id="joinErr" role="alert" style="display:none;color:#B04A3A;background:#FBEDEA;border-radius:10px;padding:8px 10px;font-size:14px;margin:8px 0"></p>
    <button class="primary" id="join" style="width:100%;padding:14px;font-size:16px">연결하기</button>
    ${store.mode === "demo" ? '<p class="muted">체험 모드: 상담자 화면 → 가족 → 정보 탭에서 초대 코드를 확인할 수 있어요.</p>' : ""}
    <button class="link" id="out">로그아웃</button></div>`);
  const err = m => { const e = $("#joinErr"); e.textContent = m || ""; e.style.display = m ? "block" : "none"; };
  $("#join").onclick = async e => {
    const b = e.currentTarget, code = $("#code").value.trim().toUpperCase(), alias = $("#alias").value.trim();
    if (!/^[A-Z0-9]{8}$/.test(code)) return err("초대 코드 8자리를 확인해 주세요.");
    if (!alias) return err("앱에서 쓸 이름(별칭)을 입력해 주세요.");
    err(""); b.disabled = true; b.textContent = "연결 중…";
    try { await store.joinWithInvite(S.user.uid, code, alias); try { localStorage.removeItem(INV_KEY); localStorage.removeItem(ALIAS_KEY); } catch (x) { /* */ } toast("가족과 연결됐어요"); location.reload(); }
    catch (x) { console.error(x); b.disabled = false; b.textContent = "연결하기";
      err(/not.?found|없|invalid/i.test(String(x && (x.message || x.code))) ? "초대 코드를 찾지 못했어요. 상담 선생님께 받은 코드를 다시 확인해 주세요." : x && x.code === "permission-denied" ? "이미 쓰였거나 만료된 초대 코드예요. 상담 선생님께 새 코드를 받아 주세요." : (x && x.message) || "연결하지 못했어요."); }
  };
  $("#out").onclick = () => store.signOut();
  // 가입할 때 초대 코드 · 별칭을 적었으면 바로 연결해요
  if (!autoJoinTried && inv && $("#alias").value.trim()) { autoJoinTried = true; $("#join").click(); }
}

// ---------- 상담자: 홈 ----------
function alertsFor(fid) {
  const d = famData(fid), fam = d.info, out = [];
  if (!fam) return out;
  const w = weekOf(fam);
  // PHQ-9 9번 문항
  d.evals.filter(e => e.kind === "PHQ9" && Array.isArray(e.items) && Number(e.items[8]) > 0)
    .forEach(e => out.push({ lv: "red", t: `${memberName(fam, e.memberId)} PHQ-9 9번 문항 응답 (${(EVAL_POINTS.find(p => p.key === e.point) || {}).name || ""}) — 안전 평가 확인`, href: `#fam/${fid}/eval` }));
  d.evals.filter(e => e.kind === "TEST" && e.crisis && !e.checked)
    .forEach(e => out.push({ lv: "red", t: `${memberName(fam, e.memberId)} ${(window.MTests && MTests.TESTS[e.test] || {}).name || "심리검사"} ${e.self ? "(스스로 한 검사) " : ""}— 안전 확인이 필요한 응답 (${fmtShort(e.date)})`, href: `#fam/${fid}/eval` }));
  const waiting = d.homework.filter(h => h.submission && !h.feedback);
  if (waiting.length) out.push({ lv: "amber", t: `피드백 기다리는 과제 ${waiting.length}건`, href: `#fam/${fid}/hw` });
  EVAL_POINTS.forEach(p => {
    if (w >= p.week && w <= 53) {
      const need = (fam.members || []).filter(m => !d.evals.some(e => e.point === p.key && e.memberId === m.id && e.kind === "PHQ9"));
      if (need.length) out.push({ lv: "blue", t: `${p.name} 미입력 ${need.length}명`, href: `#fam/${fid}/eval` });
    }
  });
  return out;
}
function renderCounselorHome() {
  const t = todayIso(), end = addDays(t, 6);
  const fams = S.families.filter(f => f.status !== "closed");
  fams.forEach(f => watchFamily(f.id));
  const rows = fams.flatMap(f => {
    const d = famData(f.id), fam = d.info || f;
    return d.sessions.filter(s => s.date >= t && s.date <= end).map(s => ({ f, fam, w: s.week, s }));
  }).sort((a, b) => a.s.date.localeCompare(b.s.date));
  const alerts = fams.flatMap(f => alertsFor(f.id).map(a => ({ ...a, fam: (famData(f.id).info || f).alias })));
  const waiting = fams.reduce((n, f) => n + famData(f.id).homework.filter(h => h.submission && !h.feedback).length, 0);
  const byPhase = [0, 0, 0, 0], before = { n: 0 };
  fams.forEach(f => { const fam = famData(f.id).info || f, w = weekOf(fam); if (w < 1) before.n++; else if (w <= 52) byPhase[Math.floor((w - 1) / 13)]++; });
  const verify = store.mode === "firebase" && !S.user.verified ? `<div class="card warn"><b>상담자 이메일 인증이 필요해요.</b><p class="muted">인증 전에는 가족 등록 · 기록 저장이 막혀요. ① 인증 메일 보내기 → ② 메일의 링크 누르기 → ③ 인증 완료 확인</p><div class="row wrap"><button id="vf">① 인증 메일 보내기</button><button class="primary" id="vchk" style="margin-top:0">③ 인증 완료 확인</button></div></div>` : "";
  shell("상담자 홈", `<div class="heroart">${gardenHero()}</div>${verify}${window.MToday ? '<div id="mtoday"></div>' : ""}
    <div class="stats"><div><b>${fams.length}</b><span>진행 중 가족</span></div><div><b>${rows.length}</b><span>이번 주 회기</span></div><div><b>${waiting}</b><span>피드백 대기</span></div><div class="${alerts.some(a => a.lv === "red") ? "hot" : ""}"><b>${alerts.length}</b><span>확인할 일</span></div></div>
    <div class="card"><div class="spread"><h2>이번 주 회기</h2><span class="muted">${fmtShort(t)} ~ ${fmtShort(end)}</span></div>
      ${rows.length ? rows.map(({ f, fam, w, s }) => `<a class="item" href="#fam/${f.id}/s/${w}"><span class="wk" style="background:${phaseOf(w, fam).color};color:#fff">${w}</span><div><b>${esc(fam.alias)}</b> · ${fmtShort(s.date)} (${wd(s.date)})<div class="muted">${esc(s.topic)}</div></div><span class="go">›</span></a>`).join("") : emptyArt("이번 주에 예정된 회기가 없어요.")}
    </div>
    <div class="card"><h2>확인할 일</h2>
      ${alerts.length ? alerts.map(a => `<a class="alert ${a.lv}" href="${a.href}"><b>${esc(a.fam)}</b> ${esc(a.t)}</a>`).join("") : '<p class="muted">지금 확인할 일이 없어요.</p>'}
    </div>
    ${fams.length ? `<div class="card"><h2>단계별 가족 분포</h2>${donut([...byPhase.map((v, i) => ({ name: `${i + 1}단계`, value: v, color: PHASE_COLORS[i] })), { name: "시작 전", value: before.n, color: "#C9C2B6" }], fams.length + "가족")}</div>` : ""}
    ${fams.length ? '<button class="btn block" style="margin-bottom:8px" id="opsDoc">📄 프로그램 운영 보고서 (PDF · 인쇄)</button>' : ""}
    <a class="btn primary block" href="#newfam">+ 새 가족 등록</a>`);
  const od = $("#opsDoc"); if (od) od.onclick = () => exportDoc(opsReportDoc(fams.map(f => ({ fam: famData(f.id).info || f, d: famData(f.id) }))), `마음엠디_운영보고서_${todayIso().replace(/-/g, "")}`);
  const vf = $("#vf"); if (vf) vf.onclick = () => act(() => store.verify(), "인증 메일을 보냈어요. 메일의 링크를 누른 뒤 [인증 완료 확인]을 눌러 주세요");
  const vc = $("#vchk"); if (vc) vc.onclick = async () => {
    let ok = false; try { ok = await store.refresh(); } catch (e) { /* */ }
    if (ok) { S.user.verified = true; toast("인증이 확인됐어요"); render(); } else toast("아직 인증 전이에요. 메일함(스팸함 포함)의 링크를 먼저 눌러 주세요");
  };
  mountToday();
}
function renderFamilies() {
  S.families.forEach(f => watchFamily(f.id));
  const list = S.families.slice().sort((a, b) => (a.status === "closed") - (b.status === "closed") || String(b.startDate).localeCompare(String(a.startDate)));
  shell("가족 목록", `<div class="card">${list.length ? list.map(f => {
    const fam = famData(f.id).info || f, w = weekOf(fam), pct = Math.max(0, Math.min(52, w)) / 52;
    return `<a class="item" href="#fam/${f.id}">${programIcon(fam.program || "std", 40)}<div><b>${esc(fam.alias)}</b>${fam.status === "closed" ? ' <span class="pill">종결</span>' : ""}<div class="muted">${esc(programOf(fam.program).name)} · ${(fam.members || []).length}명 · ${w < 1 ? "시작 전" : w > 52 ? "1년 과정 종료" : w + "주차"}</div><span class="mini"><i style="width:${Math.round(pct * 100)}%;background:${w >= 1 && w <= 52 ? phaseOf(w, fam).color : "#bbb"}"></i></span></div><span class="go">›</span></a>`;
  }).join("") : emptyArt("등록된 가족이 없어요. 첫 가족을 등록해 보세요.")}</div><a class="btn primary block" href="#newfam">+ 새 가족 등록</a>`);
}

// ---------- 상담자: 새 가족 ----------
function renderNewFamily() {
  const st = { prog: "std", start: addDays(todayIso(), 7), alias: randomAlias("family"), mems: [] };
  const used = () => st.mems.map(m => m.alias);
  const newMem = (role = "보호자") => ({ alias: randomAlias("member", used()), role, focus: "의사소통" });
  st.mems.push(newMem("보호자")); st.mems.push(newMem("자녀"));
  shell("새 가족 등록", `
    <div class="card"><h2>1. 52주 프로그램 고르기</h2><p class="muted">예시안이에요. 등록 뒤 회기마다 주제 · 목표 · 과제를 고칠 수 있어요.</p>
      <div class="progs">${PROGRAMS.map(p => `<label class="prog"><input type="radio" name="prog" value="${p.key}"${p.key === st.prog ? " checked" : ""}><span>${programIcon(p.key)}<span><b>${esc(p.name)}</b><em>${esc(p.who)}</em><small>${esc(p.desc)}</small></span></span></label>`).join("")}</div>
      <div id="preview"></div></div>
    <div class="card"><h2>2. 가족 정보</h2>
      <div class="note">🔒 실명 · 애칭 · 학교 · 지역 · 직장 이름은 쓰지 마세요. 🎲를 누르면 정원 이름으로 된 익명 별칭이 만들어져요.</div>
      <label>가족 별칭</label><div class="row"><input id="alias" maxlength="20" value="${esc(st.alias)}"><button class="dice" id="dfam" aria-label="새 별칭">🎲</button></div>
      <label>첫 회기 날짜 <span id="wdl" class="pill"></span><input id="start" type="date" value="${st.start}"></label>
      <p class="muted">요일 제한은 없어요. 첫 회기와 같은 요일로 매주 52회기가 잡히고, 회기마다 날짜를 바꿀 수 있어요.</p></div>
    <div class="card"><h2>3. 구성원 (최대 8명)</h2><p class="muted">별칭 · 역할 · 상담 초점을 골라 주세요. 각자 받는 초대 코드로 앱에 들어와요.</p>
      <div id="mems"></div><div class="row wrap"><button id="addm">+ 구성원 추가</button><button id="dall">🎲 별칭 모두 새로</button></div></div>
    <button class="primary block" id="save">등록하고 52주 회기표 만들기</button>`, { back: "#families" });
  const preview = () => {
    const p = programOf(st.prog);
    $("#preview").innerHTML = `<div class="pv">${p.phases.map((nm, i) => `<div class="pvp"><div class="spread"><span class="row">${phaseIcon(i + 1, 34)}<b style="color:${PHASE_COLORS[i]}">${i + 1}단계 · ${esc(nm)}</b></span><span class="muted">${i * 13 + 1}~${i * 13 + 13}주</span></div><ol start="${i * 13 + 1}">${p.weeks.slice(i * 13, i * 13 + 13).map(r => `<li>${esc(r[0])}</li>`).join("")}</ol></div>`).join("")}</div>
      <div class="lbl">과제 유형 구성</div>${hbars(Object.entries(HW_TYPES).map(([k, v], i) => { const n = p.weeks.filter(r => r[3] === k).length; return { label: v.name, value: n / 52, text: n + "회", color: SERIES[i] }; }))}`;
  };
  const showWd = () => { const v = $("#start").value; $("#wdl").textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? `매주 ${wd(v)}요일` : ""; };
  const draw = () => {
    $("#mems").innerHTML = st.mems.map((m, i) => `<div class="mem2"><div class="row"><span class="avatar" style="background:${SERIES[i % SERIES.length]}">${esc(m.alias.slice(0, 1))}</span><input data-i="${i}" data-f="alias" maxlength="12" value="${esc(m.alias)}" placeholder="별칭"><button class="dice" data-dice="${i}" aria-label="새 별칭">🎲</button><button data-del="${i}" aria-label="삭제">✕</button></div>
      <div class="row"><select data-i="${i}" data-f="role">${ROLES.map(o => `<option${o === m.role ? " selected" : ""}>${o}</option>`).join("")}</select><select data-i="${i}" data-f="focus">${FOCUSES.map(o => `<option${o === m.focus ? " selected" : ""}>${o}</option>`).join("")}</select></div></div>`).join("");
    document.querySelectorAll("#mems [data-f]").forEach(el => el.oninput = el.onchange = () => { st.mems[el.dataset.i][el.dataset.f] = el.value; if (el.dataset.f === "alias") { const av = el.parentNode.querySelector(".avatar"); if (av) av.textContent = el.value.slice(0, 1); } });
    document.querySelectorAll("#mems [data-del]").forEach(b => b.onclick = () => { st.mems.splice(Number(b.dataset.del), 1); draw(); });
    document.querySelectorAll("#mems [data-dice]").forEach(b => b.onclick = () => { const i = Number(b.dataset.dice); st.mems[i].alias = randomAlias("member", used()); draw(); });
    $("#addm").disabled = st.mems.length >= 8;
  };
  preview(); showWd(); draw();
  document.querySelectorAll('input[name="prog"]').forEach(r => r.onchange = () => { st.prog = r.value; preview(); });
  $("#start").onchange = $("#start").oninput = showWd;
  $("#dfam").onclick = () => { $("#alias").value = randomAlias("family"); };
  $("#dall").onclick = () => { st.mems.forEach(m => { m.alias = ""; }); st.mems.forEach(m => { m.alias = randomAlias("member", used()); }); draw(); };
  $("#addm").onclick = () => { if (st.mems.length < 8) { st.mems.push(newMem("자녀")); draw(); } };
  $("#save").onclick = async () => {
    const alias = $("#alias").value.trim(), start = $("#start").value, prog = programOf(st.prog);
    const members = st.mems.filter(m => m.alias.trim()).map((m, i) => ({ id: "m" + (i + 1) + rid(3).toLowerCase(), alias: m.alias.trim(), role: m.role, focus: m.focus }));
    if (!alias) return toast("가족 별칭을 입력해 주세요");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return toast("첫 회기 날짜를 골라 주세요");
    if (!members.length) return toast("구성원을 한 명 이상 입력해 주세요");
    if (new Set(members.map(m => m.alias)).size !== members.length) return toast("구성원 별칭이 겹쳐요. 🎲로 바꿔 주세요");
    const fid = "f" + Date.now().toString(36) + rid(4).toLowerCase(), now = new Date().toISOString();
    const ops = [["families/" + fid, { alias, code: "MD-" + rid(5), program: prog.key, programName: prog.name, phases: prog.phases, startDate: start, members, status: "active", createdAt: now }]];
    prog.weeks.forEach(([topic, goal, hwTitle, hwType], i) => ops.push([`families/${fid}/sessions/${i + 1}`, { week: i + 1, date: addDays(start, 7 * i), topic, goal, hwTitle, hwType, status: "planned", attendance: [] }]));
    members.forEach(m => ops.push(["invites/" + rid(), { familyId: fid, memberId: m.id, active: true, createdAt: now }]));
    $("#save").disabled = true; $("#save").textContent = "회기표 만드는 중…";
    const ok = await act(() => store.batch(ops), "가족을 등록했어요");
    if (ok) location.hash = `#fam/${fid}/info`; else { $("#save").disabled = false; $("#save").textContent = "등록하고 52주 회기표 만들기"; }
  };
}

// ---------- 상담자: 가족 상세 ----------
function famTabs(fid, tab) {
  return `<div class="tabs">${[["", "회기"], ["dash", "현황"], ["hw", "과제"], ["eval", "평가"], ["info", "정보"]].map(([k, n]) => `<a href="#fam/${fid}${k ? "/" + k : ""}" class="${tab === k ? "on" : ""}">${n}</a>`).join("")}</div>`;
}
// 지운 회기: 휴지통에서 되살리기 + 빠진 회기를 프로그램 계획대로 다시 만들기
function missingWeeks(fam, d) { const prog = programOf(fam.program), have = new Set(d.sessions.map(x => +x.week)), tr = new Set((((d.notes || {}).trash || {}).items || []).map(x => +x.w)); return prog.weeks.map((_, i) => i + 1).filter(n => !have.has(n) && !tr.has(n)); }
function trashCard(fid, fam, d) {
  const tr = (((d.notes || {}).trash || {}).items || []).slice().sort((a, b) => a.w - b.w), miss = missingWeeks(fam, d);
  if (!tr.length && !miss.length) return "";
  return `<div class="card" style="border:2px dashed #C9B89A"><h2>🗑️ 지운 회기 · 빠진 회기</h2>
    ${tr.map(x => `<div class="row" style="justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #eee"><div><b>${x.w}주차</b> ${esc((x.session || {}).topic || "")}<div class="muted" style="font-size:12.5px">${fmt((x.session || {}).date || "")} · ${x.note ? "상담 기록 있음" : "상담 기록 없음"} · ${esc(String(x.at || "").slice(0, 10))} 지움</div></div><button class="small primary" data-restore="${x.w}">되살리기</button></div>`).join("")}
    ${miss.length ? `<p class="muted" style="margin-top:8px">휴지통 기능 전에 지운 회기는 상담 기록(SOAP)을 되살릴 수 없지만, <b>회기 일정 · 주제 · 목표</b>는 프로그램 계획대로 다시 만들 수 있어요. 그 주차 과제는 그대로 남아 있어요.</p>
      <div class="row wrap">${miss.map(n => `<button class="small" data-rebuild="${n}">${n}주차 다시 만들기</button>`).join("")}</div>` : ""}</div>`;
}
function bindTrash(fid, fam, d) {
  document.querySelectorAll("[data-restore]").forEach(b => b.onclick = async () => {
    const w = +b.dataset.restore, tr = ((d.notes || {}).trash || {}).items || [], x = tr.find(y => +y.w === w); if (!x) return;
    if (d.sessions.some(y => +y.week === w)) return toast(`${w}주차 회기가 이미 있어요`);
    const ops = [[`families/${fid}/sessions/${w}`, x.session]]; if (x.note) ops.push([`families/${fid}/notes/${w}`, x.note]);
    ops.push([`families/${fid}/notes/trash`, { kind: "trash", items: tr.filter(y => +y.w !== w) }]);
    if (await act(() => store.batch(ops), `${w}주차 회기를 되살렸어요`)) render();
  });
  document.querySelectorAll("[data-rebuild]").forEach(b => b.onclick = async () => {
    const n = +b.dataset.rebuild, prog = programOf(fam.program), row = prog.weeks[n - 1]; if (!row) return;
    const [topic, goal, hwTitle, hwType] = row, hw = d.homework.some(h => +h.week === n);
    const ss = d.sessions.slice().sort((x, y) => x.week - y.week), pv = ss.filter(x => x.week < n).pop(), nx = ss.find(x => x.week > n);
    const date = pv && nx ? addDays(pv.date, Math.round((days(nx.date) - days(pv.date)) * (n - pv.week) / (nx.week - pv.week))) : pv ? addDays(pv.date, 7 * (n - pv.week)) : nx ? addDays(nx.date, -7 * (nx.week - n)) : addDays(fam.startDate || todayIso(), 7 * (n - 1)), past = date < todayIso();
    if (await act(() => store.set(`families/${fid}/sessions/${n}`, { week: n, date, topic, goal, hwTitle, hwType, status: past && hw ? "done" : "planned", attendance: [] }), `${n}주차 회기를 다시 만들었어요${past ? " — 상태 · 출석을 확인해 주세요" : ""}`)) location.hash = `#fam/${fid}/s/${n}`;
  });
}
function renderFamily(fid, tab) {
  watchFamily(fid);
  const d = famData(fid), fam = d.info;
  if (!fam) return shell("불러오는 중", '<p class="muted">가족 정보를 불러오고 있어요…</p>', { back: "#families" });
  const w = weekOf(fam);
  let body = "";
  if (tab === "") {
    body = trashCard(fid, fam, d) + boardCard(fid) + `<div class="card">${phaseStrip(w, fam.phases)}</div>` + IMPORT_CARD("impSess", "📥 회기 기록 불러오기", "예전 회기 기록표(엑셀 · 워드 · PDF · 한글 · 사진)를 올리면 회기 · 날짜를 보고 상태 · 주제 · SOAP 기록을 채워요.") + pastEditor(fam, d) + phasesFor(fam).map(p => `<div class="card"><div class="row">${phaseIcon(p.n, 38)}<h3 style="color:${p.color};margin:0">${esc(p.name)}</h3></div>${d.sessions.filter(s => s.week >= p.weeks[0] && s.week <= p.weeks[1]).map(s => `<a class="item ${s.week === w ? "now" : ""}" href="#fam/${fid}/s/${s.week}"><span class="wk">${s.week}</span><div><b>${esc(s.topic)}</b><div class="muted">${fmtShort(s.date)} (${wd(s.date)})${d.notes[String(s.week)] ? " · 기록 있음" : ""}</div></div><span class="st ${s.status}">${({ planned: "예정", done: "완료", absent: "불참", moved: "변경" })[s.status] || ""}</span></a>`).join("")}</div>`).join("");
  } else if (tab === "dash") {
    body = (window.MAI ? `<div class="card"><h2>🤖 AI 사례 요약</h2><p class="muted">회기 · 상담 기록 · 과제 · 검사 결과를 모아 지금까지의 변화와 다음 단계를 정리해요. 이름 · 연락처는 가리고 별칭만 보내요.</p><div class="row wrap"><button class="primary" id="aiCase">사례 요약 만들기</button><button id="aiQual">🔎 질적분석 보고서 (전 회기)</button><button id="aiKey">${MAI.has() ? "AI 연결 관리" : "AI 연결하기 (무료 키)"}</button></div></div>` : "") + familyDash(fam, d);
  } else if (tab === "hw") {
    const hw = d.homework.slice().sort((a, b) => b.week - a.week || String(b.assignedAt).localeCompare(String(a.assignedAt)));
    body = `<div class="card"><h2>과제 ${hw.length}건</h2>${hw.length ? hw.map(h => `<a class="item" href="#fam/${fid}/h/${h.id}"><span class="wk">${h.week}</span><div><b>${esc(h.title)}</b><div class="muted">${esc(memberName(fam, h.forMember))} · ${HW_TYPES[h.type] ? HW_TYPES[h.type].name : ""}</div></div><span class="st ${h.feedback ? "done" : h.submission ? "moved" : "planned"}">${h.feedback ? "피드백 완료" : h.submission ? "제출됨" : "미제출"}</span></a>`).join("") : emptyArt("회기 화면에서 과제를 낼 수 있어요.")}</div>`;
  } else if (tab === "eval") {
    body = testsCard(fid, fam, d) + evalCharts(fam, d) + evalSummary(fam, d) + `<div class="card"><h2>평가 입력</h2><p class="muted">PHQ-9 · GAD-7은 종이 검사지로 실시한 뒤 문항별 점수를 입력하세요.</p>${EVAL_POINTS.map(p => `<h3>${p.name} <span class="muted">(${p.week}주차 · ${fmtShort((d.sessions.find(x => x.week === p.week) || {}).date || sessionDate(fam, p.week))})</span></h3><div class="row wrap">${(fam.members || []).map(m => `<a class="btn small" href="#fam/${fid}/e/${p.key}/${m.id}">${esc(m.alias)}</a>`).join("")}</div>`).join("")}</div>`;
  } else if (tab === "info") {
    body = IMPORT_CARD("impMem", "📥 구성원 불러오기", "명단 파일에서 별칭 · 역할 · 초점을 읽어 구성원을 추가하거나 고쳐요. 실명 대신 별칭을 써 주세요.") + familyInfo(fid, fam, d);
  }
  shell(fam.alias, famTabs(fid, tab) + `<p class="muted center">${esc(programOf(fam.program).name)} · ${meet(fam)} · ${w < 1 ? "시작 전" : w > 52 ? "1년 과정 종료" : `지금 ${w}주차`}</p>` + body, { back: "#families" });
  if (tab === "info") bindFamilyInfo(fid, fam, d);
  if (tab === "eval") bindTests(fid, fam, d);
  if (tab === "") { bindTrash(fid, fam, d); bindPastEditor(fid, fam, d); const ib = $("#impSess"); if (ib) ib.onclick = () => importSessions(fid, fam, d); }
  if (tab === "info") { const ib = $("#impMem"); if (ib) ib.onclick = () => importMembers(fid, fam); }
  if (tab === "dash" && window.MAI) { const k = $("#aiKey"); if (k) k.onclick = () => MAI.setup({ color: "#2F6B5E", onChange: () => render() });
    const c = $("#aiCase"); if (c) c.onclick = () => MAI.panel({ title: `${fam.alias || "가족"} 사례 요약`, color: "#2F6B5E", build: () => {
      const ss = d.sessions.slice().sort((a, b) => a.week - b.week), al = m => memberName(fam, m);
      const lines = ss.map(x => { const n = (d.notes || {})[x.week] || {}; return `[${x.week}주차 ${x.date || ""} ${x.status || ""}] 주제:${x.topic || ""} / 출석:${(x.attendance || []).map(al).join(",")}${n.s || n.a || n.p ? ` / S:${(n.s || "").slice(0, 200)} A:${(n.a || "").slice(0, 200)} P:${(n.p || "").slice(0, 150)}${n.risk ? " ⚠️안전확인" : ""}` : ""}`; });
      const hw = d.homework.map(h => `${h.week}주차 ${al(h.forMember)} 과제 '${h.title}' ${h.status || ""}`);
      const ts = (d.evals || []).filter(e => e.kind === "TEST").map(e => `${e.date} ${al(e.memberId)} ${e.test} ${e.total}점 ${e.band}${e.crisis ? " ⚠️" : ""}`);
      if (!lines.length && !ts.length) return { empty: "아직 회기 · 기록이 없어요." };
      return { names: [], prompt: `CBT 가족치료 사례입니다 (가족 별칭: ${fam.alias || ""}, 구성원: ${(fam.members || []).map(m => `${m.alias}(${m.role || ""})`).join(", ")}).\n다음을 정리하세요: 1) 지금까지 경과 요약 2) 구성원별 변화와 강점 3) 반복되는 패턴 · 걸림돌 4) 위험 신호 5) 다음 3회기 계획 제안.\n\n[회기]\n${lines.join("\n")}\n\n[과제]\n${hw.slice(-40).join("\n")}\n\n[검사]\n${ts.slice(-30).join("\n")}` };
    } }); }
  if (tab === "dash" && window.MAI) { const q = $("#aiQual"); if (q) q.onclick = () => MAI.panel({ title: `${fam.alias || "가족"} 상담 질적분석 보고서`, color: "#2F6B5E", intro: "회기별 녹취록 · 질적분석 · SOAP 기록을 모아 전체 과정을 주제 분석해요. 📥 저장 · 공유로 PDF · 워드로 받아요.",
    build: () => { const ss = d.sessions.slice().sort((a, b) => a.week - b.week); let left = 90000;
      const parts = ss.map(x => { const n = (d.notes || {})[x.week] || {}; const body = n.qual ? `[질적분석]\n${n.qual}` : n.tx ? `[녹취록 일부]\n${n.tx}` : (n.s || n.a || n.p) ? `S:${n.s || ""} O:${n.o || ""} A:${n.a || ""} P:${n.p || ""}` : ""; if (!body) return ""; const cut = body.slice(0, Math.max(0, Math.min(6000, left))); left -= cut.length; return cut ? `### ${x.week}주차 (${x.date || ""}) ${x.topic || ""}\n${cut}` : ""; }).filter(Boolean);
      if (!parts.length) return { empty: "녹취록 · 질적분석 · 상담 기록이 있는 회기가 아직 없어요." };
      return { extra: { maxTokens: 8192 }, prompt: `CBT 가족치료 전 과정 질적분석 보고서를 써 주세요. 가족 별칭: ${fam.alias || ""} · 구성원: ${(fam.members || []).map(m => `${m.alias}(${m.role || ""})`).join(", ")} · 분석 회기 ${parts.length}개.\n\n## 형식\n1. **요약** (5줄)\n2. **핵심 주제** — 표(주제 | 처음 나타난 회기 | 변화 흐름 | 근거)\n3. **단계별 변화** — 초기 · 중기 · 최근 비교 (정서 · 의사소통 · 관계 패턴)\n4. **구성원별 변화와 강점**\n5. **효과적이었던 개입 · 반복되는 걸림돌**\n6. **위험 신호 경과** (있으면 ⚠️)\n7. **앞으로의 상담 방향** — 다음 4주 목표 3개\n진단하지 말고, 근거가 약한 해석은 '가설'로 표시하세요.\n\n## 회기 자료\n${parts.join("\n\n")}` }; } }); }
  if (tab === "dash") document.querySelectorAll("[data-doc]").forEach(b => b.onclick = () => makeFamilyDoc(b.dataset.doc, fam, d));
}

// 현황 대시보드
function familyDash(fam, d) {
  const w = weekOf(fam), done = d.sessions.filter(s => s.status === "done").length, absent = d.sessions.filter(s => s.status === "absent").length;
  const past = d.sessions.filter(s => s.date <= todayIso()).length;
  const mems = fam.members || [];
  const months = {};
  d.sessions.forEach(s => { if (s.status === "done" || s.status === "absent") { const k = s.date.slice(0, 7); (months[k] = months[k] || { label: Number(k.slice(5)) + "월", done: 0, absent: 0 })[s.status]++; } });
  const doneS = d.sessions.filter(s => s.status === "done");
  const att = mems.map((m, i) => { const n = doneS.filter(s => (s.attendance || []).includes(m.id)).length; return { label: m.alias, value: doneS.length ? n / doneS.length : 0, text: doneS.length ? `${n}/${doneS.length}` : "-", color: SERIES[i % SERIES.length] }; });
  const hw = mems.map((m, i) => { const all = d.homework.filter(h => h.forMember === m.id), sub = all.filter(h => h.submission).length; return { label: m.alias, value: all.length ? sub / all.length : 0, text: all.length ? `${sub}/${all.length}` : "-", color: SERIES[i % SERIES.length] }; });
  const c = completion(fam, d);
  return `<div class="card"><div class="dash">${ring(Math.max(0, Math.min(52, w)) / 52, w < 1 ? "시작 전" : w > 52 ? "완료" : w + "주차", "52주 중")}${ring(Math.min(1, done / 16), done + "회", "완료 회기", "#D98C4A")}${ring(past ? done / past : 0, past ? Math.round((done / past) * 100) + "%" : "-", "진행률", "#4F7CAC")}</div>${phaseStrip(w, fam.phases)}</div>
    <div class="card"><h2>월별 회기</h2>${monthCols(Object.keys(months).sort().map(k => months[k]))}<p class="muted">완료 ${done}회 · 불참 ${absent}회</p></div>
    <div class="card"><h2>구성원별 출석률</h2><p class="muted">완료한 회기 중 출석 체크한 비율</p>${hbars(att)}</div>
    <div class="card"><h2>구성원별 과제 제출률</h2>${hbars(hw)}</div>
    <div class="card"><h2>수료 조건</h2>${hbars([{ label: "회기", value: Math.min(1, c.done / 16), text: `${c.done}/16`, color: "#D98C4A" }, ...c.per.map((p, i) => ({ label: p.mem.alias, value: p.total ? p.met / p.total : 0, text: `${p.met}/${p.total}개월`, color: SERIES[i % SERIES.length] }))])}<p class="${c.ok ? "green" : "muted"}">${c.ok ? "수료 조건을 충족했어요." : "16주 이상 + 구성원별 매월 과제 1회 이상"}</p></div>
    <div class="card"><h2>📄 문서 만들기</h2><p class="muted">A4 문서로 만들어 PDF로 저장하거나 인쇄 · 공유할 수 있어요.</p>
      <button class="btn block" style="margin-top:8px" data-doc="guide">가족 안내 문서 <span class="muted">· 가족 공유용 (상담 기록 · 검사 점수 없음)</span></button>
      <button class="btn block" style="margin-top:8px" data-doc="report">상담 경과 보고서 <span class="red">· 비밀보장 자료</span></button>
      <label>수료증에 넣을 이름 <span class="muted">(선택 · 저장하지 않아요. 비우면 별칭)</span><input id="certName" maxlength="40" placeholder="예: 홍길동 가족"></label>
      <button class="btn block" style="margin-top:8px" data-doc="cert"${c.ok ? "" : " disabled"}>수료증${c.ok ? "" : " <span class=\"muted\">· 수료 조건 충족 후</span>"}</button></div>`;
}

// 평가 그래프
function evalCharts(fam, d) {
  const mems = fam.members || [], labels = EVAL_POINTS.map(p => p.name.replace(" 평가", ""));
  const ser = kind => mems.map((m, i) => ({ name: m.alias, color: SERIES[i % SERIES.length], values: EVAL_POINTS.map(p => { const e = d.evals.find(x => x.kind === kind && x.point === p.key && x.memberId === m.id); return e ? e.total : null; }) }));
  const any = kind => d.evals.some(e => e.kind === kind);
  const fams = mems.map((m, i) => { const list = EVAL_POINTS.map(p => d.evals.find(x => x.kind === "FAM" && x.point === p.key && x.memberId === m.id)).filter(Boolean); return { m, i, first: list[0], last: list[list.length - 1] }; }).filter(x => x.first);
  if (!any("PHQ9") && !any("GAD7") && !fams.length) return `<div class="card"><h2>평가 그래프</h2>${emptyArt("평가를 입력하면 점수 변화가 그래프로 보여요.")}</div>`;
  return `${any("PHQ9") ? `<div class="card"><h2>PHQ-9 우울 변화</h2>${lineChart({ labels, series: ser("PHQ9"), max: 27, bands: [[0, 4, "#E3F1E7", "최소"], [10, 14, "#FCEBD7", "중등도"], [20, 27, "#FBE0DD", "중증"]] })}</div>` : ""}
    ${any("GAD7") ? `<div class="card"><h2>GAD-7 불안 변화</h2>${lineChart({ labels, series: ser("GAD7"), max: 21, bands: [[0, 4, "#E3F1E7", "최소"], [10, 14, "#FCEBD7", "중등도"], [15, 21, "#FBE0DD", "중증"]] })}</div>` : ""}
    ${fams.length ? `<div class="card"><h2>가족기능 자체 평가</h2>${lineChart({ labels, series: ser("FAM"), max: 50 })}${fams.map(x => `<h3>${esc(x.m.alias)}</h3>${radar({ labels: FAM_SHORT, series: x.first === x.last ? [{ name: "시작", color: SERIES[x.i % SERIES.length], values: x.first.items }] : [{ name: "처음", color: "#B7AFA3", values: x.first.items }, { name: "최근", color: SERIES[x.i % SERIES.length], values: x.last.items }] })}`).join("")}</div>` : ""}`;
}
function evalSummary(fam, d) {
  const cell = (m, p, kind, bands) => {
    const e = d.evals.find(x => x.kind === kind && x.point === p.key && x.memberId === m.id);
    if (!e) return "<td class='muted'>-</td>";
    return `<td><b>${e.total}</b><div class="muted">${kind === "FAM" ? "평균 " + Number(e.avg).toFixed(1) : band(bands, e.total)}</div>${kind === "PHQ9" && Number(e.items[8]) > 0 ? '<div class="red">9번 응답</div>' : ""}</td>`;
  };
  const table = (kind, label, bands) => `<h3>${label}</h3><table><tr><th>구성원</th>${EVAL_POINTS.map(p => `<th>${p.name.replace(" 평가", "")}</th>`).join("")}</tr>${(fam.members || []).map(m => `<tr><td>${esc(m.alias)}</td>${EVAL_POINTS.map(p => cell(m, p, kind, bands)).join("")}</tr>`).join("")}</table>`;
  return `<div class="card"><h2>평가 결과</h2>${table("PHQ9", "PHQ-9 (우울, 0~27)", PHQ9_BANDS)}${table("GAD7", "GAD-7 (불안, 0~21)", GAD7_BANDS)}${table("FAM", "가족기능 자체 평가 (10~50, 높을수록 좋음)")}</div>`;
}
function completion(fam, d) {
  const done = d.sessions.filter(s => s.status === "done").length;
  const start = fam.startDate, end = todayIso() < addDays(start, 364) ? todayIso() : addDays(start, 364);
  const months = []; let y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7));
  while (`${y}-${String(m).padStart(2, "0")}` <= end.slice(0, 7)) { months.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } }
  const per = (fam.members || []).map(mem => {
    const subs = d.homework.filter(h => h.forMember === mem.id && h.submission && h.submission.submittedAt);
    const met = months.filter(mo => subs.some(h => String(h.submission.submittedAt).slice(0, 7) === mo)).length;
    return { mem, met, total: months.length };
  });
  return { done, per, ok: done >= 16 && per.every(p => p.met >= p.total) };
}
function familyInfo(fid, fam, d) {
  const c = completion(fam, d);
  return `<div class="card"><h2>가족 정보</h2><div class="item"><div>관리 번호</div><b class="code">${esc(fam.code || "-")}</b></div><div class="item"><div>프로그램</div><b>${esc(programOf(fam.program).name)}</b></div><div class="item"><div>회기 일정</div><b>${meet(fam)}</b></div></div>${scheduleEditor(fam, d)}${memberEditor(fam, fid)}<div class="card"><h2>구성원과 초대 코드</h2><p class="muted">구성원마다 코드를 전달하면, 그 사람만 자기 과제와 일정을 볼 수 있어요.</p>
    ${(fam.members || []).map(m => { const inv = d.invites.find(i => i.memberId === m.id && i.active); return `<div class="item"><div><b>${esc(m.alias)}</b> ${m.role ? `<span class="pill gray">${esc(m.role)}</span> ` : ""}<span class="pill">${esc(m.focus)}</span><div class="muted">초대 코드: <b class="code">${inv ? esc(inv.id) : "없음"}</b></div>${contactLinks(contactsOf(fid)[m.id])}</div>${inv ? `<div class="row" style="gap:6px"><button data-copy="${esc(inv.id)}">복사</button><button class="primary" style="margin-top:0" data-sendinv="${esc(inv.id)}" data-who="${esc(m.alias)}" data-mid="${esc(m.id)}">📤 보내기</button></div>` : `<button data-newinv="${esc(m.id)}">발급</button>`}</div>`; }).join("")}</div>
    ${contractCard(fid, fam)}
    <div class="card"><h2>수료 조건</h2><p class="muted">16주 이상 진행 + 구성원별 매월 과제 1회 이상 제출 (계약서 제3조 5항)</p>
      <div class="item"><div>완료한 회기</div><b>${c.done} / 16주 ${c.done >= 16 ? "✓" : ""}</b></div>
      ${c.per.map(p => `<div class="item"><div>${esc(p.mem.alias)} 과제 제출한 달</div><b>${p.met} / ${p.total}개월 ${p.met >= p.total && p.total ? "✓" : ""}</b></div>`).join("")}
      <p class="${c.ok ? "green" : "muted"}">${c.ok ? "수료 조건을 충족했어요." : "아직 수료 조건을 채우는 중이에요."}</p></div>
    <div class="card"><h2>가족 관리</h2><div class="row wrap"><button id="close">${fam.status === "closed" ? "종결 취소" : "종결 처리"}</button></div>${DEL_BTN("delFam", "이 가족 삭제 (회기 · 기록 · 과제 · 평가 모두)")}</div>`;
}
function bindFamilyInfo(fid, fam, d) {
  const co = $("#ctOpen"); if (co) co.onclick = () => { location.hash = `#fam/${fid}/contract`; };
  bindScheduleEditor(fid, fam, d); bindMemberEditor(fid, fam);
  document.querySelectorAll("[data-sendinv]").forEach(b => b.onclick = async () => {
    let MR; try { MR = await loadReader(); } catch (e) { return toast(e.message); }
    const url = /^https?:/.test(location.href) && !/localhost|app\.test/.test(location.host) ? location.origin + location.pathname : "https://maummd.github.io/maummd/";
    MR.send({ title: `${b.dataset.who}님께 초대 코드 보내기`, subject: "마음엠디 가족 프로그램 초대", text: `[마음엠디] ${b.dataset.who}님, 가족 프로그램에 초대합니다.\n1) 아래 주소를 누르세요 (초대 코드가 자동으로 들어가요)\n2) [처음이에요 (가입)] → 이메일 · 비밀번호를 정하고 [가입하기]\n3) 별칭을 적고 [연결하기]\n초대 코드: ${b.dataset.sendinv}\n※ 카카오톡 · 문자 안에서 가입이 안 되면 ⋮ → ‘다른 브라우저로 열기’`, link: url + "?code=" + b.dataset.sendinv, num: (contactsOf(fid)[b.dataset.mid] || {}).phone || "", email: (contactsOf(fid)[b.dataset.mid] || {}).email || "" });
  });
  document.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast("초대 코드를 복사했어요"); } catch (e) { toast("코드를 길게 눌러 복사해 주세요"); } });
  document.querySelectorAll("[data-newinv]").forEach(b => b.onclick = () => act(() => store.put("invites/" + rid(), { familyId: fid, memberId: b.dataset.newinv, active: true, createdAt: new Date().toISOString() }), "초대 코드를 발급했어요"));
  $("#close").onclick = () => act(() => store.set("families/" + fid, { status: fam.status === "closed" ? "active" : "closed" }), "저장했어요");
  $("#delFam").onclick = async () => {
    if (!await confirmDel(`‘${fam.alias}’ 가족을 삭제할까요?`, `회기 ${d.sessions.length}개 · 상담 기록 · 과제 ${d.homework.length}개 · 평가 ${d.evals.length}개 · 초대 코드가 모두 지워져요. 되돌릴 수 없어요. 보관이 필요하면 먼저 현황 탭에서 문서를 내려받아 두세요.`)) return;
    const paths = [...d.sessions.map(x => `families/${fid}/sessions/${x.id || x.week}`), ...Object.keys(d.notes || {}).map(k => `families/${fid}/notes/${k}`), ...d.homework.map(x => `families/${fid}/homework/${x.id}`), ...d.evals.map(x => `families/${fid}/evals/${x.id}`), ...(d.invites || []).map(x => `invites/${x.id}`)];
    await act(async () => { for (const p of paths) await store.del(p); await store.del("families/" + fid); }, "가족을 삭제했어요");
    location.hash = "#families";
  };
}

// 이미 진행한 회기 한꺼번에 완료 처리
function pastEditor(fam, d) {
  const t = todayIso(), past = d.sessions.filter(x => x.date <= t && (x.status === "planned" || x.status === "moved")).sort((a, b) => a.week - b.week);
  if (!past.length) return "";
  return `<div class="card warn"><div class="spread"><h2 style="margin:0">지난 회기 정리</h2><span class="pill">${past.length}회기</span></div>
    <p class="muted">날짜가 지났는데 아직 '예정'인 회기예요. 진행한 회기를 골라 한 번에 완료 처리하세요.</p>
    <div class="row wrap"><button class="btn small" id="pAll">모두 선택</button><button class="btn small" id="pNone">모두 해제</button></div>
    <div class="pastlist">${past.map(x => `<label class="chk pastrow"><input type="checkbox" data-pw="${x.week}" checked><span><b>${x.week}주차</b> ${fmtShort(x.date)} (${wd(x.date)}) · ${esc(x.topic)}</span></label>`).join("")}</div>
    <div class="row wrap"><label style="flex:1">처리<select id="pStatus"><option value="done">완료</option><option value="absent">불참</option></select></label></div>
    <label class="chk"><input type="checkbox" id="pAtt" checked> 완료 회기는 구성원 모두 출석으로 표시</label>
    <button class="primary block" id="pSave">선택한 회기 처리하기</button></div>`;
}
function bindPastEditor(fid, fam, d) {
  if (!$("#pSave")) return;
  const boxes = () => Array.from(document.querySelectorAll("[data-pw]"));
  $("#pAll").onclick = () => boxes().forEach(b => { b.checked = true; });
  $("#pNone").onclick = () => boxes().forEach(b => { b.checked = false; });
  $("#pSave").onclick = () => {
    const weeks = boxes().filter(b => b.checked).map(b => Number(b.dataset.pw)), st = $("#pStatus").value, all = (fam.members || []).map(m => m.id);
    if (!weeks.length) return toast("처리할 회기를 골라 주세요");
    const ops = weeks.map(wk => { const x = { ...d.sessions.find(y => y.week === wk) }; delete x.id; x.status = st; if (st === "done" && $("#pAtt").checked && !(x.attendance || []).length) x.attendance = all; if (st === "absent") x.attendance = []; return [`families/${fid}/sessions/${wk}`, x]; });
    act(() => store.batch(ops), `${weeks.length}개 회기를 ${st === "done" ? "완료" : "불참"}로 처리했어요`);
  };
}

// 회기 일정 바꾸기: 요일 · 시간 · 적용 시작 주차
function scheduleEditor(fam, d) {
  const t = todayIso(), nextS = d.sessions.filter(x => x.status === "planned" && x.date >= t).sort((a, b) => a.week - b.week)[0];
  const from = nextS ? nextS.week : 1, base = nextS ? nextS.date : fam.startDate;
  return `<div class="card"><h2>회기 일정 바꾸기</h2><p class="muted">요일이나 시간을 바꾸면 고른 주차부터 끝까지 예정 회기의 날짜가 다시 잡혀요. 이미 완료 · 불참으로 기록한 회기는 그대로 둬요.</p>
    <label>가족 별칭</label><div class="row"><input id="eAlias" maxlength="20" value="${esc(fam.alias)}"><button class="dice" id="eDice" aria-label="새 별칭">🎲</button></div>
    <div class="row"><label style="flex:1">적용 시작 주차<select id="eFrom">${d.sessions.map(x => `<option value="${x.week}"${x.week === from ? " selected" : ""}>${x.week}주차 (${fmtShort(x.date)})</option>`).join("")}</select></label>
    <label style="flex:1">새 첫 날짜<input id="eDate" type="date" value="${base}"></label></div>
    <div class="row"><label style="flex:1">상담 시간<input id="eTime" type="time" value="${esc(fam.time || "")}"></label><label style="flex:1">간격<select id="eGap"><option value="7">매주</option><option value="14">격주</option></select></label></div>
    <p class="muted" id="ePrev"></p>
    <button class="primary block" id="eSave">일정 저장</button></div>`;
}
function bindScheduleEditor(fid, fam, d) {
  const prev = () => { const v = $("#eDate").value, f = Number($("#eFrom").value), gap = Number($("#eGap").value), last = d.sessions.length;
    $("#ePrev").textContent = /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${f}주차부터 ${gap === 7 ? "매주" : "격주"} ${wd(v)}요일 → 마지막 ${last}주차는 ${fmt(addDays(v, gap * (last - f)))}` : ""; };
  ["eDate", "eFrom", "eGap"].forEach(k => { $("#" + k).onchange = $("#" + k).oninput = prev; }); prev();
  $("#eDice").onclick = () => { $("#eAlias").value = randomAlias("family"); };
  $("#eSave").onclick = () => {
    const v = $("#eDate").value, f = Number($("#eFrom").value), gap = Number($("#eGap").value), alias = $("#eAlias").value.trim(), time = $("#eTime").value;
    if (!alias) return toast("가족 별칭을 입력해 주세요");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return toast("새 첫 날짜를 골라 주세요");
    const fs = d.sessions.find(x => x.week === f), changed = !fs || fs.date !== v || gap !== 7;
    const ops = [];
    if (changed) d.sessions.filter(x => x.week >= f && x.status !== "done" && x.status !== "absent").forEach(x => { const o = { ...x, date: addDays(v, gap * (x.week - f)) }; delete o.id; ops.push([`families/${fid}/sessions/${x.week}`, o]); });
    const info = { ...fam, alias, time, meetDay: weekday(v), startDate: changed ? addDays(v, -7 * (f - 1)) : fam.startDate };
    delete info.id; ops.push(["families/" + fid, info]);
    act(() => store.batch(ops), changed ? `일정을 바꿨어요 (${ops.length - 1}개 회기)` : "저장했어요");
  };
}

// 구성원 연락처: 가족 구성원은 볼 수 없고 상담자만 보는 notes/contacts 문서에 저장해요
const contactsOf = fid => ((famData(fid).notes || {}).contacts || {}).m || {};
const digits = v => String(v || "").replace(/[^\d+]/g, "");
function contactLinks(c) {
  if (!c || !(c.phone || c.email)) return "";
  return `<div class="ctl">${c.phone ? `<a href="tel:${digits(c.phone)}">📞 ${esc(c.phone)}</a><a href="sms:${digits(c.phone)}">💬 문자</a>` : ""}${c.email ? `<a href="mailto:${esc(c.email)}">📧 ${esc(c.email)}</a>` : ""}</div>`;
}
// 구성원 수정 · 추가
function memberEditor(fam, fid) {
  const ct = fid ? contactsOf(fid) : {};
  return `<div class="card"><h2>구성원 수정</h2><p class="muted">별칭 · 역할 · 초점을 바꾸거나 구성원을 추가할 수 있어요. 새 구성원은 초대 코드가 바로 발급돼요.</p>
    ${(fam.members || []).map((m, i) => `<div class="mem2" data-mi="${i}"><div class="row"><span class="avatar" style="background:${SERIES[i % SERIES.length]}">${esc(m.alias.slice(0, 1))}</span><input data-mf="alias" maxlength="12" value="${esc(m.alias)}"><button class="dice" data-mdice="${i}">🎲</button><button type="button" data-mdel="${i}" title="구성원 지우기" style="flex:none;min-width:40px;margin:0;padding:6px 9px;background:#FFF4F2;border-color:#F2C9C3">🗑️</button></div>
      <div class="row"><select data-mf="role">${ROLES.map(o => `<option${o === m.role ? " selected" : ""}>${o}</option>`).join("")}</select><select data-mf="focus">${FOCUSES.map(o => `<option${o === m.focus ? " selected" : ""}>${o}</option>`).join("")}</select></div>
      <div class="row"><input data-mf="phone" type="tel" inputmode="tel" placeholder="📞 휴대폰" value="${esc((ct[m.id] || {}).phone || "")}"><input data-mf="email" type="email" inputmode="email" placeholder="📧 이메일" value="${esc((ct[m.id] || {}).email || "")}"></div></div>`).join("")}
    <p class="muted" style="font-size:12.5px">🔒 연락처는 상담자만 볼 수 있어요. 가족 구성원 화면에는 나오지 않아요.</p>
    <div class="row wrap"><button id="mAdd"${(fam.members || []).length >= 8 ? " disabled" : ""}>+ 구성원 추가</button><button class="primary" id="mSave" style="margin-top:0">구성원 저장</button></div></div>`;
}
function bindMemberEditor(fid, fam) {
  const read = () => Array.from(document.querySelectorAll("[data-mi]")).map(row => { const m = (fam.members || [])[Number(row.dataset.mi)]; const g = k => row.querySelector(`[data-mf="${k}"]`).value.trim(); return { ...m, alias: g("alias"), role: g("role"), focus: g("focus"), _phone: g("phone"), _email: g("email") }; });
  const strip = ms => ms.map(({ _phone, _email, ...m }) => m);
  const ctOps = ms => { const m = {}; ms.forEach(x => { if (x._phone || x._email) m[x.id] = { phone: x._phone || "", email: x._email || "" }; }); return [`families/${fid}/notes/contacts`, { kind: "contacts", m, updatedAt: new Date().toISOString() }]; };
  document.querySelectorAll("[data-mdice]").forEach(b => b.onclick = () => { const row = b.closest("[data-mi]"), inp = row.querySelector('[data-mf="alias"]'); inp.value = randomAlias("member", read().map(m => m.alias)); row.querySelector(".avatar").textContent = inp.value.slice(0, 1); });
  const save = (extra = []) => {
    const all = read().concat(extra), members = strip(all);
    if (members.some(m => !m.alias)) return toast("별칭을 비워 둘 수 없어요");
    if (new Set(members.map(m => m.alias)).size !== members.length) return toast("구성원 별칭이 겹쳐요");
    const info = { ...fam, members }; delete info.id;
    const ops = [["families/" + fid, info], ctOps(all)];
    extra.forEach(m => ops.push(["invites/" + rid(), { familyId: fid, memberId: m.id, active: true, createdAt: new Date().toISOString() }]));
    return act(() => store.batch(ops), extra.length ? "구성원을 추가하고 초대 코드를 발급했어요" : "구성원을 저장했어요");
  };
  $("#mSave").onclick = () => save();
  document.querySelectorAll("[data-mdel]").forEach(b => b.onclick = async () => {
    const row = b.closest("[data-mi]"), m = (fam.members || [])[Number(row.dataset.mi)];
    if (document.querySelectorAll("[data-mi]").length <= 1) return toast("구성원이 한 명은 있어야 해요");
    if (!await confirmDel(`‘${m.alias}’ 구성원을 지울까요?`, "이 구성원의 초대 코드도 함께 막혀요. 지난 과제 · 평가 기록은 남아요.")) return;
    row.remove();
    const left = read(), info = { ...fam, members: strip(left) }; delete info.id;
    const ops = [["families/" + fid, info], ctOps(left)];
    (famData(fid).invites || []).filter(i => i.memberId === m.id && i.active).forEach(i => { const x = { ...i, active: false }; delete x.id; ops.push(["invites/" + i.id, x]); });
    act(() => store.batch(ops), "구성원을 지웠어요");
  });
  $("#mAdd").onclick = () => save([{ id: "m" + ((fam.members || []).length + 1) + rid(3).toLowerCase(), alias: randomAlias("member", read().map(m => m.alias)), role: "자녀", focus: "의사소통" }]);
}

// ---------- 상담자: 회기 상세 ----------
function renderSession(fid, w) {
  watchFamily(fid);
  const d = famData(fid), fam = d.info, s = d.sessions.find(x => x.week === w);
  if (!fam || !s) return shell("불러오는 중", '<p class="muted">회기를 불러오고 있어요…</p>', { back: `#fam/${fid}` });
  const n = d.notes[String(w)] || {}, p = phaseOf(w, fam);
  const evalP = EVAL_POINTS.find(e => e.week === w);
  shell(`${w}주차 · ${fmtShort(s.date)} (${wd(s.date)})`, `
    <div class="card"><div class="row">${phaseIcon(p.n, 36)}<span class="pill" style="background:${p.color};color:#fff">${esc(p.name)}</span></div>
      ${evalP ? `<a class="alert blue" href="#fam/${fid}/eval">${evalP.name} 회기예요 — 평가 입력하기</a>` : ""}
      <label>주제<input id="topic" value="${esc(s.topic)}"></label>
      <label>회기 목표<textarea id="goal" rows="2">${esc(s.goal)}</textarea></label>
      <label>상태<select id="status">${[["planned", "예정"], ["done", "완료"], ["absent", "불참"], ["moved", "일정 변경"]].map(([k, v]) => `<option value="${k}"${s.status === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
      <div class="row"><label style="flex:1.4">날짜<input id="date" type="date" value="${esc(s.date)}"></label><label style="flex:1">시간<input id="time" type="time" value="${esc(s.time || fam.time || "")}"></label></div>
      <label class="chk"><input type="checkbox" id="shiftAfter"> 날짜를 바꾸면 이후 예정 회기도 같은 만큼 밀기</label>
      <div class="lbl">출석</div><div class="row wrap">${(fam.members || []).map(m => `<label class="chk"><input type="checkbox" data-att="${m.id}"${(s.attendance || []).includes(m.id) ? " checked" : ""}> ${esc(m.alias)}</label>`).join("")}</div>
      <button class="primary" id="saveS">회기 저장</button></div>
    <div class="card"><h2>상담 기록 <span class="muted">(상담자만 볼 수 있어요)</span></h2>
      <label>S · 주관적 호소<textarea id="nS" rows="3">${esc(n.s)}</textarea></label>
      <label>O · 관찰<textarea id="nO" rows="3">${esc(n.o)}</textarea></label>
      <label>A · 평가<textarea id="nA" rows="3">${esc(n.a)}</textarea></label>
      <label>P · 계획<textarea id="nP" rows="3">${esc(n.p)}</textarea></label>
      ${window.MScan ? '<button class="small" id="scanN" style="margin:4px 0 8px">📷 활동지 · 생각기록지 스캔 → S에 넣기</button>' : ""}
      ${window.MAI ? '<button class="small" id="aiSoap" style="margin:4px 0 8px">🤖 AI로 SOAP 다듬기 · 다음 회기 제안</button>' : ""}
      <label class="chk"><input type="checkbox" id="risk"${n.risk ? " checked" : ""}> 안전 관련 확인이 필요한 내용이 있었어요</label>
      <div class="row wrap" style="align-items:center;gap:8px"><button class="primary" id="saveN">기록 저장</button><span class="muted" id="asSt" style="font-size:13px">✍️ 적으면 2초 뒤 자동 저장돼요</span></div></div>
    <div class="card"><h2>🎙 녹취 · 질적분석 <span class="muted">(상담자만)</span></h2>
      <p class="muted">상담을 녹음하거나 음성 파일을 올리면 화자별로 받아쓰고, 주제 분석(코딩 → 범주 → 주제) 보고서를 만들어요. 녹음 파일은 서버에 저장하지 않아요.</p>
      ${window.MAI ? '<div class="row wrap"><button class="small" id="recA">🎙 녹음 · 음성 파일 받아쓰기</button><button class="small" id="qualA">🔎 AI 질적분석</button></div>' : ""}
      <label>녹취록 · 면담 메모<textarea id="nTx" rows="6" placeholder="받아쓴 글이 여기에 들어가요. 직접 적거나 붙여 넣어도 돼요.">${esc(n.tx || "")}</textarea></label>
      ${n.qual ? `<div class="lbl">저장된 질적분석 <span class="muted">${esc(fmt((n.qualAt || "").slice(0, 10)))}</span></div><div class="note" style="max-height:220px;overflow:auto;white-space:pre-wrap;font-size:13px">${esc(n.qual)}</div><div class="row wrap"><button class="small" id="qualDl">📥 질적분석 내려받기 · 공유</button></div>` : ""}
      <button class="primary" id="saveTx">녹취록 저장</button></div>
    <div class="card"><h2>이번 주 과제 내기</h2>
      <label>과제 제목<input id="hwT" value="${esc(s.hwTitle)}"></label>
      <label>유형<select id="hwY">${Object.entries(HW_TYPES).map(([k, v]) => `<option value="${k}"${s.hwType === k ? " selected" : ""}>${v.name}</option>`).join("")}</select></label>
      <label>안내<textarea id="hwI" rows="2" placeholder="과제 방법을 간단히 적어 주세요"></textarea></label>
      <div class="lbl">받는 사람</div><div class="row wrap">${(fam.members || []).map(m => `<label class="chk"><input type="checkbox" data-to="${m.id}" checked> ${esc(m.alias)}</label>`).join("")}</div>
      <button class="primary" id="giveHw">과제 보내기</button>
      ${d.homework.filter(h => h.week === w).map(h => `<a class="item" href="#fam/${fid}/h/${h.id}"><div>${esc(memberName(fam, h.forMember))} · ${esc(h.title)}</div><span class="st ${h.feedback ? "done" : h.submission ? "moved" : "planned"}">${h.feedback ? "피드백 완료" : h.submission ? "제출됨" : "미제출"}</span></a>`).join("")}</div>${DEL_BTN("delS", "이 회기 지우기 (일정 · 상담 기록)")}`, { back: `#fam/${fid}` });
  $("#delS").onclick = async () => {
    if (!await confirmDel(`${w}주차 회기를 지울까요?`, "회기 일정과 이 회기 상담 기록(SOAP)이 휴지통으로 가요. 회기 탭 아래 ‘🗑️ 지운 회기’에서 되살릴 수 있어요. 과제는 남아요.")) return;
    await act(async () => {
      const tr = ((d.notes || {}).trash || {}).items || [], ss = { ...s }; delete ss.id;
      await store.set(`families/${fid}/notes/trash`, { kind: "trash", items: [...tr.filter(x => x.w !== w), { w, session: ss, note: (d.notes || {})[w] || null, at: new Date().toISOString() }].slice(-30) });
      await store.del(`families/${fid}/notes/${w}`); await store.del(`families/${fid}/sessions/${s.id || w}`);
    }, `${w}주차 회기를 휴지통으로 옮겼어요`);
    location.hash = `#fam/${fid}`;
  };
  $("#saveS").onclick = () => {
    const nd = $("#date").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nd)) return toast("날짜를 골라 주세요");
    const delta = days(nd) - days(s.date), shift = $("#shiftAfter").checked && delta !== 0;
    const ops = [[`families/${fid}/sessions/${w}`, { ...s, id: undefined, topic: $("#topic").value.trim(), goal: $("#goal").value.trim(), status: $("#status").value, date: nd, time: $("#time").value,
      attendance: Array.from(document.querySelectorAll("[data-att]")).filter(x => x.checked).map(x => x.dataset.att) }]];
    if (shift) d.sessions.filter(x => x.week > w && x.status === "planned").forEach(x => ops.push([`families/${fid}/sessions/${x.week}`, { ...x, id: undefined, date: addDays(x.date, delta) }]));
    ops.forEach(o => delete o[1].id);
    act(() => store.batch(ops), shift ? `회기와 이후 ${ops.length - 1}개 회기 날짜를 옮겼어요` : "회기를 저장했어요");
  };
  const scanN = $("#scanN");
  if (scanN) scanN.onclick = () => MScan.open({ app: "maummd", color: "#2F6B5E", forms: ["thought", "free"], who: (fam.members || []).map(m => ({ id: m.id, name: m.alias })), whoLabel: "구성원", applyLabel: "기록에 넣기", doneMsg: "S 칸에 넣었어요 — 확인한 뒤 기록을 저장해 주세요",
    onSave: rec => { const t = $("#nS"); const body = rec.fields ? Object.entries(rec.fields).filter(([, v]) => String(v).trim()).map(([k, v]) => (Object.keys(rec.fields).length > 1 ? `· ${k}: ` : "") + String(v).trim()).join("\n") : `총점 ${rec.total}${rec.band ? " (" + rec.band + ")" : ""}`; t.value = (t.value.trim() ? t.value.trim() + "\n\n" : "") + `[${rec.name}${rec.who ? " · " + rec.who.name : ""}]\n` + body + (rec.memo ? "\n메모: " + rec.memo : ""); } });
  const aiS = $("#aiSoap"); if (aiS) aiS.onclick = () => MAI.panel({ title: `${w}주차 SOAP 다듬기`, color: "#2F6B5E", intro: "적어 둔 메모를 SOAP 형식으로 다듬고, 다음 회기 제안을 붙여요. 별칭 외 이름 · 연락처는 가려요.", useLabel: "기록 칸에 넣기",
    build: () => { const t = ["S", "O", "A", "P"].map(k => `${k}: ${$("#n" + k).value}`).join("\n"); if (!t.replace(/[SOAP]:\s*/g, "").trim()) return { empty: "S · O · A · P 중 한 칸이라도 메모를 먼저 적어 주세요." };
      return { prompt: `CBT 가족치료 ${w}주차 회기 기록입니다. 회기 주제: ${s.topic || ""} / 목표: ${s.goal || ""} / 과제: ${s.hwTitle || ""}\n\n${t}\n\n1) 위 메모를 전문적인 SOAP 기록으로 다듬어 'S:', 'O:', 'A:', 'P:' 네 줄 머리말로 출력 (없는 내용은 지어내지 말고 '-')\n2) 그 아래 '---' 줄 다음에 다음 회기 제안 3가지와 확인할 위험 신호`, names: [] }; },
    onUse: text => { const main = text.split(/\n-{3,}\n/)[0], got = {};
      ["S", "O", "A", "P"].forEach(k => { const m = main.match(new RegExp("(?:^|\\n)[#>\\s]*\\**" + k + "\\**\\s*(?:\\([^)]*\\))?\\s*[:：·]\\**\\s*([\\s\\S]*?)(?=\\n[#>\\s]*\\**[SOAP]\\**\\s*(?:\\([^)]*\\))?\\s*[:：·]|$)")); if (m && m[1].trim() && m[1].trim() !== "-") got[k.toLowerCase()] = m[1].replace(/\\*\\*/g, "").trim(); });
      if (!Object.keys(got).length) { toast("AI 답에서 S · O · A · P를 찾지 못했어요 — [복사]로 붙여 넣어 주세요"); return; }
      // 화면에 기록 칸이 있으면 채우고, 화면이 바뀌었어도 이 회기 기록에 바로 저장해요
      const cur = {}; ["s", "o", "a", "p"].forEach(k => { const el = $("#n" + k.toUpperCase()); if (got[k] != null && el) el.value = got[k]; cur[k] = got[k] != null ? got[k] : (el ? el.value : (n[k] || "")); });
      act(() => store.set(`families/${fid}/notes/${w}`, { week: w, ...cur, updatedAt: new Date().toISOString() }), `${w}주차 기록 칸에 넣고 저장했어요`); } });
  // 🎙 녹취 · 질적분석
  const aliases = (fam.members || []).map(m => m.alias).filter(Boolean);
  const qualRun = (txt) => MAI.panel({ title: `${w}주차 상담 질적분석`, color: "#2F6B5E", intro: "녹취록 · 기록을 주제 분석해요. 결과는 📥 저장 · 공유로 PDF · 워드로 받을 수 있어요.", useLabel: "이 회기 기록에 저장",
    build: () => { const v = id => { const e = $(id); return e ? e.value : ""; }, t = (txt || v("#nTx") || n.tx || "").trim(), soap = ["S", "O", "A", "P"].map(k => `${k}: ${v("#n" + k) || n[k.toLowerCase()] || ""}`).join("\n");
      if (!t && !soap.replace(/[SOAP]:\s*/g, "").trim()) return { empty: "녹취록이나 S · O · A · P 메모를 먼저 넣어 주세요." };
      return { extra: { maxTokens: 8192 }, prompt: MAI.qualPrompt(`[회기 정보] CBT 가족치료 ${w}주차 · 주제: ${s.topic || ""} · 목표: ${s.goal || ""} · 구성원(별칭): ${aliases.join(", ")}\n[상담자 SOAP 메모]\n${soap}\n[녹취록]\n${t.slice(0, 60000) || "(없음)"}`, "CBT 가족치료 회기") }; },
    onUse: text => act(() => store.set(`families/${fid}/notes/${w}`, { week: w, ...($("#nTx") ? { tx: $("#nTx").value } : {}), qual: text, qualAt: new Date().toISOString() }), "질적분석을 이 회기 기록에 저장했어요") });
  const recA = $("#recA"); if (recA) recA.onclick = () => MAI.audio({ title: `${w}주차 상담 녹음 받아쓰기`, color: "#2F6B5E", kind: "가족상담", speakers: "상담자, " + (aliases.length ? aliases.join(", ") : "내담자1, 내담자2"), useLabel: "녹취록 칸에 넣기",
    onText: t => { const x = $("#nTx"), all = ((x ? x.value : (n.tx || "")).trim() ? (x ? x.value : n.tx).trim() + "\n\n" : "") + t; if (x) x.value = all; act(() => store.set(`families/${fid}/notes/${w}`, { week: w, tx: all, updatedAt: new Date().toISOString() }), "녹취록 칸에 넣고 저장했어요"); },
    onAnalyze: t => { const x = $("#nTx"), all = ((x ? x.value : (n.tx || "")).trim() ? (x ? x.value : n.tx).trim() + "\n\n" : "") + t; if (x) x.value = all; store.set(`families/${fid}/notes/${w}`, { week: w, tx: all, updatedAt: new Date().toISOString() }).catch(() => {}); qualRun(all); } });
  const qualA = $("#qualA"); if (qualA) qualA.onclick = () => qualRun();
  const qualDl = $("#qualDl"); if (qualDl) qualDl.onclick = () => MAI.exportText(`${fam.alias} ${w}주차 상담 질적분석`, n.qual, "#2F6B5E");
  $("#saveTx").onclick = () => act(() => store.set(`families/${fid}/notes/${w}`, { week: w, tx: $("#nTx").value, updatedAt: new Date().toISOString() }), "녹취록을 저장했어요");
  $("#saveN").onclick = () => act(() => store.set(`families/${fid}/notes/${w}`, { week: w, s: $("#nS").value, o: $("#nO").value, a: $("#nA").value, p: $("#nP").value, risk: $("#risk").checked, updatedAt: new Date().toISOString() }).then(r => { try { localStorage.removeItem(`mmd-draft:${fid}:${w}`); } catch (e) { /* */ } return r; }), "상담 기록을 저장했어요");
  // ✍️ 자동 저장: 입력을 멈추면 2초 뒤 이 회기 기록에 저장하고, 그 사이엔 휴대폰에 임시 보관해요 (앱이 꺼져도 되살림)
  {
    const AS = `mmd-draft:${fid}:${w}`, st = m => { const e = $("#asSt"); if (e) e.textContent = m; };
    const F = { s: "#nS", o: "#nO", a: "#nA", p: "#nP", tx: "#nTx" };
    const grab = () => { const o = {}; Object.entries(F).forEach(([k, id]) => { const e = $(id); if (e) o[k] = e.value; }); const r = $("#risk"); if (r) o.risk = r.checked; return o; };
    try { const dr = JSON.parse(localStorage.getItem(AS) || "null");
      if (dr && dr.at > (n.updatedAt || n.qualAt || "")) { let got = 0; Object.entries(F).forEach(([k, id]) => { const e = $(id); if (e && dr.v[k] != null && dr.v[k] !== (n[k] || "")) { e.value = dr.v[k]; got++; } }); if (got) st("↩️ 저장 안 된 메모를 되살렸어요 — 곧 자동 저장돼요"); }
    } catch (e) { /* */ }
    let tm = null;
    const queue = () => { try { localStorage.setItem(AS, JSON.stringify({ at: new Date().toISOString(), v: grab() })); } catch (e) { /* */ } st("✏️ 적는 중… (휴대폰에 임시 보관)"); clearTimeout(tm);
      tm = setTimeout(() => store.set(`families/${fid}/notes/${w}`, { week: w, ...grab(), updatedAt: new Date().toISOString() }).then(() => { try { localStorage.removeItem(AS); } catch (e) { /* */ } const d = new Date(); st(`✓ 자동 저장됨 ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`); }, () => st("⚠️ 자동 저장 실패 — 휴대폰에 임시 보관 중이에요. [기록 저장]을 눌러 주세요")), 2000); };
    Object.values(F).forEach(id => { const e = $(id); if (e) e.addEventListener("input", queue); }); const r = $("#risk"); if (r) r.addEventListener("change", queue);
    if (st && document.querySelector("#asSt") && /되살렸/.test($("#asSt").textContent)) queue();
  }
  $("#giveHw").onclick = async () => {
    const to = Array.from(document.querySelectorAll("[data-to]")).filter(x => x.checked).map(x => x.dataset.to);
    const title = $("#hwT").value.trim();
    if (!title) return toast("과제 제목을 입력해 주세요");
    if (!to.length) return toast("받는 사람을 골라 주세요");
    await act(async () => { for (const m of to) await store.put(`families/${fid}/homework/h${Date.now().toString(36)}${rid(4).toLowerCase()}`, { week: w, title, type: $("#hwY").value, instructions: $("#hwI").value.trim(), forMember: m, assignedAt: new Date().toISOString(), submission: null, feedback: "" }); }, `과제를 ${to.length}명에게 보냈어요`);
  };
}

// ---------- 과제 (상담자 · 내담자 공통) ----------
function renderHomework(fid, hid) {
  watchFamily(fid);
  const d = famData(fid), fam = d.info || {}, h = d.homework.find(x => x.id === hid);
  const back = S.user.role === "counselor" ? `#fam/${fid}/hw` : "#home";
  if (!h) return shell("과제", '<p class="muted">과제를 불러오고 있어요…</p>', { back });
  const type = HW_TYPES[h.type] || HW_TYPES.free, sub = h.submission || {};
  const isClient = S.user.role === "client";
  const form = type.fields.map(([k, label]) => isClient && !h.feedback
    ? `<label>${label}<textarea data-k="${k}" rows="3">${esc(sub[k])}</textarea></label>`
    : `<div class="lbl">${label}</div><p class="answer">${esc(sub[k]) || '<span class="muted">-</span>'}</p>`).join("");
  shell(h.title, `<div class="card"><p class="muted">${h.week}주차 · ${esc(memberName(fam, h.forMember))} · ${type.name}</p>${h.instructions ? `<p>${esc(h.instructions)}</p>` : ""}</div>
    <div class="card"><h2>${isClient ? (h.feedback ? "내가 쓴 내용" : "작성하기") : "제출 내용"}</h2>${h.submission || isClient ? form : '<p class="muted">아직 제출하지 않았어요.</p>'}
      ${isClient && !h.feedback && window.MScan ? '<button class="small" id="scanHw" style="margin:2px 0 10px">📷 종이에 쓴 과제 사진으로 채우기</button>' : ""}
      ${isClient && !h.feedback ? '<button class="primary" id="submit">제출하기</button><p class="muted">제출한 뒤에도 피드백을 받기 전까지 고칠 수 있어요.</p>' : ""}
      ${sub.submittedAt ? `<p class="muted">제출: ${fmt(String(sub.submittedAt).slice(0, 10))}</p>` : ""}</div>
    <div class="card"><h2>선생님 피드백</h2>${S.user.role === "counselor" ? `<textarea id="fb" rows="4" placeholder="서면 피드백을 적어 주세요">${esc(h.feedback)}</textarea><button class="primary" id="saveFb">피드백 저장</button>${DEL_BTN("delHw", "이 과제 지우기")}` : (h.feedback ? `<p class="answer">${esc(h.feedback)}</p>` : '<p class="muted">피드백을 기다리고 있어요.</p>')}</div>`, { back });
  const dh = $("#delHw");
  if (dh) dh.onclick = async () => {
    if (!await confirmDel(`‘${h.title}’ 과제를 지울까요?`, "제출 내용과 피드백도 함께 지워져요. 되돌릴 수 없어요.")) return;
    await act(() => store.del(`families/${fid}/homework/${hid}`), "과제를 지웠어요");
    location.hash = `#fam/${fid}/hw`;
  };
  const sc = $("#scanHw");
  if (sc) sc.onclick = () => MScan.scan({ app: "maummd", color: "#2F6B5E", bare: true, title: type.name, applyLabel: "칸에 넣기", doneMsg: "칸에 넣었어요 — 확인하고 제출해 주세요",
    form: { id: "hw-" + h.type, name: type.name, icon: "📝", kind: "text", free: type.fields.length === 1, fields: type.fields.map(([, label]) => ({ label, aliases: [] })) },
    onDone: rec => type.fields.forEach(([k, label]) => { const t = document.querySelector(`[data-k="${k}"]`); if (t && rec.fields[label]) t.value = rec.fields[label]; }) });
  const sb = $("#submit");
  if (sb) sb.onclick = () => {
    const out = { submittedAt: new Date().toISOString(), by: S.user.uid };
    document.querySelectorAll("[data-k]").forEach(t => { out[t.dataset.k] = t.value.trim().slice(0, 2000); });
    if (type.fields.every(([k]) => !out[k])) return toast("내용을 적어 주세요");
    act(() => store.set(`families/${fid}/homework/${hid}`, { submission: out }), "과제를 제출했어요");
  };
  const fb = $("#saveFb");
  if (fb) fb.onclick = () => act(() => store.set(`families/${fid}/homework/${hid}`, { feedback: $("#fb").value.trim(), feedbackAt: new Date().toISOString() }), "피드백을 저장했어요");
}

// ---------- 상담자: 평가 입력 ----------
function renderEvalEntry(fid, point, mid) {
  watchFamily(fid);
  const d = famData(fid), fam = d.info, p = EVAL_POINTS.find(x => x.key === point);
  if (!fam || !p) return shell("평가", '<p class="muted">불러오는 중…</p>', { back: `#fam/${fid}/eval` });
  const get = kind => d.evals.find(e => e.kind === kind && e.point === point && e.memberId === mid);
  const block = (kind, label, n, bands) => {
    const e = get(kind), items = e ? e.items : Array(n).fill("");
    return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">${label}</h2>${window.MScan ? `<button class="small" data-scan="${kind}">📷 검사지 스캔</button>` : ""}</div><div class="items">${items.map((v, i) => `<label class="it">${i + 1}<select data-kind="${kind}" data-i="${i}"><option value=""></option>${[0, 1, 2, 3].map(x => `<option${String(v) === String(x) ? " selected" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div>
      <p>총점 <b id="tot-${kind}">${e ? e.total : "-"}</b> · <span id="band-${kind}">${e ? band(bands, e.total) : ""}</span></p>
      ${kind === "PHQ9" ? '<p class="muted">9번 문항(죽음 · 자해에 대한 생각)이 1점 이상이면 홈 화면에 안전 평가 알림이 떠요.</p>' : ""}
      <button class="primary" data-save="${kind}">${label.split(" ")[0]} 저장</button></div>`;
  };
  const fe = get("FAM");
  shell(`${p.name} · ${memberName(fam, mid)}`, `<p class="muted center">문항 점수: 0 전혀 없음 · 1 며칠 동안 · 2 일주일 이상 · 3 거의 매일</p>
    ${block("PHQ9", "PHQ-9 우울 (9문항)", 9, PHQ9_BANDS)}${block("GAD7", "GAD-7 불안 (7문항)", 7, GAD7_BANDS)}
    <div class="card"><h2>가족기능 자체 평가</h2>${fe ? `<p>총점 <b>${fe.total}</b> / 50 (평균 ${Number(fe.avg).toFixed(1)})</p>${fe.better ? `<div class="lbl">가장 달라진 점</div><p class="answer">${esc(fe.better)}</p>` : ""}${fe.hope ? `<div class="lbl">앞으로 바라는 점</div><p class="answer">${esc(fe.hope)}</p>` : ""}` : '<p class="muted">구성원이 앱에서 직접 작성해요. 아직 제출하지 않았어요.</p>'}</div>${["PHQ9", "GAD7", "FAM"].some(k => get(k)) ? DEL_BTN("delEv", "이 시점 평가 지우기") : ""}`, { back: `#fam/${fid}/eval` });
  const de = $("#delEv");
  if (de) de.onclick = async () => {
    const list = ["PHQ9", "GAD7", "FAM"].map(get).filter(Boolean);
    const pick = list.length > 1 ? await new Promise(res => {
      const bg = document.createElement("div");
      bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
      bg.innerHTML = `<div style="background:#fff;border-radius:18px;padding:20px;max-width:360px;width:100%"><p style="margin:0 0 10px;font-weight:700">어떤 평가를 지울까요?</p>${list.map((e, i) => `<label class="chk" style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-pk="${i}" checked> ${e.kind === "FAM" ? "가족기능 자체 평가" : e.kind === "PHQ9" ? "PHQ-9" : "GAD-7"} (${e.total}점)</label>`).join("")}<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button data-no style="margin:0">취소</button><button data-yes style="margin:0;background:#C0392B;color:#fff;border-color:#C0392B">지우기</button></div></div>`;
      document.body.appendChild(bg);
      bg.querySelector("[data-no]").onclick = () => { bg.remove(); res(null); };
      bg.querySelector("[data-yes]").onclick = () => { const k = [...bg.querySelectorAll("[data-pk]")].filter(x => x.checked).map(x => list[Number(x.dataset.pk)]); bg.remove(); res(k); };
    }) : (await confirmDel(`${p.name} ${list[0].kind === "FAM" ? "가족기능 자체 평가" : list[0].kind === "PHQ9" ? "PHQ-9" : "GAD-7"}를 지울까요?`) ? list : null);
    if (!pick || !pick.length) return;
    await act(async () => { for (const e of pick) await store.del(`families/${fid}/evals/${e.id}`); }, "평가를 지웠어요");
  };
  const recalc = kind => {
    const vals = Array.from(document.querySelectorAll(`[data-kind="${kind}"]`)).map(s => s.value);
    const total = vals.reduce((a, v) => a + (v === "" ? 0 : Number(v)), 0);
    $("#tot-" + kind).textContent = vals.some(v => v === "") ? `${total} (미완성)` : total;
    $("#band-" + kind).textContent = vals.some(v => v === "") ? "" : band(kind === "PHQ9" ? PHQ9_BANDS : GAD7_BANDS, total);
    return { vals, total };
  };
  document.querySelectorAll("[data-kind]").forEach(s => s.onchange = () => recalc(s.dataset.kind));
  document.querySelectorAll("[data-scan]").forEach(b => b.onclick = () => {
    const kind = b.dataset.scan;
    MScan.scan({ app: "maummd", form: kind === "PHQ9" ? "phq9" : "gad7", color: "#2F6B5E", bare: true, applyLabel: "점수 넣기", doneMsg: "점수를 넣었어요 — 확인한 뒤 저장해 주세요",
      onDone: rec => { rec.items.forEach((v, i) => { const s = document.querySelector(`[data-kind="${kind}"][data-i="${i}"]`); if (s) s.value = String(v); }); recalc(kind); } });
  });
  document.querySelectorAll("[data-save]").forEach(b => b.onclick = () => {
    const kind = b.dataset.save, { vals, total } = recalc(kind);
    if (vals.some(v => v === "")) return toast("모든 문항에 점수를 넣어 주세요");
    act(() => store.put(`families/${fid}/evals/${point}-${kind}-${mid}`, { kind, point, memberId: mid, items: vals.map(Number), total, by: S.user.uid, createdAt: new Date().toISOString() }), "평가를 저장했어요");
  });
}

// ---------- 내담자 ----------
// ---------- 💬 가족 소통방 (상담자 + 그 가족만) ----------
const BOARD_SUBS = {};
function boardWatch(fid) { // 새 글 수 표시용
  if (BOARD_SUBS[fid] || !window.MBoard) return;
  BOARD_SUBS[fid] = { posts: [], unsub: store.listen(`families/${fid}/posts`, null, l => { BOARD_SUBS[fid].posts = l; const b = document.querySelector(`[data-board="${fid}"] .bn`); if (b) { const n = MBoard.unread(l, "mmd-" + fid, S.user && S.user.uid); b.textContent = n ? ` · 새 글 ${n}` : ""; } }, () => {}) };
}
function boardCard(fid) {
  if (!window.MBoard) return "";
  boardWatch(fid);
  const n = MBoard.unread((BOARD_SUBS[fid] || {}).posts, "mmd-" + fid, S.user && S.user.uid);
  const co = S.user.role === "counselor";
  return `<div class="card"><div class="spread"><h2 style="margin:0">💬 가족 소통방</h2><button class="${n ? "primary" : ""}" data-board="${fid}">열기<span class="bn">${n ? ` · 새 글 ${n}` : ""}</span></button></div><p class="muted" style="margin-top:6px">${co ? "이 가족과 상담자만 보는 게시판이에요. 공지 · 회기 안내 · 질문 답변 · 실천 나눔에 써요." : "상담 선생님과 우리 가족만 보는 공간이에요. 궁금한 점, 이번 주 실천, 고마운 마음을 나눠요."}</p></div>`;
}
function openBoard(fid) {
  const fam = famData(fid).info || {}, co = S.user.role === "counselor";
  MBoard.open({ key: "mmd-" + fid, title: `${fam.alias || "우리 가족"} 소통방`, color: "#2F6B5E",
    me: { uid: S.user.uid, name: co ? "상담 선생님" : (S.user.profile && S.user.profile.alias) || "가족", admin: co },
    cats: [["talk", "이야기"], ["q", "질문"], ["share", "실천 나눔"], ["thanks", "고마워요"]],
    note: "상담 선생님과 우리 가족만 볼 수 있어요. 서로를 탓하는 말보다 ‘나’의 마음을 전해요. 급한 위기는 109(24시간) · 119로 연락하세요.",
    listen: (cb, err) => store.listen(`families/${fid}/posts`, null, cb, err),
    add: d => store.put(`families/${fid}/posts/p${Date.now().toString(36)}${rid(4).toLowerCase()}`, d),
    patch: (id, d) => store.set(`families/${fid}/posts/${id}`, d),
    del: id => store.del(`families/${fid}/posts/${id}`),
    onClose: () => renderSafe() });
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-board]"); if (b) openBoard(b.dataset.board); });
function renderClientHome() {
  const prof = S.user.profile, fid = prof.familyId;
  watchFamily(fid);
  const d = famData(fid), fam = d.info;
  if (!fam) return shell("마음엠디", '<p class="muted">가족 정보를 불러오고 있어요…</p>');
  const w = weekOf(fam), t = todayIso();
  const next = d.sessions.filter(s => s.date >= t && s.status !== "absent").sort((a, b) => a.date.localeCompare(b.date))[0];
  const todo = d.homework.filter(h => !h.submission).sort((a, b) => b.week - a.week);
  const doneHw = d.homework.filter(h => h.submission).sort((a, b) => b.week - a.week).slice(0, 5);
  const due = EVAL_POINTS.filter(p => w >= p.week && w <= 53 && !d.evals.some(e => e.point === p.key));
  const sub = d.homework.filter(h => h.submission).length, all = d.homework.length;
  const mine = EVAL_POINTS.map(p => d.evals.find(e => e.point === p.key)).filter(Boolean);
  const ph = phasesFor(fam);
  shell(`${prof.alias}님, 안녕하세요`, `${window.MToday ? '<div id="mtoday"></div>' : ""}
    <div class="card hero"><p class="muted">다음 상담</p>${next ? `<h2>${fmt(next.date)} (${wd(next.date)})${next.time || fam.time ? " " + (next.time || fam.time) : ""} · ${next.week}주차</h2><p><b>${esc(next.topic)}</b></p><p class="muted">${esc(next.goal)}</p>` : `<h2>${w < 1 ? "곧 시작해요" : "1년 과정을 마쳤어요"}</h2><p class="muted">시작일 ${fmt(fam.startDate)}</p>`}</div>
    <div class="card"><h2>우리 가족의 1년 여정</h2>${journey(w, ph.map(p => p.short))}<p class="muted center">${w < 1 ? "곧 첫 회기를 시작해요" : w > 52 ? "1년 여정을 모두 마쳤어요" : `지금은 ${esc(phaseOf(w, fam).name)} · ${w}주차`}</p></div>
    <div class="card"><div class="dash">${ring(Math.max(0, Math.min(52, w)) / 52, w < 1 ? "0주" : Math.min(52, w) + "주", "52주 중")}${ring(all ? sub / all : 0, all ? Math.round((sub / all) * 100) + "%" : "-", `과제 ${sub}/${all}`, "#D98C4A")}</div></div>
    ${due.map(p => `<a class="alert blue" href="#selfeval/${p.key}">${p.name} 자체 평가를 작성해 주세요 ›</a>`).join("")}
    ${boardCard(fid)}
    ${clientTestsCard()}
    <div class="card"><h2>해야 할 과제 ${todo.length}</h2>${todo.length ? todo.map(h => `<a class="item" href="#h/${h.id}"><span class="wk">${h.week}</span><div><b>${esc(h.title)}</b><div class="muted">${HW_TYPES[h.type] ? HW_TYPES[h.type].name : ""}</div></div><span class="go">›</span></a>`).join("") : emptyArt("밀린 과제가 없어요.")}</div>
    <div class="card"><h2>제출한 과제</h2>${doneHw.length ? doneHw.map(h => `<a class="item" href="#h/${h.id}"><span class="wk">${h.week}</span><div>${esc(h.title)}</div><span class="st ${h.feedback ? "done" : "moved"}">${h.feedback ? "피드백 도착" : "검토 중"}</span></a>`).join("") : '<p class="muted">아직 없어요.</p>'}</div>
    ${mine.length ? `<div class="card"><h2>나의 가족기능 평가</h2>${radar({ labels: FAM_SHORT, series: mine.length > 1 ? [{ name: "처음", color: "#B7AFA3", values: mine[0].items }, { name: "최근", color: "#2F6B5E", values: mine[mine.length - 1].items }] : [{ name: "나의 응답", color: "#2F6B5E", values: mine[0].items }] })}</div>` : ""}`);
  bindClientTests();
  mountToday();
}
function renderClientSchedule() {
  const fid = S.user.profile.familyId;
  watchFamily(fid);
  const d = famData(fid), fam = d.info;
  if (!fam) return shell("일정", '<p class="muted">불러오는 중…</p>');
  const w = weekOf(fam);
  shell("1년 상담 일정", `<div class="card">${phaseStrip(w, fam.phases)}</div>` + phasesFor(fam).map(p => `<div class="card"><div class="row">${phaseIcon(p.n, 38)}<h3 style="color:${p.color};margin:0">${esc(p.name)}</h3></div>${d.sessions.filter(s => s.week >= p.weeks[0] && s.week <= p.weeks[1]).map(s => `<div class="item ${s.week === w ? "now" : ""}"><span class="wk">${s.week}</span><div><b>${esc(s.topic)}</b><div class="muted">${fmtShort(s.date)} (${wd(s.date)})</div></div></div>`).join("")}</div>`).join(""));
}
function renderSelfEval(point) {
  const prof = S.user.profile, fid = prof.familyId, p = EVAL_POINTS.find(x => x.key === point);
  watchFamily(fid);
  const d = famData(fid);
  const mine = d.evals.find(e => e.point === point);
  if (!p) return (location.hash = "#home");
  if (mine) return shell(p.name, `<div class="card"><p>제출해 주셔서 고마워요. 결과는 다음 상담에서 함께 이야기해요.</p><p class="muted">총점 ${mine.total} / 50</p></div>`, { back: "#home" });
  shell(p.name, `<div class="card"><p>요즘 우리 가족을 떠올리며 가장 가까운 번호를 골라 주세요.</p><p class="muted">1 전혀 아니다 · 2 아니다 · 3 보통 · 4 그렇다 · 5 매우 그렇다</p></div>
    <div class="card">${FAM_ITEMS.map((q, i) => `<div class="q"><p>${i + 1}. ${esc(q)}</p><div class="scale">${[1, 2, 3, 4, 5].map(v => `<label><input type="radio" name="q${i}" value="${v}"><span>${v}</span></label>`).join("")}</div></div>`).join("")}
      <label>상담을 시작한 뒤 가장 달라진 점<textarea id="better" rows="3"></textarea></label>
      <label>앞으로 바라는 점<textarea id="hope" rows="3"></textarea></label>
      <button class="primary" id="send">제출하기</button></div>`, { back: "#home" });
  $("#send").onclick = () => {
    const vals = FAM_ITEMS.map((_, i) => { const c = document.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; });
    if (vals.some(v => v === null)) return toast("모든 문항에 답해 주세요");
    const total = vals.reduce((a, v) => a + v, 0);
    act(() => store.set(`families/${fid}/evals/${point}-FAM-${prof.memberId}`, { kind: "FAM", point, memberId: prof.memberId, items: vals, total, avg: total / vals.length, better: $("#better").value.trim().slice(0, 1000), hope: $("#hope").value.trim().slice(0, 1000), by: S.user.uid, createdAt: new Date().toISOString() }), "평가를 제출했어요");
  };
}

// ---------- 설정 ----------
function renderAccount() {
  shell("설정", `<div class="card"><h2>계정</h2><p>${esc(S.user.email)}</p><p class="muted">${S.user.role === "counselor" ? "상담자 계정" : "가족 구성원 계정 · " + esc(S.user.profile && S.user.profile.alias)}</p>
    ${store.mode === "firebase" ? '<button id="out">로그아웃</button>' : '<p class="muted">체험 모드에서는 로그인 없이 상담자 · 내담자 화면을 바꿔 볼 수 있어요.</p>'}</div>
    <div class="card"><h2>🔔 알림</h2><p class="muted">${S.user.role === "counselor" ? "회기 · 평가 시점 · 기록 정리 알림" : "상담 날 · 과제 · 마음 쉼표 알림"}을 켜고, 시간과 요일을 바꿀 수 있어요.</p><button class="primary" id="remind">알림 설정</button></div>
<div class="card"><h2>📣 다른 사람에게 소개하기</h2><p class="muted" style="margin:0 0 8px">함께 일하는 상담자 · 가족치료사에게 앱 주소 · QR · 소개글을 카톡 · 문자 · 메일로 보내요. 내 기록은 담기지 않아요.</p>${window.MShare?MShare.button('maummd','#2F6B5E'):''}</div>
    <div class="card"><h2>개인정보 안내</h2><p class="muted">상담 기록은 상담자만 볼 수 있고, 가족 구성원은 자신의 과제와 평가만 볼 수 있어요. 앱에는 실명 대신 별칭을 사용해 주세요.</p></div>
    <div class="card"><h2>문의</h2><p class="muted">가족상담연구소 마음재활정원 · maumm.org</p></div>`);
  const o = $("#out"); if (o) o.onclick = () => { stopAll(); store.signOut(); };
  const rb = $("#remind"); if (rb) rb.onclick = () => { if (window.MRemind) MRemind.open(); else toast("알림 도구를 불러오지 못했어요"); };
}

// ---------- 심리검사 (공용 도구 lib/maumm-tests.js): 우울 · 불안 · 스트레스 · ADHD 등 선별검사 ----------
const TEST_IDS = ["phq9", "gad7", "pss10", "k6", "who5", "asrs6"];
const LVC = ["#2E9E6B", "#7DB33F", "#E3A21A", "#E2702A", "#C8423A"];
const testRecs = (fam, d, mid) => d.evals.filter(e => e.kind === "TEST" && (!mid || e.memberId === mid)).map(e => ({ ...e, who: { id: e.memberId, name: memberName(fam, e.memberId) } }));
function testsCard(fid, fam, d) {
  if (!window.MTests) return "";
  const recs = testRecs(fam, d), mems = fam.members || [];
  const latest = (mid, t) => recs.filter(r => r.memberId === mid && r.test === t).sort((a, b) => String(b.date + b.createdAt).localeCompare(String(a.date + a.createdAt)))[0];
  const rows = mems.map(m => { const cells = TEST_IDS.map(t => latest(m.id, t)).filter(Boolean);
    return `<div style="padding:8px 0;border-top:1px solid var(--line)"><b>${esc(m.alias)}</b> ${cells.length ? cells.map(r => `<span class="chip" style="display:inline-block;margin:3px 3px 0 0;padding:3px 9px;border-radius:99px;font-size:12.5px;background:${LVC[Math.min(4, r.level || 0)]};color:#fff">${esc(MTests.TESTS[r.test].title)} ${r.total}${r.self ? " ✍️" : ""}${r.crisis ? " ⚠️" : ""}</span>`).join("") : '<span class="muted" style="font-size:13px">아직 검사 없음</span>'}</div>`; }).join("");
  return `<div class="card"><div class="spread"><h2>🩺 심리검사</h2><span class="muted">${recs.length}건</span></div>
    <p class="muted">우울(PHQ-9) · 불안(GAD-7) · 스트레스(PSS-10) · 심리적 고통(K-6) · 웰빙(WHO-5) · 성인 ADHD(ASRS)를 회기 중에 구성원과 함께 하거나, 구성원이 앱에서 스스로 하거나(✍️), 📤 문자 · 카톡 · 메일로 검사 링크를 보내 결과를 받을 수 있어요(📥 받은 결과 넣기). 선별 참고용이에요.</p>
    ${rows}
    <div class="row wrap" style="margin-top:10px"><button class="primary" id="tStart" style="margin:0">🩺 검사하기</button><button id="tHist" style="margin:0">🗂️ 전체 기록 · 추이</button></div></div>`;
}
function bindTests(fid, fam, d) {
  const hist = { title: `${fam.alias} 심리검사 기록`, load: () => testRecs(fam, famData(fid)), remove: r => store.del(`families/${fid}/evals/${r.id}`) };
  const b1 = $("#tStart"), b2 = $("#tHist");
  if (b1) b1.onclick = () => MTests.open({ app: "maummd", color: "#2F6B5E", tests: TEST_IDS, who: (fam.members || []).map(m => ({ id: m.id, name: m.alias, ...(contactsOf(fid)[m.id] || {}) })), whoLabel: "검사하는 구성원",
    note: "구성원과 함께 화면을 보며 한 문항씩 답하게 하거나, 📤 링크를 보내면 구성원이 자기 휴대폰에서 검사하고 결과가 서버의 평가 기록에 바로 저장돼요.", doneMsg: "평가 기록에 저장했어요",
    serverLink: async (tests, w) => { const k = rid(20); await store.set(`testLinks/${k}`, { fid, mid: w.id, alias: w.name, tests, by: S.user.uid, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 30 * 864e5) }); return { s: "mmd", k }; },
    onSave: rec => store.set(`families/${fid}/evals/T-${rec.id}`, { kind: "TEST", test: rec.test, memberId: rec.who.id, items: rec.items, total: rec.total, band: rec.band, level: rec.level, sub: rec.sub || null, crisis: rec.crisis, date: rec.date, self: false, src: rec.src || null, by: S.user.uid, createdAt: new Date().toISOString() }),
    history: hist });
  if (b2) b2.onclick = () => MTests.history(Object.assign({ color: "#2F6B5E" }, hist));
}
function clientTestsCard() {
  return window.MTests ? `<div class="card"><h2>🩺 마음 검사</h2><p class="muted">우울 · 불안 · 스트레스 · 웰빙 · 성인 ADHD를 5분 안에 살펴봐요. 결과는 상담자 선생님과 함께 봐요. 선별 참고용이며 진단이 아니에요.</p><div class="row wrap"><button class="primary" id="ctStart" style="margin:0">🩺 검사하기</button><button id="ctHist" style="margin:0">🗂️ 지난 결과</button></div></div>` : "";
}
function bindClientTests() {
  const prof = S.user && S.user.profile; if (!prof || !$("#ctStart")) return;
  const fid = prof.familyId, mid = prof.memberId, fam = famData(fid).info || { members: [] };
  const hist = { title: "지난 검사 결과", load: () => testRecs(fam, famData(fid), mid) };
  $("#ctStart").onclick = () => MTests.open({ app: "maummd", color: "#2F6B5E", selfUse: true, send: false, tests: TEST_IDS, note: "떠오르는 대로 답해 주세요. 결과는 상담자 선생님과 함께 봐요.", doneMsg: "저장했어요 — 상담자 선생님도 볼 수 있어요",
    onSave: async rec => { try { await store.set(`families/${fid}/evals/T-${rec.id}`, { kind: "TEST", test: rec.test, memberId: mid, items: rec.items, total: rec.total, band: rec.band, level: rec.level, sub: rec.sub || null, crisis: rec.crisis, date: rec.date, self: true, by: S.user.uid, createdAt: new Date().toISOString() }); }
      catch (e) { throw new Error("아직 저장할 수 없어요. 결과 화면을 상담자 선생님께 보여 주세요"); } }, history: hist });
  $("#ctHist").onclick = () => MTests.history(Object.assign({ color: "#2F6B5E", selfUse: true }, hist));
}

// ---------- 첫 화면 '오늘' 카드: 날씨 + 달력 (공용 도구 lib/maumm-today.js) ----------
function todayEvents(y, m) {
  const co = S.user && S.user.role === "counselor", E = {}, add = (ds, x) => (E[ds] = E[ds] || []).push(x), mm = `${y}-${String(m + 1).padStart(2, "0")}`;
  remindFamilies().forEach(({ fid, d, fam }) => {
    d.sessions.filter(s => s.date && s.date.slice(0, 7) === mm).forEach(s => add(s.date, { e: s.status === "done" ? "✅" : s.status === "absent" ? "➖" : "💬", t: `${co ? (fam.alias || "가족") + " · " : ""}${s.week}주차 상담${(s.time || fam.time) ? " " + String(s.time || fam.time).slice(0, 5) : ""}${s.topic ? " · " + s.topic : ""}${s.status === "done" ? " (완료)" : s.status === "absent" ? " (결석)" : ""}`, c: "#2F6B5E", fid, w: s.week }));
    if (co) EVAL_POINTS.forEach(p => { const s = d.sessions.find(x => x.week === p.week); if (s && s.date && s.date.slice(0, 7) === mm) add(s.date, { e: "📊", t: `${fam.alias || "가족"} · ${p.name}`, c: "#3B6FD8" }); });
  });
  return E;
}
function mountToday() {
  const el = $("#mtoday"); if (!el || !window.MToday) return;
  const co = S.user && S.user.role === "counselor";
  MToday.mount(el, { app: "maummd-" + (co ? "co" : "cl"), color: "#2F6B5E", soft: "#EEF4F1", fold: co, events: todayEvents,
    note: co ? "달력: 💬 회기 · ✅ 완료 · 📊 평가" : "💬 상담 날을 달력에서 볼 수 있어요",
    dayLabel: co ? "회기 보기" : "일정 보기",
    onDay: ds => { const L = todayEvents(+ds.slice(0, 4), +ds.slice(5, 7) - 1)[ds] || []; const s = L.find(x => x.fid); if (co && s) location.hash = `#fam/${s.fid}/s/${s.w}`; else if (!co) location.hash = "#sched"; } });
}

// ---------- 알림 (공용 도구 lib/maumm-remind.js) ----------
const sessAt = (s, fam) => new Date(`${s.date}T${(s.time || fam.time || "10:00").slice(0, 5)}:00`).getTime();
function remindFamilies() {
  const co = S.user && S.user.role === "counselor";
  const fids = co ? S.families.filter(f => f.status !== "closed").map(f => f.id) : (S.user && S.user.profile ? [S.user.profile.familyId] : []);
  fids.forEach(watchFamily);
  return fids.map(fid => ({ fid, d: famData(fid), fam: famData(fid).info || S.families.find(f => f.id === fid) || {} }));
}
function upcomingSessions() {
  const co = S.user.role === "counselor", t = todayIso();
  return remindFamilies().flatMap(({ fid, d, fam }) => d.sessions.filter(s => s.date >= t && s.status !== "absent" && s.status !== "done")
    .map(s => ({ id: fid + "-" + s.week, at: sessAt(s, fam), title: co ? `${fam.alias || "가족"} ${s.week}주차 상담` : `마음엠디 상담 (${s.week}주차)`, body: `${(s.time || fam.time || "").slice(0, 5)} ${s.topic || ""}`.trim() })));
}
function evalDue() {
  const t = todayIso();
  return remindFamilies().flatMap(({ fid, d, fam }) => EVAL_POINTS.map(p => ({ p, s: d.sessions.find(x => x.week === p.week) })).filter(x => x.s && x.s.date >= t)
    .map(({ p, s }) => ({ id: fid + "-" + p.key, at: sessAt(s, fam), title: `${fam.alias || "가족"} ${p.name}`, body: "PHQ-9 · GAD-7 · 가족기능 평가를 하는 회기예요" })));
}
function remindInit() {
  if (!window.MRemind || !S.user || S.user.role === "new") return;
  const co = S.user.role === "counselor";
  MRemind.init({ app: "maummd-" + (co ? "co" : "cl"), name: "마음엠디", color: "#2F6B5E",
    presets: co ? [{ id: "notes", title: "상담 기록 정리", body: "오늘 회기 SOAP 기록을 남겨 주세요", rep: "weekly", days: [1, 2, 3, 4, 5], time: "18:00" }, { id: "fb", title: "과제 피드백", body: "제출된 과제에 피드백을 남겨 주세요", rep: "weekly", days: [5], time: "10:00" }]
      : [{ id: "hw", title: "이번 주 과제", body: "마음엠디 과제를 해 볼까요?", rep: "weekly", days: [3], time: "20:00" }, { id: "rest", title: "마음 쉼표", body: "잠깐 숨을 고르고 오늘 마음을 살펴봐요", rep: "daily", time: "21:30" }],
    sources: [{ key: "sess", label: co ? "상담 회기" : "상담 날", hint: co ? "모든 가족의 예정된 회기" : "우리 가족 상담 일정", leads: [10, 30, 60, 1440], lead: co ? 30 : 1440, on: true, get: upcomingSessions }]
      .concat(co ? [{ key: "eval", label: "평가 회기", hint: "시작 · 6개월 · 12개월 평가 주차", leads: [60, 1440, 2880], lead: 1440, on: true, get: evalDue }] : []) });
}

// ---------- 라우터 ----------
function render() {
  if (window.MRemind) MRemind.sync();
  const h = location.hash.slice(1) || "home", parts = h.split("/");
  S.route = h;
  const u = S.user;
  if (!u) return renderAuth();
  if (u.role === "new") return renderJoin();
  if (h === "account") return renderAccount();
  if (u.role === "counselor") {
    if (parts[0] === "families") return renderFamilies();
    if (parts[0] === "newfam") return renderNewFamily();
    if (parts[0] === "fam" && parts[1]) {
      if (parts[2] === "s") return renderSession(parts[1], Number(parts[3]));
      if (parts[2] === "h") return renderHomework(parts[1], parts[3]);
      if (parts[2] === "e") return renderEvalEntry(parts[1], parts[3], parts[4]);
      if (parts[2] === "contract") return renderContract(parts[1]);
      return renderFamily(parts[1], parts[2] || "");
    }
    return renderCounselorHome();
  }
  if (parts[0] === "sched") return renderClientSchedule();
  if (parts[0] === "h") return renderHomework(u.profile.familyId, parts[1]);
  if (parts[0] === "selfeval") return renderSelfEval(parts[1]);
  return renderClientHome();
}
// 입력 중에는 실시간 갱신으로 화면을 다시 그리지 않습니다.
let pending = false;
const renderSafe = () => {
  const a = document.activeElement;
  if (a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName)) { if (!pending) { pending = true; a.addEventListener("blur", () => { pending = false; setTimeout(render, 0); }, { once: true }); } return; }
  render();
};
window.addEventListener("hashchange", () => { window.scrollTo(0, 0); render(); });

store.onAuth(u => {
  stopAll();
  S.user = u;
  remindInit();
  if (u && u.role === "counselor") {
    S.subs.push(store.listen("families", null, v => { S.families = v; renderSafe(); }, () => toast("가족 목록을 불러오지 못했어요")));
    S.subs.push(store.listen("testResults", null, v => inbox(v), () => { /* 규칙 게시 전에는 조용히 넘어가요 */ }));
  }
  render();
});


// ---------- 링크 검사 결과 받기: testResults → 가족 평가 기록 ----------
const inboxBusy = new Set();
async function inbox(list) {
  for (const r of list) {
    if (inboxBusy.has(r.id)) continue; inboxBusy.add(r.id);
    try {
      const L = r.k ? await store.get(`testLinks/${r.k}`) : null;
      if (!L || !window.MTests) { if (!L) await store.del(`testResults/${r.id}`); continue; }
      const fam = (S.families || []).find(f => f.id === L.fid), alias = L.alias || "구성원";
      const ops = []; let crisis = false;
      (r.recs || []).forEach((x, i) => { const T = MTests.TESTS[x.test]; if (!T || !Array.isArray(x.items) || x.items.length !== T.items.length) return;
        const sc = MTests.score(x.test, x.items); crisis = crisis || !!sc.crisis;
        ops.push([`families/${L.fid}/evals/T-L${r.id}-${i}`, { kind: "TEST", test: x.test, memberId: L.mid, items: x.items, total: sc.total, band: sc.band, level: sc.level, sub: sc.sub || null, crisis: !!sc.crisis, date: x.date || todayIso(), self: true, src: "link", by: L.by || null, createdAt: new Date().toISOString() }]); });
      if (ops.length) await store.batch(ops);
      await store.del(`testResults/${r.id}`);
      if (ops.length) toast(`📥 ${fam ? fam.alias + " · " : ""}${alias} 검사 결과 ${ops.length}개가 저장됐어요${crisis ? " — ⚠️ 안전 확인 필요" : ""}`);
    } catch (e) { console.error(e); inboxBusy.delete(r.id); }
  }
}

// ---------- 문서 만들기 (PDF · 인쇄 · 공유) ----------
// 앱(안드로이드)에서는 NativeDoc.printHtml → 인쇄 화면에서 'PDF로 저장', 브라우저에서는 .html 파일로 저장합니다.
const DOC_CSS = `@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}body{font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#2b2a27;font-size:10.5pt;line-height:1.6;margin:0}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #2F6B5E;padding-bottom:6px;margin-bottom:12px}.top h1{font-size:17pt;margin:0;color:#2F6B5E}.top .meta{font-size:9pt;color:#666;text-align:right}
.conf{display:inline-block;border:1.5px solid #B04A3A;color:#B04A3A;font-weight:700;font-size:9pt;padding:1px 8px;border-radius:4px;margin-bottom:8px}
h2{font-size:12pt;color:#2F6B5E;margin:16px 0 6px;border-left:4px solid #D98C4A;padding-left:7px}h3{font-size:10.5pt;margin:10px 0 4px}
table{width:100%;border-collapse:collapse;margin:4px 0 8px;font-size:9.5pt}th,td{border:1px solid #d8d1c4;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f2eee6}td.c,th.c{text-align:center}tr{page-break-inside:avoid}
.info td:nth-child(odd){background:#f7f4ee;width:17%;font-weight:700}.pre{white-space:pre-wrap}.muted{color:#777}.red{color:#B04A3A;font-weight:700}.bar{display:inline-block;height:8px;border-radius:3px;background:#2F6B5E;vertical-align:middle}
.foot{margin-top:18px;border-top:1px solid #d8d1c4;padding-top:6px;font-size:8.5pt;color:#777}
.cert{border:6px double #2F6B5E;border-radius:14px;padding:46px 40px;text-align:center;margin-top:30px}.cert h1{font-size:30pt;letter-spacing:12px;color:#2F6B5E;margin:0 0 30px}.cert .nm{font-size:18pt;font-weight:700;margin:16px 0}.cert p{font-size:12pt;line-height:2}.cert .org{margin-top:40px;font-size:14pt;font-weight:700}`;
function docShell(title, body, { confidential = false, note = "" } = {}) {
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${DOC_CSS}</style></head><body>
    ${confidential ? '<div class="conf">비밀보장 · 상담 자료</div>' : ""}
    <div class="top"><h1>${esc(title)}</h1><div class="meta">마음엠디 · 가족상담연구소 마음재활정원<br>작성 ${esc(fmt(todayIso()))}</div></div>${body}
    <div class="foot">${note ? esc(note) + "<br>" : ""}${confidential ? "본 문서는 상담 내용과 심리검사 결과가 담긴 비밀보장 자료입니다. 내담자의 동의 없이 제3자에게 제공하거나 열람하게 해서는 안 됩니다.<br>" : ""}마음엠디 · maumm.org</div></body></html>`;
}
function exportDoc(html, name) {
  if (window.MExport) { MExport.open(html, name, { color: "#2F6B5E" }); return; }
  if (window.NativeDoc && typeof window.NativeDoc.printHtml === "function") { window.NativeDoc.printHtml(name, html); return; }
  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = name + ".html"; document.body.appendChild(a); a.click(); a.remove(); toast("문서 파일을 저장했어요. 열어서 인쇄 · PDF 저장하세요"); }
  catch (e) { toast("문서를 만들지 못했어요"); }
}
const ST_NAME = { planned: "예정", done: "완료", absent: "불참", moved: "변경" };
function famInfoTable(fam, d) {
  const w = weekOf(fam), mems = fam.members || [];
  return `<table class="info"><tr><td>가족</td><td>${esc(fam.alias)}</td><td>관리 번호</td><td>${esc(fam.code || "-")}</td></tr>
    <tr><td>프로그램</td><td>${esc(programOf(fam.program).name)}</td><td>회기 일정</td><td>${esc(meet(fam))}</td></tr>
    <tr><td>시작일</td><td>${esc(fmt(fam.startDate))}</td><td>현재</td><td>${w < 1 ? "시작 전" : w > 52 ? "1년 과정 종료" : `${w}주차 · ${esc(phaseOf(w, fam).name)}`}</td></tr>
    <tr><td>구성원</td><td colspan="3">${mems.map(m => esc(m.alias) + (m.role ? ` (${esc(m.role)})` : "")).join(", ") || "-"}</td></tr></table>`;
}
function progressTables(fam, d) {
  const mems = fam.members || [], doneS = d.sessions.filter(s => s.status === "done"), absent = d.sessions.filter(s => s.status === "absent").length;
  const past = d.sessions.filter(s => s.date <= todayIso()).length, c = completion(fam, d);
  const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "-";
  return `<table><tr><th class="c">완료 회기</th><th class="c">불참</th><th class="c">진행률</th><th class="c">수료 조건</th></tr><tr><td class="c">${doneS.length}회</td><td class="c">${absent}회</td><td class="c">${pct(doneS.length, past)}</td><td class="c">${c.ok ? "충족" : `회기 ${c.done}/16`}</td></tr></table>
    <table><tr><th>구성원</th><th class="c">출석</th><th class="c">과제 제출</th><th class="c">과제 제출한 달</th></tr>${mems.map(m => {
      const n = doneS.filter(s => (s.attendance || []).includes(m.id)).length, all = d.homework.filter(h => h.forMember === m.id), sub = all.filter(h => h.submission).length, cp = c.per.find(p => p.mem.id === m.id) || { met: 0, total: 0 };
      return `<tr><td>${esc(m.alias)}</td><td class="c">${n}/${doneS.length} (${pct(n, doneS.length)})</td><td class="c">${sub}/${all.length} (${pct(sub, all.length)})</td><td class="c">${cp.met}/${cp.total}개월</td></tr>`; }).join("")}</table>`;
}
function familyGuideDoc(fam, d) {
  const t = todayIso(), next = d.sessions.filter(s => s.date >= t && s.status !== "done" && s.status !== "absent").sort((a, b) => a.week - b.week).slice(0, 8);
  const past = d.sessions.filter(s => s.status === "done" || s.status === "absent").sort((a, b) => a.week - b.week);
  const row = s => `<tr><td class="c">${s.week}</td><td>${esc(fmt(s.date))} (${wd(s.date)})</td><td>${esc(phaseOf(s.week, fam).short)}</td><td>${esc(s.topic)}</td><td class="c">${ST_NAME[s.status] || ""}</td></tr>`;
  const head = '<tr><th class="c">주차</th><th>날짜</th><th>단계</th><th>주제</th><th class="c">상태</th></tr>';
  return docShell("가족 상담 안내", `${famInfoTable(fam, d)}
    <h2>지금까지의 진행</h2>${progressTables(fam, d)}
    <p class="muted" style="font-size:9pt;margin:0">수료 조건: 16주 이상 진행 + 구성원별 매월 과제 1회 이상 제출</p>
    <h2>다가오는 회기</h2>${next.length ? `<table>${head}${next.map(row).join("")}</table>` : '<p class="muted">예정된 회기가 없어요.</p>'}
    <h2>지난 회기</h2>${past.length ? `<table>${head}${past.map(row).join("")}</table>` : '<p class="muted">아직 진행한 회기가 없어요.</p>'}`,
    { note: "가족 공유용 문서입니다. 상담 기록과 심리검사 결과는 담지 않았습니다." });
}
function progressReportDoc(fam, d) {
  const mems = fam.members || [];
  const evalTable = (kind, label, bands) => `<h3>${label}</h3><table><tr><th>구성원</th>${EVAL_POINTS.map(p => `<th class="c">${esc(p.name)}</th>`).join("")}</tr>${mems.map(m => `<tr><td>${esc(m.alias)}</td>${EVAL_POINTS.map(p => { const e = d.evals.find(x => x.kind === kind && x.point === p.key && x.memberId === m.id); if (!e) return '<td class="c muted">-</td>'; return `<td class="c"><b>${e.total}</b> ${kind === "FAM" ? `<span class="muted">평균 ${Number(e.avg).toFixed(1)}</span>` : `<span class="muted">${esc(band(bands, e.total))}</span>`}${kind === "PHQ9" && Array.isArray(e.items) && Number(e.items[8]) > 0 ? '<div class="red">9번 문항 응답</div>' : ""}</td>`; }).join("")}</tr>`).join("")}</table>`;
  const notes = d.sessions.filter(s => d.notes[String(s.week)]).sort((a, b) => a.week - b.week).map(s => {
    const n = d.notes[String(s.week)], att = (s.attendance || []).map(id => memberName(fam, id)).join(", ");
    return `<tr><td class="c">${s.week}<div class="muted">${esc(fmtShort(s.date))}</div></td><td>${esc(s.topic)}<div class="muted">출석: ${esc(att || "-")}</div>${n.risk ? '<div class="red">안전 확인 필요</div>' : ""}</td><td class="pre">${n.s ? "<b>S</b> " + esc(n.s) + "\n" : ""}${n.o ? "<b>O</b> " + esc(n.o) + "\n" : ""}${n.a ? "<b>A</b> " + esc(n.a) + "\n" : ""}${n.p ? "<b>P</b> " + esc(n.p) : ""}</td></tr>`; }).join("");
  const hw = d.homework.slice().sort((a, b) => a.week - b.week).map(h => `<tr><td class="c">${h.week}</td><td>${esc(memberName(fam, h.forMember))}</td><td>${esc(h.title)}</td><td class="c">${h.submission ? "제출" : "미제출"}</td><td class="c">${h.feedback ? "완료" : "-"}</td></tr>`).join("");
  return docShell("상담 경과 보고서", `${famInfoTable(fam, d)}
    <h2>진행 현황</h2>${progressTables(fam, d)}
    <h2>평가 결과</h2>${evalTable("PHQ9", "PHQ-9 (우울, 0~27)", PHQ9_BANDS)}${evalTable("GAD7", "GAD-7 (불안, 0~21)", GAD7_BANDS)}${evalTable("FAM", "가족기능 자체 평가 (10~50, 높을수록 좋음)")}
    <h2>회기 기록 (SOAP)</h2>${notes ? `<table><tr><th class="c" style="width:10%">주차</th><th style="width:26%">주제 · 출석</th><th>기록</th></tr>${notes}</table>` : '<p class="muted">작성된 회기 기록이 없어요.</p>'}
    ${qualSection(d)}
    <h2>과제</h2>${hw ? `<table><tr><th class="c">주차</th><th>구성원</th><th>과제</th><th class="c">제출</th><th class="c">피드백</th></tr>${hw}</table>` : '<p class="muted">낸 과제가 없어요.</p>'}`, { confidential: true });
}
// 상담 경과 보고서에 회기별 AI 질적분석 넣기
function qualSection(d) {
  const ss = d.sessions.filter(s => d.notes[String(s.week)] && d.notes[String(s.week)].qual).sort((a, b) => a.week - b.week);
  if (!ss.length) return "";
  const h = t => window.MAI && MAI.toHtml ? MAI.toHtml(t) : `<div class="pre">${esc(t)}</div>`;
  return `<h2>회기별 질적분석 (AI 초안 · 상담자 검토)</h2>${ss.map(s => `<h3>${s.week}주차 · ${esc(fmtShort(s.date))} · ${esc(s.topic || "")}</h3><div style="font-size:9.5pt">${h(d.notes[String(s.week)].qual)}</div>`).join("")}`;
}
function certDoc(fam, d, name) {
  const c = completion(fam, d), who = name || fam.alias;
  const last = d.sessions.filter(s => s.status === "done").sort((a, b) => b.week - a.week)[0];
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>수료증</title><style>${DOC_CSS}</style></head><body><div class="cert">
    <h1>수 료 증</h1><div class="nm">${esc(who)}</div>
    <p>위 가족은 마음엠디 「${esc(programOf(fam.program).name)}」 가족치료 프로그램에<br>${esc(fmt(fam.startDate))}부터 ${esc(fmt(last ? last.date : todayIso()))}까지 성실히 참여하여<br>총 ${c.done}회기를 마치고 수료 조건을 충족하였기에 이 증서를 드립니다.</p>
    <p style="margin-top:30px">${esc(fmt(todayIso()))}</p><div class="org">가족상담연구소 마음재활정원</div></div></body></html>`;
}
function opsReportDoc(list) {
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, f1 = v => v == null ? "-" : v.toFixed(1);
  const firstLast = (d, kind) => { const by = {}; d.evals.filter(e => e.kind === kind).forEach(e => { (by[e.memberId] = by[e.memberId] || []).push(e); }); const order = k => EVAL_POINTS.findIndex(p => p.key === k);
    const pairs = Object.values(by).map(a => a.sort((x, y) => order(x.point) - order(y.point))).filter(a => a.length); return { first: avg(pairs.map(a => a[0].total)), last: avg(pairs.filter(a => a.length > 1).map(a => a[a.length - 1].total)) }; };
  let totDone = 0, totAbsent = 0, nCert = 0;
  const rows = list.map(({ fam, d }) => {
    const w = weekOf(fam), done = d.sessions.filter(s => s.status === "done"), absent = d.sessions.filter(s => s.status === "absent").length, mems = fam.members || [];
    const attR = done.length && mems.length ? done.reduce((n, s) => n + (s.attendance || []).length, 0) / (done.length * mems.length) : null;
    const hwAll = d.homework.length, hwSub = d.homework.filter(h => h.submission).length, c = completion(fam, d), ph = firstLast(d, "PHQ9"), ga = firstLast(d, "GAD7");
    totDone += done.length; totAbsent += absent; if (c.ok) nCert++;
    return `<tr><td>${esc(fam.alias)}</td><td class="c">${w < 1 ? "시작 전" : w > 52 ? "종료" : w + "주"}</td><td class="c">${done.length}</td><td class="c">${absent}</td><td class="c">${attR == null ? "-" : Math.round(attR * 100) + "%"}</td><td class="c">${hwAll ? Math.round(hwSub / hwAll * 100) + "%" : "-"}</td><td class="c">${f1(ph.first)} → ${f1(ph.last)}</td><td class="c">${f1(ga.first)} → ${f1(ga.last)}</td><td class="c">${c.ok ? "충족" : "-"}</td></tr>`; }).join("");
  return docShell("프로그램 운영 보고서", `<table class="info"><tr><td>진행 중 가족</td><td>${list.length}가족</td><td>수료 조건 충족</td><td>${nCert}가족</td></tr><tr><td>완료 회기</td><td>${totDone}회</td><td>불참</td><td>${totAbsent}회</td></tr></table>
    <h2>가족별 현황</h2><table><tr><th>가족</th><th class="c">주차</th><th class="c">완료</th><th class="c">불참</th><th class="c">출석률</th><th class="c">과제 제출</th><th class="c">PHQ-9<br>시작→최근</th><th class="c">GAD-7<br>시작→최근</th><th class="c">수료</th></tr>${rows}</table>
    <p class="muted" style="font-size:9pt">PHQ-9 · GAD-7은 가족 구성원 평균이며 낮을수록 증상이 적습니다. '최근'은 두 번 이상 검사한 구성원만 계산합니다. 가족 이름은 앱의 별칭입니다.</p>`, { confidential: true });
}
function makeFamilyDoc(kind, fam, d) {
  const stamp = todayIso().replace(/-/g, ""), nm = String(fam.alias || "가족").replace(/\s/g, "");
  if (kind === "guide") exportDoc(familyGuideDoc(fam, d), `${nm}_상담안내_${stamp}`);
  else if (kind === "report") { toast("비밀보장 자료예요. 내담자 동의 범위 안에서만 공유하세요"); exportDoc(progressReportDoc(fam, d), `${nm}_상담경과보고서_${stamp}`); }
  else if (kind === "cert") { const n = ($("#certName") && $("#certName").value.trim()) || ""; exportDoc(certDoc(fam, d, n), `${nm}_수료증_${stamp}`); }
}

// ---------- 📝 상담료 계약서 자동 생성 ----------
// 계약 조건(상담료 · 회기 · 취소 · 환불 · 비밀보장)은 가족 문서(families/{fid}.contract)에 저장해요.
// 내담자 · 보호자 실명과 서명은 서버에 저장하지 않고, 이 화면에서 만든 문서(PDF 등)에만 들어가요.
const CT_DEFAULT = {
  org: "가족상담연구소 마음재활정원", rep: "", bizNo: "", orgTel: "", orgAddr: "", counselor: "",
  count: 52, minutes: 60, mode: "대면", place: "",
  fee: 0, plan: "session", prepay: 0, discount: 0, discountWhy: "", payDay: "매 회기 당일", bank: "", holder: "", account: "", receipt: true,
  cancelHrs: 24, lateFee: 50, noShowFee: 100, refundDeduct: 10, keepYears: 3, record: false, extra: "",
};
const PLAN_NAME = { session: "회기마다 내기", month: "매월 내기 (그 달 회기 수만큼)", lump: "한 번에 미리 내기 (선납)" };
const won = n => (Math.round(+n || 0)).toLocaleString("ko-KR") + "원";
const CT_DRAFT = {}; // 고치는 중인 조건 (서명 창을 열고 닫아도 유지)
const SIG = {}; // 서명 이미지: 화면에서만 쓰고 저장하지 않아요
function ctDefaults(fid) {
  // 가장 최근에 다른 가족에 쓴 기관 · 상담료 조건을 기본값으로 가져와요
  const last = S.families.filter(f => f.id !== fid && f.contract).sort((a, b) => String(b.contract.updatedAt || "").localeCompare(String(a.contract.updatedAt || "")))[0];
  const base = Object.assign({}, CT_DEFAULT, last ? last.contract : {});
  delete base.signedAt; delete base.updatedAt;
  return base;
}
function ctMath(c) {
  const total = (+c.fee || 0) * (+c.count || 0);
  const disc = Math.min(100, Math.max(0, +c.discount || 0)), pre = c.plan === "lump" ? Math.min(100, Math.max(0, +c.prepay || 0)) : 0;
  const per = (+c.fee || 0) * (1 - disc / 100);
  const due = per * (+c.count || 0) * (1 - pre / 100);
  return { total, per, due, disc, pre };
}
function contractCard(fid, fam) {
  const c = fam.contract;
  return `<div class="card"><h2>📝 상담료 계약서</h2>${c ? `<div class="item"><div>회기당 상담료</div><b>${won(c.fee)}${+c.discount ? ` (감면 ${c.discount}%)` : ""}</b></div><div class="item"><div>내는 방법</div><b>${esc(PLAN_NAME[c.plan] || "")}</b></div><div class="item"><div>계약일</div><b>${c.signedAt ? esc(fmt(c.signedAt)) : "서명 전"}</b></div>` : '<p class="muted">프로그램 · 일정 · 구성원 정보로 계약서를 자동으로 만들어요. 상담료 · 취소 · 환불 · 비밀보장 조항을 고르고 바로 서명 · PDF로 받을 수 있어요.</p>'}
    <button class="primary" id="ctOpen" style="width:100%;margin-top:8px">${c ? "계약서 열기 · 고치기" : "계약서 만들기"}</button></div>`;
}
function renderContract(fid) {
  watchFamily(fid);
  const d = famData(fid), fam = d.info;
  if (!fam) return shell("불러오는 중", '<p class="muted">가족 정보를 불러오고 있어요…</p>', { back: `#fam/${fid}/info` });
  const c = CT_DRAFT[fid] || (CT_DRAFT[fid] = Object.assign({}, ctDefaults(fid), fam.contract || {}));
  const sg = SIG[fid] || (SIG[fid] = { client: "", guardian: "", counselor: "", clientName: "", guardianName: "", relation: "", minor: false, agree: [false, false, false] });
  const inp = (k, label, type = "text", attrs = "") => `<label>${label}<input data-ct="${k}" type="${type}" value="${esc(c[k] == null ? "" : c[k])}" ${attrs}></label>`;
  const sel = (k, label, opts) => `<label>${label}<select data-ct="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(c[k]) === String(v) ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  shell("상담료 계약서", `
    <div class="note">🔒 계약 조건만 저장돼요. 내담자 · 보호자 이름과 서명은 저장하지 않고, 만든 문서(PDF · 워드 · 사진)에만 들어가요. 문서는 내담자에게 1부 드리고 기관에서 1부 보관하세요.</div>
    <div class="card"><h2>1. 기관 · 상담자</h2>${inp("org", "기관 이름")}${inp("rep", "대표자")}${inp("bizNo", "사업자등록번호 (선택)")}${inp("orgTel", "기관 연락처")}${inp("orgAddr", "기관 주소 (계약서에만 들어가요)")}${inp("counselor", "담당 상담자 이름")}</div>
    <div class="card"><h2>2. 상담 내용</h2><p class="muted">${esc(programOf(fam.program).name)} · ${esc(meet(fam))} · 시작 ${esc(fmt(fam.startDate))} · 구성원 ${(fam.members || []).length}명</p>
      <div class="row wrap">${inp("count", "총 회기 수", "number", 'min="1" max="200"')}${inp("minutes", "회기 시간(분)", "number", 'min="10" max="240"')}</div>
      ${sel("mode", "진행 방식", [["대면", "대면"], ["온라인", "온라인(화상)"], ["대면 · 온라인 병행", "대면 · 온라인 병행"]])}${inp("place", "장소 (선택)")}</div>
    <div class="card"><h2>3. 상담료</h2>
      <div class="row wrap">${inp("fee", "회기당 상담료(원)", "number", 'min="0" step="1000"')}${inp("discount", "감면(%)", "number", 'min="0" max="100"')}</div>${inp("discountWhy", "감면 사유 (예: 기초생활수급, 다자녀 · 선택)")}
      ${sel("plan", "내는 방법", Object.entries(PLAN_NAME))}
      <div id="ctPre" ${c.plan === "lump" ? "" : "hidden"}>${inp("prepay", "선납 할인(%)", "number", 'min="0" max="50"')}</div>
      ${inp("payDay", "내는 날 (예: 매 회기 당일, 매월 5일)")}
      <div class="row wrap">${inp("bank", "은행")}${inp("holder", "예금주")}</div>${inp("account", "계좌번호 (계약서에만 들어가요)")}
      <label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-ct="receipt" ${c.receipt ? "checked" : ""} style="width:auto"> 현금영수증 · 영수증 발급</label>
      <div class="item" id="ctSum"></div></div>
    <div class="card"><h2>4. 취소 · 환불 · 기록</h2>
      <div class="row wrap">${inp("cancelHrs", "무료 변경 기한(시간 전)", "number", 'min="0" max="168"')}${inp("lateFee", "기한 지난 취소(% 청구)", "number", 'min="0" max="100"')}${inp("noShowFee", "연락 없는 불참(% 청구)", "number", 'min="0" max="100"')}</div>
      <div class="row wrap">${inp("refundDeduct", "선납 환불 시 공제(%)", "number", 'min="0" max="30"')}${inp("keepYears", "상담 기록 보관(종결 후 년)", "number", 'min="1" max="10"')}</div>
      <label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-ct="record" ${c.record ? "checked" : ""} style="width:auto"> 녹음 · 녹화 동의란 넣기 (슈퍼비전 · 교육용)</label>
      <label>추가 조항 (선택)<textarea data-ct="extra" rows="3">${esc(c.extra || "")}</textarea></label>
      <div class="row wrap" style="margin-top:8px"><button class="primary" id="ctSave">💾 조건 저장</button></div></div>
    <div class="card"><h2>5. 서명 (저장 안 함)</h2><p class="muted">이름은 문서에만 들어가요. 직접 서명하거나, 비워 두고 출력한 뒤 손으로 서명해도 돼요.</p>
      <label>내담자(가족 대표) 이름<input id="sgClient" value="${esc(sg.clientName)}" autocomplete="off"></label>
      <label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="sgMinor" ${sg.minor ? "checked" : ""} style="width:auto"> 내담자가 만 19세 미만이에요 (법정대리인 동의)</label>
      <div id="sgG" ${sg.minor ? "" : "hidden"}><label>법정대리인 이름<input id="sgGuard" value="${esc(sg.guardianName)}" autocomplete="off"></label><label>관계<input id="sgRel" value="${esc(sg.relation)}" placeholder="예: 부, 모"></label></div>
      <p class="muted" style="margin:10px 0 0">내담자 동의 (설명한 뒤 함께 체크)</p>${["개인정보 수집 · 이용 (필수)", "민감정보(정신건강 · 심리검사) 처리 (필수)", "상담 녹음 · 녹화 (선택)"].map((t, i) => i === 2 && !c.record ? "" : `<label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-agree="${i}" ${sg.agree[i] ? "checked" : ""} style="width:auto"> ${t}</label>`).join("")}
      <div class="row wrap" style="margin-top:8px"><button data-sign="client">${sg.client ? "✅" : "✍️"} 내담자 서명</button><button data-sign="guardian" ${sg.minor ? "" : "hidden"}>${sg.guardian ? "✅" : "✍️"} 법정대리인 서명</button><button data-sign="counselor">${sg.counselor ? "✅" : "✍️"} 상담자 서명</button></div></div>
    <div class="card"><h2>6. 계약서 받기</h2><div class="row wrap"><button class="primary" id="ctDoc">📄 계약서 만들기 · 내려받기 · 공유</button><button id="ctBlank">🖨️ 빈 서명란으로 출력</button></div>
      <p class="muted" style="margin-top:6px">PDF · 워드 · 사진 · 인쇄로 받을 수 있어요. 일반적인 조항을 담은 견본이에요. 기관 사정에 맞게 고치고, 필요하면 법률 전문가의 확인을 받으세요.</p></div>`, { back: `#fam/${fid}/info` });
  const read = () => { document.querySelectorAll("[data-ct]").forEach(e => { const k = e.dataset.ct; c[k] = e.type === "checkbox" ? e.checked : e.type === "number" ? (e.value === "" ? 0 : +e.value) : e.value.trim(); }); };
  const sum = () => { read(); const m = ctMath(c); $("#ctPre").hidden = c.plan !== "lump";
    $("#ctSum").innerHTML = `<div>계약 금액</div><b>${m.disc ? `회기당 ${won(m.per)} · ` : ""}${c.plan === "lump" ? `선납 ${won(m.due)}${m.pre ? ` (${m.pre}% 할인)` : ""}` : `총 ${won(m.per * c.count)} (${c.count}회기)`}</b>`; };
  document.querySelectorAll("[data-ct]").forEach(e => e.oninput = e.onchange = sum); sum();
  const keepSigner = () => { document.querySelectorAll("[data-agree]").forEach(x => { sg.agree[+x.dataset.agree] = x.checked; }); sg.clientName = $("#sgClient").value.trim(); sg.minor = $("#sgMinor").checked; const g = $("#sgGuard"); if (g) { sg.guardianName = g.value.trim(); sg.relation = $("#sgRel").value.trim(); } };
  ["#sgClient", "#sgGuard", "#sgRel"].forEach(s => { const e = $(s); if (e) e.oninput = keepSigner; });
  $("#sgMinor").onchange = () => { keepSigner(); $("#sgG").hidden = !sg.minor; document.querySelector('[data-sign="guardian"]').hidden = !sg.minor; };
  const saveTerms = (extra = {}) => { read(); if (!(+c.fee >= 0)) { toast("상담료를 확인해 주세요"); return null; }
    const out = {}; Object.keys(CT_DEFAULT).forEach(k => out[k] = c[k]); Object.assign(out, extra, { updatedAt: new Date().toISOString() }); if (fam.contract && fam.contract.signedAt && !extra.signedAt) out.signedAt = fam.contract.signedAt;
    return act(() => store.set("families/" + fid, { contract: out }), extra.signedAt ? null : "계약 조건을 저장했어요"); };
  $("#ctSave").onclick = () => saveTerms();
  document.querySelectorAll("[data-sign]").forEach(b => b.onclick = () => { keepSigner(); signPad(b.dataset.sign === "client" ? `내담자 서명${sg.clientName ? " · " + sg.clientName : ""}` : b.dataset.sign === "guardian" ? "법정대리인 서명" : `상담자 서명${c.counselor ? " · " + c.counselor : ""}`, img => { sg[b.dataset.sign] = img; renderContract(fid); }); });
  $("#ctDoc").onclick = async () => { keepSigner(); read(); if (!+c.fee) { toast("회기당 상담료를 먼저 넣어 주세요"); return; }
    const signed = !!(sg.client && sg.counselor && (!sg.minor || sg.guardian)), today = todayIso();
    await saveTerms(signed ? { signedAt: today } : {});
    exportDoc(contractDoc(fam, c, sg, false), `${String(fam.alias || "가족").replace(/\s/g, "")}_상담료계약서_${today.replace(/-/g, "")}`); };
  $("#ctBlank").onclick = () => { read(); exportDoc(contractDoc(fam, c, sg, true), `${String(fam.alias || "가족").replace(/\s/g, "")}_상담료계약서_서명용`); };
}
// 손가락 서명 판
function signPad(title, done) {
  const bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:12px";
  bg.innerHTML = `<div style="background:#fff;border-radius:18px;padding:14px;width:min(560px,100%)"><b style="font-size:16px">${esc(title)}</b><p class="muted" style="margin:4px 0 8px">아래 칸에 손가락으로 서명해 주세요.</p>
    <canvas width="1000" height="380" style="width:100%;height:auto;border:2px dashed #C9C2B4;border-radius:12px;touch-action:none;background:#FFFDF8"></canvas>
    <div class="row wrap" style="margin-top:10px"><button id="spClr">지우기</button><button id="spNo">취소</button><button class="primary" id="spOk">서명 넣기</button></div></div>`;
  document.body.appendChild(bg);
  const cv = bg.querySelector("canvas"), g = cv.getContext("2d"); let drawing = false, any = false;
  g.lineWidth = 6; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#1c1b19";
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { drawing = true; any = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + .1, y + .1); g.stroke(); };
  cv.onpointermove = e => { if (!drawing) return; const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); };
  cv.onpointerup = cv.onpointercancel = () => { drawing = false; };
  bg.querySelector("#spClr").onclick = () => { g.clearRect(0, 0, cv.width, cv.height); any = false; };
  bg.querySelector("#spNo").onclick = () => bg.remove();
  bg.querySelector("#spOk").onclick = () => { if (!any) { toast("서명을 해 주세요"); return; } const img = cv.toDataURL("image/png"); bg.remove(); done(img); };
}
function contractDoc(fam, c, sg, blank) {
  const m = ctMath(c), prog = programOf(fam.program), mems = fam.members || [];
  const today = fmt(todayIso()), end = addDays(fam.startDate, 7 * (Math.max(1, +c.count) - 1));
  const sig = (img, nm) => `<div style="height:58px;display:flex;align-items:center;gap:10px"><span style="min-width:110px">${blank || !nm ? "" : esc(nm)}</span>${!blank && img ? `<img src="${img}" style="height:54px">` : '<span class="muted">(서명)</span>'}</div>`;
  const ag = i => blank || !sg.agree ? "☐ 동의함 &nbsp; ☐ 동의하지 않음" : sg.agree[i] ? "☑ 동의함 &nbsp; ☐ 동의하지 않음" : "☐ 동의함 &nbsp; ☐ 동의하지 않음";
  const payTxt = c.plan === "lump" ? `총 ${won(m.due)}을 첫 회기 전까지 한 번에 냅니다${m.pre ? ` (선납 할인 ${m.pre}% 적용)` : ""}.` : c.plan === "month" ? `매월 그 달에 예정된 회기 수 × ${won(m.per)}을 ${esc(c.payDay || "매월 정한 날")}에 냅니다.` : `매 회기 ${won(m.per)}을 ${esc(c.payDay || "회기 당일")}에 냅니다.`;
  const body = `<p>${esc(c.org)}(이하 "기관")와 아래 내담자(이하 "내담자")는 가족상담 서비스 이용에 관하여 다음과 같이 계약을 맺습니다.</p>
  <table class="info"><tr><td>기관</td><td>${esc(c.org)}${c.rep ? ` (대표 ${esc(c.rep)})` : ""}</td><td>담당 상담자</td><td>${esc(c.counselor || "")}</td></tr>
    <tr><td>연락처</td><td>${esc(c.orgTel || "")}</td><td>사업자번호</td><td>${esc(c.bizNo || "")}</td></tr>
    ${c.orgAddr ? `<tr><td>주소</td><td colspan="3">${esc(c.orgAddr)}</td></tr>` : ""}
    <tr><td>내담자(대표)</td><td>${blank ? "" : esc(sg.clientName || "")}</td><td>가족 관리 번호</td><td>${esc(fam.code || fam.alias || "")}</td></tr></table>
  <h2>제1조 (목적)</h2><p>이 계약은 기관이 내담자와 그 가족에게 제공하는 가족상담 서비스의 내용, 상담료, 일정 변경 · 환불, 비밀보장 등 서로의 권리와 의무를 정하는 것을 목적으로 합니다.</p>
  <h2>제2조 (상담 내용)</h2><table class="info"><tr><td>프로그램</td><td colspan="3">${esc(prog.name)} (인지행동치료 기반 가족치료)</td></tr>
    <tr><td>기간</td><td>${esc(fmt(fam.startDate))} ~ ${esc(fmt(end))} (예정)</td><td>회기</td><td>총 ${+c.count}회기 · 회기당 ${+c.minutes}분</td></tr>
    <tr><td>일정</td><td>${esc(meet(fam))}</td><td>방식 · 장소</td><td>${esc(c.mode)}${c.place ? ` · ${esc(c.place)}` : ""}</td></tr>
    <tr><td>참여 구성원</td><td colspan="3">${mems.length}명${mems.length ? ` (${mems.map(x => esc(x.role || "구성원")).join(", ")})` : ""}</td></tr></table>
  <h2>제3조 (참여와 수료)</h2><ol><li>내담자와 가족은 정해진 일정에 참석하고, 부득이한 경우 제5조에 따라 미리 알립니다.</li><li>회기 사이에 주어지는 과제를 성실히 수행하며, 과제는 마음엠디(맘디) 앱으로 제출할 수 있습니다.</li><li>상담 효과를 확인하기 위해 시작 · 중간 · 종결 시점에 심리검사(PHQ-9, GAD-7, 가족기능 평가 등)를 실시합니다. 검사는 진단이 아니며 상담 계획에 참고합니다.</li><li>상담자는 회기마다 상담 기록을 작성하며, 내담자가 요청하면 상담 경과를 설명합니다.</li><li>수료 조건: 16주 이상 진행하고, 구성원별로 매월 과제를 1회 이상 제출하면 수료증을 드립니다.</li></ol>
  <h2>제4조 (상담료와 내는 방법)</h2><table class="info"><tr><td>회기당 상담료</td><td>${won(c.fee)}${m.disc ? ` → 감면 ${m.disc}% 적용 ${won(m.per)}${c.discountWhy ? ` (${esc(c.discountWhy)})` : ""}` : ""}</td><td>총 금액</td><td>${won(m.per * c.count)} (${+c.count}회기)</td></tr>
    <tr><td>내는 방법</td><td colspan="3">${esc(PLAN_NAME[c.plan] || "")} — ${payTxt}</td></tr>
    <tr><td>입금 계좌</td><td colspan="3">${c.bank || c.account ? `${esc(c.bank)} ${esc(c.account)}${c.holder ? ` (예금주 ${esc(c.holder)})` : ""}` : "기관에 문의"}</td></tr></table>
  <ol><li>심리검사 · 앱 사용에 따른 별도 비용은 없습니다.</li><li>${c.receipt ? "기관은 요청 시 현금영수증 또는 영수증을 발급합니다." : "영수증은 요청 시 발급합니다."}</li><li>상담료가 바뀌는 경우 기관은 최소 1개월 전에 알리며, 이미 낸 상담료에는 적용하지 않습니다.</li></ol>
  <h2>제5조 (일정 변경 · 취소 · 불참)</h2><ol><li>회기 시작 ${+c.cancelHrs}시간 전까지 연락하면 비용 없이 일정을 바꾸거나 취소할 수 있습니다.</li><li>${+c.cancelHrs}시간 이내에 취소하면 그 회기 상담료의 ${+c.lateFee}%, 연락 없이 불참하면 ${+c.noShowFee}%를 청구할 수 있습니다. 다만 질병 · 사고 · 재난 등 부득이한 사유가 확인되면 청구하지 않습니다.</li><li>기관 또는 상담자 사정으로 회기를 진행하지 못하면 비용 없이 다른 날로 다시 잡거나, 이미 낸 상담료를 돌려드립니다.</li></ol>
  <h2>제6조 (중도 종결과 환불)</h2><ol><li>내담자는 언제든지 상담 종결을 요청할 수 있습니다.</li><li>미리 낸 상담료는 진행한 회기(제5조에 따라 청구한 회기 포함)의 금액을 뺀 나머지를 돌려드리며, 내담자 사정으로 중도 종결하는 경우 남은 금액의 ${+c.refundDeduct}%를 공제할 수 있습니다.</li><li>기관 사정으로 종결하거나, 상담자가 다른 기관 연계가 더 적절하다고 판단해 종결하는 경우 남은 금액을 공제 없이 돌려드립니다.</li><li>환불은 요청일로부터 7일 이내에 내담자가 정한 계좌로 보냅니다.</li></ol>
  <h2>제7조 (비밀보장과 예외)</h2><ol><li>상담자는 상담에서 알게 된 내용을 내담자의 동의 없이 다른 사람에게 알리지 않습니다. 가족상담에서 한 구성원이 따로 이야기한 내용을 다른 구성원에게 전할 때도 본인의 뜻을 먼저 확인합니다.</li><li>다만 다음의 경우에는 법과 윤리에 따라 필요한 범위에서 비밀보장이 제한될 수 있습니다.<br>· 내담자나 다른 사람의 생명 · 안전에 심각한 위험이 있는 경우(자해 · 자살 · 타해 위험)<br>· 아동 · 노인 · 장애인 학대나 가정폭력이 의심되어 신고 의무가 있는 경우<br>· 법원의 명령 등 법률에 따라 제출이 요구되는 경우</li><li>상담의 질을 높이기 위해 신원을 알 수 없게 한 상태로 전문가 슈퍼비전을 받을 수 있습니다.</li></ol>
  <h2>제8조 (상담 기록과 개인정보)</h2><ol><li>상담 기록은 기관이 안전하게 보관하며, 상담 종결 후 ${+c.keepYears}년이 지나면 파기합니다.</li><li>맘디 앱에는 실명 대신 별칭을 사용하며, 각 구성원은 자신의 과제와 평가만 볼 수 있습니다.</li><li>${c.record ? "상담 녹음 · 녹화는 아래 선택 동의를 받은 경우에만 하며, 슈퍼비전 · 교육 목적에만 쓰고 목적을 마치면 지웁니다." : "기관은 내담자의 동의 없이 상담을 녹음 · 녹화하지 않습니다."}</li></ol>
  <h2>제9조 (위기 시 연락)</h2><p>상담 시간 외에 위기가 생기면 정신건강위기상담전화 <b>109</b>(24시간), 응급 상황은 <b>119</b> · <b>112</b>로 먼저 연락하고, 이후 기관에 알려 주세요.</p>
  <h2>제10조 (기타)</h2><ol><li>이 계약에 정하지 않은 사항은 서로 협의하여 정하고, 관련 법령과 상담 윤리강령을 따릅니다.</li>${c.extra ? `<li class="pre">${esc(c.extra)}</li>` : ""}</ol>
  <h2>개인정보 수집 · 이용 동의</h2><table><tr><th>항목</th><th>목적</th><th>보유 기간</th></tr><tr><td>이름, 연락처, 가족 구성, 상담 내용, 심리검사 결과(건강 관련 민감정보 포함)</td><td>가족상담 제공, 일정 안내, 상담료 정산, 위기 대응</td><td>상담 종결 후 ${+c.keepYears}년</td></tr></table>
  <p style="font-size:9.5pt">동의를 거부할 수 있으나, 필수 항목에 동의하지 않으면 상담을 제공하기 어렵습니다.</p>
  <table><tr><td>개인정보 수집 · 이용 (필수)</td><td class="c">${ag(0)}</td></tr><tr><td>민감정보(정신건강 · 심리검사) 처리 (필수)</td><td class="c">${ag(1)}</td></tr>${c.record ? `<tr><td>상담 녹음 · 녹화 (선택)</td><td class="c">${ag(2)}</td></tr>` : ""}</table>
  <p style="margin-top:14px">위 내용을 충분히 설명 듣고 이해하였으며, 이 계약에 동의합니다. 계약서는 2부를 만들어 서로 1부씩 보관합니다.</p>
  <p style="text-align:center;font-size:12pt;margin:12px 0">${blank ? "20&nbsp;&nbsp;&nbsp;&nbsp;년&nbsp;&nbsp;&nbsp;&nbsp;월&nbsp;&nbsp;&nbsp;&nbsp;일" : today}</p>
  <table><tr><th style="width:24%">내담자(대표)</th><td>${sig(sg.client, sg.clientName)}</td></tr>
    ${sg.minor || blank ? `<tr><th>법정대리인${!blank && sg.relation ? ` (${esc(sg.relation)})` : " (미성년자인 경우)"}</th><td>${sig(sg.guardian, sg.guardianName)}</td></tr>` : ""}
    <tr><th>기관 · 상담자</th><td>${sig(sg.counselor, `${c.org} · ${c.counselor || ""}`)}</td></tr></table>`;
  return docShell("가족상담 서비스 이용 계약서", body, { note: "상담료 계약서 · 기관 1부, 내담자 1부 보관" });
}

// ---------- 파일에서 불러오기 (공용 도구 lib/maumm-reader.js: 엑셀 · 워드 · PDF · 한글 HWPX · 사진 · CSV) ----------
function IMPORT_CARD(id, title, desc) { return `<div class="card"><div class="spread"><h2 style="margin:0">${title}</h2><button id="${id}">파일 고르기</button></div><p class="muted" style="margin-top:6px">${desc}</p></div>`; }
function loadReader() { if (window.MReader) return Promise.resolve(window.MReader); return new Promise((res, rej) => { const s = document.createElement("script"); s.src = new URL("lib/maumm-reader.js", location.href).href; s.onload = () => res(window.MReader); s.onerror = () => rej(new Error("파일 읽기 도구를 불러오지 못했어요 — 인터넷 연결을 확인해 주세요")); document.head.appendChild(s); }); }
const STATUS_OF = v => { v = String(v || ""); return /불참|결석|미참|absent/i.test(v) ? "absent" : /변경|연기|moved/i.test(v) ? "moved" : /완료|참석|출석|진행|done|o|○/i.test(v) ? "done" : ""; };
async function importSessions(fid, fam, d) {
  let MR; try { MR = await loadReader(); } catch (e) { return toast(e.message); }
  const year = (fam.startDate || todayIso()).slice(0, 4);
  MR.importWizard({ title: "회기 기록 불러오기", applyLabel: "회기에 넣기", toast,
    hint: "회기(주차) 칸이 있으면 그 회기에, 없으면 같은 날짜의 회기에 넣어요. ‘기록 · 내용’ 칸은 O(관찰)에 넣어요. 비어 있는 칸은 원래 내용을 그대로 둬요.",
    fields: [{ key: "week", label: "회기(주차)", aliases: ["회기", "주차", "회차", "차시", "week"] }, { key: "date", label: "날짜", aliases: ["일자", "상담일", "회기일", "일시"] },
      { key: "status", label: "출석 · 상태", aliases: ["상태", "출석", "참석", "결석"] }, { key: "topic", label: "주제", aliases: ["회기 주제", "프로그램", "제목"] },
      { key: "s", label: "S 주관", aliases: ["주관", "subjective", "호소", "진술"] }, { key: "o", label: "O 관찰 · 기록", aliases: ["관찰", "객관", "objective", "기록", "내용", "상담내용", "메모"] },
      { key: "a", label: "A 평가", aliases: ["평가", "사정", "assessment", "소견"] }, { key: "p", label: "P 계획", aliases: ["계획", "plan", "과제", "다음"] }],
    async onApply(rows) {
      const ops = [], notes = {}, miss = []; let n = 0;
      rows.forEach(r => {
        const wk = parseInt(String(r.week).replace(/[^\d]/g, ""), 10), dt = MR.toDate(r.date, year);
        const s = d.sessions.find(x => wk && x.week === wk) || d.sessions.find(x => dt && x.date === dt);
        if (!s) { miss.push(r.week || r.date || "?"); return; }
        const x = { ...s }; delete x.id; const st = STATUS_OF(r.status);
        if (st) x.status = st; else if (r.s || r.o || r.a || r.p) x.status = x.status === "absent" ? "absent" : "done";
        if (r.topic) x.topic = r.topic; if (dt && !wk) x.date = dt; else if (dt && wk) x.date = dt;
        ops.push([`families/${fid}/sessions/${s.week}`, x]);
        if (r.s || r.o || r.a || r.p) notes[s.week] = { week: s.week, s: r.s || "", o: r.o || "", a: r.a || "", p: r.p || "", risk: false, updatedAt: new Date().toISOString() };
        n++;
      });
      Object.values(notes).forEach(nt => ops.push([`families/${fid}/notes/${nt.week}`, { ...(({ id, ...o }) => o)((d.notes || {})[String(nt.week)] || {}), ...Object.fromEntries(Object.entries(nt).filter(([, v]) => v !== "")) }]));
      if (!ops.length) throw new Error("맞는 회기를 찾지 못했어요. 회기(주차)나 날짜 칸을 맞춰 주세요");
      await store.batch(ops);
      return `회기 ${n}개 · 기록 ${Object.keys(notes).length}개 넣었어요${miss.length ? ` · 못 찾은 줄 ${miss.length}개` : ""}`;
    } });
}
async function importMembers(fid, fam) {
  let MR; try { MR = await loadReader(); } catch (e) { return toast(e.message); }
  MR.importWizard({ title: "구성원 불러오기", applyLabel: "구성원에 넣기", toast,
    hint: `역할은 ${ROLES.join(" · ")}, 초점은 ${FOCUSES.join(" · ")} 중 가장 비슷한 것으로 맞춰요. 같은 별칭이 있으면 역할 · 초점만 고쳐요. 한 가족은 8명까지예요.`,
    fields: [{ key: "alias", label: "별칭", aliases: ["이름", "구성원", "성명", "닉네임"], required: true }, { key: "role", label: "역할", aliases: ["관계", "가족관계", "구분"] }, { key: "focus", label: "초점", aliases: ["주호소", "목표", "관심"] }],
    async onApply(rows) {
      const mem = (fam.members || []).map(m => ({ ...m })), extra = [];
      const pick = (v, list) => list.find(o => o === v) || list.find(o => v && (o.includes(v) || v.includes(o))) || MR.closest(v, list, 0.3) || list[0];
      rows.forEach(r => { const alias = r.alias.trim().slice(0, 12); const ex = mem.find(m => m.alias === alias);
        if (ex) { if (r.role) ex.role = pick(r.role, ROLES); if (r.focus) ex.focus = pick(r.focus, FOCUSES); }
        else if (mem.length + extra.length < 8) extra.push({ id: "m" + (mem.length + extra.length + 1) + rid(3).toLowerCase(), alias, role: pick(r.role, ROLES), focus: pick(r.focus, FOCUSES) }); });
      const info = { ...fam, members: mem.concat(extra) }; delete info.id;
      const ops = [["families/" + fid, info]];
      extra.forEach(m => ops.push(["invites/" + rid(), { familyId: fid, memberId: m.id, active: true, createdAt: new Date().toISOString() }]));
      await store.batch(ops);
      return `새 구성원 ${extra.length}명 · 고친 구성원 ${rows.length - extra.length}명`;
    } });
}
