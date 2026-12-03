// ============================================================================

// 전체 게임 관리 · 진행도 / 단서 / 모달

// ============================================================================

const stages = {
  candy: '달콤한 라운지',

  cave: '불타는 동굴',

  potion: '사랑의 묘약 가게',

  treat: '트릭 오어 트릿 거리',

  shelter: '검은 고양이의 쉼터',

  cake: '할로윈 케이크 하우스',

  hut: '꼬마 마녀의 오두막',

  broom: '마녀의 빗자루 언덕',

  kitchen: '마녀의 요리공방',

  hat: '마법사의 모자 숲',

  ghost: '반짝이는 유령 연못',

  forest: '유령의 나무숲',

  moon: '달빛 전망대',
};

const STORAGE_KEY = 'mittaHalloweenCompletedStages';

// Stage 13: each passenger gets a persistent six-rune secret and twelve coherent clues.

const RUNE_NAMES = [
  '풍요',
  '소',
  '가시',
  '입',
  '여정',
  '횃불',
  '선물',
  '기쁨',
  '우박',
  '필요',
  '얼음',
  '해',
  '주목',
  '놀이',
  '수호',
  '태양',
  '티르',
  '자작나무',
  '말',
  '인간',
  '호수',
  '잉',
  '유산',
  '낮',
  '참나무',
  '물푸레',
  '활',
  '대지',
  '뱀',
  '성배',
  '창',
  '불',
  '돌',
];

const RUNE_COUNT = 33;

const CLUE_TITLES = [
  '사탕 상자의 낡은 각인',
  '용암 바위의 흔적',
  '마녀의 메모',
  '사탕 껍질의 인장',
  '검은 고양이의 속삭임',
  '케이크 장식의 문자',
  '마녀의 해독서',
  '빗자루의 경고',
  '솥 바닥의 문장',
  '모자 속의 쪽지',
  '연못에 비친 글씨',
  '나무에 새겨진 약속',
];

const CLUE_STAGES = [
  'candy',
  'cave',
  'potion',
  'treat',
  'shelter',
  'cake',
  'hut',
  'broom',
  'kitchen',
  'hat',
  'ghost',
  'forest',
];

function shuffleRunes(array) {
  const a = [...array];

  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [a[i], a[j]] = [a[j], a[i]];
  }

  return a;
}

function newRunePuzzle() {
  const answer = shuffleRunes(Array.from({ length: RUNE_COUNT }, (_, i) => i + 1)).slice(0, 6);

  // The answer and decoys are both randomized. The same puzzle is retained for the whole trip.

  const choices = shuffleRunes([
    ...answer,
    ...shuffleRunes(
      Array.from({ length: RUNE_COUNT }, (_, i) => i + 1).filter((id) => !answer.includes(id)),
    ).slice(0, 6),
  ]);

  return { answer, choices };
}

function passengerRunePuzzle() {
  if (!currentPassenger) return newRunePuzzle();

  const p = currentPassenger.runePuzzle;

  const valid =
    p &&
    Array.isArray(p.answer) &&
    p.answer.length === 6 &&
    new Set(p.answer).size === 6 &&
    p.answer.every((x) => Number.isInteger(x) && x >= 1 && x <= 33) &&
    Array.isArray(p.choices) &&
    p.choices.length === 12 &&
    p.answer.every((x) => p.choices.includes(x));

  if (!valid) {
    currentPassenger.runePuzzle = newRunePuzzle();
    console.warn("승객 룬 퍼즐이 유효하지 않습니다. DB의 원본을 확인해 주세요.");
  }

  return currentPassenger.runePuzzle;
}

