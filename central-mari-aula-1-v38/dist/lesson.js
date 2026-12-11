const lessonTopics=[
  {key:'debate',label:'Debate',list:'Debates',tone:'conteudo',tip:'Uma opinião, pergunta ou conversa que vale puxar.'},
  {key:'referencia',label:'Referência',list:'Referências',tone:'imagem',tip:'Um artista, obra ou ideia que ajuda a explicar seu universo.'},
  {key:'desejo',label:'Desejo',list:'Desejos do público',tone:'publico',tip:'Algo que seu público quer viver, sentir ou conquistar.'}
];
const lessonSteps=['Frase base','Universo artístico','Escolher tópicos','Vídeos-modelo','Transcrever','Gancho e final','Meus roteiros'];
const lessonTag='aula1:';
const lessonCompletionLabels={new:'Não preenchido',partial:'Incompleto',done:'Preenchido'};
const lessonIdentityCategories=[
  ['essencia','Essência','Três palavras que definem seu universo artístico',['urbano','provocador','nostálgico']],
  ['cores','Cores','Que paleta representa você?','vinho, preto, tons terrosos, cores vibrantes'],
  ['valores','Valores','O que você defende?','liberdade, autenticidade, resistência, independência'],
  ['emocoes','Emoções','O que você quer que o público sinta?','nostalgia, euforia, pertencimento, indignação'],
  ['simbolos','Símbolos','Quais objetos e imagens carregam sua identidade?','rosas, carros antigos, elementos religiosos, objetos vintage'],
  ['comportamentos','Comportamentos','Como você se expressa e se posiciona?','irreverência, mistério, espontaneidade, vulnerabilidade, humor']
];
const lessonEssenceFields=['identidade-palavra-1','identidade-palavra-2','identidade-palavra-3'];
const lessonIdentityFields=[
  ...lessonEssenceFields,'identidade-visual','identidade-conceito',
  ...lessonIdentityCategories.slice(1).map(([key])=>'identidade-'+key),'identidade-resumo'
];
const lessonSectionFields={
  '-1':lessonIdentityFields,
  0:['base-transforma','base-resultado','base-meio','base-valor'],
  1:['universo',...lessonTopics.flatMap(({key})=>Array.from({length:10},(_,i)=>key+'-'+(i+1)))],
  2:lessonTopics.flatMap(({key})=>['escolha','video','descricao','transcricao','gancho','final'].map(part=>key+'-'+part)),
  6:['ganchos-conferidos',...lessonTopics.flatMap(({key})=>['meu-gancho','meu-final','desenvolvimento','pesquisa','fontes'].map(part=>key+'-'+part))]
};
function lessonValue(record,key){
  const fields=record.lessonTracking?.[1]?.submittedAt?serverStudioFields[record.id]:fieldsInRow(record.id);
  return fields?.[lessonTag+key]??'';
}
function lessonFieldStatus(record,key){
  const value=lessonValue(record,key);
  if(!has(value))return 'new';
  if(String(value).length>lessonAnswerLimitFor(lessonTag+key))return 'partial';
  if(key.endsWith('-escolha')&&!has(lessonChoice(record,key.slice(0,-8))))return 'partial';
  if(key.endsWith('-video')&&!studioReelPlaybackUrl(value))return 'partial';
  return 'done';
}
function lessonCompletion(states){
  if(states.every(state=>state==='done'))return 'done';
  return states.every(state=>state==='new')?'new':'partial';
}
function lessonSectionMarker(step){return 'etapa-'+(step+1)+'-concluida';}
function lessonDeliveryLabel(tracking){
  return tracking?.submittedAt?(tracking.reviewed?'Revisada pela Mari':'Aguardando revisão'):'Rascunho';
}
function lessonDeliveryPanel(record){
  const delivery=record.lessonTracking?.[1];
  const label=lessonDeliveryLabel(delivery);
  const action=studentPortal
    ?'<button type="button" class="primary" id="lesson-delivery-action">'+(delivery?.submittedAt?'Reabrir para editar':'Entregar para a Mari')+'</button>'
    :delivery?.submittedAt&&!delivery.reviewed?'<button type="button" class="primary" id="lesson-delivery-action">Marcar como revisada</button>':'';
  if(!action&&!delivery?.submittedAt)return '';
  const help=studentPortal?(delivery?.submittedAt?'Para continuar editando, reabra o rascunho e entregue novamente quando terminar.':'As respostas precisam estar salvas para enviar a atividade à fila da Mari.'):'';
  return '<section class="studio-panel lesson-delivery" aria-labelledby="lesson-delivery-title"><div>'+
    '<h2 id="lesson-delivery-title">Entrega da Aula 1</h2><p class="lesson-delivery-badge" data-delivery="'+(delivery?.submittedAt?(delivery.reviewed?'reviewed':'waiting'):'draft')+'">'+label+'</p>'+
    (help?'<p class="muted">'+help+'</p>':'')+'<p class="muted small" id="lesson-delivery-status" role="status"></p></div>'+action+
    (!studentPortal?'<a class="secondary" href="#visao-geral/aguardando-revisao">Voltar à fila</a>':'')+'</section>';
}
function setLessonStatus(node,state){
  node.dataset.fillState=state;
  node.hidden=state==='done';
  const label=lessonCompletionLabels[state];
  if(node.textContent!==label)node.textContent=label;
}
function lessonMissingCount(record,step){
  return lessonSectionFields[step].filter(key=>lessonFieldStatus(record,key)!=='done').length;
}
function updateLessonProgress(record,form){
  const states=new Map(Object.values(lessonSectionFields).flat().map(key=>[key,lessonFieldStatus(record,key)]));
  const overall=lessonCompletion([...states.values()]);
  const header=document.getElementById('lesson-status-head');
  header.dataset.fillState=overall;
  header.classList.toggle('studio-status-head',overall!=='done');
  setLessonStatus(document.getElementById('lesson-progress'),overall);
  form.querySelectorAll('[data-lesson-section-status]').forEach(node=>{
    setLessonStatus(node,lessonCompletion(lessonSectionFields[node.dataset.lessonSectionStatus].map(key=>states.get(key))));
  });
  const submitted=!!record.lessonTracking?.[1]?.submittedAt;
  form.querySelectorAll('[data-lesson-done]').forEach(button=>{
    const step=Number(button.dataset.lessonDone);
    const missing=lessonSectionFields[step].filter(key=>states.get(key)!=='done').length;
    const done=!missing&&lessonValue(record,lessonSectionMarker(step))==='sim';
    button.disabled=submitted||missing>0;
    button.setAttribute('aria-pressed',String(done));
    button.textContent=done?'Concluído ✓':'Marcar como concluído';
    const hint=form.querySelector('[data-lesson-done-hint="'+step+'"]');
    hint.textContent=submitted||missing===0?'':missing===1?'Falta preencher 1 campo obrigatório.':'Faltam preencher '+missing+' campos obrigatórios.';
  });
  form.querySelectorAll('[data-lesson-card]').forEach(card=>{
    const topic=card.dataset.videoTone;
    const group=card.dataset.lessonCard;
    const keys=group==='hook'?['escolha','meu-gancho','pesquisa','desenvolvimento'].map(part=>topic+'-'+part):
      lessonSectionFields[group==='model'?2:6].filter(key=>key.startsWith(topic+'-'));
    const state=lessonCompletion(keys.map(key=>states.get(key)));
    card.dataset.fillState=state;
    setLessonStatus(card.querySelector('.lesson-card-status'),state);
  });
  lessonTopics.forEach(({key})=>{
    const count=lessonList(record,key).filter(item=>has(item.text)).length;
    const counter=form.querySelector('[data-lesson-count="'+key+'"]');
    const state=count===10?'done':count?'partial':'new';
    const button=counter.closest('button');
    button.dataset.fillState=state;
    button.classList.toggle('is-incomplete',state!=='done');
    counter.textContent=count+'/10';
    counter.dataset.fillState=state;
    counter.hidden=state==='done';
    counter.setAttribute('aria-label',`${count} de 10. ${lessonCompletionLabels[state]}`);
  });
}
function lessonNavigation(record,active){
  const notion=lessonZeroUrl(record);
  const zero=notion&&active!==0?'<a class="secondary" href="'+escape(notion)+'" target="_blank" rel="noopener noreferrer">Aula 0 no Notion ↗</a>':
    '<button type="button" data-lesson-nav="0" aria-pressed="'+(active===0)+'">Aula 0</button>';
  return '<nav class="lesson-nav" aria-label="Aulas">'+(studentPortal?'<button type="button" data-lesson-hub>Ver todas as aulas</button>':'')+zero+
    '<button type="button" data-lesson-nav="1" aria-pressed="'+(active===1)+'">Aula 1</button></nav>';
}
function bindLessonNavigation(record){
  main.querySelector('[data-lesson-hub]')?.addEventListener('click',()=>{
    showCurriculum(mergedRecord(record));
    window.scrollTo(0,0);
    main.focus({preventScroll:true});
  });
  main.querySelectorAll('[data-lesson-nav]').forEach(button=>button.addEventListener('click',()=>{
    const chosen=Number(button.dataset.lessonNav);
    if(button.getAttribute('aria-pressed')==='true')return;
    if(!studentPortal){location.hash=curriculumHref(record,chosen);return;}
    if(chosen===1)renderLessonOne(mergedRecord(record));
    else renderLessonZeroLink(mergedRecord(record));
    window.scrollTo(0,0);
  }));
}
function lessonField(record,key,label,options={}){
  return boxField(lessonTag+key,label,lessonValue(record,key),options);
}
function lessonPhrase(record){
  const [action,result,method,value]=['transforma','resultado','meio','valor'].map(key=>String(lessonValue(record,'base-'+key)).trim());
  if(![action,result,method,value].every(Boolean))return '';
  return 'Transformo '+action+' em '+result+' por meio de '+method+', sem abrir mão de '+value.replace(/[.!?]$/,'')+'.';
}
function lessonList(record,key){
  return Array.from({length:10},(_,i)=>({index:String(i+1),text:lessonValue(record,key+'-'+(i+1))}));
}
function lessonChoice(record,key){
  const index=lessonValue(record,key+'-escolha');
  return lessonList(record,key).find(item=>item.index===index)?.text??'';
}
function lessonTopicTitle(record,topic){
  const choice=lessonChoice(record,topic.key);
  return '<p class="lesson-card-topic" data-topic-choice="'+topic.key+'" '+(choice?'':'hidden')+'>'+escape(choice)+'</p>';
}
function lessonCardHeading(topic,id=''){
  return '<div class="lesson-card-heading"><h3'+(id?' id="'+id+'"':'')+'>'+topic.label+'</h3><span class="lesson-field-status lesson-card-status"></span></div>';
}
function lessonCards(record,group,render){
  return '<div class="lesson-card-grid">'+lessonTopics.map(topic=>{
    const heading=group==='hook'?'<div class="lesson-script-heading">'+lessonCardHeading(topic)+lessonTopicSelect(record,topic,true)+'</div>':
      lessonCardHeading(topic)+lessonTopicTitle(record,topic);
    return '<section class="lesson-topic" data-lesson-card="'+group+'" data-video-tone="'+topic.key+'">'+heading+render(topic)+'</section>';
  }).join('')+'</div>';
}
function lessonResearchLinks(value){
  return String(value).split(/\n+/).filter(has).map(text=>'<li>'+rich(text)+'</li>').join('');
}
function lessonModelOptions(record,topic){
  const available=lessonList(record,topic.key).filter(item=>has(item.text));
  const picked=lessonValue(record,topic.key+'-escolha');
  return '<option value="">'+(available.length?'Escolha na sua lista':'Preencha a lista no Coração do artista')+'</option>'+
    available.map(item=>'<option value="'+item.index+'" '+(item.index===picked?'selected':'')+'>'+escape(item.text)+'</option>').join('');
}
function lessonTopicSelect(record,topic,besideTitle=false){
  const key=topic.key;
  return '<label class="wizard-field'+(besideTitle?' lesson-topic-picker':'')+'"><span'+(besideTitle?' class="sr-only"':'')+'>Tópico de '+topic.label+'</span>'+
    '<select name="'+lessonTag+key+'-escolha" data-lesson-topic-select="'+key+'">'+lessonModelOptions(record,topic)+'</select></label>';
}
function lessonModelCards(record){
  return '<div class="lesson-model-list">'+lessonTopics.map(topic=>{
    const key=topic.key;
    const href=studioReelPlaybackUrl(lessonValue(record,key+'-video'));
    return '<article class="lesson-model" data-lesson-card="model" data-video-tone="'+key+'" aria-labelledby="lesson-model-'+key+'">'+
      '<header class="lesson-model-head">'+lessonCardHeading(topic,'lesson-model-'+key)+lessonTopicSelect(record,topic)+'</header>'+
      '<div class="lesson-model-context"><div class="reel-link">'+lessonField(record,key+'-video','Link do vídeo',{reel:true,placeholder:'Cole o link do vídeo-modelo'})+
      '<a class="reel-play" data-lesson-play="'+key+'" aria-label="Abrir vídeo-modelo de '+topic.label+' em nova aba" target="_blank" rel="noopener noreferrer"'+
      (href?' href="'+escape(href)+'"':' hidden')+'><span aria-hidden="true">▶</span></a></div>'+
      lessonField(record,key+'-descricao','Descrição do vídeo',{placeholder:'O que faz esse vídeo servir de modelo?'})+'</div>'+
      '<div class="lesson-model-analysis">'+lessonField(record,key+'-transcricao','Transcrição',{long:true,rows:5,characterLimit:lessonTranscriptLimit,placeholder:'Cole ou escreva o que é dito no vídeo.'})+
      '<div class="lesson-model-extract">'+lessonField(record,key+'-gancho','Gancho original',{long:true,placeholder:'A frase inicial'})+
      lessonField(record,key+'-final','Final original',{long:true,placeholder:'Como o vídeo termina'})+'</div></div></article>';
  }).join('')+'</div><datalist id="reel-library">'+reelLibrary(record).map(url=>'<option value="'+escape(url)+'"></option>').join('')+'</datalist>';
}
function lessonModelHelp(){
  const steps=[
    ['Escolha o tópico','Selecione uma ideia da lista de cada categoria no Coração do artista.'],
    ['Encontre um vídeo-modelo','Cole um link para cada tópico e diga o que faz o vídeo servir de modelo.'],
    ['Transcreva o vídeo','Copie o que é falado ou escrito no conteúdo.'],
    ['Separe o gancho e o final','Use a transcrição para encontrar a primeira frase e o encerramento.']
  ];
  return '<dialog id="lesson-model-help" class="lesson-model-help" aria-labelledby="lesson-model-help-title"><header><h2 id="lesson-model-help-title">Como analisar os vídeos-modelo</h2>'+
    '<button type="button" class="secondary" id="lesson-close-help">Fechar</button></header><ol start="3">'+steps.map(([title,body])=>
      '<li><strong>'+title+'</strong><p>'+body+'</p></li>').join('')+'</ol></dialog>';
}
function lessonIdentity(record){
  const essenceExamples=lessonIdentityCategories[0][3];
  return '<fieldset class="lesson-essence"><legend>3 palavras que descrevem seu universo artístico</legend><div>'+
    lessonEssenceFields.map((key,i)=>lessonField(record,key,'Palavra '+(i+1),{placeholder:'Ex.: '+essenceExamples[i]})).join('')+'</div></fieldset>'+
    '<div class="lesson-base">'+lessonField(record,'identidade-visual','Visualmente',{long:true,hint:'Pense em imagens, figurino e cenários.',placeholder:'Ex.: tons de vinho e preto, rosas e carros antigos.'})+
    lessonField(record,'identidade-conceito','Conceitualmente',{long:true,hint:'Pense nas ideias e nos temas do seu trabalho.',placeholder:'Ex.: liberdade e independência, com humor e nostalgia.'})+'</div>'+
    '<table class="lesson-identity-table"><thead><tr><th scope="col">O que mapear</th><th scope="col">Minhas respostas</th></tr></thead><tbody>'+
    lessonIdentityCategories.map(([key,label,question,example])=>'<tr><th scope="row">'+label+'</th><td>'+
      (key==='essencia'?'<output id="lesson-essence-summary">'+escape(lessonEssenceSummary(record))+'</output>':
        lessonField(record,'identidade-'+key,question,{long:true,rows:2,placeholder:'Ex.: '+example}))+'</td></tr>').join('')+'</tbody></table>'+
    lessonField(record,'identidade-resumo','Frase que resume meu posicionamento',{long:true,rows:2,placeholder:'Ex.: Faço arte urbana com humor e nostalgia para afirmar a liberdade de ser quem sou.'});
}
function lessonEssenceSummary(record){
  return lessonEssenceFields.map(key=>String(lessonValue(record,key)).trim()).filter(Boolean).join(', ')||
    'Suas três palavras aparecem aqui.';
}
function lessonStepContent(record,step,category){
  if(step===-1)return lessonIdentity(record);
  if(step===0){
    const base=[['transforma','O que você transforma?'],['resultado','Em quê?'],['meio','Por meio do quê?'],['valor','O que você não abre mão?']];
    const phrase=lessonPhrase(record);
    return '<div class="lesson-base">'+base.map(([key,label])=>lessonField(record,'base-'+key,label)).join('')+'</div>'+
      '<output class="lesson-output" id="lesson-phrase" aria-live="polite">'+escape(phrase||'Sua frase única aparece aqui quando as quatro partes estiverem preenchidas.')+'</output>';
  }
  if(step===1){
    const active=lessonTopics.find(x=>x.key===category)??lessonTopics[0];
    const phrase=lessonPhrase(record);
    return '<div class="studio-heart-map lesson-heart"><div class="studio-heart-center"><span aria-hidden="true">♥</span></div><h3>Coração do artista</h3>'+
      '<p>Seu universo artístico</p><div class="studio-reasons reason-tiles lesson-heart-tiles" role="group" aria-label="Listas do universo artístico">'+lessonTopics.map(topic=>{
        const count=lessonList(record,topic.key).filter(item=>has(item.text)).length;
        return '<button type="button" data-lesson-category="'+topic.key+'" data-video-tone="'+topic.key+'" class="'+topic.tone+(count===10?'':' is-incomplete')+'" aria-pressed="'+(topic.key===active.key)+'"><strong>'+
          topic.list+'</strong><span class="reference-next" data-lesson-count="'+topic.key+'">'+count+'/10</span></button>';
      }).join('')+'</div></div>'+
      '<p class="lesson-output" id="lesson-phrase-reference" '+(phrase?'':'hidden')+'>'+escape(phrase)+'</p>'+
      lessonField(record,'universo','Meu universo artístico',{long:true})+
      '<div id="lesson-active-list" class="lesson-active-list">'+lessonListPanel(record,active)+'</div>';
  }
  if(step===2)return lessonModelCards(record);
  const checked=lessonValue(record,'ganchos-conferidos')==='sim';
  const allHooks=lessonTopics.every(topic=>has(lessonValue(record,topic.key+'-meu-gancho')));
  return '<h3>Primeiro, remodele os três ganchos</h3>'+lessonCards(record,'hook',topic=>{
    const original=lessonValue(record,topic.key+'-gancho');
    return '<p class="lesson-transcript" '+(has(original)?'':'hidden')+'><strong>Gancho original</strong><br><span data-lesson-source="'+topic.key+'-gancho">'+escape(original)+'</span></p>'+
      lessonField(record,topic.key+'-meu-gancho','Meu gancho',{long:true})+
      lessonField(record,topic.key+'-pesquisa','Informação, referência ou dado que comprove meu gancho',{long:true,placeholder:'O que sustenta a ideia do gancho?'})+
      lessonField(record,topic.key+'-desenvolvimento','Minha ideia de desenvolvimento',{long:true,placeholder:'Como você pretende desenvolver o assunto depois do gancho?'});
  })+'<div class="lesson-hook-review"><p id="lesson-hook-status" class="muted">'+(checked?'Ganchos conferidos.':allHooks?'Leia os três ganchos antes de continuar.':'Escreva os três ganchos para continuar.')+'</p>'+
    '<button type="button" class="primary" id="lesson-confirm-hooks" '+(!allHooks||checked?'disabled':'')+'>Conferi os três ganchos</button></div>'+
  '<div id="lesson-script-body" '+(!checked?'hidden':'')+'><h3>Complete seus roteiros</h3>'+
  lessonCards(record,'script',topic=>{
    const original=lessonValue(record,topic.key+'-final');
    return '<p class="lesson-transcript" '+(has(original)?'':'hidden')+'><strong>Final original</strong><br><span data-lesson-source="'+topic.key+'-final">'+escape(original)+'</span></p>'+
      lessonField(record,topic.key+'-meu-final','Meu final',{long:true})+
      lessonField(record,topic.key+'-fontes','Links das fontes consultadas',{long:true,placeholder:'Cole um link por linha.'})+
      '<div data-lesson-output="'+topic.key+'">'+lessonScript(record,topic)+'</div>';
  })+'</div>';
}
function lessonListPanel(record,topic){
  return '<h4>'+topic.list+'</h4><p class="muted">'+topic.tip+'</p><ol class="lesson-list">'+lessonList(record,topic.key).map(item=>
    '<li>'+lessonField(record,topic.key+'-'+item.index,topic.label+' '+item.index)+'</li>').join('')+'</ol>';
}
function lessonScript(record,topic){
  const val=part=>lessonValue(record,topic.key+'-'+part);
  const hook=val('meu-gancho'),middle=val('desenvolvimento'),facts=val('pesquisa'),ending=val('meu-final');
  if(![hook,middle,facts,ending].every(has))return '<p class="muted lesson-output">O roteiro completo aparece quando você preencher gancho, desenvolvimento, pesquisa e final.</p>';
  const sources=lessonResearchLinks(val('fontes'));
  return '<div class="lesson-output lesson-script"><h4>Roteiro completo</h4>'+
    [['Gancho',hook],['Desenvolvimento',middle],['Pesquisa no meio',facts],['Final',ending]].map(([name,value])=>'<p><strong>'+name+'</strong><br>'+escape(value)+'</p>').join('')+
    (sources?'<ul>'+sources+'</ul>':'')+'</div>';
}
const lessonGuidance=[
  'Monte sua frase de posicionamento com quatro partes.',
  'Descreva meu universo artístico a partir da frase base. Depois liste dez ideias em cada categoria.',
  'Escolha o debate, a referência e o desejo que rendem os tópicos mais relevantes.',
  'Escolha um vídeo das suas referências para cada tópico.',
  'Transcreva os três vídeos escolhidos.',
  'Separe a frase inicial e o final de cada transcrição.',
  'Escolha um tópico para cada roteiro. Escreva o gancho, anote o que sustenta a sua ideia e planeje o desenvolvimento. Confira os três ganchos antes de escrever os finais.'
];
function renderLessonOne(record){
  const id=record.id;
  const draft=drafts[id]??={fields:{},step:0};
  const category=draft.lessonOneCategory??'debate';
  const name=title({name:record.row.Aluno,artist:record.row['Nome artístico']});
  const submitted=!!record.lessonTracking?.[1]?.submittedAt;
  main.innerHTML=(studentPortal?'':'<a class="back" href="'+curriculumHref(record)+'">Voltar às aulas</a>')+
    '<header class="studio-top studio-status-head" id="lesson-status-head"><div><p class="eyebrow">Aula 1 · '+escape(name)+'</p><h1>Da ideia ao roteiro</h1></div>'+
    '<p class="studio-status-banner" id="lesson-progress" role="status"></p></header>'+
    '<div class="lesson-save-status"><p id="lesson-saved" class="muted small" role="status">'+(studentPortal?'As respostas são salvas na Central.':'Rascunho neste navegador.')+'</p>'+
    (studentPortal?'<button id="lesson-retry-save" type="button" class="secondary" hidden>Tentar salvar agora</button>':'')+'</div>'+
    (studentPortal?'<p id="lesson-tab-notice" class="muted small" role="status" hidden></p>':'')+
    lessonNavigation(record,1)+'<form class="studio-page lesson-page" id="lesson-one-form">'+
    [-1,0,1,2,6].map(i=>'<section class="studio-panel lesson-section" id="'+(i===-1?'aula-1-identidade':i===0?'aula-1':'aula-1-etapa-'+(i+1))+'">'+
      '<div class="lesson-section-meta"><p class="eyebrow">'+(i===-1?'Antes da frase base':i===2?'Etapas 3 a 6':'Etapa '+(i+1)+' de 7')+'</p><span class="lesson-field-status" data-lesson-section-status="'+i+'"></span></div>'+
      (i===2?'<div class="lesson-model-section-head"><h2>Tópicos e vídeos-modelo</h2><button type="button" id="lesson-open-help" class="secondary">Como fazer</button></div>'+
        '<p class="studio-intro">Escolha e analise um vídeo para cada tópico.</p>':i===-1?'<h2>Seu universo artístico</h2><p class="studio-intro">Olhe para as referências que selecionou e identifique o que combina com sua história, sua personalidade e sua mensagem.</p>':'<h2>'+lessonSteps[i]+'</h2><p class="studio-intro">'+lessonGuidance[i]+'</p>')+
      '<div data-lesson-part="'+i+'">'+lessonStepContent(record,i,category)+'</div>'+
      '<div class="lesson-completion"><button type="button" class="secondary lesson-mark-done" data-lesson-done="'+i+'" aria-describedby="lesson-done-hint-'+i+'" aria-pressed="false" disabled>Marcar como concluído</button>'+
      '<span class="muted small" id="lesson-done-hint-'+i+'" data-lesson-done-hint="'+i+'"></span></div></section>').join('')+
      lessonDeliveryPanel(record)+'</form>'+lessonModelHelp();
  bindLessonNavigation(record);
  const form=document.getElementById('lesson-one-form');
  updateLessonProgress(record,form);
  const deliveryButton=document.getElementById('lesson-delivery-action');
  const updateLimit=field=>{
    const value=field.value;
    const limit=lessonAnswerLimitFor(field.name);
    const overLimit=value.length>limit;
    if(overLimit)field.setAttribute('aria-invalid','true');
    else field.removeAttribute('aria-invalid');
    const counter=field.closest('.wizard-field')?.querySelector('[data-field-limit]');
    if(counter)counter.textContent=value.length.toLocaleString('pt-BR')+' / '+limit.toLocaleString('pt-BR')+
      (overLimit?' · Reduza o texto para salvar.':'');
  };
  form.querySelectorAll('input,textarea').forEach(updateLimit);
  const editControls=form.querySelectorAll('input,textarea,select,[data-lesson-done],#lesson-confirm-hooks');
  if(submitted)editControls.forEach(control=>{
    if(control.matches('input,textarea'))control.readOnly=true;
    else control.disabled=true;
  });
  if(studentPortal){
    document.getElementById('lesson-retry-save').addEventListener('click',retryStudentSave);
    updateStudentSaveUi();
  }
  const help=document.getElementById('lesson-model-help');
  document.getElementById('lesson-open-help').addEventListener('click',()=>help.showModal());
  document.getElementById('lesson-close-help').addEventListener('click',()=>help.close());
  const save=(key,value)=>{
    if(studentPortal)queueStudentAnswer(lessonTag+key,value);
    else document.getElementById('lesson-saved').textContent=rememberDraftField(id,lessonTag+key,value)?'Salvo neste navegador.':'Salvo para esta sessão.';
  };
  const clearIncompleteMarkers=()=>{
    for(const step of Object.keys(lessonSectionFields)){
      const marker=lessonSectionMarker(Number(step));
      if(lessonValue(record,marker)==='sim'&&lessonMissingCount(record,step))save(marker,'');
    }
  };
  const updateChoiceLabels=key=>{
    const value=lessonChoice(record,key);
    form.querySelectorAll('[data-topic-choice="'+key+'"]').forEach(node=>{node.textContent=value;node.hidden=!value;});
  };
  const updateSource=(key,value)=>{
    const node=form.querySelector('[data-lesson-source="'+key+'"]');
    if(node){
      node.textContent=value;
      const block=node.closest('.lesson-transcript');
      if(block)block.hidden=!has(value);
    }
  };
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('input',event=>{
    const field=event.target;
    if(submitted||deliveryButton?.disabled||!field.name?.startsWith(lessonTag))return;
    const key=field.name.slice(lessonTag.length);
    updateLimit(field);
    clearIncompleteMarkers();
    save(key,field.value);
    if(lessonEssenceFields.includes(key))document.getElementById('lesson-essence-summary').textContent=lessonEssenceSummary(record);
    if(key.startsWith('base-')){
      const phrase=lessonPhrase(record);
      document.getElementById('lesson-phrase').textContent=phrase||'Sua frase única aparece aqui quando as quatro partes estiverem preenchidas.';
      const reference=document.getElementById('lesson-phrase-reference');
      reference.textContent=phrase;
      reference.hidden=!phrase;
    }
    const listEdit=key.match(/^(debate|referencia|desejo)-\d+$/);
    if(listEdit){
      const topic=lessonTopics.find(item=>item.key===listEdit[1]);
      form.querySelectorAll('[data-lesson-topic-select="'+topic.key+'"]').forEach(select=>{select.innerHTML=lessonModelOptions(record,topic);});
      updateChoiceLabels(topic.key);
    }
    if(key.endsWith('-escolha')){
      const topicKey=key.slice(0,-8);
      form.querySelectorAll('[data-lesson-topic-select="'+topicKey+'"]').forEach(select=>{if(select!==field)select.value=field.value;});
      updateChoiceLabels(topicKey);
    }
    if(key.endsWith('-video')){
      const topicKey=key.replace('-video','');
      const href=studioReelPlaybackUrl(field.value);
      const anchor=form.querySelector('[data-lesson-play="'+topicKey+'"]');
      if(anchor){anchor.hidden=!href;if(href)anchor.href=href;else anchor.removeAttribute('href');}
    }
    if(/-(?:gancho|final)$/.test(key)&&!key.includes('-meu-'))updateSource(key,field.value);
    if(key.endsWith('-meu-gancho')){
      if(lessonValue(record,'ganchos-conferidos')==='sim')save('ganchos-conferidos','');
      const complete=lessonTopics.every(topic=>has(lessonValue(record,topic.key+'-meu-gancho')));
      document.getElementById('lesson-confirm-hooks').disabled=!complete;
      document.getElementById('lesson-script-body').hidden=true;
      document.getElementById('lesson-hook-status').textContent=complete?'Leia os três ganchos antes de continuar.':'Escreva os três ganchos para continuar.';
    }
    const topic=lessonTopics.find(topic=>key.startsWith(topic.key+'-'));
    if(topic&&/-(?:meu-gancho|meu-final|desenvolvimento|pesquisa|fontes)$/.test(key)){
      const output=form.querySelector('[data-lesson-output="'+topic.key+'"]');
      if(output)output.innerHTML=lessonScript(record,topic);
    }
    clearIncompleteMarkers();
    updateLessonProgress(record,form);
  });
  form.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button?.id==='lesson-delivery-action'){
      const status=document.getElementById('lesson-delivery-status');
      button.disabled=true;
      status.textContent=studentPortal&&submitted?'Reabrindo…':'Salvando…';
      const pendingChanges=[];
      if(studentPortal&&!submitted)editControls.forEach(control=>{
        const property=control.matches('input,textarea')?'readOnly':'disabled';
        pendingChanges.push([control,property,control[property]]);
        control[property]=true;
      });
      const action=studentPortal?changeStudentLessonDelivery(!submitted):markAdminLessonReviewed(record);
      action.then(tracking=>{
        (record.lessonTracking??={})[1]=tracking;
        if(!form.isConnected)return;
        const scroll=window.scrollY;
        renderLessonOne(mergedRecord(record));
        window.scrollTo(0,scroll);
        document.getElementById('lesson-delivery-action')?.focus({preventScroll:true});
        const updatedStatus=document.getElementById('lesson-delivery-status');
        if(updatedStatus)updatedStatus.textContent=studentPortal?(submitted?'Rascunho reaberto.':'Enviada para a Mari.'):'Revisão registrada.';
      }).catch(error=>{status.textContent=error.message;}).finally(()=>{
        button.disabled=false;
        for(const [control,property,value] of pendingChanges)control[property]=value;
      });
      return;
    }
    if(deliveryButton?.disabled)return;
    if(button&&Object.hasOwn(button.dataset,'lessonDone')&&!submitted){
      const step=Number(button.dataset.lessonDone);
      if(button.disabled||lessonMissingCount(record,step))return;
      const key=lessonSectionMarker(step);
      const done=lessonValue(record,key)!=='sim';
      save(key,done?'sim':'');
      updateLessonProgress(record,form);
      return;
    }
    if(button?.dataset.lessonCategory){
      const selected=lessonTopics.find(topic=>topic.key===button.dataset.lessonCategory);
      if(!selected)return;
      draft.lessonOneCategory=selected.key;
      persist(id);
      form.querySelectorAll('[data-lesson-category]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));
      document.getElementById('lesson-active-list').innerHTML=lessonListPanel(record,selected);
      if(submitted)form.querySelectorAll('.lesson-active-list input').forEach(field=>{field.readOnly=true;});
      updateLessonProgress(record,form);
    }else if(button?.id==='lesson-confirm-hooks'&&lessonTopics.every(topic=>has(lessonValue(record,topic.key+'-meu-gancho')))){
      save('ganchos-conferidos','sim');
      document.getElementById('lesson-script-body').hidden=false;
      button.disabled=true;
      document.getElementById('lesson-hook-status').textContent='Ganchos conferidos. Agora complete os roteiros.';
      updateLessonProgress(record,form);
    }
  });
}
