const curriculumTitles=[
  'Ficha no Notion',
  'Posicionamento e Organização',
  'Criação de Conteúdo',
  'Lançamento',
  'Publicidade',
  'Shows',
  'Inteligência Artificial e Tráfego',
  'Conteúdo, Organização e Lapidação'
];
const curriculumLessonOneMission='Usar o modelo para criar persona, cronograma básico e mapeamento direcionado de referências.';

function curriculumHref(record,lesson){
  return '#ficha/'+encodeURIComponent(record.id)+(lesson===undefined?'':'/aula-'+lesson);
}

function curriculumName(record){
  return title({name:record.row.Aluno,artist:record.row['Nome artístico']});
}
function lessonZeroUrl(record){
  try{
    const url=new URL(record.notionUrl??record.row.url);
    if(url.protocol==='https:'&&!url.username&&!url.password&&/(^|\.)notion\.(com|so|site)$/.test(url.hostname))return url.href;
  }catch{}
  return '';
}
function renderLessonZeroLink(record){
  const url=lessonZeroUrl(record);
  main.innerHTML=(studentPortal?'':'<a class="back" href="'+curriculumHref(record)+'">Voltar às aulas</a>')+
    '<header class="curriculum-head"><p class="eyebrow">Aula 0</p><h1>'+escape(curriculumName(record))+'</h1></header>'+
    lessonNavigation(record,0)+'<section class="curriculum-card curriculum-detail"><h2>Ficha da Aula 0</h2>'+
    (url?'<a class="primary lesson-notion-link" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">Abrir no Notion ↗</a>':
      '<p>O link da Aula 0 ainda não foi cadastrado.</p>')+'</section>';
  bindLessonNavigation(record);
}

function curriculumCoverage(states){
  const completed=states.filter(state=>state==='done').length;
  const begun=states.some(state=>state!=='new');
  if(completed===states.length)return 100;
  return begun?Math.max(1,Math.min(99,Math.round(completed*100/states.length))):0;
}

function curriculumStudioProgress(record){
  const item={id:record.id,status:record.row.Status};
  if(record.submitted||isComplete(item))return 100;
  const activity=activityDraft(record.id);
  const states=['Nome artístico','Instagram (@)','Nicho','Público principal','Público secundário','Posicionamento','Objetivo','Projeto específico','Tipo de vídeo','Tipo de legenda'].map(key=>{
    const fallback=key==='Nicho'?activity.niche:key==='Posicionamento'?activity.position:'';
    return has(record.row[key])||has(fallback)?'done':'new';
  });
  for(const reason of heartReasons){
    const slots=[1,2,3,4,5].filter(n=>refReason(record,n)?.key===reason.key);
    if(slots.some(n=>studioReferenceComplete(record,n,reason.key)))states.push('done');
    else states.push(slots.some(n=>!studioSlotIsEmpty(record,n))?'partial':'new');
  }
  return curriculumCoverage(states);
}

function curriculumMetrics(record,lesson){
  const tracking=record.lessonTracking?.[lesson];
  const progress=lesson===0?curriculumStudioProgress(record):lesson===1
    ?curriculumCoverage(Object.values(lessonSectionFields).flat().map(key=>lessonFieldStatus(record,key)))
    :tracking?.progress??0;
  return {progress,score:tracking?.score??null,reviewed:tracking?.reviewed??(lesson===0&&record.row.Status==='Revisado pela Mari')};
}

function curriculumSummary(record,lesson){
  const {progress,score,reviewed}=curriculumMetrics(record,lesson);
  const status=progress===100?'done':progress>0?'partial':'new';
  const review=lesson===1&&record.lessonTracking?.[1]?.submittedAt?lessonDeliveryLabel(record.lessonTracking[1]):reviewed?'Revisada':'Não revisada';
  return '<div class="curriculum-progress" data-fill-state="'+status+'"><div><span>'+lessonCompletionLabels[status]+'</span><strong>'+progress+'%</strong></div>'+
    '<progress max="100" value="'+progress+'" aria-label="Preenchimento da Aula '+lesson+'"></progress></div>'+
    '<dl class="curriculum-metrics"><div><dt>Pontuação</dt><dd>'+(score===null?'Sem nota':score+' / 100')+'</dd></div><div><dt>Revisão</dt><dd class="'+(reviewed?'is-reviewed':'')+'">'+review+'</dd></div></dl>';
}

function showCurriculum(record){
  main.innerHTML=(studentPortal?'':'<a href="#visao-geral" class="back">Voltar à visão geral</a>')+
    '<header class="curriculum-head"><p class="eyebrow">Mentoria de artistas</p><h1>'+escape(curriculumName(record))+'</h1><h2>Aulas da mentoria</h2></header>'+
    '<ul class="curriculum-grid" aria-label="Aulas da mentoria">'+curriculumTitles.map((title,lesson)=>{
      const locked=studentPortal&&lesson>=2;
      const lockedLabel='<span class="curriculum-locked">Bloqueada</span>';
      const heading='<span class="eyebrow">Aula '+lesson+'</span><h3>'+escape(title)+'</h3>';
      const mission=locked||lesson===0?'':lesson===1?curriculumLessonOneMission:adminLessonMissions[lesson];
      const overview=heading+(mission?'<p class="curriculum-mission">'+mission+'</p>':'')+curriculumSummary(record,lesson);
      if(locked)return '<li class="curriculum-card is-locked">'+lockedLabel+overview+'</li>';
      const notion=lesson===0?lessonZeroUrl(record):'';
      const label=notion?'Abrir ficha da Aula 0 no Notion':'Abrir Aula '+lesson+' · '+title;
      const link=notion?'<a class="curriculum-open" href="'+escape(notion)+'" target="_blank" rel="noopener noreferrer" aria-label="'+label+'"></a>':studentPortal
        ?'<button type="button" class="curriculum-open" data-curriculum-open="'+lesson+'" aria-label="'+escape(label)+'"></button>'
        :'<a class="curriculum-open" href="'+curriculumHref(record,lesson)+'" aria-label="'+escape(label)+'"></a>';
      return '<li class="curriculum-card">'+overview+'<div class="curriculum-actions"><span aria-hidden="true">'+(notion?'Abrir no Notion ↗':'Abrir aula →')+'</span>'+
        (studentPortal?'':'<button class="secondary" type="button" data-track-lesson="'+lesson+'" aria-label="Editar acompanhamento da Aula '+lesson+'">Acompanhar</button>')+'</div>'+link+'</li>';
    }).join('')+'</ul>'+(studentPortal?'':adminLessonDialog());
  if(studentPortal){
    main.querySelectorAll('[data-curriculum-open]').forEach(button=>button.addEventListener('click',()=>{
      if(button.dataset.curriculumOpen==='0')renderLessonZeroLink(mergedRecord(record));
      if(button.dataset.curriculumOpen==='1')renderLessonOne(mergedRecord(record));
      window.scrollTo(0,0);
      main.focus({preventScroll:true});
    }));
  }else bindAdminLessonTracking(record);
}
