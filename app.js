(() => {
  const $ = (s) => document.querySelector(s);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const dateDiff = (a,b) => Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);
  const storageKey = 'listik-pwa-v1';
  let state;
  try { state = JSON.parse(localStorage.getItem(storageKey)) || null; } catch { state = null; }
  if (!state) state = {tasks:[], streak:0, lastDate:today(), sealedDate:null, chat:[]};
  function save(){ localStorage.setItem(storageKey, JSON.stringify(state)); if(window.listikSync) window.listikSync(); }
  function rollover(){
    const now=today(), gap=state.lastDate ? dateDiff(state.lastDate,now) : 0;
    if(gap>0){
      if(gap>1 || state.sealedDate!==state.lastDate) state.streak=0;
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
    $('#ignitePanel').hidden=!ready || state.sealedDate===today();
  }
  function openAdd(){dialog.showModal();setTimeout(()=>$('#taskInput').focus(),80)}
  $('#openAdd').addEventListener('click',openAdd);$('#emptyAdd').addEventListener('click',openAdd);$('#closeAdd').addEventListener('click',()=>dialog.close());
  $('#addForm').addEventListener('submit',e=>{e.preventDefault();const text=$('#taskInput').value.trim();if(!text)return;state.tasks.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),text,done:false});save();$('#taskInput').value='';dialog.close();render();});
  $('#copyTask').addEventListener('click',async()=>{const t=state.tasks.find(x=>x.id===menuTaskId);if(t){try{await navigator.clipboard.writeText(t.text);$('#copyTask').textContent='✓　Скопировано';setTimeout(()=>$('#copyTask').textContent='▢　Скопировать текст',1200)}catch{window.prompt('Скопируй текст задачи:',t.text)}}taskMenu.hidden=true;});
  $('#deleteTask').addEventListener('click',()=>{state.tasks=state.tasks.filter(t=>t.id!==menuTaskId);save();taskMenu.hidden=true;render();});
  document.addEventListener('click',e=>{if(!taskMenu.hidden&&!taskMenu.contains(e.target))taskMenu.hidden=true;});
  const messages=[
    'Давай уменьшим задачу до совсем крошечного шага. Что можно сделать за две минуты? 🌱',
    'Не нужно ждать идеального настроения. Иногда желание приходит уже после начала. Попробуем начать с малого?',
    'Похоже, сейчас тебе непросто. Можно немного выдохнуть и выбрать только самое важное. Остальное подождёт.',
    'Давай без огромного списка: выбери одну вещь, которая сделает сегодняшний день чуточку легче.',
    'Ты не обязан быть продуктивным каждую минуту. Отдых тоже часть заботы о себе. 🍃',
    'Хорошая идея — разбить это на три шага: подготовиться, сделать самую простую часть и остановиться на минутку.'
  ];
  function replyFor(input){
    const s=input.toLowerCase();
    if(/привет|здравств|хай|hello/.test(s))return 'Привет-привет! 🍃 Рад снова тебя видеть. Как проходит день?';
    if(/план|распис|организ|успеть/.test(s))return 'Давай составим мягкий план. 1) Выбери одну обязательную вещь. 2) Добавь одну небольшую. 3) Оставь место для отдыха. Что сегодня самое важное?';
    if(/трудно|лень|начать|прокраст|не могу/.test(s))return messages[0];
    if(/устал|устала|отдых|сил нет/.test(s))return 'Тогда, возможно, сейчас нужен не рывок, а передышка. Можно выбрать самый лёгкий вариант задачи или перенести необязательное. Какой отдых тебе сейчас подошёл бы?';
    if(/груст|плохо|тревож|страшно|пережив/.test(s))return 'Мне жаль, что день ощущается таким тяжёлым. Не обязательно сразу всё исправлять. Можешь рассказать, что больше всего занимает мысли — я помогу спокойно это разобрать.';
    if(/спасибо|получилось|сделал|сделала|готово/.test(s))return 'Это здорово! Заметь этот маленький результат — он тоже считается. ✨';
    if(/задач|список/.test(s))return 'Попробуй сформулировать задачу как конкретное действие: не «заняться комнатой», а «убрать книги со стола». Так начать гораздо проще.';
    return messages[Math.floor(Math.random()*messages.length)];
  }
  function addMessage(text,who,store=true){const el=document.createElement('div');el.className='message '+(who==='user'?'user-message':'mascot-message');el.textContent=text;$('#chatMessages').append(el);$('#chatMessages').scrollTop=$('#chatMessages').scrollHeight;if(store){state.chat=state.chat||[];state.chat.push({text,who});if(state.chat.length>80)state.chat=state.chat.slice(-80);save();}}
  if(state.chat&&state.chat.length){$('#chatMessages').innerHTML='';state.chat.forEach(m=>addMessage(m.text,m.who,false));}
  function sendChat(text){const v=text.trim();if(!v)return;addMessage(v,'user');$('#chatInput').value='';setTimeout(()=>addMessage(replyFor(v),'mascot'),280);}
  $('#chatForm').addEventListener('submit',e=>{e.preventDefault();sendChat($('#chatInput').value);});
  document.querySelectorAll('.quick-prompts button').forEach(b=>b.addEventListener('click',()=>sendChat(b.dataset.prompt)));
  function showChat(){document.querySelector('[data-view="chatView"]').click();}
  $('#mascotTap').addEventListener('click',showChat);
  $('#mascotButton').addEventListener('click',()=>{const b=$('#mascotButton');b.classList.add('petted');$('#mascotMessage').textContent=['Ты молодец, что заглянул. Даже маленький шаг — уже движение.','Я здесь, чтобы напоминать: не нужно делать всё сразу.','Пусть сегодня будет достаточно просто попробовать.'][Math.floor(Math.random()*3)];setTimeout(()=>b.classList.remove('petted'),500);});
  document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===b.dataset.view));}));
  const track=$('#sliderTrack'),thumb=$('#sliderThumb'),fill=$('#sliderFill');let dragging=false,startY=0,progress=0;
  function setProgress(p){progress=Math.max(0,Math.min(1,p));thumb.style.bottom=(7+progress*20)+'px';fill.style.height=(progress*100)+'%';}
  thumb.addEventListener('pointerdown',e=>{dragging=true;startY=e.clientY;thumb.setPointerCapture(e.pointerId);});
  thumb.addEventListener('pointermove',e=>{if(!dragging)return;setProgress((startY-e.clientY)/75);});
  function endDrag(){if(!dragging)return;dragging=false;if(progress>.78){ignite();}else{setProgress(0);}}
  thumb.addEventListener('pointerup',endDrag);thumb.addEventListener('pointercancel',endDrag);
  function ignite(){
    state.streak=state.sealedDate===dateBefore(today())?state.streak+1:(state.sealedDate===today()?state.streak:state.streak+1);
    // If a day was missed, rollover() has already reset the streak.
    state.sealedDate=today();state.lastDate=today();save();render();document.body.classList.add('bright');
    $('#toastStreak').textContent=`Твоя серия: ${state.streak} ${plural(state.streak,['день','дня','дней'])}`;
    $('#successToast').classList.add('show');$('#ignitePanel').hidden=true;
    setTimeout(()=>{$('#successToast').classList.remove('show');document.body.classList.remove('bright');setProgress(0);},2400);
  }
  function dateBefore(d){const x=new Date(d+'T12:00:00');x.setDate(x.getDate()-1);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;}
  function plural(n,forms){const m=n%10,mm=n%100;return mm>=11&&mm<=14?forms[2]:m===1?forms[0]:m>=2&&m<=4?forms[1]:forms[2];}
  render();
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();