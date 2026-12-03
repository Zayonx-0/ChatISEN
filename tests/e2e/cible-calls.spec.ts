import {test,expect,type Browser,type Page,type WebSocketRoute} from '@playwright/test';
import {spawn,type ChildProcess} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {createServer} from 'node:net';
import {validateWsFrame} from '../contract/architecture.mjs';

let origin:string;let apiUrl:string;let api:ChildProcess;let vite:ChildProcess;
async function freePort():Promise<number>{const server=createServer();await new Promise<void>((ok,ko)=>{server.once('error',ko);server.listen(0,'127.0.0.1',ok);});const address=server.address();if(!address||typeof address==='string')throw new Error('Port indisponible');const port=address.port;await new Promise<void>(ok=>server.close(()=>ok()));return port;}
async function waitFor(url:string,child:ChildProcess){for(let i=0;i<150;i++){if(child.exitCode!==null)throw new Error(`Server exited: ${child.exitCode}`);try{if((await fetch(url)).ok)return;}catch{}await new Promise(ok=>setTimeout(ok,100));}throw new Error(`Server not ready: ${url}`);}
async function stop(child:ChildProcess){if(child.exitCode!==null)return;await new Promise<void>(ok=>{child.once('exit',()=>ok());child.kill('SIGTERM');});}
async function register(page:Page,handle:string,name:string){await page.goto(origin);await page.getByRole('button',{name:'Créer un compte'}).click();await page.getByLabel('Nom affiché').fill(name);await page.getByLabel('Identifiant').fill(handle);await page.getByLabel('Mot de passe').fill('test-password-2026');await page.getByRole('button',{name:'S’inscrire'}).click();await expect(page.getByRole('button',{name:'Déconnexion'})).toBeVisible();}
/** Compteurs RTP lus dans la connexion réelle : prouve que du son et des images arrivent. */
async function inbound(page:Page){return page.evaluate(async()=>{const pc=(window as any).__peers?.at(-1) as RTCPeerConnection|undefined;const out={audio:0,frames:0,state:pc?.connectionState??'none'};if(!pc)return out;(await pc.getStats()).forEach((s:any)=>{if(s.type==='inbound-rtp'&&s.kind==='audio')out.audio+=s.packetsReceived||0;if(s.type==='inbound-rtp'&&s.kind==='video')out.frames+=s.framesDecoded||0;});return out;});}
const trackPeers=()=>{const Native=window.RTCPeerConnection;(window as any).__peers=[];window.RTCPeerConnection=class extends Native{constructor(config?:RTCConfiguration){super(config);(window as any).__peers.push(this);}} as typeof RTCPeerConnection;};

test.describe.configure({mode:'serial'});
test.beforeAll(async()=>{
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL est requis pour le parcours navigateur');
  const apiPort=await freePort(),webPort=await freePort();apiUrl=`http://127.0.0.1:${apiPort}`;origin=`http://127.0.0.1:${webPort}`;
  api=spawn(process.execPath,['--import','tsx',resolve('apps/api/src/server.ts')],{env:{...process.env,HOST:'127.0.0.1',PORT:String(apiPort),CORS_ORIGIN:origin,CSRF_SECRET:'e2e-test-only'},stdio:'inherit'});
  await waitFor(`${apiUrl}/readyz`,api);
  vite=spawn(process.execPath,['apps/web/node_modules/vite/bin/vite.js','apps/web','--config','apps/web/vite.config.ts'],{stdio:'inherit',env:{...process.env,CHATISEN_WEB_PORT:String(webPort),CHATISEN_API_TARGET:apiUrl}});
  await waitFor(origin,vite);
});
test.afterAll(async()=>{if(vite)await stop(vite);if(api)await stop(api);});

