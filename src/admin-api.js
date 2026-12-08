import crypto from 'node:crypto';
import http from 'node:http';
import { MICROS_PER_USD, createClient, credit, creditWallet, findUsername, listClients, regenerateProxyPassword, setEnabled } from './store.js';
import { listFeeds, upsertFeed, listAllSubscriptions, getSubscriptionAdmin, activateSubscription, getActiveDeliveries } from './feeds-store.js';
import {
  listAllTickets,
  getTicketAdmin,
  getTicketMessages,
  addAdminReply,
  updateTicketStatus,
  updateTicketPriority,
  ticketStats,
} from './ticket-store.js';

const MAX_BODY_BYTES = 64 * 1024;

function send(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Control channel for the admin CLI while the running gateway owns the store. It must
// listen on loopback only and is never published through the reverse proxy; every
// request also needs ADMIN_TOKEN.
export function createAdminServer({ token }, { unlocker = null } = {}) {
  if (typeof token !== 'string' || token.length < 32) {
    throw new Error('The admin API needs a token of at least 32 characters');
  }
  const expected = crypto.createHash('sha256').update(token).digest();
  const authorized = (request) => {
    const match = /^Bearer (.+)$/.exec(request.headers.authorization ?? '');
    if (!match) return false;
    return crypto.timingSafeEqual(expected, crypto.createHash('sha256').update(match[1]).digest());
  };

  return http.createServer(async (request, response) => {
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://admin');

      if (request.method === 'GET' && pathname === '/tickets-ui') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(ticketsAdminPage());
        return;
      }

      if (!authorized(request)) return send(response, 401, { error: 'Unauthorized' });

      if (request.method === 'GET' && pathname === '/clients') {
        return send(response, 200, await listClients());
      }
      if (request.method === 'GET' && pathname === '/unlocker/stats') {
        if (!unlocker) return send(response, 404, { error: 'Unlocker disabled' });
        return send(response, 200, unlocker.stats());
      }
      if (request.method === 'GET' && pathname === '/unlocker/knowledge') {
        if (!unlocker) return send(response, 404, { error: 'Unlocker disabled' });
        const params = new URL(request.url, 'http://admin').searchParams;
        return send(response, 200, await unlocker.siteKnowledge.list({
          limit: Math.min(Number(params.get('limit')) || 50, 500),
          sort: params.get('sort') || 'recent',
        }));
      }
      if (request.method === 'GET' && pathname.startsWith('/unlocker/knowledge/')) {
        if (!unlocker) return send(response, 404, { error: 'Unlocker disabled' });
        const site = decodeURIComponent(pathname.slice('/unlocker/knowledge/'.length));
        const entry = await unlocker.siteKnowledge.get(site);
        return entry ? send(response, 200, entry) : send(response, 404, { error: 'No knowledge for this site' });
      }
      // --- Tickets admin ---
      if (request.method === 'GET' && pathname === '/tickets') {
        const params = new URL(request.url, 'http://admin').searchParams;
        const filters = {};
        if (params.has('status')) filters.status = params.get('status');
        filters.limit = Math.min(Number(params.get('limit')) || 50, 200);
        filters.offset = Number(params.get('offset')) || 0;
        return send(response, 200, { tickets: await listAllTickets(filters) });
      }
      if (request.method === 'GET' && pathname === '/tickets/stats') {
        return send(response, 200, await ticketStats());
      }
      const ticketPath = /^\/tickets\/([0-9a-f-]{36})$/.exec(pathname);
      if (ticketPath && request.method === 'GET') {
        const ticket = await getTicketAdmin(ticketPath[1]);
        if (!ticket) return send(response, 404, { error: 'Ticket not found' });
        const messages = await getTicketMessages(ticket.id);
        return send(response, 200, { ticket, messages });
      }
      const ticketReplyPath = /^\/tickets\/([0-9a-f-]{36})\/reply$/.exec(pathname);
      if (ticketReplyPath && request.method === 'POST') {
        const body = await readJson(request);
        if (!body.message || typeof body.message !== 'string') return send(response, 400, { error: 'Missing message' });
        const result = await addAdminReply(ticketReplyPath[1], body.message.trim());
        if (!result) return send(response, 404, { error: 'Ticket not found' });
        return send(response, 200, result);
      }
      const ticketStatusPath = /^\/tickets\/([0-9a-f-]{36})\/status$/.exec(pathname);
      if (ticketStatusPath && request.method === 'POST') {
        const body = await readJson(request);
        if (!body.status) return send(response, 400, { error: 'Missing status' });
        try {
          const ticket = await updateTicketStatus(ticketStatusPath[1], body.status);
          if (!ticket) return send(response, 404, { error: 'Ticket not found' });
          return send(response, 200, ticket);
        } catch (err) {
          return send(response, 400, { error: err.message });
        }
      }
      const ticketPriorityPath = /^\/tickets\/([0-9a-f-]{36})\/priority$/.exec(pathname);
      if (ticketPriorityPath && request.method === 'POST') {
        const body = await readJson(request);
        if (!body.priority) return send(response, 400, { error: 'Missing priority' });
        try {
          const ticket = await updateTicketPriority(ticketPriorityPath[1], body.priority);
          if (!ticket) return send(response, 404, { error: 'Ticket not found' });
          return send(response, 200, ticket);
        } catch (err) {
          return send(response, 400, { error: err.message });
        }
      }

      // --- Data Feeds admin ---
      if (request.method === 'GET' && pathname === '/feeds') {
        return send(response, 200, { feeds: await listFeeds() });
      }
      if (request.method === 'GET' && pathname === '/subscriptions') {
        const params = new URL(request.url, 'http://admin').searchParams;
        const filters = {};
        if (params.has('status')) filters.status = params.get('status');
        if (params.has('feedId')) filters.feedId = params.get('feedId');
        return send(response, 200, { subscriptions: await listAllSubscriptions(filters) });
      }

      if (request.method !== 'POST') return send(response, 404, { error: 'Not found' });
      const body = await readJson(request);

      // Admin feed management
      if (pathname === '/feeds') {
        if (!body.feed_id) return send(response, 400, { error: 'Missing feed_id' });
        return send(response, 200, await upsertFeed(body.feed_id, body));
      }
      const subAction = /^\/subscriptions\/([0-9a-f-]{36})\/(activate|deliver)$/.exec(pathname);
      if (subAction) {
        const subId = subAction[1];
        if (subAction[2] === 'activate') {
          const activated = await activateSubscription(subId);
          if (!activated) return send(response, 404, { error: 'Subscription not found or not pending' });
          return send(response, 200, activated);
        }
        if (subAction[2] === 'deliver') {
          const sub = await getSubscriptionAdmin(subId);
          if (!sub) return send(response, 404, { error: 'Subscription not found' });
          return send(response, 200, { message: 'Manual delivery trigger not yet implemented. Use deliver-feeds.py script.' });
        }
      }

      if (pathname === '/clients') {
        const password = crypto.randomBytes(24).toString('base64url');
        const client = await createClient(body.username, password, body.bytes ?? 0);
        return send(response, 201, { ...client, password });
      }
      const action = /^\/clients\/([^/]+)\/(credit|credit-usd|enable|disable|password)$/.exec(pathname);
      if (action) {
        const username = await findUsername(decodeURIComponent(action[1]));
        if (!username) return send(response, 404, { error: 'Unknown client' });
        if (action[2] === 'credit') return send(response, 200, await credit(username, body.bytes));
        if (action[2] === 'credit-usd') {
          const usd = Number(body.usd);
          if (!Number.isFinite(usd) || usd <= 0 || usd > 100_000) return send(response, 400, { error: 'usd must be a positive amount' });
          return send(response, 200, await creditWallet(username, Math.round(usd * MICROS_PER_USD)));
        }
        if (action[2] === 'password') return send(response, 200, { username, password: await regenerateProxyPassword(username) });
        return send(response, 200, await setEnabled(username, action[2] === 'enable'));
      }
      return send(response, 404, { error: 'Not found' });
    } catch (error) {
      return send(response, 400, { error: error instanceof Error ? error.message : 'Request failed' });
    }
  });
}

