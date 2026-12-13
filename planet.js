(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const STORE = 'listik-worlds-v1';
  const SAFE_STORE = STORE + '-safe';
  const FULL_STEPS = 9, FULL_TIME = 14 * 60 * 60 * 1000, STEP = FULL_TIME / FULL_STEPS;
  const NEW_WORLD_TIME = FULL_TIME + 3600000, MAX_RESIDENTS = 10;
  const canvas = $('#planetCanvas'), view = $('#concentrationView');
  if (!canvas || !view) return;

  const SAFE_PALETTES = {
    grass:[{id:'grass-default',name:'Шалфейная',value:'#8cab64'},{id:'grass-mint',name:'Мятная',value:'#8ebc9d'},{id:'grass-olive',name:'Оливковая',value:'#9bab68'},{id:'grass-lime',name:'Липовая',value:'#a7b86f'},{id:'grass-teal',name:'Морская зелень',value:'#75a99b'}],
    tree:[{id:'tree-default',name:'Лесная',value:'#668c68'},{id:'tree-sage',name:'Шалфейная',value:'#7c987d'},{id:'tree-teal',name:'Бирюзовая',value:'#54877e'},{id:'tree-olive',name:'Оливковая',value:'#82965f'},{id:'tree-mint',name:'Мятная',value:'#709d8c'}],
    sand:[{id:'sand-default',name:'Тёплый песок',value:'#d7bd91'},{id:'sand-shell',name:'Ракушечный',value:'#dfc49a'},{id:'sand-oat',name:'Овсяный',value:'#cdb68f'},{id:'sand-peach',name:'Персиковый',value:'#d9b69b'},{id:'sand-stone',name:'Светлый камень',value:'#c6b59a'}],
    water:[{id:'water-default',name:'Морская дымка',value:'#7fa8b4'},{id:'water-lagoon',name:'Лагуна',value:'#78a2b3'},{id:'water-sky',name:'Небесная',value:'#88aebc'},{id:'water-slate',name:'Сланцевая',value:'#789eaa'},{id:'water-mist',name:'Туманная бухта',value:'#91b2b8'}]
  };
  const safePaletteValue=(type,index)=>SAFE_PALETTES[type][index%SAFE_PALETTES[type].length].value;
  const stableIndex=(value)=>Array.from(String(value||'')).reduce((n,ch)=>((n*31+ch.charCodeAt(0))>>>0),0);
  const DEFAULTS = {
    grass:[SAFE_PALETTES.grass[0]],
    tree:[SAFE_PALETTES.tree[0]],
    sand:[SAFE_PALETTES.sand[0]],
    water:[SAFE_PALETTES.water[0]],
    pattern:[{id:'pattern-default',name:'Без узора',value:'none'}],
    decoration:[{id:'decoration-default',name:'Без украшений',value:'none'}]
  };
  const PATTERNS = [
    {value:'contours',name:'Мягкие контуры'},{value:'waves',name:'Лунные волны'},
    {value:'dots',name:'Россыпь точек'},{value:'stars',name:'Звёздная пыль'}
  ];
  const DECORATIONS = [
    {value:'mountains',name:'Округлые горы'},{value:'rings',name:'Кольца планеты'},
    {value:'flowers',name:'Полевые цветы'},{value:'pearls',name:'Светящиеся камешки'}
  ];
  const SHAPES = ['round','oval','puff','bean','pear'];
  const RESIDENT_PATTERNS = [
    ['freckles','Мелкие веснушки'],['stripes','Волнистые полоски'],['patches','Мягкие пятнышки'],
    ['swirl','Закрученный завиток'],['stardust','Звёздная пыль'],['dots','Неровная россыпь']
  ];
  const rand=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];
  const makeId=s=>s+'-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*0xffffff).toString(36);
  const hsl=(h,s,l)=>'hsl('+Math.round(h)+' '+Math.round(s)+'% '+Math.round(l)+'%)';
  // Цвет глаз подбирается контрастно к светлоте тела.
  const DARK_BODY_EYES=['#dff7ff','#ffddec','#e8ddff','#e1ffed','#ffe8cf'];
  const LIGHT_BODY_EYES=['#142b58','#302044','#3b281d','#173b46','#31283d'];
  const eyeColorForLightness=(lightness)=>pick(lightness<52?DARK_BODY_EYES:LIGHT_BODY_EYES);
  const storedLightness=(color)=>{
    const match=String(color||'').match(/hsl\(\s*[-\d.]+\s+[-\d.]+%\s+([-\d.]+)%\s*\)/i);
    return match?Number(match[1]):48;
  };
  const ensureResidentEyeColor=(resident)=>{
    if(!resident.eyeColor)resident.eyeColor=eyeColorForLightness(storedLightness(resident.color));
  };
  const TRAIT_META=[
    {key:'sociability',label:'Общительность'},
    {key:'curiosity',label:'Любознательность'},
    {key:'fun',label:'Веселье'},
    {key:'gloom',label:'Угрюмость'},
    {key:'weirdness',label:'Странность'}
  ];
  // Пять больших материков связаны узкими перешейками в одну дорожную сеть.
  const LAND_REGIONS=[
    {lat:.16,lon:-2.42,rx:.405,ry:.292,angle:-.18,phase:.4},
    {lat:-.16,lon:-1.22,rx:.418,ry:.302,angle:.22,phase:1.2},
    {lat:.18,lon:0,rx:.43,ry:.315,angle:-.12,phase:2.1},
    {lat:-.17,lon:1.22,rx:.418,ry:.302,angle:.19,phase:3.0},
    {lat:.14,lon:2.42,rx:.405,ry:.292,angle:-.2,phase:4.1}
  ];
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const wrapLon=(v)=>{while(v>Math.PI)v-=Math.PI*2;while(v< -Math.PI)v+=Math.PI*2;return v;};
  function nearestLandRegion(lat,lon){
    let best=0,bestScore=Infinity;
    LAND_REGIONS.forEach((region,i)=>{
      const dx=wrapLon(lon-region.lon)*Math.cos(lat),dy=lat-region.lat;
      const score=dx*dx+dy*dy;
      if(score<bestScore){bestScore=score;best=i;}
    });
    return best;
  }
  function ensureResidentProfile(resident){
    ensureResidentEyeColor(resident);
    if(!resident.traits){
      resident.traits={
        sociability:Math.round(rand(1,5)),curiosity:Math.round(rand(1,5)),
        fun:Math.round(rand(1,5)),gloom:Math.round(rand(1,5)),weirdness:Math.round(rand(1,5))
      };
    }else{
      TRAIT_META.forEach(t=>{resident.traits[t.key]=clamp(Math.round(Number(resident.traits[t.key])||1),1,5);});
    }
    const originalLat=Number.isFinite(Number(resident.lat))?Number(resident.lat):rand(-.3,.3);
    const originalLon=Number.isFinite(Number(resident.lon))?Number(resident.lon):rand(-Math.PI,Math.PI);
    if(!Number.isInteger(resident.region))resident.region=nearestLandRegion(originalLat,originalLon);
    resident.region=clamp(resident.region,0,LAND_REGIONS.length-1);
    const home=LAND_REGIONS[resident.region];
    if(!Number.isFinite(resident.offsetLat))resident.offsetLat=clamp(originalLat-home.lat,-.14,.14);
    if(!Number.isFinite(resident.offsetLon))resident.offsetLon=clamp(wrapLon(originalLon-home.lon),-.18,.18);
    resident.offsetLat=clamp(Number(resident.offsetLat)||0,-.17,.17);
    resident.offsetLon=clamp(Number(resident.offsetLon)||0,-.19,.19);
    resident.walk=resident.walk||null;
    if(!Number.isFinite(resident.nextMoveAt))resident.nextMoveAt=Date.now()+rand(1800,7200);
    if(!Number.isFinite(resident.nextMoodAt))resident.nextMoodAt=Date.now()+rand(1500,6500);
    if(!Number.isFinite(resident.moodUntil))resident.moodUntil=0;
    resident.moodEmoji=resident.moodEmoji||'🌿';
    resident.phase=Number.isFinite(resident.phase)?resident.phase:rand(0,Math.PI*2);
    resident.scale=Number.isFinite(resident.scale)?resident.scale:rand(.86,1.14);
    resident.wobble=Number.isFinite(resident.wobble)?resident.wobble:rand(.04,.12);
  }
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const seeded=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  const fmt=ms=>{const t=Math.max(0,Math.floor(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60,p=v=>String(v).padStart(2,'0');return p(h)+':'+p(m)+':'+p(s);};
  const shortTime=ms=>{const t=Math.max(0,Math.ceil(ms/1000)),m=Math.floor(t/60),s=t%60,h=Math.floor(m/60);return h?h+' ч '+String(m%60).padStart(2,'0')+' мин':String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');};
  const plural=(n,f)=>{const a=n%10,b=n%100;return b>=11&&b<=14?f[2]:a===1?f[0]:a>=2&&a<=4?f[1]:f[2];};

  function newPlanet(n){return {id:n,name:'Планета '+n,seed:Math.floor(Math.random()*0x7fffffff),focusMs:0,activeSince:null,nextUnlocked:false,wasPaused:false,rotation:{x:-.18,y:rand(-.4,.4)},cosmetics:{grass:'grass-default',tree:'tree-default',sand:'sand-default',water:'water-default',pattern:'pattern-default',decoration:'decoration-default'},residents:[]};}
  function load(){
    const readStore=(key)=>{
      try{
        const value=JSON.parse(localStorage.getItem(key));
        return value&&typeof value==='object'&&!Array.isArray(value)&&Array.isArray(value.planets)?value:null;
      }catch{return null;}
    };
    const primary=readStore(STORE);
    const fallback=readStore(SAFE_STORE);
    // Основная запись может оставаться корректным JSON, но содержать старый мир
    // (например, после прежнего неполного восстановления резервной копии).
    // Поэтому сравниваем обе копии, а не используем safe только при повреждении main.
    const completeness=(value)=>{
      if(!value)return -1;
      const residents=(value.planets||[]).reduce((n,p)=>n+(Array.isArray(p&&p.residents)?p.residents.length:0),0);
      const pending=Array.isArray(value.pendingResidents)?value.pendingResidents.length:0;
      const progress=(value.planets||[]).reduce((n,p)=>n+Math.max(0,Number(p&&p.focusMs)||0),0);
      return value.planets.length*1e12+residents*1e9+pending*1e6+Math.min(progress,999999);
    };
    const saved=completeness(fallback)>completeness(primary)?fallback:primary;
    const d={planets:[newPlanet(1)],currentId:1,nextId:2,inventory:JSON.parse(JSON.stringify(DEFAULTS)),dailyRewardDate:null,dailyTaskResidentDate:null,dailyBreathResidentDate:null,lastReward:null,pendingResidents:[],growthVersion:1};
    if(saved&&typeof saved==='object')Object.assign(d,saved);
    if(!Array.isArray(d.planets))d.planets=[];if(!d.planets.length)d.planets.push(newPlanet(1));
    if(!Array.isArray(d.pendingResidents))d.pendingResidents=[];
    // Сохраняем уже заработанную долю роста при переходе с прежних 3 часов на 14.
    const growthVersion=Number(d.growthVersion)||1;
    if(growthVersion<2){
      const oldMatureAt=3*60*60*1000;
      const now=Date.now();
      d.planets.forEach(p=>{
        const wasRunning=Number(p.activeSince)>0;
        const oldTotal=Math.max(0,Number(p.focusMs)||0)+(wasRunning?Math.max(0,now-Number(p.activeSince)):0);
        // Старые первые 3 часа растягиваем до 14 часов; время после зрелости переносим без потерь.
        const migrated=oldTotal<=oldMatureAt
          ? oldTotal*(FULL_TIME/oldMatureAt)
          : FULL_TIME+(oldTotal-oldMatureAt);
        p.focusMs=Math.round(migrated);
        p.activeSince=wasRunning?now:null;
      });
    }
    d.growthVersion=2;
    d.inventory=d.inventory||{};Object.keys(DEFAULTS).forEach(k=>{if(!Array.isArray(d.inventory[k])||!d.inventory[k].length)d.inventory[k]=DEFAULTS[k].slice();});
    ['grass','tree','sand','water'].forEach(type=>d.inventory[type].forEach((entry,index)=>{entry.value=safePaletteValue(type,stableIndex(entry.id||entry.name||index));}));
    d.planets.forEach(p=>{p.focusMs=Math.max(0,Number(p.focusMs)||0);p.activeSince=Number(p.activeSince)||null;p.nextUnlocked=!!p.nextUnlocked;p.wasPaused=!!p.wasPaused;p.residents=Array.isArray(p.residents)?p.residents:[];p.residents.forEach(ensureResidentProfile);p.rotation=Object.assign({x:-.18,y:0},p.rotation||{});p.cosmetics=Object.assign({grass:'grass-default',tree:'tree-default',sand:'sand-default',water:'water-default',pattern:'pattern-default',decoration:'decoration-default'},p.cosmetics||{});if(!p.seed)p.seed=Math.floor(Math.random()*0x7fffffff);});
    d.pendingResidents.forEach(ensureResidentProfile);
    if(!d.planets.some(p=>p.id===d.currentId))d.currentId=d.planets[0].id;
    d.nextId=Math.max(Number(d.nextId)||1,...d.planets.map(p=>(Number(p.id)||0)+1));
    return d;
  }
  const data=load();
  function save(){
    const serialized=JSON.stringify(data);
    try{
      localStorage.setItem(STORE,serialized);
      if(localStorage.getItem(STORE)!==serialized)throw new Error('Основная запись не прошла проверку.');
      // Вторая копия защищает прогресс, если основная запись будет потеряна или повреждена.
      localStorage.setItem(SAFE_STORE,serialized);
      if(localStorage.getItem(SAFE_STORE)!==serialized)throw new Error('Резервная запись не прошла проверку.');
      window.listikStorageError='';
      return true;
    }catch(error){
      window.listikStorageError=error&&error.message?error.message:'Не удалось записать данные в хранилище.';
      console.error('[Listik storage]',error);
      const message=$('#planetToast');
      if(message){message.textContent='Не удалось сохранить прогресс. Освободи место на устройстве и попробуй снова.';message.classList.add('show');}
      return false;
    }
  }
  // Миграция старых жителей: однажды назначаем им контрастный цвет точек-глаз.
  save();
  const current=()=>data.planets.find(p=>p.id===data.currentId)||data.planets[0];
  const running=()=>data.planets.find(p=>p.activeSince);
  const totalMs=(p,now)=>p.focusMs+(p.activeSince?Math.max(0,(now||Date.now())-p.activeSince):0);
  const steps=(p,now)=>Math.min(FULL_STEPS,Math.floor(totalMs(p,now)/STEP));
  const owned=(type,id)=>{const a=data.inventory[type]||[];return a.find(x=>x.id===id)||a[0]||DEFAULTS[type][0];};
  let toastTimer=0;
  function toast(message){const el=$('#planetToast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
  function status(n,p){if(!n)return 'пока безжизненный';if(n<3)return 'первые ростки появились';if(n<6)return 'трава и кустики';if(n<9)return 'подрастают деревья';return p.nextUnlocked?'открыл новый мир':'полностью озеленён';}
  function statusText(n){if(!n)return 'Пока это тихая каменистая планета. Первый росток появится примерно через 1 час 33 минуты концентрации.';if(n<3)return 'На планете появились первые травинки. Каждый следующий отрезок времени добавляет жизни.';if(n<6)return 'Трава уже заметна, а среди неё пробиваются первые кустарники.';if(n<9)return 'Теперь здесь растут деревья. Ещё немного — и планета станет полностью зелёной.';return 'Планета полностью озеленилась! Проведи здесь ещё час концентрации, чтобы открыть новый пустой мир.';}
  function renderTabs(){const host=$('#planetTabs');host.innerHTML='';const active=running();data.planets.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='planet-tab'+(p.id===data.currentId?' active':'');b.disabled=!!active&&active.id!==p.id;const t=document.createElement('strong');t.textContent=p.name;const s=document.createElement('small');s.textContent=steps(p,Date.now())+'/9 · '+p.residents.length+' жителей';b.append(t,s);b.addEventListener('click',()=>selectPlanet(p.id));host.append(b);});}
  function selectPlanet(pid){const active=running();if(active&&active.id!==pid){toast('Сначала закончи текущую концентрацию — планета подождёт. 🌙');return;}data.currentId=pid;save();$('#focusSummary').hidden=true;renderAll();}
  function renderDashboard(){
    const p=current(),now=Date.now(),ms=totalMs(p,now),n=steps(p,now),on=!!p.activeSince;
    $('#planetWorldLabel').textContent='МИР '+p.id;$('#planetWorldStatus').textContent=status(n,p);$('#focusTimer').textContent=fmt(ms);
    $('#focusSessionTimer').textContent=on?'Эта сессия: '+fmt(now-p.activeSince):(p.wasPaused?'Пауза · время сохранено, можно продолжить':'Сессия не запущена');
    $('#planetGrowthCount').textContent=n+' из 9 этапов';$('#focusProgress').style.width=Math.min(100,ms/FULL_TIME*100)+'%';
    if(n<FULL_STEPS)$('#focusNext').textContent='До роста: '+shortTime(STEP-(ms%STEP));
    else if(!p.nextUnlocked)$('#focusNext').textContent='До новой планеты: '+shortTime(Math.max(0,NEW_WORLD_TIME-ms));
    else $('#focusNext').textContent='Этот мир уже открыл следующий';
    $('#focusStatus').textContent=statusText(n);
    const b=$('#focusButton');b.textContent=on?'Закончить концентрацию':(p.wasPaused?'↻ Продолжить концентрацию':'✦ Начать концентрироваться');b.classList.toggle('running',on);b.setAttribute('aria-pressed',on?'true':'false');
    $('#residentCount').textContent=p.residents.length+'/'+MAX_RESIDENTS;
  }
  function fillSelect(el,list,value){el.innerHTML='';list.forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name;el.append(o);});el.value=list.some(x=>x.id===value)?value:list[0].id;}
  function renderCustom(){const p=current();fillSelect($('#planetGrassSelect'),data.inventory.grass,p.cosmetics.grass);fillSelect($('#planetTreeSelect'),data.inventory.tree,p.cosmetics.tree);fillSelect($('#planetSandSelect'),data.inventory.sand,p.cosmetics.sand);fillSelect($('#planetWaterSelect'),data.inventory.water,p.cosmetics.water);fillSelect($('#planetPatternSelect'),data.inventory.pattern,p.cosmetics.pattern);fillSelect($('#planetDecorSelect'),data.inventory.decoration,p.cosmetics.decoration);}
  function renderResidents(){
    const p=current(),host=$('#planetResidentList');host.innerHTML='';
    if(!p.residents.length){const e=document.createElement('div');e.className='planet-residents-empty';e.textContent='Пока здесь никого нет. Жители приходят за выполненные задания и завершённые дыхательные практики.';host.append(e);}
    else p.residents.forEach(r=>{const b=document.createElement('button');b.type='button';b.className='resident-chip';const face=document.createElement('span');face.className='resident-chip-face';face.style.setProperty('--resident-color',r.color||'#9bb875');const name=document.createElement('span');name.textContent=r.name||'Безымянный';b.append(face,name);b.addEventListener('click',()=>openResident(r,false));host.append(b);});
    $('#residentRewardBanner').hidden=!data.pendingResidents.length;if(data.pendingResidents.length)$('#residentRewardText').textContent=data.pendingResidents.length===1?'Выбери ему планету и придумай имя.':'Тебя ждут '+data.pendingResidents.length+' новых жителей.';
    $('#residentCount').textContent=p.residents.length+'/'+MAX_RESIDENTS;
  }
  function renderDaily(){const b=$('#dailyPlanetReward'),n=$('#dailyPlanetRewardNote'),done=data.dailyRewardDate===today();b.disabled=done;b.textContent=done?'✓ Сюрприз получен':'🎁 Забрать сюрприз';n.textContent=data.lastReward?(done?'Сегодня выпало: '+data.lastReward.name+'. Загляни завтра за новым подарком.':'Последний подарок: '+data.lastReward.name+'. Новый сюрприз можно получить сегодня.'):'Каждый день здесь появляется новый маленький подарок для твоей вселенной.';}
  function renderAll(){renderTabs();renderDashboard();renderCustom();renderResidents();renderDaily();drawPlanet(performance.now());}

  function unlockPlanet(p){if(!p||p.nextUnlocked)return false;p.focusMs=NEW_WORLD_TIME;p.activeSince=null;p.nextUnlocked=true;const fresh=newPlanet(data.nextId++);data.planets.push(fresh);data.currentId=fresh.id;save();renderAll();toast('Новый мир открыт! '+fresh.name+' ждёт, когда ты его оживишь. ✨');return true;}
  function checkUnlock(p,now){return !!p&&!p.nextUnlocked&&totalMs(p,now)>=NEW_WORLD_TIME&&unlockPlanet(p);}
  function finishFocus(){
    const p=current();if(!p.activeSince)return;const now=Date.now(),before=steps(p,p.activeSince);
    p.focusMs+=Math.max(0,now-p.activeSince);p.activeSince=null;p.wasPaused=false;const after=steps(p,now),name=p.name;save();checkUnlock(p,now);
    const gained=Math.max(0,after-before);let summary;
    if(gained)summary='За эту сессию планета прошла '+gained+' '+plural(gained,['этап','этапа','этапов'])+' роста. Она стала ещё зеленее! 🌱';
    else if(after<FULL_STEPS)summary='Сессия завершена. До следующего этапа осталось '+shortTime(STEP-(p.focusMs%STEP))+'. Даже короткая передышка считается.';
    else if(!p.nextUnlocked)summary='Сессия завершена. До новой планеты осталось '+shortTime(Math.max(0,NEW_WORLD_TIME-p.focusMs))+'.';
    else summary='Спасибо за время, подаренное '+name+'.';
    renderAll();$('#focusSummary').textContent=summary;$('#focusSummary').hidden=false;
  }
  async function showFocusNotice(reason){
    if(!('Notification' in window)||Notification.permission!=='granted')return;
    const message=reason==='tab'
      ?'Ты переключился на другую вкладку Listik. Таймер поставлен на паузу — возвращайся, когда будешь готов. 🌱'
      :'Listik закрывается. Концентрация поставлена на паузу, а время сохранено. 🌱';
    try{
      const registration=await navigator.serviceWorker.ready;
      await registration.showNotification('Пауза в концентрации', {
        body:message,
        icon:'./apple-touch-icon.png',
        badge:'./apple-touch-icon.png',
        tag:'listik-focus-away',
        renotify:false,
        data:{url:'./'}
      });
    }catch{
      try{new Notification('Пауза в концентрации',{body:message,tag:'listik-focus-away'});}catch{}
    }
  }
  async function requestFocusNotifications(){
    if(!('Notification' in window))return false;
    if(Notification.permission==='granted')return true;
    if(Notification.permission==='denied')return false;
    try{return (await Notification.requestPermission())==='granted';}catch{return false;}
  }
  function pauseFocus(reason,notify){
    const p=running();
    if(!p)return false;
    const now=Date.now();
    p.focusMs+=Math.max(0,now-p.activeSince);
    p.activeSince=null;
    p.wasPaused=true;
    save();
    if(view.classList.contains('active')){renderDashboard();renderTabs();drawPlanet(performance.now());}
    $('#focusSummary').hidden=false;
    $('#focusSummary').textContent=reason==='tab'
      ?'Таймер остановлен: ты перешёл в другую вкладку. Накопленное время сохранено.'
      :'Таймер остановлен, потому что приложение ушло в фон. Всё накопленное время сохранено.';
    toast('Концентрация на паузе. Прогресс сохранён. 🌙');
    if(notify)showFocusNotice(reason);
    return true;
  }
  function startFocus(){const active=running(),p=current();if(active){if(active.id===p.id)finishFocus();else toast('Сначала заверши концентрацию на другой планете.');return;}if(p.nextUnlocked){toast('Этот мир уже подарил новую планету. Выбери её, чтобы начать новую историю. ✨');return;}p.activeSince=Date.now();p.wasPaused=false;$('#focusSummary').hidden=true;save();renderAll();toast('Концентрация началась. Пусть мир растёт в своём темпе. 🌱');}
  function claimDaily(){
    if(data.dailyRewardDate===today())return;const type=pick(['grass','tree','sand','water','pattern','decoration']);let reward;
    if(['grass','tree','sand','water'].includes(type)){const color=pick(SAFE_PALETTES[type].slice(1));reward={id:makeId(type),name:color.name,value:color.value};}
    else if(type==='pattern'){const v=pick(PATTERNS);reward={id:makeId(type),name:v.name,value:v.value};}
    else{const v=pick(DECORATIONS);reward={id:makeId(type),name:v.name,value:v.value};}
    data.inventory[type].push(reward);data.dailyRewardDate=today();data.lastReward={type,name:reward.name,id:reward.id};save();renderCustom();renderDaily();toast('Тебе выпало: '+reward.name+'! Открой настройки планеты, чтобы применить подарок.');
  }

  function makeResident(){
    const hue=rand(0,360),lightness=rand(38,68),saturation=rand(48,78),pattern=pick(RESIDENT_PATTERNS);
    const other=(hue+rand(95,235))%360,marks=[],regionIndex=Math.floor(rand(0,LAND_REGIONS.length));
    const offset=localOffset(regionIndex,Math.random);
    for(let i=0;i<9;i++)marks.push({x:rand(-5.4,5.4),y:rand(-5.8,5.8),r:rand(.7,1.7),a:rand(0,Math.PI*2)});
    const traits={
      sociability:Math.round(rand(1,5)),curiosity:Math.round(rand(1,5)),
      fun:Math.round(rand(1,5)),gloom:Math.round(rand(1,5)),weirdness:Math.round(rand(1,5))
    };
    const position=regionPoint(regionIndex,offset.lat,offset.lon);
    const resident={
      id:makeId('resident'),name:'',color:hsl(hue,saturation,lightness),eyeColor:eyeColorForLightness(lightness),
      patternColor:hsl(other,rand(45,80),rand(33,72)),shape:pick(SHAPES),
      pattern:pattern[0],patternName:pattern[1],patternMarks:marks,
      traits,region:regionIndex,offsetLat:offset.lat,offsetLon:offset.lon,
      lat:position.lat,lon:position.lon,phase:rand(0,Math.PI*2),wobble:rand(.04,.12),
      scale:rand(.86,1.14),nextMoveAt:Date.now()+rand(1200,4500),nextMoodAt:Date.now()+rand(1200,4000),
      moodUntil:0,moodEmoji:'🌱',walk:null
    };
    ensureResidentProfile(resident);
    return resident;
  }
  function awardDailyResident(dateField,message){
    if(data[dateField]===today())return false;
    data[dateField]=today();
    data.pendingResidents.push(makeResident());
    save();renderResidents();
    toast(message+' — новый житель ждёт своего имени! ✿');
    return true;
  }
  document.addEventListener('listik:task-day-completed',()=>awardDailyResident('dailyTaskResidentDate','За выполненные задания на сегодня'));
  document.addEventListener('listik:breath-completed',()=>awardDailyResident('dailyBreathResidentDate','За завершённую дыхательную практику'));

  function drawResident(ctx,r,x,y,scale,time,walking){
    const s=scale*(r.scale||1),bob=Math.sin(time*4.2+r.phase)*1.2*s,leg=Math.sin(time*8+r.phase)*(walking?3.2:1.1)*s;
    ctx.save();ctx.translate(x,y+bob);ctx.scale(s,s);ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#4b3b37';ctx.lineWidth=1.65;
    ctx.beginPath();ctx.moveTo(-4.2,7.3);ctx.lineTo(-4.2+leg*.42,11.4);ctx.moveTo(4.2,7.3);ctx.lineTo(4.2-leg*.42,11.4);ctx.stroke();
    ctx.fillStyle='#59413a';ctx.beginPath();ctx.ellipse(-4.2+leg*.42,11.6,2.2,1.05,-.15,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(4.2-leg*.42,11.6,2.2,1.05,.15,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.beginPath();
    if(r.shape==='oval')ctx.ellipse(0,0,8.5,10.1,0,0,Math.PI*2);
    else if(r.shape==='puff')ctx.ellipse(0,.2,10,8.4,0,0,Math.PI*2);
    else if(r.shape==='bean'){ctx.moveTo(-8,-5);ctx.bezierCurveTo(-11,-1,-8,8,-2,9);ctx.bezierCurveTo(7,12,11,4,8,-4);ctx.bezierCurveTo(6,-11,-4,-11,-8,-5);ctx.closePath();}
    else if(r.shape==='pear'){ctx.moveTo(0,-9);ctx.bezierCurveTo(7,-9,11,-1,9,5);ctx.bezierCurveTo(8,12,-8,12,-9,5);ctx.bezierCurveTo(-11,-1,-7,-9,0,-9);ctx.closePath();}
    else ctx.ellipse(0,0,9.1,9.1,0,0,Math.PI*2);
    ctx.fillStyle=r.color;ctx.fill();ctx.strokeStyle='#54433b';ctx.lineWidth=1.05;ctx.stroke();ctx.clip();
    ctx.globalAlpha=.68;ctx.strokeStyle=r.patternColor;ctx.fillStyle=r.patternColor;ctx.lineWidth=1.5;
    const marks=r.patternMarks||[];
    if(r.pattern==='stripes')marks.slice(0,5).forEach(m=>{ctx.beginPath();ctx.moveTo(-11,m.y);ctx.bezierCurveTo(-5,m.y+m.a*1.8,4,m.y-m.a*1.4,11,m.y+Math.sin(m.a)*2);ctx.stroke();});
    else if(r.pattern==='swirl')marks.slice(0,4).forEach(m=>{ctx.beginPath();ctx.arc(m.x,m.y,1.2+m.r*1.15,m.a,m.a+Math.PI*(1.15+m.r*.35));ctx.stroke();});
    else if(r.pattern==='patches')marks.slice(0,4).forEach(m=>{ctx.beginPath();ctx.ellipse(m.x,m.y,1.8+m.r*1.2,1.4+m.r*.8,m.a,0,Math.PI*2);ctx.fill();});
    else if(r.pattern==='stardust')marks.forEach(m=>{ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);ctx.beginPath();ctx.moveTo(0,-m.r*1.7);ctx.quadraticCurveTo(m.r*.35,-m.r*.35,m.r*1.5,0);ctx.quadraticCurveTo(m.r*.35,m.r*.35,0,m.r*1.7);ctx.quadraticCurveTo(-m.r*.35,m.r*.35,-m.r*1.5,0);ctx.quadraticCurveTo(-m.r*.35,-m.r*.35,0,-m.r*1.7);ctx.fill();ctx.restore();});
    else marks.forEach(m=>{ctx.beginPath();ctx.ellipse(m.x,m.y,m.r,m.r*.72,m.a,0,Math.PI*2);ctx.fill();});
    ctx.restore();
    // Глаза — две плоские цветные точки, без белков, бликов и обводки.
    ctx.fillStyle=r.eyeColor||eyeColorForLightness(storedLightness(r.color));
    ctx.beginPath();ctx.arc(-3.25,-1.65,1.55,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(3.25,-1.65,1.55,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function drawMoodBubble(ctx,x,y,emoji,scale){
    const w=23*scale,h=19*scale,left=x-w/2,top=y-25*scale,r=6*scale;
    ctx.save();ctx.shadowColor='rgba(29,35,28,.12)';ctx.shadowBlur=3*scale;ctx.fillStyle='rgba(255,253,241,.96)';
    ctx.beginPath();ctx.moveTo(left+r,top);ctx.lineTo(left+w-r,top);ctx.quadraticCurveTo(left+w,top,left+w,top+r);
    ctx.lineTo(left+w,top+h-r);ctx.quadraticCurveTo(left+w,top+h,left+w-r,top+h);
    ctx.lineTo(x+2*scale,top+h);ctx.lineTo(x,top+h+3*scale);ctx.lineTo(x-3*scale,top+h);
    ctx.lineTo(left+r,top+h);ctx.quadraticCurveTo(left,top+h,left,top+h-r);ctx.lineTo(left,top+r);
    ctx.quadraticCurveTo(left,top,left+r,top);ctx.closePath();ctx.fill();
    ctx.shadowBlur=0;ctx.font=(12*scale)+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(emoji,x,top+h/2+.5*scale);ctx.restore();
  }
  let hitTargets=[],pointer=null;
  const cache=new Map();
  function features(p){
    if(cache.has(p.id))return cache.get(p.id);
    const r=seeded(p.seed),rf=(a,b)=>a+r()*(b-a);
    const point=()=>{const lat=rf(-.88,.88);return {lat:Math.asin(lat),lon:rf(-Math.PI,Math.PI)};};
    const many=(n,more)=>Array.from({length:n},()=>Object.assign(point(),more()));
    const manyLand=(n,more)=>{
      const result=[];
      for(let i=0;i<n;i++)result.push(Object.assign(randomLandPoint(r),more()));
      return result;
    };
    const landTexture=[];
    let attempts=0;
    while(landTexture.length<1050&&attempts<16000){
      attempts++;
      const lat=rf(-.62,.62),lon=rf(-Math.PI,Math.PI);
      if(isInteriorLandPoint(lat,lon))landTexture.push({lat,lon,size:rf(.55,1.8),tone:r(),angle:rf(0,6.28),step:1+Math.floor(r()*FULL_STEPS)});
    }
    const f={
      terrain:many(95,()=>({size:rf(5,18),ratio:rf(.48,1.55),angle:rf(0,Math.PI),step:1+Math.floor(r()*FULL_STEPS),tone:r()})),
      landmasses:LAND_REGIONS.map((region,i)=>({lat:region.lat,lon:region.lon,rx:region.rx,ry:region.ry,angle:region.angle,phase:region.phase,tone:i,step:1+Math.floor((i/FULL_STEPS)*4)})),
      landTexture,
      trees:manyLand(72,()=>({step:6+Math.floor(r()*4),size:rf(4.5,9)})),
      bushes:manyLand(100,()=>({step:3+Math.floor(r()*7),size:rf(3.5,8)})),
      ornaments:manyLand(34,()=>({size:rf(4,12)})),
      pattern:many(60,()=>({size:rf(1,2.4)})),
      oceanTexture:many(260,()=>({size:rf(.5,1.3),tone:r()}))
    };
    cache.set(p.id,f);return f;
  }
  function project(lat,lon,p,cx,cy,rad){
    const x=Math.cos(lat)*Math.sin(lon),y=Math.sin(lat),z=Math.cos(lat)*Math.cos(lon),ry=p.rotation.y||0,rx=p.rotation.x||0;
    const x2=x*Math.cos(ry)+z*Math.sin(ry),z2=-x*Math.sin(ry)+z*Math.cos(ry),y2=y*Math.cos(rx)-z2*Math.sin(rx),z3=y*Math.sin(rx)+z2*Math.cos(rx);
    return {x:cx+x2*rad,y:cy-y2*rad,z:z3,scale:.58+Math.max(0,z3)*.42};
  }
  function regionLocal(lat,lon,index){
    const region=LAND_REGIONS[index];
    const dx=wrapLon(lon-region.lon)*Math.cos(region.lat);
    const dy=lat-region.lat;
    const c=Math.cos(region.angle),s=Math.sin(region.angle);
    return {x:dx*c+dy*s,y:-dx*s+dy*c};
  }
  function bridgeLinks(){
    return LAND_REGIONS.map((region,index)=>({from:index,to:(index+1)%LAND_REGIONS.length,width:.032}));
  }
  function bridgeDistance(lat,lon,link){
    const a=LAND_REGIONS[link.from],b=LAND_REGIONS[link.to];
    const mid=(a.lat+b.lat)/2,cos=Math.cos(mid);
    const bx=wrapLon(b.lon-a.lon)*cos,by=b.lat-a.lat;
    const px=wrapLon(lon-a.lon)*cos,py=lat-a.lat;
    const denom=bx*bx+by*by||1;
    const t=clamp((px*bx+py*by)/denom,0,1);
    return Math.hypot(px-bx*t,py-by*t);
  }
  function isLandPoint(lat,lon){
    for(let i=0;i<LAND_REGIONS.length;i++){
      const local=regionLocal(lat,lon,i),region=LAND_REGIONS[i];
      if((local.x/region.rx)**2+(local.y/region.ry)**2<=1)return true;
    }
    return bridgeLinks().some(link=>bridgeDistance(lat,lon,link)<=link.width);
  }
  function isInteriorLandPoint(lat,lon){
    return LAND_REGIONS.some((region,index)=>{
      const local=regionLocal(lat,lon,index);
      return (local.x/region.rx)**2+(local.y/region.ry)**2<=.58;
    });
  }
  function randomLandPoint(rng){
    for(let tries=0;tries<900;tries++){
      const lat=(rng()-.5)*1.12,lon=(rng()*2-1)*Math.PI;
      if(isInteriorLandPoint(lat,lon))return {lat,lon};
    }
    const index=Math.floor(rng()*LAND_REGIONS.length),region=LAND_REGIONS[index];
    return {lat:region.lat+(rng()-.5)*.24,lon:wrapLon(region.lon+(rng()-.5)*.3)};
  }
  function regionPoint(index,offsetLat,offsetLon){
    const region=LAND_REGIONS[index];
    return {lat:region.lat+(Number(offsetLat)||0),lon:wrapLon(region.lon+(Number(offsetLon)||0))};
  }
  function lerpGeo(a,b,t){
    return {lat:a.lat+(b.lat-a.lat)*t,lon:a.lon+wrapLon(b.lon-a.lon)*t};
  }
  function nearestNextRegion(from,to){
    const count=LAND_REGIONS.length;
    const clockwise=(to-from+count)%count,anticlockwise=(from-to+count)%count;
    return (from+(clockwise<=anticlockwise?1:-1)+count)%count;
  }
  function residentPosition(resident,now){
    if(resident.walk){
      const walk=resident.walk,raw=clamp((now-walk.startedAt)/walk.duration,0,1);
      const from={lat:walk.fromLat,lon:walk.fromLon};
      const to={lat:walk.toLat,lon:walk.toLon};
      let pos;
      if(walk.fromRegion===walk.toRegion){
        const eased=raw*raw*(3-2*raw);
        pos=lerpGeo(from,to,eased);
      }else{
        const fromCenter=LAND_REGIONS[walk.fromRegion],toCenter=LAND_REGIONS[walk.toRegion];
        if(raw<.2)pos=lerpGeo(from,fromCenter,(raw/.2));
        else if(raw<.8)pos=lerpGeo(fromCenter,toCenter,(raw-.2)/.6);
        else pos=lerpGeo(toCenter,to,(raw-.8)/.2);
      }
      if(raw>=1){
        resident.region=walk.toRegion;
        resident.offsetLat=walk.toOffsetLat;
        resident.offsetLon=walk.toOffsetLon;
        resident.walk=null;
        resident.lat=to.lat;resident.lon=to.lon;
        resident.nextMoveAt=now+rand(2200,7600);
        return {lat:to.lat,lon:to.lon,arrived:true};
      }
      return {lat:pos.lat,lon:pos.lon,arrived:false};
    }
    const home=regionPoint(resident.region,resident.offsetLat,resident.offsetLon);
    const idle=Math.sin(now/2800+resident.phase)*.0035;
    return {lat:home.lat+idle,lon:wrapLon(home.lon+Math.cos(now/3400+resident.phase)*.004),arrived:false};
  }
  function startResidentWalk(resident,fromPos,targetRegion,targetOffset,now){
    const target=regionPoint(targetRegion,targetOffset.lat,targetOffset.lon);
    const fun=resident.traits.fun||3,gloom=resident.traits.gloom||1;
    const duration=rand(7000,15000)*(1.12-fun*.055+gloom*.025);
    resident.walk={
      fromRegion:resident.region,toRegion:targetRegion,fromLat:fromPos.lat,fromLon:fromPos.lon,
      toLat:target.lat,toLon:target.lon,toOffsetLat:targetOffset.lat,toOffsetLon:targetOffset.lon,
      startedAt:now,duration:clamp(duration,5200,17500)
    };
    resident.nextMoveAt=now+duration+rand(3500,10000);
  }
  function localOffset(regionIndex,rng){
    const region=LAND_REGIONS[regionIndex];
    for(let i=0;i<60;i++){
      const lat=(rng()-.5)*.3,lon=(rng()-.5)*.38;
      const pos=regionPoint(regionIndex,lat,lon);
      if(isLandPoint(pos.lat,pos.lon))return {lat,lon};
    }
    return {lat:(rng()-.5)*.15,lon:(rng()-.5)*.18};
  }
  function chooseResidentMood(resident,nearbyCount){
    const t=resident.traits||{},pool=[];
    const add=(value,emojis)=>{for(let i=0;i<value;i++)pool.push(...emojis);};
    add(t.sociability||1,nearbyCount?['💬','💛','👋']:['👀','🌱']);
    add(t.curiosity||1,['🔎','✨','🧐']);
    add(t.fun||1,['😄','🎈','🤸']);
    add(t.gloom||1,['☁️','😶','💤']);
    add(t.weirdness||1,['🌀','👽','🍄','🛸']);
    resident.moodEmoji=pick(pool.length?pool:['🌿']);
    resident.moodUntil=Date.now()+rand(2600,4200);
    resident.nextMoodAt=Date.now()+rand(8500,19000);
  }
  function updateResidentBehaviour(planet,now){
    const records=planet.residents.map(resident=>({resident,pos:residentPosition(resident,now)}));
    let changed=false;
    records.forEach(record=>{
      const r=record.resident,t=r.traits||{};
      if(record.pos.arrived)changed=true;
      const nearby=records.filter(other=>other.resident!==r&&other.resident.region===r.region).length;
      if(now>=r.nextMoodAt){chooseResidentMood(r,nearby);changed=true;}
      if(r.walk||now<r.nextMoveAt)return;

      const sociability=t.sociability||1,curiosity=t.curiosity||1,fun=t.fun||1,gloom=t.gloom||1,weirdness=t.weirdness||1;
      const friends=records.filter(other=>other.resident!==r&&other.resident.name&&other.resident.region!==undefined);
      let targetRegion=r.region,targetOffset=null;
      const wantsCompany=sociability>=4&&gloom<=3&&friends.length>0&&Math.random()<(.48+sociability*.08);
      if(wantsCompany){
        const friend=pick(friends);
        targetRegion=friend.resident.region===r.region?r.region:nearestNextRegion(r.region,friend.resident.region);
        if(targetRegion===friend.resident.region){
          targetOffset={lat:clamp(friend.resident.offsetLat+rand(-.035,.035),-.15,.15),lon:clamp(friend.resident.offsetLon+rand(-.045,.045),-.17,.17)};
        }else targetOffset=localOffset(targetRegion,Math.random);
      }else if(sociability<=2||gloom>=4){
        let best=-Infinity;
        for(let i=0;i<22;i++){
          const candidate=localOffset(r.region,Math.random),pos=regionPoint(r.region,candidate.lat,candidate.lon);
          const score=friends.reduce((sum,friend)=>{
            if(friend.resident.region!==r.region)return sum+1;
            const other=regionPoint(friend.resident.region,friend.resident.offsetLat,friend.resident.offsetLon);
            return sum+Math.hypot(wrapLon(pos.lon-other.lon)*Math.cos(pos.lat),pos.lat-other.lat);
          },0);
          if(score>best){best=score;targetOffset=candidate;}
        }
      }else if(curiosity>=4||weirdness>=4||Math.random()<fun*.065){
        const direction=Math.random()<.5?1:-1;
        targetRegion=(r.region+direction+LAND_REGIONS.length)%LAND_REGIONS.length;
        targetOffset=localOffset(targetRegion,Math.random);
      }else{
        targetRegion=r.region;targetOffset=localOffset(targetRegion,Math.random);
      }
      startResidentWalk(r,record.pos,targetRegion,targetOffset||localOffset(targetRegion,Math.random),now);
      changed=true;
    });
    if(changed)save();
    return records;
  }
  function drawRing(ctx,cx,cy,rad,front){
    ctx.save();ctx.translate(cx,cy+rad*.08);ctx.rotate(-.12);ctx.scale(1,.24);ctx.beginPath();ctx.ellipse(0,0,rad*1.42,rad*1.42,0,front?Math.PI:0,front?Math.PI*2:Math.PI);
    ctx.strokeStyle=front?'#f0d59a':'#cbb68f';ctx.globalAlpha=front?.72:.42;ctx.lineWidth=front?8:10;ctx.stroke();ctx.beginPath();ctx.ellipse(0,0,rad*1.29,rad*1.29,0,front?Math.PI:0,front?Math.PI*2:Math.PI);ctx.strokeStyle='#a4a2bd';ctx.globalAlpha=front?.35:.22;ctx.lineWidth=3;ctx.stroke();ctx.restore();
  }
  function drawPlanet(time){
    if(!view.classList.contains('active'))return;
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const dpr=Math.min(2.5,window.devicePixelRatio||1),w=rect.width,h=rect.height,pw=Math.round(w*dpr),ph=Math.round(h*dpr);
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const p=current(),now=Date.now(),growthMs=totalMs(p,now),lev=steps(p,now);
    const grass=owned('grass',p.cosmetics.grass).value,tree=owned('tree',p.cosmetics.tree).value;
    const sand=owned('sand',p.cosmetics.sand).value,water=owned('water',p.cosmetics.water).value;
    const pattern=owned('pattern',p.cosmetics.pattern).value,decor=owned('decoration',p.cosmetics.decoration).value;
    const cx=w/2,cy=h/2+4,rad=Math.min(w*.325,h*.405,166),f=features(p),seconds=time/1000;
    const waterRaw=clamp((growthMs/FULL_TIME-.045)/.88,0,1);
    const waterProgress=waterRaw*waterRaw*(3-2*waterRaw);
    const greenProgress=clamp(growthMs/FULL_TIME,0,1);
    const landTones=['#b5a080','#c1a982','#ae9a7a','#bca17c','#9c9078'];
    const greenTones=['#547e3e','#6e9149','#82a354','#98ad62','#738f45'];

    // Матовый шар: без падающей тени под планетой и без внешней атмосферы.
    ctx.save();
    const planetBase=ctx.createRadialGradient(cx-rad*.37,cy-rad*.47,rad*.03,cx+rad*.08,cy+rad*.08,rad*1.22);
    planetBase.addColorStop(0,'#c7b99f');planetBase.addColorStop(.44,'#a99f8d');
    planetBase.addColorStop(.78,'#817f78');planetBase.addColorStop(1,'#5d6266');
    ctx.fillStyle=planetBase;ctx.beginPath();ctx.arc(cx,cy,rad,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,rad-.5,0,Math.PI*2);ctx.clip();

    // Океан постепенно проявляется на каменистой поверхности, а не возникает с самого начала.
    if(waterProgress>0){
      const ocean=ctx.createRadialGradient(cx-rad*.26,cy-rad*.4,rad*.02,cx,cy,rad*1.08);
      ocean.addColorStop(0,water);ocean.addColorStop(.52,water);ocean.addColorStop(1,water);
      ctx.globalAlpha=.92*waterProgress;ctx.fillStyle=ocean;ctx.fillRect(cx-rad,cy-rad,rad*2,rad*2);ctx.globalAlpha=1;
      f.oceanTexture.forEach(dot=>{
        const pt=project(dot.lat,dot.lon,p,cx,cy,rad);if(pt.z<=.06)return;
        ctx.save();ctx.globalAlpha=waterProgress*(.035+dot.tone*.055);ctx.fillStyle=dot.tone>.5?'#d4e0d9':'#334f5d';
        ctx.beginPath();ctx.arc(pt.x,pt.y,dot.size*pt.scale,0,Math.PI*2);ctx.fill();ctx.restore();
      });
    }

    // Узкие мостики соединяют материки, чтобы все прогулки оставались на суше.
    function drawBridgeLayer(color,layerScale,alpha){
      ctx.save();ctx.strokeStyle=color;ctx.lineCap='round';ctx.lineJoin='round';ctx.globalAlpha=alpha;
      bridgeLinks().forEach(link=>{
        ctx.lineWidth=Math.max(4,rad*link.width*2*layerScale);
        let active=false;ctx.beginPath();
        for(let i=0;i<=36;i++){
          const t=i/36,geo=lerpGeo(LAND_REGIONS[link.from],LAND_REGIONS[link.to],t);
          const pt=project(geo.lat,geo.lon,p,cx,cy,rad);
          if(pt.z>.015){if(!active){ctx.moveTo(pt.x,pt.y);active=true;}else ctx.lineTo(pt.x,pt.y);}
          else active=false;
        }
        ctx.stroke();
      });
      ctx.restore();
    }
    drawBridgeLayer('#bca17e',1,1);
    drawBridgeLayer('#9f8b68',.72,.9);
    if(greenProgress>0)drawBridgeLayer(grass,.52,greenProgress*.94);
    // Отдельные проходы: песок всех берегов, затем земля, затем трава.
    const continentPaths=LAND_REGIONS.map((region,index)=>{
      const centre=project(region.lat,region.lon,p,cx,cy,rad);
      const makePath=(shrink)=>{
        const path=new Path2D(),count=72;
        for(let i=0;i<=count;i++){
          const a=i/count*Math.PI*2;
          const noise=1+.055*Math.sin(a*3+region.phase)+.032*Math.cos(a*5-region.phase*.7)+.018*Math.sin(a*8+index);
          const ex=Math.cos(a)*region.rx*rad*shrink*noise,ey=Math.sin(a)*region.ry*rad*shrink*noise;
          const c=Math.cos(region.angle),s=Math.sin(region.angle),x=ex*c-ey*s,y=ex*s+ey*c;
          const point={x:centre.x+x*centre.scale,y:centre.y+y*centre.scale};
          if(i===0)path.moveTo(point.x,point.y);else path.lineTo(point.x,point.y);
        }
        path.closePath();return path;
      };
      return {index,centre,shore:makePath(1.07),land:makePath(1),grass:makePath(.945)};
    }).filter(entry=>entry.centre.z>-.42);
    ctx.save();ctx.fillStyle=sand;ctx.strokeStyle='rgba(247,231,201,.88)';ctx.lineWidth=Math.max(1.1,rad*.012);
    continentPaths.forEach(entry=>{ctx.fill(entry.shore);ctx.stroke(entry.shore);});ctx.restore();
    ctx.save();continentPaths.forEach(entry=>{ctx.fillStyle=landTones[entry.index%landTones.length];ctx.fill(entry.land);});ctx.restore();
    if(greenProgress>0){ctx.save();ctx.globalAlpha=.96*greenProgress;ctx.fillStyle=grass;continentPaths.forEach(entry=>ctx.fill(entry.grass));ctx.restore();}
    // Мелкая фактура на суше: плотные крапинки травы постепенно заполняют поверхность.
    f.landTexture.forEach(dot=>{
      const pt=project(dot.lat,dot.lon,p,cx,cy,rad);
      if(pt.z<=.08||dot.step>lev||!isInteriorLandPoint(dot.lat,dot.lon))return;
      const size=Math.max(.45,dot.size*pt.scale);
      ctx.save();ctx.globalAlpha=.2+greenProgress*.45;ctx.fillStyle=greenTones[Math.floor(dot.tone*greenTones.length)%greenTones.length];
      ctx.beginPath();ctx.arc(pt.x,pt.y,size,0,Math.PI*2);ctx.fill();ctx.restore();
    });

    // Узор поверхности наносится поверх океана и суши, но не закрывает их.
    if(pattern==='contours'||pattern==='waves'){
      ctx.save();ctx.strokeStyle='#e7e1ca';ctx.globalAlpha=.11;ctx.lineWidth=1;
      for(let i=-3;i<=3;i++){
        ctx.beginPath();
        if(pattern==='contours')ctx.ellipse(cx+i*rad*.12,cy+i*rad*.035,rad*(.5+Math.abs(i)*.12),rad*(.19+Math.abs(i)*.04),-.18,0,Math.PI*2);
        else{ctx.moveTo(cx-rad,cy+i*rad*.14);ctx.bezierCurveTo(cx-rad*.35,cy+i*rad*.14-18,cx+rad*.25,cy+i*rad*.14+19,cx+rad,cy+i*rad*.14-3);}
        ctx.stroke();
      }ctx.restore();
    }else if(pattern==='dots'||pattern==='stars'){
      f.pattern.forEach(v=>{const pt=project(v.lat,v.lon,p,cx,cy,rad);if(pt.z<.08)return;ctx.save();ctx.globalAlpha=.12+pt.z*.08;ctx.fillStyle='#e8e1c7';ctx.beginPath();ctx.arc(pt.x,pt.y,v.size,0,Math.PI*2);ctx.fill();ctx.restore();});
    }

    // Растительность и украшения создаются только в заранее проверенных точках суши.
    const objects=[];
    if(lev>=3)f.bushes.forEach(v=>{if(v.step<=lev)objects.push({type:'bush',v,pt:project(v.lat,v.lon,p,cx,cy,rad)});});
    if(lev>=6)f.trees.forEach(v=>{if(v.step<=lev)objects.push({type:'tree',v,pt:project(v.lat,v.lon,p,cx,cy,rad)});});
    if(decor==='mountains')f.ornaments.forEach(v=>objects.push({type:'mountain',v,pt:project(v.lat,v.lon,p,cx,cy,rad)}));
    if(decor==='flowers'&&lev>=1)f.ornaments.forEach(v=>objects.push({type:'flower',v,pt:project(v.lat,v.lon,p,cx,cy,rad)}));
    if(decor==='pearls')f.ornaments.forEach(v=>objects.push({type:'pearl',v,pt:project(v.lat,v.lon,p,cx,cy,rad)}));
    objects.filter(o=>o.pt.z>.05).sort((a,b)=>a.pt.z-b.pt.z).forEach(o=>{
      const pt=o.pt,s=o.v.size*rad/145*pt.scale;ctx.save();ctx.translate(pt.x,pt.y);
      if(o.type==='bush'){
        ctx.fillStyle=grass;ctx.globalAlpha=.95;ctx.beginPath();ctx.ellipse(-s*.32,0,s*.58,s*.48,-.2,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.ellipse(s*.25,-s*.16,s*.58,s*.55,.25,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.ellipse(s*.45,s*.13,s*.45,s*.38,0,0,Math.PI*2);ctx.fill();
      }else if(o.type==='tree'){
        ctx.globalAlpha=.96;ctx.strokeStyle='#76553f';ctx.lineWidth=Math.max(1.6,s*.2);ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(0,s*.45);ctx.lineTo(0,-s*.28);ctx.stroke();ctx.fillStyle=tree;
        ctx.beginPath();ctx.arc(-s*.27,-s*.22,s*.45,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.arc(s*.25,-s*.25,s*.48,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.arc(0,-s*.55,s*.52,0,Math.PI*2);ctx.fill();
      }else if(o.type==='mountain'){
        ctx.fillStyle='#c9b49b';ctx.globalAlpha=.84;ctx.beginPath();ctx.moveTo(-s,s*.3);
        ctx.quadraticCurveTo(-s*.85,-s*.65,-s*.18,-s*.48);ctx.quadraticCurveTo(s*.42,-s*.92,s,s*.3);ctx.closePath();ctx.fill();
      }else if(o.type==='flower'){
        ctx.globalAlpha=.9;ctx.fillStyle='#f2d89e';for(let j=0;j<5;j++){const a=j*Math.PI*2/5;ctx.beginPath();ctx.arc(Math.cos(a)*s*.24,Math.sin(a)*s*.24,s*.23,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle='#a77d44';ctx.beginPath();ctx.arc(0,0,s*.16,0,Math.PI*2);ctx.fill();
      }else{
        const g=ctx.createRadialGradient(-s*.2,-s*.25,1,0,0,s);g.addColorStop(0,'#fff4d2');g.addColorStop(1,'#d6a86e');
        ctx.fillStyle=g;ctx.globalAlpha=.78;ctx.beginPath();ctx.arc(0,0,s*.48,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    });

    // Жители перемещаются по соединённой суше, ищут друзей или выбирают уединённые места.
    const residents=updateResidentBehaviour(p,now);
    hitTargets=[];
    residents.forEach(({resident,pos})=>{
      const pt=project(pos.lat,pos.lon,p,cx,cy,rad);if(pt.z<.12)return;
      const moving=!!resident.walk,bob=Math.abs(Math.sin(seconds*(moving?3.5:1.6)+resident.phase))*(moving?2.3:.9);
      const size=Math.max(.65,rad/145)*pt.scale;
      drawResident(ctx,resident,pt.x,pt.y-bob,size,seconds,moving);
      if(resident.moodUntil>now)drawMoodBubble(ctx,pt.x,pt.y-bob-7,resident.moodEmoji,size);
      hitTargets.push({id:resident.id,x:pt.x,y:pt.y-bob,radius:17*size,z:pt.z});
    });

    ctx.restore(); // клип сферы
    if(decor==='rings'){ctx.save();drawRing(ctx,cx,cy,rad,true);ctx.restore();}
  }
  function preview(r){const c=$('#residentPreview'),ctx=c.getContext('2d');ctx.clearRect(0,0,120,120);const g=ctx.createLinearGradient(0,0,120,120);g.addColorStop(0,'#fff8df');g.addColorStop(1,'#e8e8d0');ctx.fillStyle=g;ctx.beginPath();ctx.arc(60,60,54,0,Math.PI*2);ctx.fill();drawResident(ctx,r,60,58,2.45,0);}
  let dialogId=null,dialogPending=false;
  function openResident(r,pending){
    ensureResidentProfile(r);
    dialogId=r.id;dialogPending=pending;
    $('#residentDialogKicker').textContent=pending?'НОВЫЙ ЖИТЕЛЬ':'КАРТОЧКА ЖИТЕЛЯ';
    $('#residentDialogTitle').textContent=pending?'Кто это у нас?':(r.name||'Твой житель');
    const traitsHost=$('#residentTraits');traitsHost.textContent='';
    TRAIT_META.forEach(meta=>{
      const value=r.traits[meta.key];
      const row=document.createElement('div');row.className='resident-trait-row';
      const top=document.createElement('div');top.className='resident-trait-top';
      const label=document.createElement('span');label.textContent=meta.label;
      const score=document.createElement('strong');score.textContent=value+'/5';
      top.append(label,score);
      const meter=document.createElement('div');meter.className='resident-trait-meter';
      for(let i=1;i<=5;i++){const pip=document.createElement('i');pip.className=i<=value?'filled':'';meter.append(pip);}
      row.append(top,meter);traitsHost.append(row);
    });
    $('#residentPattern').textContent='Цвет и узор: '+r.patternName.toLowerCase()+'. Внешность сохраняется именно такой.';
    $('#residentName').value=r.name||'';
    $('#residentPlanetRow').hidden=!pending;
    $('#residentNoSpace').hidden=true;
    $('#saveResidentButton').disabled=false;
    $('#saveResidentButton').textContent=pending?'Поселить жителя':'Сохранить имя';
    if(pending){
      const select=$('#residentPlanetSelect'),available=data.planets.filter(p=>p.residents.length<MAX_RESIDENTS);
      select.innerHTML='';
      available.forEach(p=>{const o=document.createElement('option');o.value=String(p.id);o.textContent=p.name+' · '+p.residents.length+'/10';select.append(o);});
      if(!available.length){$('#residentNoSpace').hidden=false;$('#saveResidentButton').disabled=true;}
    }
    preview(r);$('#residentDialog').showModal();setTimeout(()=>$('#residentName').focus(),80);
  }
  function openPending(){if(data.pendingResidents.length)openResident(data.pendingResidents[0],true);}
  function saveResident(e){
    e.preventDefault();const r=dialogPending?data.pendingResidents.find(x=>x.id===dialogId):data.planets.flatMap(p=>p.residents).find(x=>x.id===dialogId);
    if(!r){$('#residentDialog').close();return;}const name=$('#residentName').value.trim();if(!name){$('#residentName').focus();return;}r.name=name;
    let targetName='';if(dialogPending){const target=data.planets.find(p=>p.id===Number($('#residentPlanetSelect').value));if(!target||target.residents.length>=MAX_RESIDENTS){$('#residentNoSpace').hidden=false;return;}target.residents.push(r);targetName=target.name;data.pendingResidents=data.pendingResidents.filter(x=>x.id!==r.id);}
    save();$('#residentDialog').close();renderAll();toast(dialogPending?name+' теперь живёт на '+targetName+'! 🌿':'Имя жителя сохранено.');
  }
  $('#residentForm').addEventListener('submit',saveResident);$('#closeResidentDialog').addEventListener('click',()=>$('#residentDialog').close());$('#openPendingResident').addEventListener('click',openPending);

  canvas.addEventListener('pointerdown',e=>{pointer={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:0};canvas.setPointerCapture(e.pointerId);e.preventDefault();});
  canvas.addEventListener('pointermove',e=>{if(!pointer)return;const dx=e.clientX-pointer.lastX,dy=e.clientY-pointer.lastY;pointer.moved+=Math.abs(dx)+Math.abs(dy);pointer.lastX=e.clientX;pointer.lastY=e.clientY;const p=current();p.rotation.y+=dx*.008;p.rotation.x=Math.max(-1.22,Math.min(1.22,p.rotation.x+dy*.006));drawPlanet(performance.now());});
  const pointerUp=e=>{if(!pointer)return;const moved=pointer.moved,x=e.clientX,y=e.clientY;pointer=null;if(moved<9){const rect=canvas.getBoundingClientRect(),px=x-rect.left,py=y-rect.top,target=hitTargets.slice().sort((a,b)=>b.z-a.z).find(t=>Math.hypot(t.x-px,t.y-py)<t.radius);if(target){const r=current().residents.find(v=>v.id===target.id);if(r)openResident(r,false);}}save();};
  canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);
  $('#focusButton').addEventListener('click',()=>{if(!running())requestFocusNotifications();startFocus();});$('#dailyPlanetReward').addEventListener('click',claimDaily);
  $('#togglePlanetCustom').addEventListener('click',()=>{const el=$('#planetCustomize');el.hidden=!el.hidden;if(!el.hidden)renderCustom();});
  $('#closePlanetCustom').addEventListener('click',()=>{$('#planetCustomize').hidden=true;});
  [['planetGrassSelect','grass'],['planetTreeSelect','tree'],['planetSandSelect','sand'],['planetWaterSelect','water'],['planetPatternSelect','pattern'],['planetDecorSelect','decoration']].forEach(([sel,key])=>$('#'+sel).addEventListener('change',e=>{current().cosmetics[key]=e.target.value;save();drawPlanet(performance.now());}));

  const meta=document.querySelector('meta[name="theme-color"]'),metaOriginal=meta?meta.content:'#344900';
  document.querySelectorAll('.nav-item').forEach(button=>button.addEventListener('click',()=>{
    const on=button.dataset.view==='concentrationView';
    if(!on)pauseFocus('tab',true);document.body.classList.toggle('planet-mode',on);
    if(meta)meta.content=on?'#172342':(document.querySelector('[data-view="breathView"].active')?'#0d2616':metaOriginal);
    if(on){renderAll();updateTimer();}
  }));
  function updateTimer(){const p=running();if(p&&totalMs(p,Date.now())>=NEW_WORLD_TIME){unlockPlanet(p);return;}if(view.classList.contains('active')){renderDashboard();renderTabs();drawPlanet(performance.now());}}
  function animate(now){if(!document.hidden&&view.classList.contains('active'))drawPlanet(now);requestAnimationFrame(animate);}
  requestAnimationFrame(animate);setInterval(updateTimer,1000);
  // Блокировка экрана и сворачивание PWA на iOS дают одинаковый сигнал hidden.
  // Поэтому не ставим таймер на паузу при скрытии страницы: время считается по Date.now()
  // и корректно обновляется после возвращения. Внутренние вкладки по-прежнему ставят паузу
  // через обработчик .nav-item выше.
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)updateTimer();
  });
  window.addEventListener('pagehide',()=>{if(running())pauseFocus('app',true);else save();});
  window.addEventListener('resize',()=>drawPlanet(performance.now()));
  const activeAtLoad=running();if(activeAtLoad&&totalMs(activeAtLoad,Date.now())>=NEW_WORLD_TIME)unlockPlanet(activeAtLoad);
  renderAll();
})();