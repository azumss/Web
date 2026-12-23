const db=supabase.createClient(CONFIG.url,CONFIG.key);
let user=null,role=null,tab='Resources';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const say=t=>$('#msg').textContent=t;
async function q(p){const{data,error}=await p;if(error){say(error.message);throw error}return data}
const field=(n,l,type='text',req=true)=>type==='area'?`<textarea name="${n}" placeholder="${l}" aria-label="${l}" ${req?'required':''}></textarea>`:`<input name="${n}" type="${type}" placeholder="${l}" aria-label="${l}" ${req?'required':''}>`;
const pick=(n,a)=>`<select name="${n}" aria-label="${n}">${a.map(x=>`<option>${x}</option>`).join('')}</select>`;
const btn=(act,id,label)=>`<button data-act="${act}" data-id="${id}">${label}</button>`;
const form=(id,inner,label)=>`<form id="${id}">${inner}<button class="go">${label}</button></form>`;
const list=(rows,f,empty)=>rows.length?rows.map(r=>`<article>${f(r)}</article>`).join(''):`<p>${empty}</p>`;
const HR='id,title,body,area,status,response';

const views={
async Resources(){const r=await q(db.from('resources').select().eq('verified',true).order('name'));
 return `<h2>Verified resources</h2>`+list(r,x=>`<b>${esc(x.name)}</b> (${esc(x.type)})<br>${esc(x.contact)}, ${esc(x.area)}<br>${user?btn('flag','resource:'+x.id,'Report a problem'):''}`,'No verified resources yet.')
 +(user?'<h3>Suggest a resource</h3>'+form('resource',field('name','Name')+pick('type',['Helpline','Shelter','Legal aid','Medical','Safe location'])+field('contact','Phone or address')+field('area','Area'),'Send for verification'):'')},
async Account(){if(user){return `<p>${esc(user.email)} (${role})</p>${btn('out',0,'Sign out')}`}
 return '<h2>Sign in</h2>'+form('auth',field('email','Email','email')+field('password','Password (6+ characters)','password')+pick('mode',['Sign in','Create account']),'Continue')},
async Report(){const r=await q(db.from('reports').select().order('id',{ascending:false}));
 return '<h2>Report an incident</h2>'+form('report',pick('category',['Harassment','Stalking','Online abuse','Domestic violence','Other'])+field('details','What happened?','area')+pick('visibility',['private','moderators'])+'<label class="c"><input type="checkbox" name="anonymous" checked> Hide my identity from moderators</label><input type="file" name="file" accept=".jpg,.jpeg,.png,.pdf" aria-label="Evidence, 5 MB max"><small>Photos can carry location data, and file contents can identify you.</small>','Save report')
 +list(r,x=>`<b>${esc(x.category)}</b>: ${x.status}, ${x.visibility}<p>${esc(x.details)}</p>${btn('vis',x.id+':'+x.visibility,x.visibility==='private'?'Share with moderators':'Make private')} ${x.file_path?btn('file',x.id,'Open file'):''} ${btn('delr',x.id,'Delete')}`,'You have no reports.')},
async Plan(){const[c,p]=await Promise.all([q(db.from('contacts').select()),q(db.from('plans').select())]);
 return '<h2>Emergency plan</h2>'+form('plan',`<textarea name="plan" aria-label="Plan" placeholder="Safe place, what to take, code word">${esc(p[0]?.plan)}</textarea>`,'Save plan')+'<h3>Trusted contacts</h3>'+list(c,x=>`<b>${esc(x.name)}</b> ${esc(x.relation)} <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a> ${btn('delc',x.id,'Remove')}`,'Add someone you trust.')+form('contact',field('name','Name')+field('phone','Phone','tel')+field('relation','Relation','text',false),'Add contact')+btn('alert',c.length,'Run demo alert')},
async Community(){const r=await q(db.from('help_requests').select(HR).order('id',{ascending:false}));
 return '<h2>Community help</h2><p>Requests appear after a moderator approves them. Do not include names or exact addresses.</p>'+form('help',field('title','Title')+field('body','What help do you need?','area')+field('area','General area','text',false),'Send for review')+list(r,x=>`<b>${esc(x.title)}</b>: ${x.status}<p>${esc(x.body)}</p>${x.response?'<p>Response: '+esc(x.response)+'</p>':''}${btn('flag','help:'+x.id,'Report abuse')}`,'No requests yet.')},
async Privacy(){const[c,l]=await Promise.all([q(db.from('consents').select().order('id',{ascending:false})),q(db.from('access_logs').select().order('id',{ascending:false}).limit(50))]);
 return `<h2>Privacy</h2><p>We store what you submit so you can manage it. Moderators see only reports you share. Consent is required to file a report.</p><p>Consent: <b>${c[0]?.granted?'given':'not given'}</b></p>${btn('consent',c[0]?.granted?0:1,c[0]?.granted?'Withdraw consent':'I consent')}<h3>Consent history</h3>`+list(c,x=>`${x.granted?'Given':'Withdrawn'}, ${new Date(x.created_at).toLocaleString()}`,'No records.')+'<h3>Access log</h3>'+list(l,x=>`${esc(x.action)} ${x.action==='open_file'?'':esc(x.target)}, ${new Date(x.at).toLocaleString()}`,'No activity.')},
async Moderate(){const[rep,help,res,fl]=await Promise.all([q(db.rpc('staff_reports')),q(db.from('help_requests').select(HR).order('id')),q(db.from('resources').select().eq('verified',false)),q(db.from('flags').select().eq('resolved',false))]);
 const count=rep.reduce((a,x)=>(a[x.category]=(a[x.category]||0)+1,a),{});
 return `<h2>Moderation</h2><p>${rep.length} shared reports. ${Object.entries(count).map(([k,v])=>k+': '+v).join(', ')}</p><h3>Reports</h3>`+list(rep,x=>`<b>${x.category}</b> (${x.status}) from ${esc(x.reporter)}<p>${esc(x.details)}</p>${['reviewing','resolved'].map(s=>btn('rstat',x.id+':'+s,'Mark '+s)).join(' ')} ${x.has_file?btn('file',x.id,'Open file'):''}`,'Nothing shared.')
 +'<h3>Help requests</h3>'+list(help,x=>`<b>${esc(x.title)}</b> (${x.status})<p>${esc(x.body)}</p>${['open','in_progress','resolved','rejected'].map(s=>btn('hstat',x.id+':'+s,s)).join(' ')}`,'Queue is empty.')
 +'<h3>Resources to verify (admin)</h3>'+list(res,x=>`${esc(x.name)}, ${esc(x.contact)}, ${esc(x.area)} ${role==='admin'?btn('verify',x.id,'Verify')+btn('delres',x.id,'Reject'):''}`,'Nothing pending.')
 +'<h3>Abuse flags</h3>'+list(fl,x=>`${esc(x.target)}: ${esc(x.reason)} ${btn('unflag',x.id,'Resolve')}`,'No open flags.')}
};

