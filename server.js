const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const crypto = require('crypto');
const path = require('path');
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_,res)=>res.json({ok:true,service:'guess-master'}));
const rooms = new Map();
const queue = [];
const send = (c,o)=>{ if(c && c.readyState===WebSocket.OPEN)c.send(JSON.stringify(o)); };
const code = ()=>Math.random().toString(36).slice(2,8).toUpperCase();
function state(r,msg){const players=r.players.map(p=>({name:p.name}));r.players.forEach(p=>send(p.ws,{type:'state',players,started:r.started,max:r.max,turn:r.turn,message:msg}));}
function removeFromQueue(ws){const i=queue.findIndex(x=>x.ws===ws);if(i>=0)queue.splice(i,1);}
function leave(ws){removeFromQueue(ws);for(const [k,r] of rooms){const i=r.players.findIndex(p=>p.ws===ws);if(i>=0){r.players.splice(i,1);if(!r.players.length)rooms.delete(k);else state(r,'غادر اللاعب الآخر الغرفة.');break;}}}
function start(r){if(r.players.length!==2)return;r.started=true;r.secret=Math.floor(Math.random()*100)+1;r.max=100;r.turn=r.players[0].id;state(r,'بدأت المباراة! كل لاعب يخمن بالتناوب.');}
wss.on('connection',ws=>{
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
 const name=String(m.name||'لاعب').slice(0,16);
 if(m.type==='create'){let k;do{k=code()}while(rooms.has(k));const p={id:crypto.randomUUID(),name,ws};rooms.set(k,{players:[p],started:false});ws.room=k;ws.playerId=p.id;send(ws,{type:'created',code:k,playerId:p.id,message:'الغرفة اتعملت! ابعت الكود لصاحبك.'});}
 else if(m.type==='join'){const k=String(m.code||'').toUpperCase(),r=rooms.get(k);if(!r||r.players.length>=2){send(ws,{type:'error',message:'الكود غير صحيح أو الغرفة مكتملة.'});return}const p={id:crypto.randomUUID(),name,ws};r.players.push(p);ws.room=k;ws.playerId=p.id;send(ws,{type:'joined',code:k,playerId:p.id,message:'دخلت الغرفة بنجاح!'});start(r);}
 else if(m.type==='quick'){removeFromQueue(ws);const other=queue.shift();if(!other){queue.push({ws,name});send(ws,{type:'waiting',code:'بحث عشوائي',playerId:'',message:'بتدور على لاعب… خليك فاتح اللعبة.'});return}const k=code(),a={id:crypto.randomUUID(),name:other.name,ws:other.ws},b={id:crypto.randomUUID(),name,ws};const r={players:[a,b],started:false};rooms.set(k,r);other.ws.room=k;other.ws.playerId=a.id;ws.room=k;ws.playerId=b.id;send(other.ws,{type:'joined',code:k,playerId:a.id,message:'لقينا لاعب! المباراة هتبدأ.'});send(ws,{type:'joined',code:k,playerId:b.id,message:'لقينا لاعب! المباراة هتبدأ.'});start(r);}
 else if(m.type==='guess'){const r=rooms.get(String(m.code||''));if(!r||!r.started){send(ws,{type:'error',message:'المباراة مش جاهزة.'});return}if(r.turn!==ws.playerId){send(ws,{type:'error',message:'مش دورك دلوقتي.'});return}const n=Number(m.guess);if(!Number.isInteger(n)||n<1||n>r.max)return;let msg=n===r.secret?'🎉 اللاعب '+(r.players.find(p=>p.id===ws.playerId)?.name||'')+' خمن الرقم وفاز!':(n<r.secret?'الرقم أكبر من '+n:'الرقم أصغر من '+n);if(n===r.secret){r.players.forEach(p=>send(p.ws,{type:'finished',message:msg}));rooms.delete(m.code);return}r.turn=r.players.find(p=>p.id!==ws.playerId).id;r.players.forEach(p=>send(p.ws,{type:'result',message:msg,turn:r.turn}));}
 else if(m.type==='leave')leave(ws);
 });
 ws.on('close',()=>leave(ws));
});
const port=process.env.PORT||3000;server.listen(port,'0.0.0.0',()=>console.log('Guess Master listening on '+port));