test('cible : non lus, appel audio avec partage d’écran, appel vidéo, refus',async({browser}:{browser:Browser})=>{
  test.setTimeout(120000);const suffix=randomBytes(4).toString('hex');
  const make=async()=>{const context=await browser.newContext({permissions:['camera','microphone']});await context.addInitScript(trackPeers);return {context,page:await context.newPage()};};
  const a=await make(),b=await make();const alice=a.page,bob=b.page;
  const failures:string[]=[];for(const page of [alice,bob])page.on('pageerror',e=>failures.push(e.message));
  try{
    await register(alice,`alice_${suffix}`,'Alice');await register(bob,`bob_${suffix}`,'Bob');
    await alice.getByLabel('Rechercher un contact').fill(`bob_${suffix}`);await alice.getByRole('button',{name:'Rechercher',exact:true}).click();await alice.getByRole('button',{name:'Ouvrir une conversation'}).click();
    await expect(alice.getByRole('heading',{name:'Bob'})).toBeVisible();
    const directCalls=alice.getByRole('group',{name:'Appels directs'});
    await expect(directCalls.getByRole('button',{name:'Appel audio',exact:true})).toBeEnabled();
    await expect(directCalls.getByRole('button',{name:'Appel vidéo',exact:true})).toBeEnabled();
    await expect(alice.getByRole('group',{name:'Appels de groupe'})).toHaveCount(0);

    // Bob n'a pas ouvert la conversation : elle apparaît seule, avec notification et compteur.
    await alice.getByLabel('Message',{exact:true}).fill('Tu es là ?');await alice.getByRole('button',{name:'Envoyer'}).click();
    await expect(bob.getByRole('status').filter({hasText:'Nouveau message : Alice'})).toBeVisible();
    await expect(bob.getByLabel('1 message non lu')).toBeVisible();

    // Appel audio : la sonnerie arrive même sans conversation ouverte.
    await alice.getByRole('button',{name:'Appel audio'}).click();
    await expect(bob.getByRole('dialog',{name:'Appel entrant'})).toBeVisible();
    await bob.getByRole('button',{name:'Accepter'}).click();
    for(const page of [alice,bob]){await expect(page.getByRole('status').filter({hasText:'En communication'})).toBeVisible({timeout:20000});await expect.poll(async()=>(await inbound(page)).audio,{timeout:15000}).toBeGreaterThan(20);}
    await expect(alice.getByLabel('Qualité de la communication')).toBeVisible({timeout:20000});

    const secondTab=await a.context.newPage();
    const recovery=secondTab.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/calls'&&response.request().method()==='GET');
    await secondTab.goto(origin);
    const recovered=await (await recovery).json();
    expect(recovered.items[0].state).toBe('active');
    const packets=(await inbound(bob)).audio;
    await expect.poll(async()=>(await inbound(bob)).audio).toBeGreaterThan(packets+20);
    await expect(alice.getByRole('button',{name:'Raccrocher'})).toBeVisible();
    await secondTab.close();

    // Partage d'écran pendant un appel audio : des images arrivent chez le correspondant.
    await alice.evaluate(()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;const ctx=canvas.getContext('2d')!;let n=0;setInterval(()=>{ctx.fillStyle=n++%2?'#3b5bdb':'#c92a2a';ctx.fillRect(0,0,640,360);},100);return canvas.captureStream(10);};});
    await alice.getByRole('button',{name:'Partager l’écran'}).click();
    await expect.poll(async()=>(await inbound(bob)).frames,{timeout:15000}).toBeGreaterThan(5);
    await alice.getByRole('button',{name:'Arrêter le partage'}).click();
    await alice.getByRole('button',{name:'Raccrocher'}).click();
    await expect(bob.getByRole('dialog')).toHaveCount(0);await expect(bob.getByRole('status').filter({hasText:'Appel terminé'})).toBeVisible();

    // Appel vidéo : images décodées des deux côtés, coupure du micro, raccrochage par l'appelé.
    await alice.getByRole('button',{name:'Appel vidéo'}).click();await bob.getByRole('button',{name:'Accepter'}).click();
    for(const page of [alice,bob])await expect.poll(async()=>(await inbound(page)).frames,{timeout:20000}).toBeGreaterThan(10);
    await bob.getByRole('button',{name:'Couper le micro'}).click();await expect(bob.getByRole('button',{name:'Réactiver le micro'})).toBeVisible();
    await bob.getByRole('button',{name:'Raccrocher'}).click();await expect(alice.getByRole('dialog')).toHaveCount(0);

    // Refus.
    await alice.getByRole('button',{name:'Appel audio'}).click();await bob.getByRole('button',{name:'Refuser'}).click();
    await expect(alice.getByRole('status').filter({hasText:'Appel refusé'})).toBeVisible();

    // Un rechargement pendant la sonnerie retrouve l'appel.
    await alice.getByRole('button',{name:'Appel audio'}).click();await expect(bob.getByRole('dialog',{name:'Appel entrant'})).toBeVisible();
    await bob.reload();await expect(bob.getByRole('dialog',{name:'Appel entrant'})).toBeVisible();
    await alice.getByRole('button',{name:'Raccrocher'}).click();await expect(bob.getByRole('dialog')).toHaveCount(0);

    // Un appel ouvert sans onglet porteur est libéré au chargement suivant.
    const abandoned=await alice.evaluate(async()=>{
      const {csrfToken}=await (await fetch('/api/v1/users/me')).json();
      const {items}=await (await fetch('/api/v1/conversations')).json();
      const response=await fetch(`/api/v1/conversations/${items[0].id}/calls`,{
        method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrfToken},
        body:JSON.stringify({clientId:crypto.randomUUID(),mode:'audio'}),
      });
      return response.status;
    });
    expect(abandoned).toBe(201);
    await expect(bob.getByRole('dialog',{name:'Appel entrant'})).toBeVisible();
    await alice.reload();
    await expect(bob.getByRole('dialog')).toHaveCount(0);
    expect(failures).toEqual([]);
  }finally{await a.context.close();await b.context.close();}
});