function ticketsAdminPage() {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tickets Admin | Veyora</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f5f5f4;color:#161615;padding:20px}
.container{max-width:900px;margin:0 auto}
h1{font-size:22px;margin-bottom:16px}
.auth-form{background:#fff;padding:24px;border-radius:12px;margin-bottom:16px}
.auth-form input{width:300px;padding:8px 12px;border:1px solid #d4d4d4;border-radius:6px;font-size:14px}
.auth-form button{padding:8px 16px;background:#161615;color:#fff;border:none;border-radius:6px;cursor:pointer;margin-left:8px;font-size:14px}
.stats{display:flex;gap:12px;margin-bottom:16px}
.stat{background:#fff;padding:12px 20px;border-radius:10px;text-align:center}
.stat b{font-size:20px;display:block}
.stat small{color:#888;font-size:12px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden}
th,td{padding:10px 14px;text-align:left;border-bottom:1px solid #eee;font-size:13px}
th{background:#fafaf9;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;color:#888}
tr:hover td{background:#fafaf9}
tr{cursor:pointer}
.badge{display:inline-block;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500}
.badge-open{background:#dcfce7;color:#15803d}
.badge-awaiting_reply{background:#fef9c3;color:#a16207}
.badge-resolved,.badge-closed{background:#f3f4f6;color:#6b7280}
.badge-urgent{background:#fecaca;color:#dc2626}
.badge-high{background:#fed7aa;color:#ea580c}
.detail{background:#fff;padding:24px;border-radius:12px;margin-top:16px;display:none}
.detail h2{font-size:18px;margin-bottom:4px}
.detail .meta{font-size:13px;color:#888;margin-bottom:16px}
.msg{margin:10px 0;padding:10px 14px;border-radius:8px;max-width:80%}
.msg-customer{background:#f0f9ff;margin-left:auto}
.msg-admin{background:#f0fdf4}
.msg-system{background:#f5f5f4;font-style:italic}
.msg .who{font-size:11px;color:#888;margin-bottom:4px}
.msg .body{font-size:14px;white-space:pre-wrap}
.reply-box{margin-top:16px;display:flex;gap:8px}
.reply-box textarea{flex:1;padding:8px 12px;border:1px solid #d4d4d4;border-radius:6px;font-size:14px;resize:vertical}
.reply-box button{padding:8px 16px;background:#161615;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:14px;white-space:nowrap}
.actions{margin-top:12px;display:flex;gap:8px;flex-wrap:wrap}
.actions select,.actions button{padding:6px 12px;border:1px solid #d4d4d4;border-radius:6px;font-size:13px;cursor:pointer}
.actions button{background:#161615;color:#fff;border:none}
.back{font-size:13px;color:#2563eb;cursor:pointer;border:none;background:none;margin-bottom:12px}
.hidden{display:none}
</style></head><body>
<div class="container">
<h1>Veyora Tickets</h1>
<div class="auth-form" id="auth"><input id="token" type="password" placeholder="Admin token"><button onclick="login()">Connect</button></div>
<div id="app" class="hidden">
  <div class="stats" id="stats"></div>
  <div id="list"></div>
  <div class="detail" id="detail">
    <button class="back" onclick="showList()">Back to list</button>
    <h2 id="d-subject"></h2>
    <div class="meta" id="d-meta"></div>
    <div class="actions" id="d-actions"></div>
    <div id="d-msgs"></div>
    <div class="reply-box" id="d-reply">
      <textarea id="d-reply-text" rows="3" placeholder="Type reply..."></textarea>
      <button onclick="sendReply()">Send reply</button>
    </div>
  </div>
</div>
</div>
<script>
var TOKEN='';
var BASE=location.port?'http://127.0.0.1:'+location.port:'/admin/api';
function api(method,path,body){
  return fetch(BASE+path,{
    method:method,
    headers:{'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  }).then(function(r){return r.json()});
}
function login(){
  TOKEN=document.getElementById('token').value;
  api('GET','/tickets/stats').then(function(d){
    if(d.error){alert('Invalid token');return}
    document.getElementById('auth').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    loadStats();loadList();
  }).catch(function(){alert('Cannot connect')});
}
function badge(cls,text){return '<span class="badge badge-'+cls+'">'+text+'</span>'}
function ago(d){var s=(Date.now()-new Date(d).getTime())/1000;if(s<60)return 'now';if(s<3600)return Math.floor(s/60)+'m';if(s<86400)return Math.floor(s/3600)+'h';return Math.floor(s/86400)+'d'}
function loadStats(){
  api('GET','/tickets/stats').then(function(d){
    document.getElementById('stats').innerHTML=
      '<div class="stat"><b>'+d.open+'</b><small>Open</small></div>'+
      '<div class="stat"><b>'+d.awaiting_reply+'</b><small>Awaiting</small></div>'+
      '<div class="stat"><b>'+d.resolved+'</b><small>Resolved</small></div>'+
      '<div class="stat"><b>'+d.closed+'</b><small>Closed</small></div>';
  });
}
function loadList(status){
  var q=status?'?status='+status:'';
  api('GET','/tickets'+q).then(function(d){
    if(!d.tickets||!d.tickets.length){document.getElementById('list').innerHTML='<p style="color:#888">No tickets.</p>';return}
    var h='<table><thead><tr><th>Subject</th><th>User</th><th>Status</th><th>Priority</th><th>Updated</th></tr></thead><tbody>';
    d.tickets.forEach(function(t){
      h+='<tr onclick="showTicket(\\''+t.id+'\\')"><td>'+esc(t.subject.slice(0,60))+'</td><td>'+esc(t.email||t.username)+'</td><td>'+badge(t.status,t.status.replace('_',' '))+'</td><td>'+badge(t.priority,t.priority)+'</td><td>'+ago(t.updated_at)+'</td></tr>';
    });
    h+='</tbody></table>';
    document.getElementById('list').innerHTML=h;
  });
}
var CUR_ID='';
function showList(){
  document.getElementById('detail').style.display='none';
  document.getElementById('list').style.display='';
  document.getElementById('stats').style.display='';
  loadStats();loadList();
}
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function showTicket(id){
  CUR_ID=id;
  document.getElementById('list').style.display='none';
  document.getElementById('stats').style.display='none';
  document.getElementById('detail').style.display='block';
  api('GET','/tickets/'+id).then(function(d){
    var t=d.ticket;
    document.getElementById('d-subject').textContent=t.subject;
    document.getElementById('d-meta').innerHTML=esc(t.email||t.username)+' &middot; '+badge(t.status,t.status.replace('_',' '))+' &middot; '+badge(t.priority,t.priority)+' &middot; '+esc(t.category)+' &middot; '+ago(t.created_at);
    document.getElementById('d-actions').innerHTML=
      '<select id="d-status"><option value="open">open</option><option value="awaiting_reply">awaiting_reply</option><option value="resolved">resolved</option><option value="closed">closed</option></select>'+
      '<button onclick="setStatus()">Set status</button>'+
      '<select id="d-priority"><option value="low">low</option><option value="normal">normal</option><option value="high">high</option><option value="urgent">urgent</option></select>'+
      '<button onclick="setPriority()">Set priority</button>';
    document.getElementById('d-status').value=t.status;
    document.getElementById('d-priority').value=t.priority;
    var msgs='';
    d.messages.forEach(function(m){
      msgs+='<div class="msg msg-'+m.sender+'"><div class="who">'+m.sender+' &middot; '+ago(m.created_at)+'</div><div class="body">'+esc(m.body)+'</div></div>';
    });
    document.getElementById('d-msgs').innerHTML=msgs;
    document.getElementById('d-reply-text').value='';
    document.getElementById('d-reply').style.display=t.status==='closed'?'none':'flex';
  });
}
function sendReply(){
  var msg=document.getElementById('d-reply-text').value.trim();
  if(!msg)return;
  api('POST','/tickets/'+CUR_ID+'/reply',{message:msg}).then(function(){showTicket(CUR_ID)});
}
function setStatus(){
  var s=document.getElementById('d-status').value;
  api('POST','/tickets/'+CUR_ID+'/status',{status:s}).then(function(){showTicket(CUR_ID)});
}
function setPriority(){
  var p=document.getElementById('d-priority').value;
  api('POST','/tickets/'+CUR_ID+'/priority',{priority:p}).then(function(){showTicket(CUR_ID)});
}
</script></body></html>`;
}
