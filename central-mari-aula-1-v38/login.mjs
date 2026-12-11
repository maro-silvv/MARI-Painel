const loginEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
const validLoginEmail=value=>value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const studioToken=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const randomHex=bytes=>hex(crypto.getRandomValues(new Uint8Array(bytes)));
const nowSeconds=()=>Math.floor(Date.now()/1000);
const adminSessionDuration=8*60*60;
const studentSessionDuration=7*24*60*60;
const initialStudentPassword='123456';

async function studioAuthHash(secret,scope,value){
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('studio-login:'+scope+':'+value))));
}

async function consumeLoginAttempt(db,key,window){
  const row=await db.prepare('INSERT INTO studio_login_limits(key,window,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN studio_login_limits.window=excluded.window THEN studio_login_limits.attempts+1 ELSE 1 END,window=excluded.window RETURNING attempts').bind(key,window).first();
  return row.attempts;
}

async function lookupStudentInvite(env,invite){
  const match=typeof invite==='string'&&invite.match(/^([a-z0-9-]{1,70})\.([a-f0-9]{64})$/);
  if(!match)return null;
  const id=match[1];
  const row=await env.DB.prepare('SELECT s.profile,s.invite_nonce,a.email,a.password_hash FROM admin_students s LEFT JOIN studio_accounts a ON a.student_id=s.id WHERE s.id=? AND s.removed_at IS NULL').bind(id).first();
  if(!row?.invite_nonce||!equalSignature(await invitationSignature(env,id,row.invite_nonce),match[2]))return null;
  const record=serviceRecord(id,row.profile);
  if(!record)return null;
  const email=loginEmail(row.email??record.row['E-mail']);
  return {id,nonce:row.invite_nonce,email:validLoginEmail(email)?email:'',active:!!row.password_hash};
}

async function studioInviteStatus(env,token){
  const invite=await lookupStudentInvite(env,token);
  if(!invite)return json({error:'Este convite não está mais disponível. Peça um novo link à Mari.'},404);
  if(!invite.email)return json({error:'A Mari ainda precisa cadastrar o seu e-mail. Peça a ela para atualizar o seu convite.'},409);
  return json({active:invite.active});
}

async function activateStudentLogin(env,email,data){
  const next=typeof data.newPassword==='string'?data.newPassword:'';
  if(!/^\d{6}$/.test(next)||next===initialStudentPassword)return json({error:'Escolha uma nova senha de seis dígitos diferente da senha inicial.'},400);
  const invite=await lookupStudentInvite(env,data.invite);
  if(!invite)return json({error:'Este convite não está mais disponível. Peça um novo link à Mari.'},404);
  if(!invite.email)return json({error:'A Mari precisa cadastrar o seu e-mail antes da ativação.'},409);
  if(invite.active)return json({error:'Seu acesso já foi ativado. Entre com a senha que você definiu.'},409);
  if(data.password!==initialStudentPassword||invite.email!==email||email===loginEmail(env.STUDIO_ADMIN_EMAIL))return json({error:'Confira o e-mail e a senha inicial enviados pela Mari.'},403);
  const salt=randomHex(16);
  const hash=await studioAuthHash(env.INVITE_SIGNING_SECRET,'password',salt+':'+next);
  try{
    const updated=await env.DB.prepare("INSERT INTO studio_accounts(student_id,email,salt,password_hash) SELECT id,?,?,? FROM admin_students WHERE id=? AND invite_nonce=? AND removed_at IS NULL ON CONFLICT(student_id) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash WHERE studio_accounts.password_hash='' AND studio_accounts.email=excluded.email").bind(email,salt,hash,invite.id,invite.nonce).run();
    if(!updated.meta.changes)return json({error:'Este primeiro acesso já foi utilizado ou substituído.'},409);
  }catch(error){
    if(String(error.message).includes('studio_accounts.email'))return json({error:'Este e-mail já pertence a outro acesso. Fale com a Mari.'},409);
    throw error;
  }
  return json({activated:true});
}