function runeClues() {
  const { answer } = passengerRunePuzzle();
  const clues = {};
  const rune = (position) => {
    const number = answer[position];
    return `${String(number).padStart(2, '0')}번 ${RUNE_NAMES[number - 1]} 룬`;
  };

  // 정답을 기준으로 단서를 생성하므로 승객마다 달라도 모순이 없습니다.
  // 첫 홈 힌트 1개 + 인접 관계 4개 + 순서 관계 2개 + 간격 2개 + 제외 3개.
  // 인접 관계는 두 묶음(1~3, 4~6)을 만들고, 첫 홈과 두 묶음의 순서로
  // 여섯 룬의 배치가 유일하게 정해집니다. 개별 홈의 정답을 나열하지 않습니다.
  const texts = [
    `${rune(0)}은 첫 번째 홈에 놓인다.`,
    `${rune(3)}은 ${rune(4)} 바로 앞에 놓인다.`,
    `${rune(1)}은 ${rune(2)} 바로 앞에 놓인다.`,
    `${rune(5)}은 ${rune(0)}보다 뒤에 놓인다.`,
    `${rune(0)}과 ${rune(2)} 사이에는 룬이 하나 있다.`,
    `${rune(4)}은 첫 번째 홈에 놓이지 않는다.`,
    `${rune(0)}은 ${rune(1)} 바로 앞에 놓인다.`,
    `${rune(3)}은 ${rune(5)}보다 앞에 놓인다.`,
    `${rune(3)}과 ${rune(5)} 사이에는 룬이 하나 있다.`,
    `${rune(2)}은 마지막 홈에 놓이지 않는다.`,
    `${rune(4)}은 ${rune(5)} 바로 앞에 놓인다.`,
    `${rune(1)}은 네 번째 홈에 놓이지 않는다.`,
  ];

  CLUE_STAGES.forEach((id, i) => {
    clues[id] = { symbol: '✦', title: CLUE_TITLES[i], text: texts[i] };
  });
  return clues;
}

const modal = document.getElementById('gameModal');

const modalTitle = document.getElementById('modalTitle');

const modalBody = document.getElementById('modalBody');

const closeButton = document.getElementById('modalClose');

const starCount = document.getElementById('starCount');

const main = document.querySelector('main');

const journalButton = document.getElementById('journalButton');

const certificateButton = document.getElementById('certificateButton');

const journalCount = document.getElementById('journalCount');

// ============================================================================

// 승객별 탑승 수속 · 로컬 저장

// ============================================================================

const PASSENGER_STORAGE_KEY = 'mittaHalloweenPassengersV1';

const CHARACTER_EMOJI = { cat: '🐈‍⬛', ghost: '👻', witch: '🧙', pumpkin: '🎃' };

const CHARACTER_IMAGE = {
  cat: 'assets/images/character/cat.webp',

  ghost: 'assets/images/character/ghost.webp',

  witch: 'assets/images/character/witch.webp',

  pumpkin: 'assets/images/character/pumpkin.webp',
};

function makePassengerAvatar(character) {
  const img = document.createElement('img');

  img.className = 'passenger-avatar';

  img.src = CHARACTER_IMAGE[character] || CHARACTER_IMAGE.cat;

  img.alt = CHARACTER_EMOJI[character] || '';

  return img;
}

const checkinOverlay = document.getElementById('checkinOverlay');

const checkinForm = document.getElementById('checkinForm');

const checkinNickname = document.getElementById('passengerNickname');

const checkinMessage = document.getElementById('checkinMessage');

const passengerList = document.getElementById('passengerList');

const existingPassengers = document.getElementById('existingPassengers');

const passengerName = document.getElementById('passengerName');

const changePassengerButton = document.getElementById('changePassengerButton');

let previousFocus = null;

let currentStage = null;

let completedStages = [];

let currentPassenger = null;

let passengers = [];

function sanitizeProgress(value) {
  return Array.isArray(value) ? [...new Set(value.filter((id) => Object.hasOwn(stages, id)))] : [];
}

