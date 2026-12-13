(() => {
  const $ = (s) => document.querySelector(s);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const dateDiff = (a,b) => Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);
  const storageKey = 'listik-pwa-v1';
  const safeStorageKey = storageKey + '-safe';
  let state;
  try { state = JSON.parse(localStorage.getItem(storageKey)) || null; } catch { state = null; }
  if(!state){try{state=JSON.parse(localStorage.getItem(safeStorageKey))||null;}catch{state=null;}}
  if (!state) state = {tasks:[], streak:0, lastDate:today(), sealedDate:null, streakSeriesIndex:0, streakSeriesMilestones:[]};
  delete state.chat;
  localStorage.removeItem('listik-brain-v1');
  if (!Number.isInteger(state.streakSeriesIndex)) state.streakSeriesIndex=0;
  if (!Array.isArray(state.streakSeriesMilestones)) state.streakSeriesMilestones=[];
  function save(){
    const serialized=JSON.stringify(state);
    try{
      localStorage.setItem(storageKey,serialized);
      if(localStorage.getItem(storageKey)!==serialized)throw new Error('Основная запись задач не прошла проверку.');
      localStorage.setItem(safeStorageKey,serialized);
      if(localStorage.getItem(safeStorageKey)!==serialized)throw new Error('Резервная запись задач не прошла проверку.');
      if(window.listikSync)window.listikSync();
      return true;
    }catch(error){
      console.error('[Listik tasks storage]',error);
      const status=document.querySelector('#backupStatus');
      if(status){status.textContent='Не удалось сохранить задачи. Проверь свободное место на устройстве.';status.classList.add('error');}
      return false;
    }
  }
  function rollover(){
    const now=today(), gap=state.lastDate ? dateDiff(state.lastDate,now) : 0;
    if(gap>0){
      if(gap>1 || state.sealedDate!==state.lastDate){
        if(state.streak>0) state.streakSeriesIndex=(state.streakSeriesIndex||0)+1;
        state.streak=0;
        state.streakSeriesMilestones=[];
      }
      state.tasks.forEach(t=>t.done=false);
      state.lastDate=now;
    }
    save();
  }
  rollover();
  const dayFmt = new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'});
  $('#todayLabel').textContent = dayFmt.format(new Date()).toUpperCase();
  const dialog=$('#addDialog'), taskMenu=$('#taskMenu');
  let menuTaskId=null;
  function render(){
    const done=state.tasks.filter(t=>t.done).length, total=state.tasks.length;
    $('#streakCount').textContent=state.streak;
    $('#taskCount').textContent=`${done}/${total}`;
    $('#taskList').innerHTML='';
    $('#emptyState').hidden=total!==0;
    state.tasks.forEach(task=>{
      const row=document.createElement('div'); row.className='task-item'+(task.done?' done':'');
      const check=document.createElement('input'); check.type='checkbox';check.className='task-check';check.checked=task.done;check.setAttribute('aria-label','Отметить задачу выполненной');
      check.addEventListener('change',()=>{task.done=check.checked;save();render();});
      const label=document.createElement('span');label.className='task-text';label.textContent=task.text;
      const more=document.createElement('button');more.className='more-button';more.textContent='···';more.setAttribute('aria-label','Действия с задачей');
      more.addEventListener('click',(e)=>{e.stopPropagation();menuTaskId=task.id;const r=more.getBoundingClientRect();taskMenu.hidden=false;taskMenu.style.left=Math.min(r.right-190,window.innerWidth-205)+'px';taskMenu.style.top=Math.min(r.bottom+5,window.innerHeight-110)+'px';});
      row.append(check,label,more);$('#taskList').append(row);
    });
    const ready=total>0&&done===total;
    const lit=state.sealedDate===today();
    $('#ignitePanel').hidden=!ready;
    $('#ignitePanel').classList.toggle('lit',lit);
    document.body.classList.toggle('bright',lit);
    $('#igniteEyebrow').textContent=lit?'СВЕТ НА СЕГОДНЯ ГОРИТ':'ТЫ СПРАВИЛСЯ СО СВОИМ СПИСКОМ';
    $('#igniteTitle').textContent=lit?'Свет зажжён!':'Зажжём сегодняшний свет?';
    $('#igniteText').textContent=lit?`Сегодня ты уделил время важному. Серия: ${state.streak} ${plural(state.streak,['день','дня','дней'])}.`:'Потяни листик вверх. Это твой знак: сегодня ты уделил время важному.';
    $('#igniteFoot').hidden=lit;
  }
  function openAdd(){dialog.showModal();setTimeout(()=>$('#taskInput').focus(),80)}
  $('#openAdd').addEventListener('click',openAdd);$('#emptyAdd').addEventListener('click',openAdd);$('#closeAdd').addEventListener('click',()=>dialog.close());
  $('#addForm').addEventListener('submit',e=>{e.preventDefault();const text=$('#taskInput').value.trim();if(!text)return;state.tasks.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),text,done:false});save();$('#taskInput').value='';dialog.close();render();});
  $('#copyTask').addEventListener('click',async()=>{const t=state.tasks.find(x=>x.id===menuTaskId);if(t){try{await navigator.clipboard.writeText(t.text);$('#copyTask').textContent='✓　Скопировано';setTimeout(()=>$('#copyTask').textContent='▢　Скопировать текст',1200)}catch{window.prompt('Скопируй текст задачи:',t.text)}}taskMenu.hidden=true;});
  $('#deleteTask').addEventListener('click',()=>{state.tasks=state.tasks.filter(t=>t.id!==menuTaskId);save();taskMenu.hidden=true;render();});
  document.addEventListener('click',e=>{if(!taskMenu.hidden&&!taskMenu.contains(e.target))taskMenu.hidden=true;});
  document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===b.dataset.view));}));
  const openBreathing=()=>document.querySelector('[data-view="breathView"]').click();
  $('#mascotTap').addEventListener('click',openBreathing);
  $('#mascotButton').addEventListener('click',openBreathing);
  const track=$('#sliderTrack'),thumb=$('#sliderThumb');let dragging=false,startY=0,progress=0;
  const THUMB_SPACE=74; // кнопка 58px + отступы 8px сверху и снизу
  const travel=()=>Math.max(1,track.clientHeight-THUMB_SPACE);
  function setProgress(p){progress=Math.max(0,Math.min(1,p));track.style.setProperty('--p',progress);}
  thumb.addEventListener('pointerdown',e=>{if(state.sealedDate===today())return;dragging=true;startY=e.clientY;track.classList.add('dragging');thumb.setPointerCapture(e.pointerId);e.preventDefault();});
  thumb.addEventListener('pointermove',e=>{if(!dragging)return;setProgress((startY-e.clientY)/travel());});
  function endDrag(){if(!dragging)return;dragging=false;track.classList.remove('dragging');if(progress>=.85){ignite();}else{setProgress(0);}}
  thumb.addEventListener('pointerup',endDrag);thumb.addEventListener('pointercancel',endDrag);
  thumb.addEventListener('keydown',e=>{if(['Enter',' ','ArrowUp'].includes(e.key)){e.preventDefault();ignite();}});
  function ignite(){
    if(state.sealedDate===today())return;
    state.streak=state.sealedDate===dateBefore(today())?state.streak+1:(state.sealedDate===today()?state.streak:state.streak+1);
    // If a day was missed, rollover() has already reset the streak.
    state.sealedDate=today();state.lastDate=today();save();
    // Каждый подтверждённый день выполнения списка приносит одного жителя.
    document.dispatchEvent(new CustomEvent('listik:task-day-completed',{detail:{streak:state.streak}}));
    setProgress(1); // листик взлетает вверх, полоса заполняется
    const panel=$('#ignitePanel'),flash=$('#lightFlash');
    setTimeout(()=>{flash.classList.remove('go');void flash.offsetWidth;flash.classList.add('go');},300);
    setTimeout(()=>{
      panel.classList.add('just-lit');
      render(); // включает светлую тему, зажигает звёзды
      $('#toastStreak').textContent=`Твоя серия: ${state.streak} ${plural(state.streak,['день','дня','дней'])}`;
      $('#successToast').classList.add('show');
    },750);
    setTimeout(()=>{$('#successToast').classList.remove('show');panel.classList.remove('just-lit');flash.classList.remove('go');setProgress(0);},3600);
  }
  function dateBefore(d){const x=new Date(d+'T12:00:00');x.setDate(x.getDate()-1);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;}
  function plural(n,forms){const m=n%10,mm=n%100;return mm>=11&&mm<=14?forms[2]:m===1?forms[0]:m>=2&&m<=4?forms[1]:forms[2];}
  render();
  if('serviceWorker' in navigator && location.protocol.startsWith('http')){
    let refreshing=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(refreshing)return;
      refreshing=true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
      .then(registration=>registration.update())
      .catch(()=>{});
  }
})();
