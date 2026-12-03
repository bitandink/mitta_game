(() => {
  const modes={all:'종합',explore:'탐험',weekly:'주간',speed:'합산 기록',stage:'게임별'};
  const grades=[[10000,'ROYAL VIP'],[5000,'PLATINUM'],[3000,'GOLD'],[1500,'SILVER'],[500,'ECONOMY'],[0,'신규 탑승객']];
  const grade=m=>grades.find(([n])=>m>=n)[1];
  const fmt=n=>Number(n||0).toLocaleString('ko-KR');
  const time=n=>n==null?'기록 없음':`${Math.floor(n/60000)}분 ${(n%60000/1000).toFixed(1)}초`;
  function el(tag,txt,cls){const x=document.createElement(tag);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x;}
  function open(profileOnly){
    if(!currentPassenger)return;
    showDialog(profileOnly?'✈ 나의 승객 여권':'🏆 미타에어 명예의 전당');
    const root=el('section',null,'rank-v2');modalBody.append(root);
    const tabs=el('div',null,'rank-tabs'), select=el('select'), content=el('div');
    let mode='all', request=0;
    select.setAttribute('aria-label','미니게임 선택');
    Object.entries(stages).forEach(([id,name])=>{const o=el('option',name);o.value=id;select.append(o);});
    if(!profileOnly){root.append(tabs,select);for(const [id,name] of Object.entries(modes)){const b=el('button',name);b.type='button';b.onclick=()=>{mode=id;load();};b.dataset.mode=id;tabs.append(b);}select.onchange=load;}
    root.append(content);
    async function load(){
      const seq=++request;select.hidden=mode!=='stage';for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
      content.replaceChildren(el('p','운항 기록을 불러오는 중…'));
      try{
        await pendingSave.catch(()=>{});
        const d=await passengerApi('rankings',{mode,stage:select.value||'candy'});
        if(seq!==request||!root.isConnected)return;
        content.replaceChildren();const p=d.profile;
        if(p){const panel=el('div',null,'rank-profile');panel.append(makePassengerAvatar(p.character),el('h3',p.nickname+' 승객님'),el('strong',grade(p.mileage)),el('p',`${fmt(p.mileage)} M · 탐험 ${p.clears}/13 · 이번 주 ${fmt(p.weekly)} M`));
          if(!profileOnly)panel.append(el('p',d.me?`내 순위 ${d.me.position}위`:'아직 순위 기록이 없어요.'));
          const next=grades.slice().reverse().find(([n])=>n>p.mileage);if(next)panel.append(el('small',`다음 등급 ${next[1]}까지 ${fmt(next[0]-p.mileage)} M`));content.append(panel);}
        if(profileOnly){content.append(el('h3','나의 게임 기록'));const records=new Map(d.records.map(r=>[r.stage,r.best_ms]));for(const [id,name] of Object.entries(stages)){const row=el('div',null,'rank-row');row.append(el('span',name),el('strong',records.has(id)?(records.get(id)==null?'완료 · 시간 미기록':time(records.get(id))):'미완료'));content.append(row);}return;}
        content.append(el('p',mode==='speed'?'13개 게임별 최고 시간의 합계 (연속 스피드런 아님)':mode==='weekly'?'한국 시간 월요일 00시 기준 · 과거 보상 제외':mode==='stage'?'게임 시작부터 완료 요청까지의 서버 측 경과 시간':'동점은 공동 순위 · 상위 100명 표시','rank-note'));
        if(!d.rows.length)content.append(el('p','아직 등록된 기록이 없어요.'));
        for(const r of d.rows){const row=el('div',null,'rank-row'+(r.is_me?' rank-me':''));const name=el('div',null,'rank-name');name.append(makePassengerAvatar(r.character),el('span',r.nickname));row.append(el('b',`${r.position}위`),name,el('strong',mode==='speed'?time(r.speed):mode==='stage'?time(r.stage_ms):mode==='explore'?`${r.clears}/13`:`${fmt(mode==='weekly'?r.weekly:r.mileage)} M`));content.append(row);}
        content.append(el('small','친선 랭킹 · 브라우저 게임 완료 신호 기반으로 실제 플레이 조작을 완전히 검증하지는 않습니다.','rank-note'));
      }catch(e){if(seq===request&&root.isConnected){const retry=el('button','다시 시도');retry.onclick=load;content.replaceChildren(el('p',e.message),retry);}}
    }
    load();
  }
  document.getElementById('rankingButton').onclick=()=>open(false);
  document.getElementById('profileButton').onclick=()=>open(true);
})();