// DB is authoritative; passwords and recovery codes are never persisted in localStorage.
const DB_PASSENGERS_KEY = 'mittaDbPassengerCredentialsV1';
let passengerRevision = 0;
let pendingSave = Promise.resolve();
let saveError = null;
let saving = false;
let passengerBusy = false;
function readKnownPassengers() {
  try { const v = JSON.parse(localStorage.getItem(DB_PASSENGERS_KEY) || '[]'); return Array.isArray(v) ? v.filter(p => p && typeof p.id === 'string' && typeof p.recoveryCode === 'string') : []; }
  catch { return []; }
}
let knownPassengers = readKnownPassengers();
// Remove legacy credentials from browser storage after migration.
function removeKnownPassenger(id) {
  knownPassengers = knownPassengers.filter(p => p.id !== id);
  try { if (knownPassengers.length) localStorage.setItem(DB_PASSENGERS_KEY,JSON.stringify(knownPassengers)); else localStorage.removeItem(DB_PASSENGERS_KEY); } catch {}
}
async function passengerApi(action, payload = {}) {
  const r = await fetch('/api/passengers', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload })
  });
  let d; try { d = await r.json(); } catch { throw Error('서버 응답을 확인할 수 없습니다.'); }
  if (!r.ok) throw Error(d.error || `서버 오류 (${r.status})`);
  return d;
}
function progressFromServer(data) {
  const p = data.passenger, g = data.progress;
  if (!p || !g) throw Error('승객 기록이 올바르지 않습니다.');
  return { id: p.id, nickname: p.nickname, character: p.character,
    completedStages: sanitizeProgress(g.completed_stages), runePuzzle: g.rune_puzzle,
    revision: g.revision };
}
function showSaveStatus(message) {
  let el = document.getElementById('dbSaveStatus');
  if (!el) {
    el = document.createElement('span'); el.id = 'dbSaveStatus';
    el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
    el.style.cssText = 'display:inline-block;margin:4px 8px;font-size:12px;';
    changePassengerButton.after(el);
  }
  el.textContent = message;
}
function setPassenger(passenger) {
  if (!passenger) return;
  currentPassenger = passenger;
  passengerRevision = Number.isInteger(passenger.revision) ? passenger.revision : 0;
  completedStages = sanitizeProgress(passenger.completedStages);
  passengerName.replaceChildren(makePassengerAvatar(passenger.character), document.createTextNode(` ${passenger.nickname} 승객님`));
  checkinOverlay.hidden = true;
  document.body.classList.remove('checkin-active');
  main.inert = false;
  updateProgress();
  showSaveStatus('☁️ DB 기록 불러옴');
  changePassengerButton.focus();
}
function renderPassengerList() {
  passengerList.replaceChildren();
  existingPassengers.hidden = true;
}
async function openCheckin() {
  if (passengerBusy) return;
  if (currentPassenger) {
    try { await saveProgressNow(); }
    catch(e) { alert(`DB 저장에 실패했습니다. 승객 변경을 취소합니다.\n${e.message}`); return; }
    if (!modal.hidden) closeModal();
    try { await passengerApi('logout'); } catch(e) { alert(`승객 세션 종료에 실패했습니다: ${e.message}`); return; }
  }
  currentPassenger = null; completedStages = [];
  main.inert = true; document.body.classList.add('checkin-active'); checkinOverlay.hidden = false;
  checkinForm.reset(); checkinMessage.textContent = ''; renderPassengerList();
  checkinForm.style.display='none'; restoreWrap.style.display='none'; migrationWrap.style.display='none';
  try {
    const info=await passengerApi('checkin');
    const form=info.mode==='register'?checkinForm:info.mode==='login'?restoreWrap.querySelector('form'):migrationWrap.querySelector('form');
    const nick=info.mode==='register'?checkinNickname:form.elements.nickname;
    nick.value=info.nickname; nick.readOnly=true;
    if(info.mode==='register')checkinForm.style.display='';
    else if(info.mode==='login')restoreWrap.style.display='';
    else {migrationWrap.style.display='';migrationWrap.open=true;}
    form.querySelector('input[type=password]')?.focus();
  } catch(e) { const msg=document.createElement('p');msg.textContent='탑승 정보 확인 실패: '+e.message;const retry=document.createElement('button');retry.textContent='다시 확인';retry.onclick=()=>{msg.remove();retry.remove();openCheckin();};checkinForm.after(msg,retry); }
}
checkinForm.addEventListener('submit', async event => {
  event.preventDefault(); if (passengerBusy) return;
  const nickname = checkinNickname.value.trim();
  if (!nickname || [...nickname].length > 12) { checkinMessage.textContent = '닉네임을 1~12글자로 입력해 주세요.'; return; }
  const password = checkinForm.elements.passengerPassword.value;
  const confirm = checkinForm.elements.passengerPasswordConfirm.value;
  if (password.length < 8 || password.length > 128) { checkinMessage.textContent = '비밀번호는 8~128자로 설정해 주세요.'; return; }
  if (password !== confirm) { checkinMessage.textContent = '비밀번호 확인이 일치하지 않습니다.'; return; }
  const character = checkinForm.elements.passengerCharacter.value;
  if (!Object.hasOwn(CHARACTER_EMOJI,character)) return;
  passengerBusy = true; const submit = checkinForm.querySelector('[type=submit]'); submit.disabled = true;
  checkinMessage.textContent = 'DB에 새 승객을 등록하는 중...';
  try {
    const data = await passengerApi('register',{nickname,password,character,runePuzzle:newRunePuzzle()});
    const p = progressFromServer(data);
    setPassenger(p);
  } catch(e) { checkinMessage.textContent = `승객 등록 실패: ${e.message}`; }
  finally { passengerBusy = false; submit.disabled = false; }
});
changePassengerButton.addEventListener('click', openCheckin);
const saveExitButton = document.createElement('button');
saveExitButton.type = 'button'; saveExitButton.textContent = '💾 저장 후 종료';
saveExitButton.className = 'passenger-change';
changePassengerButton.after(saveExitButton);
saveExitButton.addEventListener('click', async () => {
  if (!currentPassenger || passengerBusy) return;
  saveExitButton.disabled = true;
  try { await window.mittaSaveAndExit(); }
  catch(e) { alert(`저장 후 종료할 수 없습니다. DB 연결을 확인해 주세요.\n${e.message}`); }
  finally { saveExitButton.disabled = false; }
});
function enqueueProgressSave() {
  if (!currentPassenger) return pendingSave;
  const id = currentPassenger.id;
  pendingSave = pendingSave.catch(()=>{}).then(async () => {
    if (!currentPassenger || currentPassenger.id !== id) throw Error('승객이 변경되었습니다.');
    saving = true; showSaveStatus('☁️ 저장 중...');
    try {
      const result = await passengerApi('save',{completedStages:[...completedStages],revision:passengerRevision});
      completedStages = sanitizeProgress(result.progress.completed_stages);
      currentPassenger.completedStages = [...completedStages];
      updateProgress();
      passengerRevision = result.progress.revision;
      currentPassenger.revision = passengerRevision;
      saveError = null; showSaveStatus('☁️ 저장 완료');
    } catch(e) { saveError = e; showSaveStatus('⚠️ DB 저장 실패 — 다시 시도 필요'); throw e; }
    finally { saving = false; }
  });
  return pendingSave;
}
async function saveProgressNow() {
  await pendingSave.catch(() => {});
  if (currentPassenger) await enqueueProgressSave();
}
// 게이트 인증 만료 시 호출할 수 있는 공통 저장 진입점.
window.mittaSaveProgress = saveProgressNow;
window.mittaSaveAndExit = async () => {
  if (!currentPassenger) return;
  await saveProgressNow();
  await openCheckin();
};
// Existing passengers can sign in on any device using nickname + password.
const restoreWrap = document.createElement('div');
restoreWrap.style.cssText = 'margin-top:16px;padding:12px;border:1px solid #bba9a0;border-radius:12px;';
restoreWrap.innerHTML = '<strong>🎫 기존 승객 이어하기</strong><p style="font-size:12px">등록한 닉네임과 비밀번호를 입력해 주세요.</p><form id="dbRestoreForm"><input name="nickname" aria-label="승객 닉네임" placeholder="스푼 닉네임" maxlength="12" required style="width:100%;margin:4px 0;padding:8px"><input name="password" type="password" autocomplete="current-password" aria-label="비밀번호" placeholder="비밀번호" minlength="8" maxlength="128" required style="width:100%;margin:4px 0;padding:8px"><button type="submit" class="checkin-submit">기존 기록 불러오기</button></form><p id="dbRestoreMessage" role="status"></p>';
checkinForm.after(restoreWrap);
restoreWrap.querySelector('form').addEventListener('submit', async event => {
  event.preventDefault(); if (passengerBusy) return; passengerBusy = true;
  const form = event.currentTarget, msg = restoreWrap.querySelector('#dbRestoreMessage');
  msg.textContent = '불러오는 중...';
  try {
    const data = await passengerApi('login',{nickname:form.elements.nickname.value.trim(),password:form.elements.password.value});
    form.reset(); if(data.resetRequired){restoreWrap.style.display='none';showPasswordChange(true);}else setPassenger(progressFromServer(data));
  } catch(e) { msg.textContent = `로그인 실패: ${e.message}`; }
  finally { passengerBusy = false; }
});
const passwordWrap=document.createElement('div');passwordWrap.hidden=true;passwordWrap.innerHTML='<h3>비밀번호 변경</h3><form><input name="old" type="password" autocomplete="current-password" placeholder="현재 또는 임시 비밀번호" required minlength="8" maxlength="128"><input name="next" type="password" autocomplete="new-password" placeholder="새 비밀번호" required minlength="8" maxlength="128"><input name="again" type="password" autocomplete="new-password" placeholder="새 비밀번호 확인" required minlength="8" maxlength="128"><button class="checkin-submit">비밀번호 변경</button></form><p role="status"></p><button type="button" class="cancel-password">취소 / 다시 로그인</button>';restoreWrap.after(passwordWrap);
function showPasswordChange(required){passwordWrap.hidden=false;passwordWrap.dataset.required=String(required);passwordWrap.querySelector('form').reset();passwordWrap.querySelector('p').textContent=required?'임시 비밀번호를 변경해야 탑승할 수 있습니다.':'';checkinOverlay.hidden=false;main.inert=true;document.body.classList.add('checkin-active');checkinForm.style.display='none';restoreWrap.style.display='none';migrationWrap.style.display='none';}
passwordWrap.querySelector('.cancel-password').onclick=async()=>{if(passengerBusy)return;passwordWrap.hidden=true;if(currentPassenger){setPassenger(currentPassenger);}else{await passengerApi('logout');await openCheckin();}};
passwordWrap.querySelector('form').onsubmit=async e=>{e.preventDefault();if(passengerBusy)return;const f=e.currentTarget,msg=passwordWrap.querySelector('p');if(f.elements.next.value!==f.elements.again.value){msg.textContent='새 비밀번호 확인이 다릅니다.';return;}passengerBusy=true;try{const d=await passengerApi('changePassword',{currentPassword:f.elements.old.value,newPassword:f.elements.next.value});f.reset();passwordWrap.hidden=true;setPassenger(progressFromServer(d));showSaveStatus('비밀번호 변경 완료');}catch(err){msg.textContent=err.message;}finally{passengerBusy=false;}};
const passwordButton=document.createElement('button');passwordButton.type='button';passwordButton.textContent='비밀번호 변경';changePassengerButton.after(passwordButton);passwordButton.onclick=()=>{if(currentPassenger&&!passengerBusy)showPasswordChange(false);};
// One-time migration for accounts created with recovery codes in the old version.
const migrationWrap=document.createElement('details');
migrationWrap.style.cssText='margin-top:12px;font-size:12px;';
migrationWrap.innerHTML='<summary>이전 버전 승객 기록 전환 (복구코드 보유자)</summary><form id="legacyMigrationForm"><input name="nickname" placeholder="기존 닉네임" maxlength="12" required style="width:100%;margin:4px 0;padding:8px"><input name="recoveryCode" placeholder="기존 복구코드" required style="width:100%;margin:4px 0;padding:8px"><input name="password" type="password" autocomplete="new-password" placeholder="새 비밀번호 (8자 이상)" minlength="8" maxlength="128" required style="width:100%;margin:4px 0;padding:8px"><button type="submit" class="checkin-submit">기존 기록에 비밀번호 설정</button></form><p id="legacyMigrationMessage" role="status"></p>';
restoreWrap.after(migrationWrap);
migrationWrap.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault(); if(passengerBusy)return; passengerBusy=true;
  const form=event.currentTarget,msg=migrationWrap.querySelector('#legacyMigrationMessage');
  try{
    const data=await passengerApi('migrate',{nickname:form.elements.nickname.value.trim(),recoveryCode:form.elements.recoveryCode.value.trim(),password:form.elements.password.value});
    removeKnownPassenger(data.passenger.id);form.reset();setPassenger(progressFromServer(data));
  }catch(e){msg.textContent=`기록 전환 실패: ${e.message}`;}
  finally{passengerBusy=false;}
});
function isMoonUnlocked() {
  return CLUE_STAGES.every((id) => completedStages.includes(id));
}

