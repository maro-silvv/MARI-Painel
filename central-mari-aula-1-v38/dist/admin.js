let adminData=null;
let originalRoster=[];
let selectedInvite='';
const inviteUrls=new Map();
const adminLessonMissions={
  2:'Criar conteúdos e um banco de pautas e roteiros para um lançamento.',
  3:'Criar um cronograma estratégico de lançamento.',
  4:'Preencher o modelo de press kit e mapear as empresas locais.',
  5:'Missão a definir.',
  6:'Montar um Obsidian e deixar o fluxo de organização funcionando.',
  7:'Dar continuidade ao trabalho com consistência e revisar tudo o que foi produzido.'
};

async function adminRequest(path='',options={}){
  const response=await fetch('api/admin/students'+path,{
    method:options.method??'GET',
    ...(options.body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)}:{})
  });
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(value.error||'Não foi possível concluir a ação.');
  return value;
}
async function loadAdminData(){
  try{adminData=await adminRequest();}
  catch{adminData=null;}
  return adminData;
}
function syncAdminRoster(){
  if(!adminData){roster=originalRoster.map(mergeRosterItem);return;}
  roster=[...adminData.students.filter(x=>!x.removed),...originalRoster.filter(x=>!regular(x))].map(mergeRosterItem);
}
async function getAdminRecord(id){
  if(!adminData||!adminData.students.some(student=>student.id===id))return getJson('data/'+id+'.json');
  const record=await adminRequest('/'+encodeURIComponent(id));
  serverStudioFields[id]=record.studentFields??{};
  return record;
}
async function markAdminLessonReviewed(record){
  const data=await adminRequest('/'+encodeURIComponent(record.id)+'/lessons/1/review',{method:'POST',body:{
    submittedAt:record.lessonTracking[1].submittedAt
  }});
  const item=adminData?.students.find(student=>student.id===record.id);
  if(item)item.lessonOneReviewed=data.lessonTracking.reviewed;
  return data.lessonTracking;
}
function adminCard(raw){
  const item=mergeRosterItem(raw);
  const id=escape(item.id),name=title(item);
  const handle=instagram(item.ig);
  return '<article class="admin-student-card"><div class="admin-card-top"><span class="avatar" aria-hidden="true"></span>'+
    '<div><h3>'+escape(name)+'</h3>'+(handle?instagramLink(handle):'')+'</div></div>'+
    '<p class="admin-card-niche">'+escape(niche(item)||'Nicho não informado')+'</p>'+
    '<p class="admin-card-email">'+escape(item.email||'E-mail não informado')+'</p>'+
    '<div class="admin-card-status">'+statusBadge(activityStatus(item))+(item.invited?' <span class="admin-invite-mark">Convite ativo</span>':'')+'</div>'+
    '<div class="admin-card-actions"><button type="button" data-copy-student="'+id+'" class="primary">Copiar link</button>'+
    '<a class="secondary" href="'+curriculumHref(item)+'">Ver aulas</a><button type="button" class="admin-remove" data-remove-student="'+id+'">Remover</button></div></article>';
}
function adminLessonDialog(){
  return '<dialog id="curriculum-tracking" class="admin-dialog" aria-labelledby="tracking-title"><form id="curriculum-tracking-form">'+
    '<h2 id="tracking-title"></h2><label class="wizard-field"><span>Pontuação de 0 a 100</span><input type="number" name="score" min="0" max="100" step="1" placeholder="Sem nota"></label>'+
    '<label class="wizard-field" id="tracking-progress"><span>Preenchimento (%)</span><input type="number" name="progress" min="0" max="100" step="1"></label>'+
    '<p class="muted" id="tracking-auto">O preenchimento é calculado a partir das respostas da aula.</p>'+
    '<label class="tracking-review"><input type="checkbox" name="reviewed"> Atividade revisada pela Mari</label>'+
    '<p class="muted small" id="tracking-status" role="status"></p><div class="admin-dialog-buttons">'+
    '<button type="button" class="secondary" id="tracking-cancel">Cancelar</button><button type="submit" class="primary">Salvar</button></div></form></dialog>';
}
function bindAdminLessonTracking(record,refresh=()=>showCurriculum(record)){
  const dialog=document.getElementById('curriculum-tracking');
  const form=document.getElementById('curriculum-tracking-form');
  const {score,progress,reviewed}=form.elements;
  const submit=form.querySelector('button[type=submit]');
  const cancel=document.getElementById('tracking-cancel');
  const status=document.getElementById('tracking-status');
  let lesson=0;
  main.querySelectorAll('[data-track-lesson]').forEach(button=>button.addEventListener('click',()=>{
    lesson=Number(button.dataset.trackLesson);
    const metrics=curriculumMetrics(record,lesson);
    document.getElementById('tracking-title').textContent='Acompanhamento da Aula '+lesson;
    score.value=metrics.score??'';
    progress.value=metrics.progress;
    progress.disabled=lesson<2;
    document.getElementById('tracking-progress').hidden=lesson<2;
    document.getElementById('tracking-auto').hidden=lesson>=2;
    reviewed.checked=metrics.reviewed;
    status.textContent='';
    dialog.showModal();
  }));
  cancel.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    submit.disabled=true;
    cancel.disabled=true;
    status.textContent='Salvando…';
    const activeLesson=lesson;
    try{
      const value=await adminRequest('/'+encodeURIComponent(record.id)+'/lessons/'+activeLesson,{method:'PUT',body:{
        score:score.value===''?null:score.valueAsNumber,
        progress:progress.disabled||progress.value===''?null:progress.valueAsNumber,
        reviewed:reviewed.checked
      }});
      (record.lessonTracking??={})[activeLesson]=value;
      if(!dialog.isConnected)return;
      dialog.close();
      refresh();
      main.querySelector('[data-track-lesson="'+activeLesson+'"]')?.focus({preventScroll:true});
    }catch(error){status.textContent=error.message;}
    finally{submit.disabled=false;cancel.disabled=false;}
  });
}
function showAdminLesson(record,lesson){
  main.innerHTML='<a class="back" href="'+curriculumHref(record)+'">Voltar às aulas</a>'+
    '<header class="curriculum-head"><p class="eyebrow">Aula '+lesson+' · '+escape(curriculumName(record))+'</p><h1>'+curriculumTitles[lesson]+'</h1></header>'+
    '<section class="curriculum-card curriculum-detail"><h2>Entrega da aula</h2><p>'+adminLessonMissions[lesson]+'</p>'+
    curriculumSummary(record,lesson)+'<button type="button" class="secondary" data-track-lesson="'+lesson+'">Editar acompanhamento</button></section>'+adminLessonDialog();
  bindAdminLessonTracking(record,()=>showAdminLesson(record,lesson));
}
function reviewQueueContents(students){
  const pending=students.filter(item=>!item.removed&&item.lessonOneSubmittedAt&&!item.lessonOneReviewed)
    .sort((first,second)=>first.lessonOneSubmittedAt.localeCompare(second.lessonOneSubmittedAt));
  const dateTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
  if(!pending.length)return '<p class="muted">Nenhuma entrega aguardando revisão.</p>';
  return '<p class="small muted">'+pending.length+' '+(pending.length===1?'entrega':'entregas')+' da Aula 1</p>'+
    '<ol class="admin-review-list">'+pending.map(item=>{
      const delivery=item.lessonOneSubmittedAt;
      return '<li><div><strong>'+escape(title(mergeRosterItem(item)))+'</strong>'+
        '<time class="muted small" datetime="'+escape(delivery)+'">Entregue em '+escape(dateTime.format(new Date(delivery)))+'</time></div>'+
        '<a class="secondary" href="'+curriculumHref(item,1)+'">Abrir Aula 1</a></li>';
    }).join('')+'</ol>';
}
function bindAdminReviewQueue(){
  const button=document.getElementById('admin-review-refresh');
  const list=document.getElementById('admin-review-list');
  const status=document.getElementById('admin-review-status');
  const refresh=async()=>{
    if(button.disabled)return;
    button.disabled=true;
    try{
      const data=await adminRequest();
      if(!list.isConnected)return;
      list.innerHTML=reviewQueueContents(data.students);
      status.textContent='';
    }catch{
      if(list.isConnected)status.textContent='Não foi possível atualizar a fila. Tente novamente.';
    }finally{button.disabled=false;}
  };
  button.addEventListener('click',refresh);
  refresh();
}
function adminOverview(){
  const active=(adminData?.students??[]).filter(x=>!x.removed);
  const removed=(adminData?.students??[]).filter(x=>x.removed);
  if(!active.some(x=>x.id===selectedInvite))selectedInvite=active[0]?.id??'';
  const inviteNames=active.map(item=>title(mergeRosterItem(item)));
  const options=active.map((item,index)=>{
    const name=inviteNames[index];
    const duplicated=inviteNames.filter(label=>normalize(label)===normalize(name)).length>1;
    const detail=normalize(plain(item.name))===normalize(name)?item.email:plain(item.name);
    const label=duplicated&&detail?name+' · '+detail:name;
    return '<option value="'+escape(item.id)+'" '+(item.id===selectedInvite?'selected':'')+'>'+escape(label)+'</option>';
  }).join('');
  return '<header class="admin-head"><div><div class="eyebrow">Área administrativa</div><h1>Visão geral</h1></div>'+
    '<button type="button" class="primary" id="admin-add" '+(!adminData?'disabled':'')+'>Adicionar aluno</button></header>'+
    '<section class="admin-review-queue" id="aguardando-revisao" aria-labelledby="admin-review-title">'+
    '<div class="admin-list-head"><h2 id="admin-review-title">Aguardando revisão</h2><button type="button" class="secondary" id="admin-review-refresh">Atualizar fila</button></div>'+
    '<div id="admin-review-list">'+(adminData?reviewQueueContents(active):'<p class="muted">Carregando entregas…</p>')+'</div>'+
    '<p id="admin-review-status" class="muted small" role="status"></p></section>'+
    '<section class="admin-invites" id="convites"><h2>Convites dos alunos</h2><p class="muted">Copie o link e os dados de acesso para enviar ao aluno.</p><form class="admin-invite-controls" id="admin-invite-form">'+
    '<label>Aluno<select id="admin-invite-student" '+(!active.length?'disabled':'')+'>'+options+'</select></label>'+
    '<label>E-mail de acesso<input id="admin-invite-email" type="email" required maxlength="254" '+(!active.length?'disabled':'')+'></label>'+
    '<button type="submit" id="admin-copy-selected" class="primary" '+(!active.length?'disabled':'')+'>Copiar convite</button></form>'+
    '<p id="admin-invite-state" class="muted small"></p><button type="button" id="admin-reset-invite" class="secondary" hidden>Novo primeiro acesso</button>'+
    '<label id="admin-url-label" hidden>Mensagem do convite<textarea id="admin-url" readonly rows="5"></textarea></label>'+
    '<p id="admin-status" class="muted small" role="status">'+(adminData?'':'A visão administrativa está indisponível neste momento.')+'</p></section>'+
    '<section><div class="admin-list-head"><h2>Meus alunos</h2><span class="muted">'+active.length+' '+(active.length===1?'aluno':'alunos')+'</span></div>'+
    '<div class="admin-grid">'+(active.length?active.map(adminCard).join(''):'<p class="muted">Nenhum aluno disponível.</p>')+'</div></section>'+
    (removed.length?'<details class="admin-removed"><summary>Alunos removidos ('+removed.length+')</summary><ul>'+removed.map(item=>'<li><span>'+escape(title(item))+'</span><button type="button" class="secondary" data-restore-student="'+escape(item.id)+'">Restaurar</button></li>').join('')+'</ul></details>':'')+
    '<dialog id="admin-add-dialog" class="admin-dialog"><form id="admin-add-form"><h2>Adicionar aluno</h2>'+
    boxField('name','Nome do aluno','')+boxField('artist','Nome artístico','')+boxField('ig','Instagram (@)','')+boxField('niche','Nicho','')+boxField('email','E-mail de acesso','',{type:'email'})+
    boxField('notionUrl','Link da Aula 0 no Notion','',{type:'url'})+
    '<p class="muted small" id="admin-add-status" role="status"></p><div class="admin-dialog-buttons"><button type="button" data-close-admin class="secondary">Cancelar</button><button type="submit" class="primary">Adicionar</button></div></form></dialog>'+
    '<dialog id="admin-remove-dialog" class="admin-dialog"><form id="admin-remove-form"><h2>Remover aluno</h2><p id="admin-remove-text"></p>'+
    '<p class="muted">O convite deixa de funcionar. Você pode restaurar o aluno depois.</p>'+
    '<label class="wizard-field"><span>Código secreto</span><input id="admin-remove-code" name="code" type="password" required autocomplete="off"></label>'+
    '<p id="admin-remove-status" class="muted small" role="status"></p><div class="admin-dialog-buttons"><button type="button" data-close-admin class="secondary">Cancelar</button>'+
    '<button type="submit" class="primary">Sim, remover aluno</button></div></form></dialog>'+
    '<dialog id="admin-reset-dialog" class="admin-dialog" aria-labelledby="admin-reset-title"><h2 id="admin-reset-title">Gerar novo primeiro acesso?</h2>'+
    '<p>A senha e o link anteriores deixam de valer. As sessões do aluno serão encerradas.</p>'+
    '<div class="admin-dialog-buttons"><button type="button" data-close-admin class="secondary">Cancelar</button>'+
    '<button type="button" id="admin-confirm-reset" class="primary">Gerar e copiar</button></div></dialog>';
}
function showAdminInvite(){
  const label=document.getElementById('admin-url-label');
  const input=document.getElementById('admin-url');
  const message=inviteUrls.get(selectedInvite)??'';
  const item=adminData?.students.find(student=>student.id===selectedInvite);
  label.hidden=!message;
  input.value=message;
  const email=document.getElementById('admin-invite-email');
  email.defaultValue=item?.email??'';
  email.value=email.defaultValue;
  document.getElementById('admin-invite-state').textContent=item?.loginActive?'Acesso ativado. O aluno usa a senha que escolheu.':item?'Senha inicial: 123456. O aluno define outra senha no primeiro acesso.':'';
  document.getElementById('admin-reset-invite').hidden=!item?.loginActive;
}
async function copyStudentInvite(id,button,reset=false){
  if(!id)return;
  const status=document.getElementById('admin-status');
  const select=document.getElementById('admin-invite-student');
  const email=document.getElementById('admin-invite-email');
  if(select.disabled)return;
  if(selectedInvite!==id||select.value!==id){
    selectedInvite=id;
    select.value=id;
    showAdminInvite();
  }
  if(!email.reportValidity()){
    email.focus();
    return;
  }
  button.disabled=true;
  select.disabled=true;
  email.disabled=true;
  try{
    const result=await adminRequest('/'+encodeURIComponent(id)+'/invite',{method:'POST',body:{email:email.value,reset}});
    const passwordLine=result.pending?'Senha inicial: '+result.password:'Senha: use a que você já definiu.';
    const instructions=result.pending?'Abra seu link individual e escolha uma nova senha no primeiro acesso.':'';
    const message=['Central da Mari',result.url,'E-mail: '+result.email,passwordLine,instructions].filter(Boolean).join('\n');
    inviteUrls.set(id,message);
    const item=adminData.students.find(student=>student.id===id);
    if(item)Object.assign(item,{invited:true,email:result.email,loginActive:!result.pending});
    showAdminInvite();
    try{
      await navigator.clipboard.writeText(message);
      status.textContent='Mensagem do convite copiada.';
      button.textContent='Copiado';
      setTimeout(()=>{button.textContent=button.id==='admin-copy-selected'?'Copiar convite':'Copiar link';},1400);
    }catch{
      const input=document.getElementById('admin-url');
      input.focus();
      input.select();
      status.textContent='Mensagem selecionada. Use a opção de copiar do seu dispositivo.';
    }
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;select.disabled=false;email.disabled=false;}
}
async function updateAdminView(message){
  await loadAdminData();
  syncAdminRoster();
  await render();
  const status=document.getElementById('admin-status');
  if(status)status.textContent=message;
}
function bindAdminOverview(){
  const by=id=>document.getElementById(id);
  const addDialog=by('admin-add-dialog'), removeDialog=by('admin-remove-dialog');
  let removeId='';
  bindAdminReviewQueue();
  showAdminInvite();
  const select=by('admin-invite-student');
  const syncInviteSelection=()=>{
    if(selectedInvite!==select.value){
      selectedInvite=select.value;
      showAdminInvite();
    }
  };
  select.addEventListener('input',syncInviteSelection);
  select.addEventListener('change',syncInviteSelection);
  by('admin-copy-selected').addEventListener('click',syncInviteSelection);
  by('admin-invite-email').addEventListener('focus',syncInviteSelection);
  by('admin-invite-email').addEventListener('input',()=>{
    inviteUrls.delete(selectedInvite);
    by('admin-url-label').hidden=true;
    by('admin-url').value='';
  });
  by('admin-invite-form').addEventListener('submit',event=>{
    event.preventDefault();
    syncInviteSelection();
    copyStudentInvite(selectedInvite,by('admin-copy-selected'));
  });
  const reset=by('admin-reset-dialog');
  by('admin-reset-invite').addEventListener('click',()=>{if(by('admin-invite-email').reportValidity())reset.showModal();});
  by('admin-confirm-reset').addEventListener('click',()=>{
    reset.close();
    copyStudentInvite(selectedInvite,by('admin-copy-selected'),true);
  });
  by('admin-add').addEventListener('click',()=>addDialog.showModal());
  main.querySelectorAll('[data-copy-student]').forEach(button=>button.addEventListener('click',()=>copyStudentInvite(button.dataset.copyStudent,button)));
  main.querySelectorAll('[data-remove-student]').forEach(button=>button.addEventListener('click',()=>{
    removeId=button.dataset.removeStudent;
    by('admin-remove-status').textContent='';
    by('admin-remove-code').value='';
    const item=adminData.students.find(x=>x.id===removeId);
    by('admin-remove-text').textContent='Remover '+title(item)+' da turma?';
    removeDialog.showModal();
  }));
  main.querySelectorAll('[data-close-admin]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
  main.querySelectorAll('[data-restore-student]').forEach(button=>button.addEventListener('click',async()=>{
    button.disabled=true;
    try{await adminRequest('/'+encodeURIComponent(button.dataset.restoreStudent)+'/restore',{method:'POST'});await updateAdminView('Aluno restaurado. Gere um novo convite quando quiser enviá-lo.');}
    catch(error){by('admin-status').textContent=error.message;button.disabled=false;}
  }));
  by('admin-add-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const btn=event.currentTarget.querySelector('[type="submit"]');
    btn.disabled=true;
    try{
      const result=await adminRequest('',{method:'POST',body:Object.fromEntries(new FormData(event.currentTarget))});
      selectedInvite=result.student.id;
      addDialog.close();
      await updateAdminView('Aluno adicionado. O convite já pode ser copiado.');
    }catch(error){by('admin-add-status').textContent=error.message;btn.disabled=false;}
  });
  by('admin-remove-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const btn=event.currentTarget.querySelector('[type="submit"]');
    btn.disabled=true;
    try{
      const code=by('admin-remove-code');
      await adminRequest('/'+encodeURIComponent(removeId),{method:'DELETE',body:{code:code.value}});
      code.value='';
      inviteUrls.delete(removeId);
      removeDialog.close();
      await updateAdminView('Aluno removido e convite revogado.');
    }catch(error){by('admin-remove-status').textContent=error.message;btn.disabled=false;by('admin-remove-code').focus();}
  });
}
if(location.pathname==='/admin/'){
  const exit=document.createElement('button');
  exit.type='button';
  exit.className='secondary admin-session-exit';
  exit.textContent='Sair';
  document.querySelector('.rail nav').append(exit);
  exit.addEventListener('click',async()=>{
    exit.disabled=true;
    try{
      const response=await fetch('/api/logout',{method:'POST'});
      if(!response.ok)throw new Error('Tente sair novamente.');
      location.replace('/');
    }catch{
      exit.textContent='Tentar sair';
      exit.disabled=false;
    }
  });
}