test('cible : resynchronisation paginée du fil et reprise des événements en direct',async({browser})=>{
  const suffix=randomBytes(4).toString('hex');
  const a=await browser.newContext(),b=await browser.newContext();
  const alice=await a.newPage(),bob=await b.newPage();
  let wire:WebSocketRoute|undefined,paused=false,conversationId:string|undefined;
  const afterSeqs:string[]=[],replayed:string[]=[],acks:string[]=[];
  let repeated:string|undefined;
  try{
    await bob.routeWebSocket('**/api/v1/ws*',route=>{
      wire=route;
      const server=route.connectToServer();
      route.onMessage(raw=>{
        const frame=JSON.parse(String(raw));
        validateWsFrame('receive',frame);
        if(frame.type==='subscribe'){conversationId=frame.conversationId;afterSeqs.push(frame.afterSeq);if(afterSeqs.length>1)paused=false;}
        if(frame.type==='ack')acks.push(frame.seq);
        server.send(raw);
      });
      server.onMessage(raw=>{
        const frame=JSON.parse(String(raw));
        validateWsFrame('send',frame);
        if(paused&&frame.type==='event'){if(frame.seq==='2')repeated=String(raw);return;}
        route.send(raw);
      });
    });
    await bob.route('**/events?afterSeq=*',route=>{
      const url=new URL(route.request().url());replayed.push(url.searchParams.get('afterSeq')!);
      url.searchParams.set('limit','1');return route.continue({url:url.toString()});
    });
    await register(alice,`alice_${suffix}`,'Alice');await register(bob,`bob_${suffix}`,'Bob');
    await alice.getByLabel('Rechercher un contact').fill(`bob_${suffix}`);
    await alice.getByRole('button',{name:'Rechercher',exact:true}).click();
    await alice.getByRole('button',{name:'Ouvrir une conversation'}).click();
    const post=async(message:string)=>{
      await alice.getByLabel('Message',{exact:true}).fill(message);
      await alice.getByRole('button',{name:'Envoyer'}).click();
      await expect(alice.getByText(message,{exact:true})).toBeVisible();
    };
    await bob.getByRole('button',{name:/Alice/}).click();
    await expect.poll(()=>afterSeqs).toEqual(['0']);
    await post('Premier message');
    await expect(bob.getByText('Premier message',{exact:true})).toBeVisible();
    await expect.poll(()=>acks).toEqual(['1']);
    paused=true;
    await post('Message à rattraper');
    await post('Page suivante');
    await expect.poll(()=>repeated).toBeTruthy();
    wire!.send(JSON.stringify({v:1,type:'resync_required',conversationId,fromSeq:'1'}));
    await expect.poll(()=>afterSeqs).toEqual(['0','3']);
    expect(replayed).toEqual(['1','2']);
    wire!.send(repeated!);
    await post('De nouveau en direct');
    await expect(bob.getByText('De nouveau en direct',{exact:true})).toBeVisible();
    await expect(bob.getByText('Message à rattraper',{exact:true})).toHaveCount(1);
    await expect(bob.getByText('Page suivante',{exact:true})).toHaveCount(1);
    await expect.poll(()=>acks).toEqual(['1','4']);

    // Pendant le remplacement des réplicas, la première page peut encore venir de l'ancien code.
    await bob.route('**/conversations/*/messages*',async route=>{
      const url=new URL(route.request().url());
      if(route.request().method()!=='GET')return route.continue();
      const legacy=!url.searchParams.has('beforeSeq');url.searchParams.set('limit','2');
      const response=await route.fetch({url:url.toString()});
      if(!legacy)return route.fulfill({response});
      const page=await response.json();page.items.reverse();
      return route.fulfill({response,json:page});
    });
    await bob.reload();await bob.getByRole('button',{name:/Alice/}).click();
    await expect.poll(()=>afterSeqs.at(-1)).toBe('4');
    const history=bob.locator('.message p');
    await expect(history).toHaveText(['Page suivante','De nouveau en direct']);
    await bob.getByRole('button',{name:'Charger les messages précédents'}).click();
    await expect(history).toHaveText(['Premier message','Message à rattraper','Page suivante','De nouveau en direct']);
  }finally{await a.close();await b.close();}
});

test('cible : cadence annoncée par ready et reconnexion sans pong',async({page})=>{
  const sockets:string[]=[];let pings=0;
  await page.routeWebSocket('**/api/v1/ws*',route=>{
    sockets.push(route.url());
    const server=route.connectToServer(),drop=sockets.length===1;
    server.onMessage(raw=>{
      const frame=JSON.parse(String(raw));
      validateWsFrame('send',frame);
      route.send(frame.type==='ready'?JSON.stringify({...frame,heartbeatSeconds:5}):raw);
    });
    route.onMessage(raw=>{
      const frame=JSON.parse(String(raw));
      validateWsFrame('receive',frame);
      if(frame.type==='ping'){pings++;if(drop)return;}
      server.send(raw);
    });
  });
  await register(page,`heartbeat_${randomBytes(4).toString('hex')}`,'Heartbeat');
  await expect.poll(()=>pings,{timeout:8000}).toBeGreaterThan(0);
  await expect.poll(()=>sockets.length,{timeout:8000}).toBeGreaterThanOrEqual(2);
  expect(new URL(sockets[1]).searchParams.get('resumeUserEvents')).toBe('1');
});
