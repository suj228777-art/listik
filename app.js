(() => {
  const $ = (s) => document.querySelector(s);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const dateDiff = (a,b) => Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);
  const storageKey = 'listik-pwa-v1';
  let state;
  try { state = JSON.parse(localStorage.getItem(storageKey)) || null; } catch { state = null; }
  if (!state) state = {tasks:[], streak:0, lastDate:today(), sealedDate:null, chat:[], streakSeriesIndex:0, streakSeriesMilestones:[]};
  if (!Number.isInteger(state.streakSeriesIndex)) state.streakSeriesIndex=0;
  if (!Array.isArray(state.streakSeriesMilestones)) state.streakSeriesMilestones=[];
  function save(){ localStorage.setItem(storageKey, JSON.stringify(state)); if(window.listikSync) window.listikSync(); }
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
  const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
  function showTyping(){const el=document.createElement('div');el.className='message mascot-message typing';el.innerHTML='<i></i><i></i><i></i>';$('#chatMessages').append(el);$('#chatMessages').scrollTop=$('#chatMessages').scrollHeight;return el;}
  function setChips(chips){
    const box=document.querySelector('.quick-prompts');if(!chips||!chips.length)return;box.innerHTML='';
    chips.forEach(c=>{const b=document.createElement('button');b.type='button';b.textContent=c.t;
      b.addEventListener('click',()=>{if(c.go){const nav=document.querySelector('[data-view="'+c.go+'"]');if(nav)nav.click();}else sendChat(c.send);});
      box.append(b);});
  }
  let chatChain=Promise.resolve();
  async function respond(v){
    let r;
    try{r=window.ListikBrain.reply(v,{tasks:state.tasks,streak:state.streak});}catch{r={msgs:[replyFor(v)]};}
    for(const m of r.msgs){const t=showTyping();await wait(380+Math.min(1300,m.length*16));t.remove();addMessage(m,'mascot');}
    setChips(r.chips);
  }
  function sendChat(text){const v=text.trim();if(!v)return;addMessage(v,'user');$('#chatInput').value='';chatChain=chatChain.then(()=>respond(v)).catch(()=>{});}
  $('#chatForm').addEventListener('submit',e=>{e.preventDefault();sendChat($('#chatInput').value);});
  document.querySelectorAll('.quick-prompts button').forEach(b=>b.addEventListener('click',()=>sendChat(b.dataset.prompt)));
  function showChat(){document.querySelector('[data-view="chatView"]').click();}
  $('#mascotTap').addEventListener('click',showChat);
  $('#mascotButton').addEventListener('click',()=>{const b=$('#mascotButton');b.classList.add('petted');$('#mascotMessage').textContent=['Ты молодец, что заглянул. Даже маленький шаг — уже движение.','Я здесь, чтобы напоминать: не нужно делать всё сразу.','Пусть сегодня будет достаточно просто попробовать.'][Math.floor(Math.random()*3)];setTimeout(()=>b.classList.remove('petted'),500);});
  document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===b.dataset.view));}));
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
    const firstSeries=(state.streakSeriesIndex||0)===0;
    const residentMilestone=firstSeries ? (state.streak===1 || (state.streak>=5 && state.streak%5===0)) : (state.streak>=5 && state.streak%5===0);
    if(residentMilestone && !state.streakSeriesMilestones.includes(state.streak)){
      state.streakSeriesMilestones.push(state.streak); save();
      document.dispatchEvent(new CustomEvent('listik:resident-reward',{detail:{streak:state.streak,series:state.streakSeriesIndex||0}}));
    }
    setProgress(1); // листик взлетает вверх, полоса заполняется
    const panel=$('#ignitePanel'),flash=$('#lightFlash');
    setTimeout(()=>{flash.classList.remove('go');void flash.offsetWidth;flash.classList.add('go');},300);
    setTimeout(()=>{
      panel.classList.add('just-lit');
      render(); // включает светлую тему, зажигает звёзды
      $('#mascotMessage').textContent='Ура, свет зажжён! Сегодня ты сияешь ✨';
      $('#toastStreak').textContent=`Твоя серия: ${state.streak} ${plural(state.streak,['день','дня','дней'])}`;
      $('#successToast').classList.add('show');
    },750);
    setTimeout(()=>{$('#successToast').classList.remove('show');panel.classList.remove('just-lit');flash.classList.remove('go');setProgress(0);},3600);
  }
  function dateBefore(d){const x=new Date(d+'T12:00:00');x.setDate(x.getDate()-1);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;}
  function plural(n,forms){const m=n%10,mm=n%100;return mm>=11&&mm<=14?forms[2]:m===1?forms[0]:m>=2&&m<=4?forms[1]:forms[2];}
  render();
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