async function studioLogin(env,data){
  const email=loginEmail(data.email);
  const password=typeof data.password==='string'?data.password:'';
  if(!validLoginEmail(email)||!password||password.length>128)return json({error:'E-mail ou senha incorretos.'},401);
  const db=env.DB,pepper=env.INVITE_SIGNING_SECRET;
  const window=Math.floor(nowSeconds()/900);
  const emailKey=await studioAuthHash(pepper,'limit-email',email);
  const ip=typeof data.ip==='string'?data.ip.slice(0,64):'';
  // The private bridge receives the network address from the public Worker.
  const ipKey=ip?await studioAuthHash(pepper,'limit-ip',ip):'';
  if((ipKey&&await consumeLoginAttempt(db,ipKey,window)>30)||await consumeLoginAttempt(db,emailKey,window)>5){
    return json({error:'Muitas tentativas. Tente novamente em alguns minutos.'},429);
  }
  if(Object.hasOwn(data,'newPassword')){
    const activation=await activateStudentLogin(env,email,data);
    if(activation.ok)await db.prepare('DELETE FROM studio_login_limits WHERE key=?').bind(emailKey).run();
    return activation;
  }
  const admin=email===loginEmail(env.STUDIO_ADMIN_EMAIL);
  let studentId=null;
  let credentialHash=null;
  if(admin){
    if(!env.STUDIO_ADMIN_PASSWORD||!equalSignature(env.STUDIO_ADMIN_PASSWORD,password))return json({error:'E-mail ou senha incorretos.'},401);
  }else{
    const account=await db.prepare('SELECT a.student_id,a.salt,a.password_hash FROM studio_accounts a JOIN admin_students s ON s.id=a.student_id WHERE a.email=? AND s.removed_at IS NULL').bind(email).first();
    const hash=await studioAuthHash(pepper,'password', (account?.salt??'missing')+':'+password);
    if(!account||!account.password_hash||!equalSignature(account.password_hash,hash))return json({error:'E-mail ou senha incorretos. Para o primeiro acesso, use o link enviado pela Mari.'},401);
    studentId=account.student_id;
    credentialHash=account.password_hash;
  }
  const token=randomHex(32);
  const tokenHash=await studioAuthHash(pepper,'session',token);
  const duration=admin?adminSessionDuration:studentSessionDuration;
  const role=admin?'admin':'student';
  // For students, verify the credential still matches in case it was reset during login.
  const result=admin
    ?await db.prepare('INSERT INTO studio_sessions(token_hash,role,student_id,expires_at) VALUES(?,?,?,?)').bind(tokenHash,role,studentId,nowSeconds()+duration).run()
    :await db.prepare('INSERT INTO studio_sessions(token_hash,role,student_id,expires_at) SELECT ?,?,?,? FROM studio_accounts a JOIN admin_students s ON s.id=a.student_id WHERE a.student_id=? AND a.email=? AND s.removed_at IS NULL AND a.password_hash=?').bind(
      tokenHash,role,studentId,nowSeconds()+duration,studentId,email,credentialHash
    ).run();
  if(!result.meta.changes)return json({error:'E-mail ou senha incorretos.'},401);
  await db.batch([
    db.prepare('DELETE FROM studio_login_limits WHERE key=? OR window<?').bind(emailKey,window-4),
    db.prepare('DELETE FROM studio_sessions WHERE expires_at<=?').bind(nowSeconds())
  ]);
  return json({token,role,duration});
}

async function studioSession(env,token){
  if(!studioToken(token))return null;
  const tokenHash=await studioAuthHash(env.INVITE_SIGNING_SECRET,'session',token);
  const row=await env.DB.prepare("SELECT s.role,s.student_id,s.token_hash FROM studio_sessions s LEFT JOIN admin_students a ON a.id=s.student_id WHERE s.token_hash=? AND s.expires_at>? AND (s.role='admin' OR (a.id IS NOT NULL AND a.removed_at IS NULL))").bind(tokenHash,nowSeconds()).first();
  return row??null;
}

