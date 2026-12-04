import assert from 'node:assert/strict';
import handler from '../api/passengers.js';
import {sign} from '../api/_lib.mjs';
process.env.SESSION_SECRET='test-secret-'.repeat(4);process.env.SUPABASE_URL='https://example.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test';
const id='11111111-1111-4111-8111-111111111111',slot='22222222-2222-4222-8222-222222222222',token='33333333-3333-4333-8333-333333333333';
let calls=[];
globalThis.fetch=async(url,opt)=>{calls.push([url,opt]);let data;if(url.includes('mitta_personal_codes?'))data=[{id:slot,passenger_id:id,version:1,blocked:false,expires_at:new Date(Date.now()+60000).toISOString()}];else if(url.includes('mitta_start_ranked'))data={token};else if(url.includes('mitta_finish_ranked'))data={completed_stages:['candy'],revision:1};else if(url.includes('mitta_rankings'))data={rows:[],profile:null};else if(url.includes('passenger_credentials?'))data=[{password_hash:'mock',reset_required:false}];else if(url.includes('game_passengers?'))data=[{id,nickname:'test',character:'cat',account_status:'active',session_version:0}];else if(url.includes('game_progress?'))data=[{completed_stages:['candy'],revision:1}];else throw Error(url);return new Response(JSON.stringify(data));};
async function run(body,who=id){const req={method:'POST',headers:{cookie:`mitta_session=${sign({slot,v:1})}; mitta_passenger=${sign({kind:'passenger',id:who,exp:Date.now()+60000})}`},body};const res={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d;return this}};await handler(req,res);return res;}
assert.equal((await run({action:'startRanked',stage:'candy'})).data.token,token);
assert.equal((await run({action:'finishRanked',stage:'candy',token})).data.progress.revision,1);
assert.equal(JSON.parse(calls.at(-1)[1].body).p_id,id);
assert.equal((await run({action:'rankings',mode:'all'})).code,200);
assert.equal((await run({action:'rankings',mode:'bad'})).code,400);
assert.equal((await run({action:'startRanked',stage:'bad'})).code,400);
assert.equal((await run({action:'finishRanked',stage:'candy',token:'bad'})).code,400);
assert.equal((await run({action:'rankings',mode:'all'},slot)).code,401);
assert.equal((await run({action:'save',completedStages:['candy','moon']})).code,409);
assert.equal((await run({action:'save',completedStages:['candy']})).code,200);
console.log('10 API mock assertions passed');
