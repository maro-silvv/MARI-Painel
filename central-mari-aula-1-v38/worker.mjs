const allowField=/^(?:position|niche|artist[0-2]|url[0-2]|chosen[0-2]|spoken[0-2]|(?:a|b|me)-(?:hook|body|edit)|transcript|status|date|feedback)$/;
const assetTypes={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json; charset=utf-8'};
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
const statuses=['Rascunho','Entregue','Ajustar','Revisado pela Mari'];
function validField(key,value){
  if(typeof key!=='string'||!allowField.test(key))return false;
  if(/^(chosen|spoken)/.test(key))return typeof value==='boolean';
  if(typeof value!=='string'||value.length>16000)return false;
  if(key==='status')return statuses.includes(value);
  if(key==='date')return !value||/^\d{4}-\d{2}-\d{2}$/.test(value);
  return true;
}
async function api(request,env,path){
  if(!env.DB)return json({error:'Storage unavailable'},503);
  if(path==='/api/activity'&&request.method==='GET'){
    const [fields,artists]=await env.DB.batch([
      env.DB.prepare('SELECT record_id, field, value FROM activity_fields'),
      env.DB.prepare('SELECT key, handle, niche, url FROM reference_artists')
    ]);
    const activities={};
    for(const row of fields.results)(activities[row.record_id]??={})[row.field]=JSON.parse(row.value);
    return json({activities,artists:Object.fromEntries(artists.results.map(a=>[a.key,{handle:a.handle,niche:a.niche,url:a.url}]))});
  }
  if(request.method==='GET')return json({error:'Not found'},404);
  const origin=request.headers.get('Origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'Origin not allowed'},403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Expected JSON'},415);
  const text=await request.text();
  if(text.length>200000)return json({error:'Request too large'},413);
  let data;
  try{data=JSON.parse(text);}catch{return json({error:'Invalid JSON'},400);}
  if(path==='/api/activity'&&request.method==='PATCH'){
    if(!Array.isArray(data)||!data.length||data.length>100||!data.every(row=>Array.isArray(row)&&row.length===3&&typeof row[0]==='string'&&Object.hasOwn(assets,'/data/'+row[0]+'.json')&&row[0]!=='modelo'&&validField(row[1],row[2])))return json({error:'Invalid fields'},400);
    await env.DB.batch(data.map(([id,key,value])=>env.DB.prepare(
      'INSERT INTO activity_fields (record_id, field, value) VALUES (?, ?, ?) ON CONFLICT (record_id, field) DO UPDATE SET value=excluded.value'
    ).bind(id,key,JSON.stringify(value))));
    return json({ok:true});
  }
  if(path==='/api/artists'&&request.method==='POST'){
    const handle=data?.handle;
    const niche=data?.niche??'';
    if(typeof handle!=='string'||!/^[a-zA-Z0-9._]{1,30}$/.test(handle)||typeof niche!=='string'||niche.length>240)return json({error:'Invalid artist'},400);
    const key=handle.toLowerCase(),url='https://www.instagram.com/'+handle+'/';
    if(Object.hasOwn(seedArtists,key))return json({artist:seedArtists[key]});
    await env.DB.prepare('INSERT INTO reference_artists (key, handle, niche, url) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO NOTHING').bind(key,handle,niche,url).run();
    const artist=await env.DB.prepare('SELECT handle, niche, url FROM reference_artists WHERE key=?').bind(key).first();
    return json({artist});
  }
  return json({error:'Not found'},404);
}
function studioAsset(request,path){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const key=path==='/'?'/index.html':path;
  if(!Object.hasOwn(assets,key))return new Response('Not found',{status:404});
  const headers={'Content-Type':assetTypes[key.split('.').at(-1)]??'text/plain','Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff'};
  return new Response(request.method==='HEAD'?null:assets[key],{headers});
}
function studioAdminResponse(request,env,path){
  if(path.startsWith('/api/admin/'))return inviteRequest(request,env,path);
  if(path.startsWith('/api/'))return api(request,env,path);
  return studioAsset(request,path);
}
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path.startsWith('/api/')){
      try{
        if(path==='/api/login/bridge')return await studioLoginBridge(request,env);
        if(path.startsWith('/api/admin/')){
          if(!request.headers.get('oai-authenticated-user-id'))return json({error:'Acesso administrativo necessário'},403);
          const origin=request.headers.get('Origin');
          if(request.method!=='GET'&&origin&&origin!==new URL(request.url).origin)return json({error:'Origem inválida'},403);
          return await inviteRequest(request,env,path);
        }
        if(path==='/api/invite/session')return await inviteRequest(request,env,path);
        return await api(request,env,path);
      }
      catch(error){console.error('Activity storage:',error.message);return json({error:'Storage unavailable'},503);}
    }
    return studioAsset(request,path);
  }
};