function updateProgress() {
  starCount.textContent = `⭐ ${completedStages.length} / 13`;

  journalCount.textContent = `${
    CLUE_STAGES.filter((id) => completedStages.includes(id)).length
  } / 12`;

  certificateButton.disabled = !completedStages.includes('moon');

  document.querySelectorAll('.map_point').forEach((button) => {
    button.classList.toggle('is-cleared', completedStages.includes(button.dataset.stage));
  });
}

let rankedGeneration = 0;
function completeStage(id, token, answer, passengerId) {
  if (!currentPassenger || currentPassenger.id !== passengerId) return;
  pendingSave = pendingSave.catch(()=>{}).then(async()=>{
    if (!currentPassenger || currentPassenger.id !== passengerId) return;
    const wasCleared = completedStages.includes(id);
    try {
      const result = await passengerApi('finishRanked',{stage:id,token,answer});
      completedStages = sanitizeProgress(result.progress.completed_stages);
      passengerRevision = result.progress.revision;
      currentPassenger.completedStages = [...completedStages];
      currentPassenger.revision = passengerRevision;
      updateProgress(); showSaveStatus('☁️ 기록 및 마일리지 저장 완료');
      if (!wasCleared && id !== 'moon' && currentStage === id && runeClues()[id]) showClueReward(id);
    } catch(e) {
      // A lost response may have committed; reload authoritative progress.
      try { const data=await passengerApi('me'); completedStages=sanitizeProgress(data.progress.completed_stages); passengerRevision=data.progress.revision; currentPassenger.completedStages=[...completedStages]; currentPassenger.revision=passengerRevision; updateProgress(); } catch {}
      showSaveStatus('⚠️ 기록 저장 확인 필요'); alert('기록 저장을 확인하지 못했습니다. 다시 플레이하거나 기록을 확인해 주세요.');
    }
  });
}
function stopGames() {
  rankedGeneration++;
  if (typeof CandyGame !== 'undefined') CandyGame.stop();

  if (typeof CaveGame !== 'undefined') CaveGame.stop();

  if (typeof PotionGame !== 'undefined') PotionGame.stop();

  if (typeof TreatGame !== 'undefined') TreatGame.stop();

  if (typeof ShelterGame !== 'undefined') ShelterGame.stop();

  if (typeof CakeGame !== 'undefined') CakeGame.stop();

  if (typeof BroomGame !== 'undefined') BroomGame.stop();

  if (typeof KitchenGame !== 'undefined') KitchenGame.stop();

  if (typeof HatGame !== 'undefined') HatGame.stop();

  if (typeof GhostGame !== 'undefined') GhostGame.stop();

  if (typeof ForestGame !== 'undefined') ForestGame.stop();

  if (typeof MoonGame !== 'undefined') MoonGame.stop();
}

