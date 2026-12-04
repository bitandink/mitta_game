import {randomBytes, randomUUID, scryptSync, timingSafeEqual, createHmac} from 'node:crypto';
import {allowed,cookie,db,noCache,sign,verify,state} from './_lib.mjs';

const STAGES=new Set(['candy','cave','potion','treat','shelter','cake','hut','broom','kitchen','hat','ghost','forest','moon']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validPuzzle=p=>p&&Array.isArray(p.answer)&&p.answer.length===6&&new Set(p.answer).size===6&&p.answer.every(n=>Number.isInteger(n)&&n>=1&&n<=33)&&Array.isArray(p.choices)&&p.choices.length===12&&new Set(p.choices).size===12&&p.choices.every(n=>Number.isInteger(n)&&n>=1&&n<=33)&&p.answer.every(n=>p.choices.includes(n));
const validStages=s=>Array.isArray(s)&&s.length<=13&&s.every(x=>STAGES.has(x))&&new Set(s).size===s.length;
const digest=(code,salt)=>scryptSync(code,salt,32).toString('hex');
// An indexed, keyed identifier prevents scanning all accounts with a shared nickname.
// Never use an ordinary unsalted password hash as a lookup key.
const lookup=(nickname,password)=>createHmac('sha256',process.env.SESSION_SECRET).update(JSON.stringify([nickname.normalize('NFC'),password])).digest('hex');
const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=128&&Buffer.byteLength(p,'utf8')<=256;
const validNickname=n=>!!n&&[...n].length<=12;
const matchesHash=(candidate,secret)=>{
 const [salt,hash]=(candidate||'').split(':');
 if(!/^[a-f0-9]{32}$/.test(salt||'')||!/^[a-f0-9]{64}$/.test(hash||''))return false;
 return timingSafeEqual(Buffer.from(hash,'hex'),Buffer.from(digest(secret,salt),'hex'));
};
const hashSecret=secret=>{const salt=randomBytes(16).toString('hex');return `${salt}:${digest(secret,salt)}`};
const getCookie=(req,name)=>req.headers.cookie?.match(new RegExp('(?:^|;\\s*)'+name+'=([^;]+)'))?.[1];
const passengerSession=req=>{const v=verify(getCookie(req,'mitta_passenger'));return v?.kind==='passenger'&&uuid.test(v.id)&&Number.isSafeInteger(v.exp)&&v.exp>Date.now()?v:null};
const sessionCookie=(res,id,version=0)=>res.setHeader('Set-Cookie',`mitta_passenger=${sign({kind:'passenger',id,version,exp:Date.now()+7*86400000})}; HttpOnly; Secure; SameSite=Strict; Path=/api/passengers; Max-Age=604800`);
const clearCookie=res=>res.setHeader('Set-Cookie','mitta_passenger=; HttpOnly; Secure; SameSite=Strict; Path=/api/passengers; Max-Age=0');
const fail=(res,status,error)=>res.status(status).json({error});
const one=async(path)=>{const r=await db(path);return r?.[0]||null};
const profile=async id=>{const p=await one(`game_passengers?id=eq.${id}&select=id,nickname,character`);const g=await one(`game_progress?passenger_id=eq.${id}&select=completed_stages,rune_puzzle,revision,saved_at`);return p&&g?{passenger:p,progress:g}:null};
const sameOrigin=req=>{const origin=req.headers.origin;const host=req.headers['x-forwarded-host']||req.headers.host;return !origin||(typeof host==='string'&&new URL(origin).host===host)};
export default async function handler(req,res){
 noCache(res);
 if(!['POST','GET'].includes(req.method))return fail(res,405,'지원하지 않는 요청입니다.');
 if(!sameOrigin(req))return fail(res,403,'요청 출처가 올바르지 않습니다.');
 try{
  const gateSession=cookie(req),gate=await state(gateSession);
  if(!allowed(gateSession,gate))return fail(res,401,'탑승코드 인증이 필요합니다.');
  const action=req.method==='GET'?'me':req.body?.action;
  const account=gate.passenger_id?await one(`game_passengers?id=eq.${gate.passenger_id}&select=id,nickname,account_status,session_version`):null;
  if(gate.passenger_id&&(!account||account.account_status!=='active'))return fail(res,403,'비활성 계정입니다. 관리자에게 문의해 주세요.');
  if(action==='checkin'){
   const c=account?await one(`passenger_credentials?passenger_id=eq.${account.id}&select=password_hash`):null;
   return res.status(200).json({nickname:account?.nickname||gate.nickname,mode:!account?'register':c?.password_hash?'login':'migrate'});
  }
  if(['login','register','migrate'].includes(action)){
   const permitted=await db('rpc/mitta_auth_limit',{method:'POST',body:JSON.stringify({p_slot:gate.id})});
   if(!permitted)return fail(res,429,'인증 요청이 너무 많습니다. 10분 후 다시 시도해 주세요.');
  }
  if(action==='register'){
   if(req.method!=='POST')return fail(res,405,'잘못된 요청입니다.');
   const nickname=typeof req.body.nickname==='string'?req.body.nickname.trim().normalize('NFC'):'';
   const password=req.body.password;
   const character=req.body.character,puzzle=req.body.runePuzzle;
   if(!validNickname(nickname)||!validPassword(password)||typeof character!=='string'||character.length>40||!validPuzzle(puzzle))return fail(res,400,'닉네임 또는 비밀번호(8~128자)를 확인해 주세요.');
   const passwordLookup=null;
   const id=randomUUID();
   if(gate.passenger_id||gate.nickname!==nickname)return fail(res,403,'이 코드에 지정된 신규 승객만 등록할 수 있습니다.');
   await db('rpc/mitta_register_personal',{method:'POST',body:JSON.stringify({p_slot:gate.id,p_version:gateSession.v,p_id:id,p_nickname:nickname,p_character:character,p_puzzle:puzzle,p_lookup:passwordLookup,p_password:hashSecret(password)})});
   sessionCookie(res,id);return res.status(201).json({ok:true,...await profile(id)});
  }
  if(action==='login'){
   const nickname=typeof req.body?.nickname==='string'?req.body.nickname.trim().normalize('NFC'):'';
   const password=req.body?.password;
   if(!validNickname(nickname)||!validPassword(password))return fail(res,400,'닉네임과 비밀번호를 확인해 주세요.');
   if(!account)return fail(res,403,'신규 승객 코드입니다. 최초 탑승 수속을 진행해 주세요.');
   const credential=await one(`passenger_credentials?passenger_id=eq.${account.id}&select=passenger_id,password_hash,reset_required,reset_expires_at`);
   if(!credential||credential.passenger_id!==gate.passenger_id||!matchesHash(credential.password_hash,password)){console.warn('Passenger login rejected',{reason:!credential?'missing_credentials':credential.passenger_id!==gate.passenger_id?'slot_mismatch':'password_mismatch',passengerId:account.id});return fail(res,401,'닉네임 또는 비밀번호가 올바르지 않습니다.');}
   const data=await profile(credential.passenger_id);
   if(!data){console.warn('Passenger login rejected',{reason:'missing_profile_or_progress',passengerId:account.id});return fail(res,409,'승객 기록을 찾을 수 없습니다. 관리자에게 문의하세요.');}
   if(data.passenger.nickname.trim().normalize('NFC')!==nickname){console.warn('Passenger login rejected',{reason:'nickname_mismatch',passengerId:account.id});return fail(res,401,'닉네임 또는 비밀번호가 올바르지 않습니다.');}
   if(credential.reset_required&&!(Date.parse(credential.reset_expires_at)>Date.now()))return fail(res,403,'임시 비밀번호가 만료되었습니다. 관리자에게 문의하세요.');
   sessionCookie(res,credential.passenger_id,account.session_version);return res.status(200).json({ok:true,...data,resetRequired:credential.reset_required});
  }
  // Existing passengers can migrate without losing their original saved progress.
  if(action==='migrate'){
   const nickname=typeof req.body?.nickname==='string'?req.body.nickname.trim().normalize('NFC'):'';
   const recoveryCode=req.body?.recoveryCode,password=req.body?.password;
   if(!validNickname(nickname)||typeof recoveryCode!=='string'||recoveryCode.length>200||!validPassword(password))return fail(res,400,'이전 승객 정보를 확인해 주세요.');
   const passwordLookup=null;
   const matches=await db(`game_passengers?nickname=eq.${encodeURIComponent(nickname)}&select=id&limit=100`);
   let id=null;
   for(const candidate of matches||[]){
    if(candidate.id!==gate.passenger_id)continue;
    const c=await one(`passenger_credentials?passenger_id=eq.${candidate.id}&select=recovery_hash,password_hash`);
    if(c?.password_hash)continue;
    if(matchesHash(c?.recovery_hash,recoveryCode)){id=candidate.id;break;}
   }
   if(!id)return fail(res,401,'기존 승객 정보가 일치하지 않습니다.');
   const rows=await db(`passenger_credentials?passenger_id=eq.${id}&password_hash=is.null`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({password_lookup:passwordLookup,password_hash:hashSecret(password)})});
   if(!rows?.length)return fail(res,409,'이미 이전된 승객입니다.');
   sessionCookie(res,id,account.session_version);return res.status(200).json({ok:true,...await profile(id)});
  }
  if(action==='logout'){clearCookie(res);return res.status(200).json({ok:true});}
  const s=passengerSession(req);if(!s||s.id!==gate.passenger_id||(s.version??0)!==account?.session_version)return fail(res,401,'승객 인증이 필요합니다.');
  const credential=await one(`passenger_credentials?passenger_id=eq.${s.id}&select=password_hash,reset_required,reset_expires_at`);
  if(action==='changePassword'){
   const old=req.body?.currentPassword,next=req.body?.newPassword;
   if(!validPassword(old)||!validPassword(next)||old===next)return fail(res,400,'현재 비밀번호와 다른 새 비밀번호(8~128자)를 입력하세요.');
   if(!await db('rpc/mitta_auth_limit',{method:'POST',body:JSON.stringify({p_slot:gate.id})}))return fail(res,429,'10분 후 다시 시도하세요.');
   if(!matchesHash(credential?.password_hash,old))return fail(res,401,'현재 비밀번호 오류');
   if(credential.reset_required&&!(Date.parse(credential.reset_expires_at)>Date.now()))return fail(res,403,'임시 비밀번호 만료');
   const version=await db('rpc/mitta_change_password',{method:'POST',body:JSON.stringify({p_id:s.id,p_old_hash:credential.password_hash,p_hash:hashSecret(next),p_version:account.session_version})});
   sessionCookie(res,s.id,version);return res.status(200).json({ok:true,...await profile(s.id)});
  }
  if(!credential?.password_hash)return fail(res,401,'승객 인증 정보가 없습니다.');
  if(credential?.reset_required)return fail(res,403,'비밀번호를 먼저 변경하세요.');
  if(action==='me'){const data=await profile(s.id);return data?res.status(200).json({ok:true,...data}):fail(res,404,'승객을 찾지 못했습니다.');}
  if(action==='rankings'){
   const mode=req.body?.mode,stage=req.body?.stage||'candy';
   if(!['all','weekly','explore','speed','stage'].includes(mode)||!STAGES.has(stage))return fail(res,400,'랭킹 유형 오류');
   return res.status(200).json(await db('rpc/mitta_rankings',{method:'POST',body:JSON.stringify({p_id:s.id,p_mode:mode,p_stage:stage})}));
  }
  if(action==='startRanked'||action==='finishRanked'){
   const stage=req.body?.stage;
   if(!STAGES.has(stage))return fail(res,400,'스테이지 오류');
   const args={p_id:s.id,p_stage:stage};
   if(action==='finishRanked'){
    if(typeof req.body.token!=='string'||!uuid.test(req.body.token))return fail(res,400,'플레이 인증 오류');
    args.p_token=req.body.token;args.p_answer=req.body.answer||null;
   }
   const result=await db('rpc/'+(action==='startRanked'?'mitta_start_ranked':'mitta_finish_ranked'),{method:'POST',body:JSON.stringify(args)});
   return res.status(200).json(action==='startRanked'?result:{progress:result});
  }
  if(action==='save'){
   // Compatibility: old clients cannot grant themselves ranked completions.
   const data=await profile(s.id);
   if(!data)return fail(res,404,'승객 진행도를 찾지 못했습니다.');
   if(!validStages(req.body?.completedStages)||req.body.completedStages.some(x=>!data.progress.completed_stages.includes(x)))return fail(res,409,'새 버전으로 새로고침 후 플레이해 주세요.');
   return res.status(200).json({ok:true,progress:data.progress});
  }
  return fail(res,400,'알 수 없는 요청입니다.');
 }catch(e){console.error('Passenger API failure:',e);return fail(res,503,'승객 데이터 서버에 연결하지 못했습니다.');}
}