async function render(){
 const{data}=await db.auth.getSession();user=data.session?.user||null;
 role=user?(await q(db.from('profiles').select('role').single())).role:null;
 const tabs=['Resources',...(user?['Report','Plan','Community','Privacy']:[]),...(['moderator','admin'].includes(role)?['Moderate']:[]),'Account'];
 if(!tabs.includes(tab))tab='Resources';
 $('#nav').innerHTML=tabs.map(t=>`<button data-tab="${t}" ${t===tab?'aria-current="page"':''}>${t}</button>`).join('');
 $('#view').innerHTML=await views[tab]();
}

document.addEventListener('submit',async e=>{e.preventDefault();say('');const id=e.target.id,fd=new FormData(e.target),v=Object.fromEntries(fd),b=e.submitter;b.disabled=true;
 try{
  if(id==='auth'){const c={email:v.email,password:v.password};const d=await q(v.mode==='Sign in'?db.auth.signInWithPassword(c):db.auth.signUp(c));if(!d.session)return say('Check your email to confirm, then sign in.');tab='Resources'}
  if(id==='resource')await q(db.from('resources').insert(v));
  if(id==='contact')await q(db.from('contacts').insert(v));
  if(id==='help')await q(db.from('help_requests').insert(v));
  if(id==='plan')await q(db.from('plans').upsert({user_id:user.id,plan:v.plan}));
  if(id==='report'){const f=fd.get('file');let path=null;
   const c=await q(db.from('consents').select().order('id',{ascending:false}).limit(1));
   if(!c[0]?.granted)return say('Give consent on the Privacy tab first.');
   if(f.size){path=crypto.randomUUID();await q(db.storage.from('evidence').upload(path,f,{contentType:f.type}))}
   await q(db.from('reports').insert({category:v.category,details:v.details,visibility:v.visibility,anonymous:!!v.anonymous,file_path:path}))}
  await render();say('Saved.');
 }catch(err){say(err.message)}finally{b.disabled=false}
});

document.addEventListener('click',async e=>{const b=e.target.closest('button[data-tab],button[data-act]');if(!b)return;say('');
 if(b.dataset.tab){tab=b.dataset.tab;return render()}
 const{act,id}=b.dataset,[a,s]=id.split(':');
 const up=(t,o)=>q(db.from(t).update(o).eq('id',a));
 const del=t=>q(db.from(t).delete().eq('id',a));
 if(act==='out')await db.auth.signOut();
 if(act==='flag'){const reason=prompt('What is wrong?');if(!reason)return;await q(db.from('flags').insert({target:id,reason}))}
 if(act==='vis')await up('reports',{visibility:s==='private'?'moderators':'private'});
 if(act==='delr'){if(!confirm('Delete this report?'))return;const r=await q(db.from('reports').select('file_path').eq('id',a).single());if(r.file_path)await q(db.storage.from('evidence').remove([r.file_path]));await del('reports')}
 if(act==='file'){const path=await q(db.rpc('open_file',{rid:a}));const d=await q(db.storage.from('evidence').createSignedUrl(path,60,{download:true}));location.href=d.signedUrl;return}
 if(act==='delc')await del('contacts');
 if(act==='alert'){await q(db.rpc('demo_alert'));return say(`Demo only: ${a} contact(s) would be alerted. Nothing was sent.`)}
 if(act==='consent')await q(db.from('consents').insert({granted:a==='1'}));
 if(act==='rstat')await q(db.rpc('set_report_status',{rid:a,s}));
 if(act==='hstat'){const response=prompt('Response note (optional)');await up('help_requests',response?{status:s,response}:{status:s})}
 if(act==='verify')await up('resources',{verified:true});
 if(act==='delres')await del('resources');
 if(act==='unflag')await up('flags',{resolved:true});
 render();
});
render();