function showClueReward(id) {
  if (modal.hidden) return;

  const clue = runeClues()[id];

  const existing = modalBody.querySelector('.rune-reward');

  if (existing) existing.remove();

  const reward = document.createElement('aside');

  reward.className = 'rune-reward';

  reward.innerHTML = `<h3>⭐ 별 1개 + 📜 비밀 단서 발견!</h3><div class="rune-reward-symbol"></div><strong></strong><p></p><button type="button">탐험 수첩에서 확인하기</button>`;

  reward.querySelector('.rune-reward-symbol').textContent = clue.symbol;

  reward.querySelector('strong').textContent = clue.title;

  reward.querySelector('p').textContent = clue.text;

  reward.querySelector('button').addEventListener('click', openJournal);

  modalBody.append(reward);

  reward.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function showDialog(title) {
  if (!currentPassenger) return;

  stopGames();

  previousFocus = modal.hidden ? document.activeElement : previousFocus;

  currentStage = null;

  modalTitle.textContent = title;

  modalBody.replaceChildren();

  modal.hidden = false;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';

  main.inert = true;

  closeButton.focus();
}

function openJournal() {
  showDialog('📜 느요미의 룬 탐험 수첩');

  const wrap = document.createElement('section');

  wrap.className = 'rune-journal';

  const intro = document.createElement('p');

  intro.textContent =
    '12개 장소의 힌트로 여섯 룬의 순서를 해독하세요. 룬 번호는 그림 파일의 번호와 같습니다.';

  wrap.append(intro);

  CLUE_STAGES.forEach((id, index) => {
    const found = completedStages.includes(id);

    const entry = document.createElement('article');

    entry.className = `rune-entry${found ? ' is-found' : ''}`;

    const heading = document.createElement('h3');

    heading.textContent = `${index + 1}. ${stages[id]} ${found ? '📜' : '🔒'}`;

    const content = document.createElement('p');

    content.textContent = found ? runeClues()[id].text : '아직 발견하지 못한 단서';

    entry.append(heading, content);

    wrap.append(entry);
  });

  modalBody.append(wrap);
}

function openCertificate() {
  if (!currentPassenger || !completedStages.includes('moon')) return;

  showDialog("✈️ Mitta's Airline 탑승 인증서");

  const passengerName = `${currentPassenger.nickname} 승객님`;

  modalBody.innerHTML = `

    <section class="mitta-pass-area">

      <div class="mitta-boarding-pass" id="mittaBoardingPass" role="img" aria-label="미타에어 할로윈섬 여행 완료 기념 탑승권">

        <div class="mitta-pass-main">

          <div class="mitta-pass-header"><div><b>✈ Mitta's Airline</b><small>MAGICAL HALLOWEEN FLIGHT</small></div><span aria-hidden="true">☾ ✦</span></div>

          <div class="mitta-pass-route"><div><small>FROM</small><strong>HWI</strong><span>HALLOWEEN ISLAND</span></div><div class="mitta-pass-route-line" aria-hidden="true">✈</div><div><small>TO</small><strong>???</strong><span>NEXT ADVENTURE</span></div></div>

          <div class="mitta-pass-fields"><div><small>PASSENGER</small><b class="mitta-pass-name"></b></div><div><small>FLIGHT</small><b>MITTA-013</b></div><div><small>ADVENTURE</small><b>13 / 13 COMPLETE</b></div><div><small>CLASS</small><b>MAGICAL EXPLORER</b></div></div>

          <div class="mitta-pass-thanks">🌙 모든 마법의 룬을 완성했습니다. <span>THANK YOU FOR FLYING WITH MITTA'S AIRLINE</span></div>

        </div>

        <div class="mitta-pass-stub"><span class="mitta-stub-title">BOARDING PASS</span><strong>HWI <span>✈</span> ???</strong><small>MITTA-013</small><div class="mitta-pass-barcode" aria-hidden="true"></div><small>ADVENTURE COMPLETE</small><span class="mitta-pass-stamp">✓</span></div>

      </div>

      <div class="mitta-pass-actions"><button type="button" class="mitta-pass-print">🖨️ 인증서 인쇄하기</button><button type="button" class="mitta-pass-save">📥 PNG로 저장하기</button></div>

    </section>`;

  modalBody.querySelector('.mitta-pass-name').textContent = passengerName;

  modalBody.querySelector('.mitta-pass-print').addEventListener('click', () => window.print());

  modalBody
    .querySelector('.mitta-pass-save')
    .addEventListener('click', () => saveBoardingPassPNG(passengerName));
}

// Standalone, high-resolution Canvas rendering: no external CDN or third-party dependencies.

function saveBoardingPassPNG(passengerName) {
  const canvas = document.createElement('canvas');

  canvas.width = 1500;
  canvas.height = 600;

  const ctx = canvas.getContext('2d');

  const W = canvas.width,
    H = canvas.height,
    stub = 360;

  const round = (x, y, w, h, r, fill) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  round(0, 0, W, H, 30, '#fbf4ff');

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 30);
  ctx.clip();

  ctx.fillStyle = '#39265d';
  ctx.fillRect(0, 0, W, 118);

  ctx.fillStyle = '#fff0ce';
  ctx.font = 'bold 47px Georgia, serif';
  ctx.fillText("✈ Mitta's Airline", 52, 70);

  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#d7b8ff';
  ctx.fillText('MAGICAL HALLOWEEN FLIGHT', 55, 101);

  ctx.font = '45px serif';
  ctx.fillStyle = '#f9d78c';
  ctx.fillText('☾ ✦', 1010, 72);

  ctx.fillStyle = '#503475';
  ctx.font = '18px sans-serif';
  ctx.fillText('FROM', 58, 172);
  ctx.fillText('TO', 805, 172);

  ctx.font = 'bold 78px sans-serif';
  ctx.fillText('HWI', 54, 260);
  ctx.fillText('???', 800, 260);

  ctx.font = '19px sans-serif';
  ctx.fillText('HALLOWEEN ISLAND', 58, 293);
  ctx.fillText('NEXT ADVENTURE', 805, 293);

  ctx.font = '48px sans-serif';
  ctx.fillText('✈', 555, 251);

  ctx.strokeStyle = '#d7c2e6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(55, 326);
  ctx.lineTo(1070, 326);
  ctx.stroke();

  const field = (x, y, label, value) => {
    ctx.fillStyle = '#9477ab';
    ctx.font = '18px sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#503475';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(value, x, y + 35);
  };

  field(58, 365, 'PASSENGER', passengerName);
  field(580, 365, 'FLIGHT', 'MITTA-013');
  field(58, 450, 'ADVENTURE', '13 / 13 COMPLETE');
  field(580, 450, 'CLASS', 'MAGICAL EXPLORER');

  ctx.fillStyle = '#6c4992';
  ctx.font = 'bold 23px sans-serif';
  ctx.fillText('☾  모든 마법의 룬을 완성했습니다.', 58, 545);

  ctx.fillStyle = '#ede0f8';
  ctx.fillRect(W - stub, 118, stub, H - 118);

  ctx.strokeStyle = '#ad87ca';
  ctx.setLineDash([11, 10]);
  ctx.beginPath();
  ctx.moveTo(W - stub, 122);
  ctx.lineTo(W - stub, H);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#6c4992';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('BOARDING PASS', W - stub + 35, 168);

  ctx.font = 'bold 43px sans-serif';
  ctx.fillText('HWI → ???', W - stub + 35, 245);

  ctx.font = '22px sans-serif';
  ctx.fillText('MITTA-013', W - stub + 35, 292);

  ctx.fillStyle = '#493361';
  for (let i = 0; i < 74; i++) {
    const x = W - stub + 34 + i * 3.8;
    const w = i % 5 === 0 ? 3 : 1.6;
    ctx.fillRect(x, 330, w, 95);
  }

  ctx.fillStyle = '#80609b';
  ctx.font = '17px sans-serif';
  ctx.fillText('ADVENTURE COMPLETE', W - stub + 35, 461);

  ctx.font = 'bold 62px sans-serif';
  ctx.fillText('✓', W - stub + 145, 540);

  ctx.restore();

  const download = (url) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mitta_Air_Boarding_Pass.png';
    document.body.append(a);
    a.click();
    a.remove();
  };

  if (canvas.toBlob) {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      download(url);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  } else download(canvas.toDataURL('image/png'));
}

