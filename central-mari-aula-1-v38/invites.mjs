const studentField = /^(?:Nome artístico|Instagram \(@\)|Nicho|Público principal|Público secundário|Posicionamento|Objetivo|Projeto específico|Tipo de vídeo|Tipo de legenda|Observações para a Mari|ref:[1-5]:(?:@ do perfil|Por que é referência)|guia:ref-[1-5]-(?:motivo|motivo-unificado|aplicar|video-[1-3]-(?:link|tipo|frase|gancho|edicao|fonte)))$/u;
const inviteProfiles = ['Aluno','Nome artístico','Instagram (@)','Nicho','Público principal','Público secundário','Posicionamento','Objetivo','Projeto específico','Retorno da Mari','Tipo de vídeo','Tipo de legenda','Observações para a Mari'];
const encoder = new TextEncoder();
const lessonOneField = /^aula1:(?:identidade-(?:palavra-[1-3]|visual|conceito|cores|valores|emocoes|simbolos|comportamentos|resumo)|base-(?:transforma|resultado|meio|valor)|universo|(?:debate|referencia|desejo)-(?:[1-9]|10)|(?:debate|referencia|desejo)-(?:escolha|video|descricao|transcricao|gancho|final|meu-gancho|meu-final|desenvolvimento|pesquisa|fontes)|ganchos-conferidos|etapa-[0-37]-concluida)$/u;
const lessonOneTranscription = /^aula1:(?:debate|referencia|desejo)-transcricao$/u;
const lessonOneMarker = /^aula1:(?:ganchos-conferidos|etapa-\d-concluida)$/u;
const hex = bytes => Array.from(bytes, byte=>byte.toString(16).padStart(2,'0')).join('');
const baseRoster = JSON.parse(assets['/roster.json']);
const avatarRoster = new Map(baseRoster.filter(item=>String(item.name).trim()&&String(item.name).trim().toLowerCase()!=='template').map(item=>[item.id,item]));
function cleanField(value){
  return typeof value==='string'?value.trim().replace(/<[^>]*>/g,'').slice(0,300):'';
}
function asStudent(id,profile){
  return {id,name:profile.Aluno,artist:profile['Nome artístico'],ig:profile['Instagram (@)'],niche:profile.Nicho,status:'Rascunho'};
}
function existingStudent(id){
  const asset=assets['/data/'+id+'.json'];
  return avatarRoster.has(id)&&asset?JSON.parse(asset):null;
}
function serviceRecord(id,profile){
  return profile?{id,row:JSON.parse(profile),body:'',refs:[]}:existingStudent(id);
}
async function studentLessonTracking(db,id){
  const {results}=await db.prepare('SELECT lesson,score,progress,reviewed,submitted_at FROM student_lesson_tracking WHERE student_id=?').bind(id).all();
  return Object.fromEntries(results.map(({lesson,score,progress,reviewed,submitted_at:submittedAt})=>[lesson,{score,progress,reviewed:!!reviewed,submittedAt}]));
}
async function setLessonOneDelivery(db,id,nonce,answers,deliver){
  if(deliver){
    const entries=Object.entries(answers);
    if(!entries.some(([key,value])=>lessonOneField.test(key)&&!lessonOneMarker.test(key)&&String(value).trim())){
      return json({error:'Preencha uma resposta da Aula 1 antes de entregar.'},400);
    }
    if(entries.some(([key,value])=>lessonOneTranscription.test(key)&&String(value).length>1000)){
      return json({error:'Reduza as transcrições para até 1.000 caracteres antes de entregar.'},400);
    }
    await db.prepare('INSERT INTO student_lesson_tracking(student_id,lesson,submitted_at) SELECT id,1,? FROM admin_students WHERE id=? AND invite_nonce=? AND removed_at IS NULL ON CONFLICT(student_id,lesson) DO UPDATE SET submitted_at=excluded.submitted_at,reviewed=0 WHERE student_lesson_tracking.submitted_at IS NULL').bind(
      new Date().toISOString(),id,nonce
    ).run();
  }else{
    await db.prepare('UPDATE student_lesson_tracking SET submitted_at=NULL,reviewed=0 WHERE student_id=? AND lesson=1 AND EXISTS (SELECT 1 FROM admin_students WHERE id=? AND invite_nonce=? AND removed_at IS NULL)').bind(id,id,nonce).run();
  }
  const active=await db.prepare('SELECT id FROM admin_students WHERE id=? AND invite_nonce=? AND removed_at IS NULL').bind(id,nonce).first();
  if(!active)return json({error:'Convite revogado'},403);
  const tracking=await studentLessonTracking(db,id);
  return json({lessonTracking:tracking[1]??{score:null,progress:null,reviewed:false,submittedAt:null}});
}
async function invitationSignature(env,id,nonce){
  if(!env.INVITE_SIGNING_SECRET||!nonce)return '';
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.INVITE_SIGNING_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=await crypto.subtle.sign('HMAC',key,encoder.encode('studio:'+id+':'+nonce));
  return hex(new Uint8Array(bytes));
}
function equalSignature(a,b){
  if(!a||a.length!==b.length)return false;
  let mismatch=0;
  for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);
  return mismatch===0;
}
async function inviteRequest(request,env,path){
  if(!env.DB)return json({error:'Sem armazenamento'},503);
  const db=env.DB;
  if(path==='/api/admin/students'&&request.method==='GET'){
    const {results}=await db.prepare('SELECT a.id,a.profile,a.removed_at,a.invite_nonce,s.submitted,l.email,l.password_hash,t.submitted_at AS lesson_one_submitted_at,t.reviewed AS lesson_one_reviewed FROM admin_students a LEFT JOIN student_studio s ON s.id=a.id LEFT JOIN studio_accounts l ON l.student_id=a.id LEFT JOIN student_lesson_tracking t ON t.student_id=a.id AND t.lesson=1').all();
    const byId=new Map(results.map(row=>[row.id,row]));
    const all=[...avatarRoster.values(),...results.filter(row=>row.profile).map(row=>asStudent(row.id,JSON.parse(row.profile)))];
    return json({students:all.map(item=>{
      const row=byId.get(item.id);
      const sourceEmail=loginEmail(serviceRecord(item.id,row?.profile)?.row?.['E-mail']);
      return {...item,email:row?.email||(validLoginEmail(sourceEmail)?sourceEmail:''),loginActive:!!row?.password_hash,removed:!!row?.removed_at,invited:!!row?.invite_nonce,
        lessonOneSubmittedAt:row?.lesson_one_submitted_at??null,lessonOneReviewed:!!row?.lesson_one_reviewed,...(row?.submitted?{status:'Entregue'}:{})};
    }), portal:env.INVITE_PORTAL_URL||''});
  }
  const lessonReview=path.match(/^\/api\/admin\/students\/([a-z0-9-]+)\/lessons\/1\/review$/);
  if(lessonReview&&request.method==='POST'){
    const id=lessonReview[1];
    const data=await request.json().catch(()=>null);
    if(typeof data?.submittedAt!=='string')return json({error:'Abra a entrega antes de marcar a revisão.'},400);
    const result=await db.prepare('UPDATE student_lesson_tracking SET reviewed=1 WHERE student_id=? AND lesson=1 AND submitted_at=? AND EXISTS (SELECT 1 FROM admin_students WHERE id=? AND removed_at IS NULL)').bind(id,data.submittedAt,id).run();
    if(!result.meta.changes)return json({error:'A entrega foi atualizada. Reabra a aula para revisar a versão atual.'},409);
    return json({lessonTracking:(await studentLessonTracking(db,id))[1]});
  }
  const tracking=path.match(/^\/api\/admin\/students\/([a-z0-9-]+)\/lessons\/([0-7])$/);
  if(tracking&&request.method==='PUT'){
    const [,id,lessonNumber]=tracking;
    const lesson=Number(lessonNumber);
    const data=await request.json().catch(()=>null);
    const validPercent=value=>value===null||(Number.isInteger(value)&&value>=0&&value<=100);
    if(!data||!validPercent(data.score)||!validPercent(data.progress)||typeof data.reviewed!=='boolean'||(lesson<2&&data.progress!==null)){
      return json({error:'Use valores inteiros de 0 a 100 para a pontuação e o preenchimento.'},400);
    }
    const row=await db.prepare('SELECT profile,removed_at FROM admin_students WHERE id=?').bind(id).first();
    if(!serviceRecord(id,row?.profile)||row?.removed_at)return json({error:'Aluno indisponível'},404);
    const saved=await db.prepare('INSERT INTO student_lesson_tracking(student_id,lesson,score,progress,reviewed) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM admin_students WHERE id=? AND removed_at IS NOT NULL) ON CONFLICT(student_id,lesson) DO UPDATE SET score=excluded.score,progress=excluded.progress,reviewed=excluded.reviewed').bind(
      id,lesson,data.score,data.progress,Number(data.reviewed),id
    ).run();
    if(!saved.meta.changes)return json({error:'Aluno indisponível'},404);
    return json({lesson,...(await studentLessonTracking(db,id))[lesson]});
  }
  const match=path.match(/^\/api\/admin\/students\/([a-z0-9-]+)(?:\/(invite|restore))?$/);
  if(match&&request.method==='GET'){
    const id=match[1], row=await db.prepare('SELECT profile,removed_at FROM admin_students WHERE id=?').bind(id).first();
    const record=serviceRecord(id,row?.profile);
    if(!record||row?.removed_at)return json({error:'Aluno indisponível'},404);
    const [studio,lessonTracking]=await Promise.all([
      db.prepare('SELECT answers,submitted FROM student_studio WHERE id=?').bind(id).first(),studentLessonTracking(db,id)
    ]);
    return json({...record,studentFields:JSON.parse(studio?.answers??'{}'),submitted:!!studio?.submitted,lessonTracking});
  }
  if(match&&request.method==='DELETE'&&!match[2]){
    if(!env.STUDIO_REMOVAL_CODE)return json({error:'A confirmação de remoção está indisponível.'},503);
    const confirmation=await request.json().catch(()=>null);
    const code=typeof confirmation?.code==='string'?confirmation.code.trim():'';
    if(!equalSignature(env.STUDIO_REMOVAL_CODE,code))return json({error:'Código incorreto. O aluno continua na turma.'},403);
    const id=match[1], row=await db.prepare('SELECT profile FROM admin_students WHERE id=?').bind(id).first();
    if(!serviceRecord(id,row?.profile))return json({error:'Aluno indisponível'},404);
    await db.batch([
      db.prepare('INSERT INTO admin_students(id,removed_at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET removed_at=excluded.removed_at,invite_nonce=NULL').bind(id,new Date().toISOString()),
      db.prepare('DELETE FROM studio_sessions WHERE student_id=?').bind(id)
    ]);
    return json({ok:true});
  }
  if(match&&request.method==='POST'){
    const id=match[1], action=match[2];
    const row=await db.prepare('SELECT profile,removed_at,invite_nonce FROM admin_students WHERE id=?').bind(id).first();
    const record=serviceRecord(id,row?.profile);
    if(!record)return json({error:'Aluno indisponível'},404);
    if(action==='restore'){
      await db.prepare('UPDATE admin_students SET removed_at=NULL WHERE id=?').bind(id).run();
      return json({ok:true});
    }
    if(action==='invite')return issueStudentInvite(env,id,record,row,await request.json().catch(()=>null));
  }
  if(path==='/api/admin/students'&&request.method==='POST'){
    const data=await request.json().catch(()=>null);
    const name=cleanField(data?.name);
    if(!name)return json({error:'Informe o nome do aluno.'},400);
    const id='aluno-'+crypto.randomUUID();
    const email=loginEmail(data?.email);
    if(email&&!validLoginEmail(email))return json({error:'Informe um e-mail válido.'},400);
    let notionUrl='';
    if(typeof data?.notionUrl==='string'&&data.notionUrl.trim()){
      try{
        const url=new URL(data.notionUrl.trim());
        if(url.protocol==='https:'&&!url.username&&!url.password&&/(^|\.)notion\.(com|so|site)$/.test(url.hostname))notionUrl=url.href;
      }catch{}
      if(!notionUrl)return json({error:'Informe o link HTTPS da ficha individual no Notion.'},400);
    }
    const row={Aluno:name,'Nome artístico':cleanField(data.artist),'Instagram (@)':cleanField(data.ig),Nicho:cleanField(data.niche),'E-mail':email,url:notionUrl,Status:'Rascunho'};
    await db.prepare('INSERT INTO admin_students(id,profile) VALUES(?,?)').bind(id,JSON.stringify(row)).run();
    return json({student:asStudent(id,row)},201);
  }
  if(path==='/api/invite/session'&&request.method==='POST'){
    if(request.headers.get('X-Studio-Invite-Bridge')!==env.INVITE_BRIDGE_KEY||!env.INVITE_BRIDGE_KEY)return json({error:'Convite inválido'},403);
    const body=await request.text();
    if(body.length>150000)return json({error:'Dados muito longos'},413);
    let data;
    try{data=JSON.parse(body);}catch{return json({error:'Convite inválido'},400);}
    const token=String(data?.token??'').match(/^([a-z0-9-]{1,70})\.([0-9a-f]{64})$/);
    if(!token)return json({error:'Convite inválido'},403);
    const id=token[1], row=await db.prepare('SELECT profile,removed_at,invite_nonce FROM admin_students WHERE id=?').bind(id).first();
    if(!row||row.removed_at||!equalSignature(await invitationSignature(env,id,row.invite_nonce),token[2]))return json({error:'Convite inválido ou revogado'},403);
    const record=serviceRecord(id,row.profile);
    if(!record)return json({error:'Convite inválido'},403);
    const saved=await db.prepare('SELECT answers,submitted FROM student_studio WHERE id=?').bind(id).first();
    const answers=JSON.parse(saved?.answers??'{}');
    if(data.action==='save'){
      const patch=data.fields;
      if(!patch||Array.isArray(patch)||typeof patch!=='object'||Object.entries(patch).some(([key,value])=>!(studentField.test(key)||lessonOneField.test(key))||typeof value!=='string'||value.length>(lessonOneTranscription.test(key)?1000:10000)))return json({error:'Respostas inválidas'},400);
      const editsLessonOne=Object.keys(patch).some(key=>lessonOneField.test(key));
      const next=JSON.stringify({...answers,...patch});
      if(next.length>145000)return json({error:'Respostas muito longas'},413);
      const submitted=typeof data.submitted==='boolean'?Number(data.submitted):saved?.submitted??0;
      const changed=await db.prepare('INSERT INTO student_studio(id,answers,submitted,updated_at) SELECT id,?,?,? FROM admin_students WHERE id=? AND removed_at IS NULL AND invite_nonce=? AND (?=0 OR NOT EXISTS (SELECT 1 FROM student_lesson_tracking WHERE student_id=? AND lesson=1 AND submitted_at IS NOT NULL)) ON CONFLICT(id) DO UPDATE SET answers=json_patch(student_studio.answers,excluded.answers),submitted=COALESCE(?,student_studio.submitted),updated_at=excluded.updated_at').bind(
        JSON.stringify(patch),submitted,new Date().toISOString(),id,row.invite_nonce,Number(editsLessonOne),id,typeof data.submitted==='boolean'?submitted:null
      ).run();
      if(!changed.meta.changes){
        const current=await db.prepare('SELECT t.submitted_at FROM admin_students a LEFT JOIN student_lesson_tracking t ON t.student_id=a.id AND t.lesson=1 WHERE a.id=? AND a.invite_nonce=? AND a.removed_at IS NULL').bind(id,row.invite_nonce).first();
        if(current?.submitted_at&&editsLessonOne)return json({error:'A Aula 1 foi entregue. Reabra o rascunho para editar.'},409);
        return json({error:'Convite revogado'},403);
      }
      return json({ok:true,submitted:!!submitted});
    }
    if(data.action==='deliver-lesson-one'||data.action==='reopen-lesson-one'){
      return setLessonOneDelivery(db,id,row.invite_nonce,answers,data.action==='deliver-lesson-one');
    }
    if(data.action!=='read')return json({error:'Ação inválida'},400);
    const visible=Object.fromEntries(Object.entries(record.row).filter(([key])=>inviteProfiles.includes(key)||/^Ref [1-5] /.test(key)));
    const refs=record.refs.map(ref=>Object.fromEntries(Object.entries(ref).filter(([key])=>key!=='url')));
    const [activity,lessonTracking]=await Promise.all([
      db.prepare('SELECT value FROM activity_fields WHERE record_id=? AND field=\'feedback\'').bind(id).first(),studentLessonTracking(db,id)
    ]);
    return json({record:{id,row:{...visible,Status:saved?.submitted?'Entregue':record.row.Status},body:'',refs,lessonTracking,
      notionUrl:record.row.url??'',notionFields:record.notionFields,notionResearch:record.notionResearch},answers,submitted:!!saved?.submitted,feedback:activity?JSON.parse(activity.value):visible['Retorno da Mari']??''});
  }
  return json({error:'Não encontrado'},404);
}
