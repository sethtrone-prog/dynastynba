(function () {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'}[n % 10] || 'th'));
  let items, itemRequest, refreshTimer;
  async function loadItems() {
    if (!itemRequest) itemRequest = fetch('/board-items.json', {cache:'no-store'}).then(r => {if (!r.ok) throw Error(); return r.json();}).then(data => {
      if (!Array.isArray(data)) throw Error();
      items = data; return items;
    }).catch(error => {itemRequest = null; throw error;});
    return itemRequest;
  }
  function card(item, data, error) {
    const tracker = item.tracker;
    const team = data?.teams.find(t => t.id === tracker?.teamId);
    const winsTracker = tracker.type === 'season-wins';
    const played = team ? team.wins + team.losses : 0;
    const active = data?.started && played > 0 && (winsTracker || team?.position);
    const remaining = team ? Math.max(0, (tracker.seasonGames || 82) - played) : null;
    const pace = played ? team.wins / played * (tracker.seasonGames || 82) : null;
    let ahead = null, settled = false;
    if (active && winsTracker) {
      settled = team.wins >= tracker.threshold || team.wins + remaining < tracker.threshold;
      if (team.wins >= tracker.threshold) ahead = tracker.yesParticipant;
      else if (team.wins + remaining < tracker.threshold) ahead = tracker.noParticipant;
      else if (pace !== (tracker.paceLine ?? tracker.threshold)) ahead = pace > (tracker.paceLine ?? tracker.threshold) ? tracker.yesParticipant : tracker.noParticipant;
    } else if (active) {
      ahead = team.position <= tracker.threshold ? tracker.yesParticipant : tracker.noParticipant;
      settled = data.final;
    }
    const status = error ? 'Update unavailable' : !data ? 'Loading standings…' : !data.started || (team && !played) ? 'Awaiting season' : !active ? 'Position pending' : settled ? `${ahead} wins` : !ahead ? 'Even pace' : winsTracker ? `${ahead} is ahead · pace` : `${ahead} is ahead`;
    const metrics = winsTracker
      ? `<div><span>Current wins</span><b>${team ? team.wins : '—'}</b></div><div class="board-projection"><span>Projected wins</span><b>${active ? pace.toFixed(1) : '—'}</b></div><div><span>Target</span><b>${escape(tracker.threshold)}+</b></div>`
      : `<div><span>${data?.final ? 'Final East position' : 'Current East position'}</span><b>${active ? ordinal(team.position) : '—'}</b></div><div><span>Miami record</span><b>${team ? `${team.wins}–${team.losses}` : '—'}</b></div><div><span>Target</span><b>Top ${escape(tracker.threshold)}</b></div>`;
    const note = winsTracker
      ? `Regular-season wins only. Green follows the current ${tracker.seasonGames}-game win pace until the result is clinched. ${team ? `${remaining} games remaining.` : ''}`
      : 'Final regular-season Eastern Conference position decides the result.';
    const season = `${item.season - 1}–${String(item.season).slice(-2)}`;
    return `<article class="board-card"><div class="board-card-top"><span class="board-kicker">${escape(season)} · Season challenge</span><span class="board-status ${ahead ? 'board-ahead' : ''}">${escape(status)}</span></div><h2>${item.participants.map(escape).join(' <span class="board-versus">vs.</span> ')}</h2><p class="board-challenge">${escape(item.challenge)}</p><div class="board-sides">${item.participants.map((name,i) => `<div class="${ahead === name ? 'board-leading' : ''}"><b>${escape(name)}</b><span>${escape(item.sides[i])}</span></div>`).join('')}</div><div class="board-metrics">${metrics}</div><div class="board-prize"><span>On the line</span><strong>${escape(item.onTheLine)}</strong></div><p class="board-note">${escape(note)}</p><div class="board-update">${error ? escape(error) : data ? `ESPN · Checked ${escape(new Date(data.updatedAt).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} · Refreshes every 5 minutes` : 'Connecting to ESPN…'}</div></article>`;
  }
  function playerCard(item, data, error) {
    const gp = id => data?.players.find(p=>p.id===id)?.games;
    const g=gp('3032977'), e=gp('3059318'), l=gp('1966');
    const valid=[g,e,l].every(n=>Number.isInteger(n));
    const ahead=valid&&data.started ? g>e&&g>l ? 'Seth' : e>g||l>g ? 'Diaz' : null : null;
    const status=error?'Update unavailable':!data?'Loading games…':!data.started?'Awaiting season':!valid?'Games pending':ahead?`${ahead} ${data.final?'wins':'is ahead'}`:data.final?'Tied · result pending':'Tied';
    const season=`${item.season-1}–${String(item.season).slice(-2)}`;
    return `<article class="board-card"><div class="board-card-top"><span class="board-kicker">${escape(season)} · Season challenge</span><span class="board-status ${ahead?'board-ahead':''}">${escape(status)}</span></div><h2>${item.participants.map(escape).join(' <span class="board-versus">vs.</span> ')}</h2><p class="board-challenge">${escape(item.challenge)}</p><div class="board-sides">${item.participants.map((name,i)=>`<div class="${ahead===name?'board-leading':''}"><b>${escape(name)}</b><span>${escape(item.sides[i])}</span></div>`).join('')}</div><div class="board-metrics board-player-games">${[['Giannis',g],['Embiid',e],['LeBron',l]].map(([name,n])=>`<div><span>${name} · GP</span><b>${n??'—'}</b></div>`).join('')}</div><div class="board-prize"><span>On the line</span><strong>${escape(item.onTheLine)}</strong></div><p class="board-note">Regular-season games played only. Seth needs Giannis to finish ahead of both players; Diaz leads if either plays more than Giannis. Ties remain pending.</p><div class="board-update">${error?escape(error):data?`ESPN · Checked ${escape(new Date(data.updatedAt).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} · Refreshes every 5 minutes`:'Connecting to ESPN…'}</div></article>`;
  }
  function playoffCard(item) {
    const teams=item.tracker.teams;
    const rounds=['Missed playoffs','First round','Second round','Conference finals','NBA Finals','Champion'];
    const complete=teams.every(t=>Number.isInteger(t.finish)&&t.finish>=0&&t.finish<=5);
    const push=complete&&teams[0].finish===teams[1].finish;
    const winner=complete&&!push?teams[teams[0].finish>teams[1].finish?0:1].participant:null;
    const status=push?'Push':winner?`${winner} wins`:'Awaiting playoff results';
    return `<article class="board-card"><div class="board-card-top"><span class="board-kicker">${item.season-1}–${String(item.season).slice(-2)} · Playoff challenge</span><span class="board-status ${winner?'board-ahead':''}">${escape(status)}</span></div><h2>${item.participants.map(escape).join(' <span class="board-versus">vs.</span> ')}</h2><p class="board-challenge">${escape(item.challenge)}</p><div class="board-sides">${item.participants.map((name,i)=>`<div class="${winner===name?'board-leading':''}"><b>${escape(name)}</b><span>${escape(item.sides[i])}</span></div>`).join('')}</div><div class="board-metrics board-playoff-metrics">${teams.map(t=>`<div><span>${escape(t.name)}</span><b>${Number.isInteger(t.finish)?escape(rounds[t.finish]):'Pending'}</b></div>`).join('')}</div><div class="board-prize"><span>On the line</span><strong>${escape(item.onTheLine)}</strong></div><p class="board-note">The team that advances further wins. Both finish in the same round: push.</p><div class="board-update">Playoff finishes pending verification.</div></article>`;
  }
  async function loadH2H() {
    const get=async url=>{const r=await fetch(url,{cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw Error('ESPN unavailable');return d;};
    const current=await get('/api/scoreboard-matchups');
    const week=Math.min(18,current.currentPeriod);
    const ownerId=name=>{const matches=DB.Franchises.filter(f=>String(f.Current_Owner||'').trim().split(/\s+/)[0].toLowerCase()===name.toLowerCase());if(matches.length!==1)throw Error('Owner mapping unavailable');return Number(eTeamByF(matches[0].Franchise_ID).ESPN_Team_ID);};
    const ids=[ownerId('Seth'),ownerId('Tom')];
    if(ids.some(id=>!Number.isInteger(id)||id<=0)||ids[0]===ids[1])throw Error('Invalid team mapping');
    const scores=(rows,key)=>ids.map(id=>{const matches=rows.flatMap(m=>[m.home,m.away]).filter(t=>Number(t?.teamId)===id);if(matches.length!==1||matches[0][key]==null||!Number.isFinite(Number(matches[0][key])))throw Error('Score unavailable');return Math.round(Number(matches[0][key])*100)/100;});
    let wins=[0,0],ties=0;
    if(current.currentPeriod>10){
      const archive=await get('/api/espn-archive?season=2027&source=live');
      for(let w=10;w<=18&&w<current.currentPeriod;w++){
        const rows=archive.regularSeason.filter(m=>m.matchupPeriodId===w);
        if(rows.length!==5||rows.some(m=>!['HOME','AWAY','TIE'].includes(m.winner)))throw Error('Final results pending');
        const [a,b]=scores(rows,'score');if(a>b)wins[0]++;else if(b>a)wins[1]++;else ties++;
      }
    }
    const points=week<10?null:scores(week===current.period?current.matchups:(await get('/api/scoreboard-matchups?period='+week)).matchups,'totalPoints');
    let games=null,cap=null;
    if(week>=10){
      try{
        const [g,l]=await Promise.all([get('/api/scoreboard-games-used?period='+week),week===current.currentPeriod?get('/api/scoreboard-tipoff-tracker').catch(()=>null):null]);
        cap=Number(g.weeklyCap);
        if(!Number.isInteger(cap)||cap<=0||Number(g.period)!==week)throw Error('Invalid game limit');
        const inWeek=day=>Number(day)>=Number(g.matchupStartScoringPeriod)&&Number(day)<Number(g.nextMatchupStartScoringPeriod);
        const storageKey='dynastynba-2027-week'+week+'-gp-floor-v6';
        let floor={};try{floor=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};}catch(_){}
        games=ids.map(id=>{
          const team=g.teams.find(t=>Number(t.teamId)===id);
          if(!team||!Array.isArray(team.events))throw Error('Games unavailable');
          const finalized=team.events.filter(e=>e.playerId!=null&&inWeek(e.day)).map(e=>e.day+':'+e.playerId);
          const day=Number(l?.scoringPeriodId);
          const live=week===current.currentPeriod&&inWeek(day)?l?.teams?.find(t=>Number(t.teamId)===id):null;
          const active=(live?.candidates||[]).filter(p=>p.playerId!=null&&p.liveAppearanceCandidate&&p.nbaGameStarted&&Number(p.minutesPlayed)>0&&p.boxscoreDNP!==true&&p.identityMatch&&l.events?.some(e=>String(e.id)===String(p.eventId)&&e.started)).map(p=>day+':'+p.playerId);
          const prior=Array.isArray(floor[id]?.keys)?floor[id].keys:[];
          const retained=prior.filter(k=>typeof k==='string'&&inWeek(k.split(':')[0])&&Number(k.split(':')[0])>Number(g.through||0));
          const keys=[...new Set([...finalized,...active,...retained])];floor[id]={keys};return keys.length;
        });
        try{localStorage.setItem(storageKey,JSON.stringify(floor));}catch(_){}
      }catch(_){games=null;}
    }
    return {wins,ties,week,points,games,cap,ended:current.currentPeriod>18,updatedAt:Date.now()};
  }
  function h2hCard(item,data,error){
    const w=data?.wins, winner=w&&w[0]>=5?'Seth':w&&w[1]>=5?'Jake':null;
    const ahead=winner||(w&&w[0]!==w[1]?(w[0]>w[1]?'Seth':'Jake'):null);
    const status=error?'Update unavailable':!data?'Loading scores…':winner?winner+' wins':data.ended?'Push':data.week<10?'Awaiting Week 10':ahead?ahead+' is ahead':'Tied';
    const points=i=>data?.points?.[i]?.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})??'—';
    const gp=i=>data?.games?.[i]!=null&&data?.cap?data.games[i]+'/'+data.cap+' GP':'GP pending';
    return `<article class="board-card"><div class="board-card-top"><span class="board-kicker">2026–27 · Weeks 10–18</span><span class="board-status ${ahead?'board-ahead':''}">${escape(status)}</span></div><h2>Seth <span class="board-versus">vs.</span> Jake</h2><p class="board-challenge">${escape(item.challenge)}</p><div class="board-sides">${item.participants.map((name,i)=>`<div class="${ahead===name?'board-leading':''}"><b>${escape(name)}</b><span>${escape(item.sides[i])}</span></div>`).join('')}</div><div class="board-metrics"><div><span>Overall H2H · Seth–Tom</span><b>${w?w.join('–')+(data.ties?'–'+data.ties:''):'—'}</b></div><div><span>Week ${Math.max(10,data?.week||10)} · Seth</span><b>${points(0)}</b><span style="color:#8ecbff;margin-top:6px">${gp(0)}</span></div><div><span>Week ${Math.max(10,data?.week||10)} · Tom</span><b>${points(1)}</b><span style="color:#8ecbff;margin-top:6px">${gp(1)}</span></div></div><div class="board-prize"><span>On the line</span><strong>${escape(item.onTheLine)}</strong></div><p class="board-note">Higher weekly fantasy points earn one win, regardless of opponent. First to five wins.</p><div class="board-update">${error?escape(error):data?'ESPN · Checked '+escape(new Date(data.updatedAt).toLocaleString())+' · Refreshes every 5 minutes':'Connecting to ESPN…'}</div></article>`;
  }
  function renderCard(item,data,error) {
    if(item.tracker.type==='fantasy-h2h')return h2hCard(item,data,error);
    return item.tracker.type==='playoff-finish'?playoffCard(item):item.tracker.type==='player-games'?playerCard(item,data,error):card(item,data,error);
  }
  async function mount() {
    clearTimeout(refreshTimer);
    const root = document.getElementById('theBoard');
    if (!root) return;
    root.innerHTML = '<p class="board-note" role="status">Loading The Board…</p>';
    try {
      await loadItems();
      if (!root.isConnected) return;
      root.innerHTML = items.map(item => `<div data-board-id="${escape(item.id)}" data-board-season="${item.season}">${renderCard(item)}</div>`).join('') || '<p>No challenges on The Board yet.</p>';
      const h2h=items.find(i=>i.tracker.type==='fantasy-h2h');
      if(h2h){loadH2H().then(data=>{if(root.isConnected)root.querySelector('[data-board-id="'+h2h.id+'"]').innerHTML=h2hCard(h2h,data);}).catch(()=>{if(root.isConnected)root.querySelector('[data-board-id="'+h2h.id+'"]').innerHTML=h2hCard(h2h,null,'Live fantasy scores unavailable. Retrying automatically.');});}
      await Promise.all([...new Set(items.filter(i=>!['playoff-finish','fantasy-h2h'].includes(i.tracker.type)).map(i => `${i.season}:${i.tracker.type==='player-games'?'games':'standings'}`))].map(async key => {
        const [season,kind]=key.split(':');
        let data, error;
        try {
          const response = await fetch(`/api/board-${kind}?season=${season}`, {cache:'no-store'});
          data = await response.json();
          if (!response.ok || !data.ok) throw Error();
        } catch { data = null; error = 'Live standings unavailable. Retrying automatically in 5 minutes.'; }
        if (!root.isConnected) return;
        root.querySelectorAll(`[data-board-season="${season}"]`).forEach(el => {
          const item = items.find(i => i.id === el.dataset.boardId);
          if(!['playoff-finish','fantasy-h2h'].includes(item.tracker.type)&&(item.tracker.type==='player-games'?'games':'standings')===kind) el.innerHTML = renderCard(item, data, error);
        });
      }));
    } catch { if (root.isConnected) root.innerHTML = '<p class="board-note">The Board could not be loaded. Please reload to try again.</p>'; }
    if (root.isConnected) refreshTimer = setTimeout(mount, 300000);
  }
  window.DynastyBoard = {mount};
})();