async function startStageGame(stage) {
  const games = {
    candy: typeof CandyGame !== 'undefined' ? CandyGame : null,

    cave: typeof CaveGame !== 'undefined' ? CaveGame : null,

    potion: typeof PotionGame !== 'undefined' ? PotionGame : null,

    treat: typeof TreatGame !== 'undefined' ? TreatGame : null,

    shelter: typeof ShelterGame !== 'undefined' ? ShelterGame : null,

    cake: typeof CakeGame !== 'undefined' ? CakeGame : null,

    hut: typeof HutGame !== 'undefined' ? HutGame : null,

    broom: typeof BroomGame !== 'undefined' ? BroomGame : null,

    kitchen: typeof KitchenGame !== 'undefined' ? KitchenGame : null,

    hat: typeof HatGame !== 'undefined' ? HatGame : null,

    ghost: typeof GhostGame !== 'undefined' ? GhostGame : null,

    forest: typeof ForestGame !== 'undefined' ? ForestGame : null,

    moon: typeof MoonGame !== 'undefined' ? MoonGame : null,
  };

  if (stage === 'moon' && completedStages.includes('moon')) {
    MoonGame.start(modalBody, ()=>{}, {completed:true,puzzle:passengerRunePuzzle(),onCertificate:openCertificate});
    const replay=document.createElement('button'); replay.textContent='룬 퍼즐 기록 도전'; replay.onclick=()=>startRankedGame(); modalBody.prepend(replay);
  } else await startRankedGame();
  async function startRankedGame(){
    const generation=++rankedGeneration, passengerId=currentPassenger.id;
    modalBody.textContent='탑승 기록 준비 중…';
    try {
      await pendingSave.catch(()=>{});
      if(generation!==rankedGeneration)return;
      const {token}=await passengerApi('startRanked',{stage});
      if(generation!==rankedGeneration||currentStage!==stage||currentPassenger?.id!==passengerId)return;
      let sent=false;
      const finish=answer=>{if(sent||generation!==rankedGeneration)return;sent=true;completeStage(stage,token,stage==='moon'?answer:null,passengerId);};
      if(stage==='moon') MoonGame.start(modalBody,finish,{completed:false,puzzle:passengerRunePuzzle(),onCertificate:openCertificate});
      else if(games[stage]) games[stage].start(modalBody,finish);
    } catch(e){if(generation===rankedGeneration)modalBody.textContent='기록 서버 연결 실패: '+e.message;}
  }

}