async function studioLoginBridge(request,env){
  if(request.method!=='POST'||!env.INVITE_BRIDGE_KEY||request.headers.get('X-Studio-Invite-Bridge')!==env.INVITE_BRIDGE_KEY)return json({error:'Acesso indisponível.'},403);
  if(!env.DB||!env.INVITE_SIGNING_SECRET)return json({error:'Login temporariamente indisponível.'},503);
  const body=await request.text();
  if(body.length>160000)return json({error:'Dados muito longos.'},413);
  let data;
  try{data=JSON.parse(body);}catch{return json({error:'Dados inválidos.'},400);}
  if(!data||typeof data!=='object')return json({error:'Dados inválidos.'},400);
  if(data.action==='login')return studioLogin(env,data);
  if(data.action==='invite-status')return studioInviteStatus(env,data.invite);
  const session=await studioSession(env,data.token);
  if(data.action==='logout'){
    if(session)await env.DB.prepare('DELETE FROM studio_sessions WHERE token_hash=?').bind(session.token_hash).run();
    return json({ok:true});
  }
  if(!session)return json({error:'Entre na Central para continuar.'},401);
  if(data.action==='session')return json({role:session.role});
  if(data.action==='student'&&session.role==='student'){
    let row=await env.DB.prepare('SELECT invite_nonce FROM admin_students WHERE id=? AND removed_at IS NULL').bind(session.student_id).first();
    if(row&&!row.invite_nonce){
      await env.DB.prepare('UPDATE admin_students SET invite_nonce=? WHERE id=? AND invite_nonce IS NULL AND removed_at IS NULL').bind(randomHex(32),session.student_id).run();
      row=await env.DB.prepare('SELECT invite_nonce FROM admin_students WHERE id=? AND removed_at IS NULL').bind(session.student_id).first();
    }
    const signature=await invitationSignature(env,session.student_id,row?.invite_nonce);
    if(!signature)return json({error:'Acesso indisponível. Fale com a Mari.'},403);
    const envelope={...data.payload,token:session.student_id+'.'+signature};
    return inviteRequest(new Request(request.url,{method:'POST',headers:{'X-Studio-Invite-Bridge':env.INVITE_BRIDGE_KEY},body:JSON.stringify(envelope)}),env,'/api/invite/session');
  }
  if(data.action==='admin'&&session.role==='admin'){
    const path=typeof data.path==='string'?data.path:'';
    const method=String(data.method??'GET');
    if(!(path==='/'||/^\/(?:api\/(?:admin\/students(?:\/[a-z0-9/-]+)?|activity(?:\/[a-z0-9/-]+)?|artists)|(?:data\/)?[\w.-]+\.(?:css|js|json))$/.test(path))||
      !['GET','HEAD','POST','PUT','DELETE','PATCH'].includes(method))return json({error:'Página indisponível.'},404);
    const internal=new Request(new URL(path,request.url),{method,
      ...(!['GET','HEAD'].includes(method)?{headers:{'Content-Type':'application/json'},body:typeof data.body==='string'?data.body:''}:{})});
    return studioAdminResponse(internal,env,path);
  }
  return json({error:'Acesso indisponível.'},403);
}

async function issueStudentInvite(env,id,record,state,data){
  if(!env.INVITE_PORTAL_URL||!env.INVITE_SIGNING_SECRET)return json({error:'Convites ainda estão indisponíveis.'},503);
  if(state?.removed_at)return json({error:'Aluno removido.'},409);
  const db=env.DB;
  const account=await db.prepare('SELECT email,password_hash FROM studio_accounts WHERE student_id=?').bind(id).first();
  const email=loginEmail(data?.email??account?.email??record.row['E-mail']);
  if(!validLoginEmail(email)||email===loginEmail(env.STUDIO_ADMIN_EMAIL))return json({error:'Informe um e-mail válido para o aluno.'},400);
  const reset=data?.reset===true;
  if(account?.password_hash&&account.email!==email&&!reset)return json({error:'Para alterar o e-mail de um acesso ativo, gere um novo primeiro acesso.'},409);
  const nonce=randomHex(32);
  try{
    const statements=[
      db.prepare("INSERT INTO admin_students(id,invite_nonce) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET invite_nonce=CASE WHEN ?=1 OR EXISTS (SELECT 1 FROM studio_accounts a WHERE a.student_id=admin_students.id AND a.email<>? AND a.password_hash='') THEN excluded.invite_nonce ELSE COALESCE(admin_students.invite_nonce,excluded.invite_nonce) END WHERE admin_students.removed_at IS NULL").bind(id,nonce,Number(reset),email),
      db.prepare("INSERT INTO studio_accounts(student_id,email,salt,password_hash) SELECT id,?,'','' FROM admin_students WHERE id=? AND removed_at IS NULL ON CONFLICT(student_id) DO UPDATE SET email=excluded.email,salt='',password_hash='' WHERE studio_accounts.password_hash='' OR ?=1").bind(email,id,Number(reset))
    ];
    if(reset)statements.push(db.prepare('DELETE FROM studio_sessions WHERE student_id=?').bind(id));
    await db.batch(statements);
  }catch(error){
    if(String(error.message).includes('studio_accounts.email'))return json({error:'Este e-mail já pertence a outro aluno.'},409);
    throw error;
  }
  const result=await db.prepare('SELECT a.email,a.password_hash,s.invite_nonce FROM studio_accounts a JOIN admin_students s ON s.id=a.student_id WHERE a.student_id=? AND s.removed_at IS NULL').bind(id).first();
  if(!result?.invite_nonce)return json({error:'Aluno indisponível.'},404);
  if(result.email!==email)return json({error:'Este acesso foi atualizado. Confira o e-mail e tente novamente.'},409);
  const signature=await invitationSignature(env,id,result.invite_nonce);
  const pending=!result.password_hash;
  return json({email:result.email,pending,...(pending?{password:initialStudentPassword}:{}),url:env.INVITE_PORTAL_URL.replace(/\/$/,'')+'/convite/'+id+'.'+signature});
}
