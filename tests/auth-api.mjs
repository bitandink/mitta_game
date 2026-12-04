import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import handler from '../api/passengers.js';
import {sign} from '../api/_lib.mjs';
process.env.SESSION_SECRET='test-secret-'.repeat(4);process.env.SUPABASE_URL='https://example.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test';
const id='11111111-1111-4111-8111-111111111111',slot='22222222-2222-4222-8222-222222222222',password='test-password',salt='a'.repeat(32),hash=salt+':'+scryptSync(password,salt,32).toString('hex');
let status='active',blocked=false,reset=false,expires=null,credential=true;
globalThis.fetch=async url=>{let d;if(url.includes('mitta_personal_codes?'))d=[{id:slot,passenger_id:id,version:1,blocked,expires_at:new Date(Date.now()+60000).toISOString()}];else if(url.includes('game_passengers?'))d=[{id,nickname:'test',account_status:status,session_version:5}];else if(url.includes('passenger_credentials?'))d=credential?[{passenger_id:id,password_hash:hash,reset_required:reset,reset_expires_at:expires}]:[];else if(url.includes('game_progress?'))d=[{completed_stages:[],revision:0}];else if(url.includes('mitta_auth_limit'))d=true;else throw Error(url);return new Response(JSON.stringify(d));};
async function run(body,version=5){const req={method:'POST',headers:{cookie:`mitta_session=${sign({slot,v:1})}; mitta_passenger=${sign({kind:'passenger',id,version,exp:Date.now()+60000})}`},body};const res={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d;return this}};await handler(req,res);return res.code;}
const login={action:'login',nickname:'test',password};
assert.equal(await run(login),200);assert.equal(await run({...login,password:'wrong-password'}),401);assert.equal(await run({action:'me'},4),401);status='merged';assert.equal(await run(login),401);status='active';blocked=true;assert.equal(await run(login),401);blocked=false;reset=true;assert.equal(await run(login),403);expires=new Date(Date.now()+60000).toISOString();assert.equal(await run(login),200);reset=false;credential=false;assert.equal(await run({action:'me'}),401);console.log('8 authentication mock assertions passed');