function openStage(button) {
  if (!currentPassenger) return;

  const stage = button.dataset.stage;

  if (!Object.hasOwn(stages, stage)) return;

  if (stage === 'moon' && !isMoonUnlocked()) {
    alert(
      '🔒 달빛 전망대는 아직 열리지 않았습니다.\n\n다른 12개 스테이지를 모두 완료해야 입장할 수 있습니다.',
    );

    return;
  }

  showDialog(stages[stage]);

  currentStage = stage;

  startStageGame(stage);
}

function closeModal() {
  stopGames();

  modal.hidden = true;
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';

  main.inert = false;

  currentStage = null;

  modalBody.replaceChildren();

  previousFocus?.focus();
}

document

  .querySelectorAll('.map_point')

  .forEach((button) => button.addEventListener('click', () => openStage(button)));

journalButton.addEventListener('click', openJournal);

certificateButton.addEventListener('click', openCertificate);

closeButton.addEventListener('click', closeModal);

modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.hidden) closeModal();
});

modal.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || modal.hidden) return;

  const focusable = [
    ...modal.querySelectorAll(
      'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => el.getClientRects().length > 0);

  if (!focusable.length) {
    event.preventDefault();

    closeButton.focus();

    return;
  }

  if (event.shiftKey && document.activeElement === focusable[0]) {
    event.preventDefault();

    focusable.at(-1).focus();
  } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
    event.preventDefault();

    focusable[0].focus();
  }
});

openCheckin();
