const STORE_KEY = 'atw_v61_state';
const USER_KEY = 'atw_v61_user';
const MAX_TEAM = 4;
let addMode = 'email';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2,7)}`;
const now = () => new Date().toISOString();

let authConfig = { demoFallback:true };
let user = null;
let activeTab = 'project';
let state = defaultState();

function defaultState(){
  return {
    workspace: { id:'ws_local', name:'', purpose:'', createdAt:null, updatedAt:null },
    team: [],
    project: null,
    objects: [],
    links: [],
    collectionPlan: [],
    incomingItems: [],
    evidenceLinks: [],
    assessment: null,
    savedViews: [],
    bobSuggestions: [],
    audit: []
  };
}
function save(){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
function load(){
  try { state = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || defaultState(); }
  catch { state = defaultState(); }
}
function saveUser(){ localStorage.setItem(USER_KEY, JSON.stringify(user)); }
function loadUser(){
  try { user = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); }
  catch { user = null; }
}
function log(action, target, detail=''){
  state.audit.unshift({ id:uid('log'), at:now(), user:user?.email || 'unknown', action, target, detail });
  state.audit = state.audit.slice(0,300);
  save();
}
function ensureOwner(){
  if (!user) return;
  if (!state.team.length) {
    state.team.push({ id:uid('tm'), memberType:'human', email:user.email, displayName:user.email, role:'Owner', status:'active', userId:user.id, joinedAt:now() });
    log('created', 'team', 'Owner initialized');
  }
}
function isOwner(){ return state.team.find((m)=>m.email===user?.email)?.role === 'Owner'; }

async function loadAuthConfig(){
  try { authConfig = await fetch('/api/auth/config').then((r)=>r.json()); }
  catch { authConfig = { demoFallback:true }; }
  const msg = authConfig.demoFallback ? 'OAuth keys are not configured. Use local demo login, or add SUPABASE_URL and SUPABASE_ANON_KEY in Vercel.' : 'Supabase OAuth is configured. Google and LinkedIn buttons will start provider login.';
  $('authProviderNotice').textContent = msg;
}
async function socialLogin(provider){
  if (!authConfig.supabaseUrl || !authConfig.supabaseAnonKey || !window.supabase) {
    $('authProviderNotice').textContent = 'OAuth is not configured yet. Use demo login or add Supabase environment variables.';
    return;
  }
  const client = window.supabase.createClient(authConfig.supabaseUrl, authConfig.supabaseAnonKey);
  const { error } = await client.auth.signInWithOAuth({ provider, options:{ redirectTo: `${location.origin}/dashboard` } });
  if (error) $('authProviderNotice').textContent = error.message;
}
async function hydrateSupabaseSession(){
  if (!authConfig.supabaseUrl || !authConfig.supabaseAnonKey || !window.supabase) return false;
  const client = window.supabase.createClient(authConfig.supabaseUrl, authConfig.supabaseAnonKey);
  const { data } = await client.auth.getSession();
  if (data?.session?.user) {
    const su = data.session.user;
    user = { id:su.id, email:su.email || 'oauth-user', provider:'supabase', name:su.user_metadata?.name || su.email };
    saveUser();
    return true;
  }
  return false;
}
function demoLogin(){
  const email = $('demoEmail').value.trim() || 'owner@example.com';
  user = { id:`demo_${email}`, email, provider:'demo', name:email.split('@')[0] };
  saveUser();
  startWorkspace();
}
function logout(){ localStorage.removeItem(USER_KEY); user=null; renderAuthGate(); }
function renderAuthGate(){
  $('authScreen').classList.toggle('hidden', !!user);
  $('workspaceScreen').classList.toggle('hidden', !user);
  if (user) startWorkspace();
}
function startWorkspace(){
  ensureOwner();
  $('currentUserChip').textContent = `${user.email} · ${state.team.find((m)=>m.email===user.email)?.role || 'User'}`;
  renderAll();
}

function setTab(tab){
  activeTab = tab;
  document.querySelectorAll('.tab').forEach((b)=>b.classList.toggle('active', b.dataset.tab===tab));
  document.querySelectorAll('.tab-panel').forEach((p)=>p.classList.toggle('active', p.id===`${tab}Tab`));
}


const PUBLIC_TRADECRAFT_SOURCES = [
  { id:'ATP 2-01.3', title:'U.S. Army ATP 2-01.3 Intelligence Preparation of the Battlefield', url:'https://home.army.mil/wood/application/files/8915/5751/8365/ATP_2-01.3_Intelligence_Preparation_of_the_Battlefield.pdf', use:'IPB steps, operational environment, indicators, NAI and requirements logic.' },
  { id:'JP 2-0', title:'Joint Publication 2-0 Joint Intelligence', url:'https://irp.fas.org/doddir/dod/jp2_0.pdf', use:'Joint intelligence process, requirements, collection, processing, analysis and dissemination cycle.' },
  { id:'CIA Tradecraft Primer', title:'CIA Center for the Study of Intelligence: A Tradecraft Primer', url:'https://www.cia.gov/resources/csi/books-monographs/a-tradecraft-primer/', use:'Structured analytic techniques, challenge mindset, assumptions, alternatives and evidence discipline.' },
  { id:'SAT taxonomy', title:'Structured Analytic Techniques taxonomy and technique selection', url:'https://doi.org/10.33119/JMFS.2017.30.7', use:'General analytic workflow and structured technique selection for non-military domains.' }
];

const DOCTRINE_PATTERNS = {
  coreQuestion: { sequence:1, principle:'Start with a decision-relevant question or tasking. The question defines the scope, time horizon and expected output.', quality:['decision-relevant','bounded by actor/area/time','answerable by evidence','supports warning, risk or assessment output'] },
  ccir: { sequence:2, principle:'Translate the question into critical information requirements: what must be known to answer or decide.', quality:['critical to decision','not just interesting','time sensitive','can be decomposed into PIRs'] },
  pir: { sequence:3, principle:'Break each critical requirement into priority information requirements that can be answered by analysis.', quality:['specific','answerable','linked to CCIR','separates capability, intent, activity, vulnerability or trigger'] },
  indicator: { sequence:4, principle:'Define observable indicators that would confirm, refute or change a PIR.', quality:['observable','directional','not circular','has benign alternatives'] },
  sir: { sequence:5, principle:'Turn indicators into specific information requirements: exact information needed, where, by when and why.', quality:['specific collectable information','has LTIOV or time value','has evidence criteria','linked to indicator or PIR'] },
  nai: { sequence:6, principle:'Use an NAI or area of interest when the requirement has a geographic or network/location dimension.', quality:['clear boundary or location','linked to SIR/PIR','monitoring purpose','time relevance'] },
  incoming: { sequence:7, principle:'Incoming information is triaged, exploited, linked to the model and either accepted, rejected, or kept as context.', quality:['source noted','time noted','content summarized','linked to requirement or marked no-match'] },
  assessment: { sequence:8, principle:'Assessment states the judgement, confidence, evidence basis, information gaps and what would change the conclusion.', quality:['explicit judgement','confidence level','evidence trace','alternative explanations','change indicators'] }
};

const PERMISSION_MODELS = {
  Conservative: { label:'Conservative', behavior:'Suggest only. Never create objects automatically. Opens the relevant form and explains what a human should add.' },
  Balanced: { label:'Balanced', behavior:'Prepare draft content and links. A human applies them with Accept / apply.' },
  'Autonomous draft': { label:'Autonomous draft', behavior:'Create draft objects or draft links for human review. Final approval and dissemination stay with the team.' }
};

const BOB_TYPES = {
  admin: {
    name: 'AdminBob',
    html: 'AdminBo<s>t</s>b',
    role: 'Workspace Admin Assistant',
    short: 'Guides setup, field order and form completion.',
    trainedFrom: ['JP 2-0','ATP 2-01.3','CIA Tradecraft Primer'],
    behaviorModel: 'workflow-coach',
    description: 'AdminBob helps the team fill the workspace in the right order: workspace, project, core question, supported decision, model objects, incoming information and assessment. He watches empty fields and suggests what should be added next.'
  },
  builder: {
    name: 'BuilderBob',
    html: 'BuilderBo<s>t</s>b',
    role: 'Model Builder',
    short: 'Builds the requirements model from the core question.',
    trainedFrom: ['ATP 2-01.3','JP 2-0','SAT taxonomy'],
    behaviorModel: 'requirements-decomposition',
    description: 'BuilderBob helps turn a question or tasking into a structured model by suggesting critical requirements, PIRs, indicators, SIRs and NAIs. He is trained on public doctrine patterns for requirements decomposition, IPB-style indicator logic and structured analytic modelling.'
  },
  evidence: {
    name: 'EvidenceBob',
    html: 'EvidenceBo<s>t</s>b',
    role: 'Evidence & Collection',
    short: 'Finds information gaps and weak evidence links.',
    trainedFrom: ['JP 2-0','ATP 2-01.3','CIA Tradecraft Primer'],
    behaviorModel: 'evidence-gap-triage',
    description: 'EvidenceBob looks for unanswered SIRs, incoming items without links, pending evidence suggestions, weak evidence chains and collection-plan gaps. He helps the team decide what to collect, link, accept, reject or review next.'
  },
  challenge: {
    name: 'ChallengeBob',
    html: 'ChallengeBo<s>t</s>b',
    role: 'Assessment Challenge',
    short: 'Challenges confidence and warning logic.',
    trainedFrom: ['CIA Tradecraft Primer','SAT taxonomy','JP 2-0'],
    behaviorModel: 'analytic-challenge',
    description: 'ChallengeBob applies structured analytic challenge: assumptions, alternatives, confidence discipline, evidence sufficiency and warning thresholds. He looks for overconfidence, missing alternatives, unsupported conclusions and unclear change drivers.'
  }
};

function bobType(type){ return BOB_TYPES[type] || BOB_TYPES.admin; }
function bobDisplay(member){
  if (member.memberType !== 'bob') return esc(member.displayName || member.email || 'Human member');
  return bobType(member.bobType).html;
}
function bobPlain(member){
  if (member.memberType !== 'bob') return member.displayName || member.email || 'Human member';
  return bobType(member.bobType).name;
}
function activeBobs(){ return state.team.filter((m)=>m.memberType==='bob'); }
function canBobDraft(member){ return ['Balanced','Autonomous draft'].includes(member.mode); }
function setAddMode(mode){
  addMode = mode;
  $('humanInviteForm').classList.toggle('hidden', mode !== 'email');
  $('bobInviteForm').classList.toggle('hidden', mode !== 'bob');
  $('addEmailModeBtn').classList.toggle('active', mode === 'email');
  $('addBobModeBtn').classList.toggle('active', mode === 'bob');
  renderBobDescription();
}
function renderBobDescription(){
  if (!$('bobDescription')) return;
  const type = $('bobType')?.value || 'builder';
  const mode = $('bobMode')?.value || 'Conservative';
  const b = bobType(type);
  const permissions = PERMISSION_MODELS[mode]?.behavior || PERMISSION_MODELS.Conservative.behavior;
  const trained = (b.trainedFrom || []).join(', ');
  $('bobDescription').innerHTML = `<b>${b.html}</b><br>${esc(b.description)}<br><span class="muted small"><b>Knowledge base:</b> ${esc(trained)}<br><b>Permission model:</b> ${esc(permissions)}</span>`;
}
function makeBobSuggestion(bob, type, target, title, recommendation, reason, draft={}){
  return { id:uid('bobrec'), bobMemberId:bob.id, bobType:bob.bobType, bobName:bobPlain(bob), mode:bob.mode, type, target, title, recommendation, reason, draft, confidence:draft.confidence || 'Medium', status:'open', createdAt:now(), createdBy:bobPlain(bob) };
}
function createWorkflowDraft(kind){
  const q = state.project?.coreQuestion || 'What does the team need to know, by when, and for which decision?';
  if (kind === 'ccir') return { objectType:'ccir', title:'Critical information requirement', description:`What critical information must be known to answer: ${q}`, keywords:'decision, critical, warning, risk', ltiov:'24h', confidence:'Medium' };
  if (kind === 'pir') return { objectType:'pir', title:'Priority information requirement', description:'What must be known about actor capability, intent, activity, trigger, vulnerability or risk driver?', keywords:'capability, intent, activity, trigger, risk', ltiov:'24h', confidence:'Medium' };
  if (kind === 'indicator') return { objectType:'indicator', title:'Observable indicator', description:'What observable sign would confirm, refute or change this requirement? Include benign alternatives.', keywords:'movement, signal, change, anomaly, activity', confidence:'Medium' };
  if (kind === 'sir') return { objectType:'sir', title:'Specific information requirement', description:'What exact information is needed, from what source or area, by when, and what counts as sufficient evidence?', keywords:'report, observation, confirmation, source', ltiov:'24h', confidence:'Medium' };
  if (kind === 'nai') return { objectType:'nai', title:'Area of interest', description:'What geographic or logical area should be monitored to answer this SIR or PIR?', keywords:'area, location, route, facility, network', confidence:'Medium' };
  return {};
}
function doctrineReason(patternKey){
  const p = DOCTRINE_PATTERNS[patternKey];
  if (!p) return 'This follows the trained Bob workflow model.';
  return `${p.principle} Quality checks: ${p.quality.join('; ')}.`;
}
function generateBobSuggestions(){
  const bobs = activeBobs();
  const suggestions = [];
  if (!bobs.length) {
    state.bobSuggestions.unshift({ id:uid('bobrec'), bobName:'System', mode:'-', type:'setup', target:'Team', title:'Add a Bob to the team first', recommendation:'Bobs are normal team members. Use Team → Add Bob, choose AdminBob(b), BuilderBob(b), EvidenceBob(b) or ChallengeBob(b), then ask again.', reason:'No active Bob team member exists in this workspace yet.', confidence:'High', status:'open', createdAt:now(), createdBy:'System' });
    log('ran','Bobs','No Bobs in team');
    save(); renderAll(); setTab('bob'); return;
  }
  const objectsByType = (t)=>state.objects.filter((o)=>o.type===t);
  const children = (id, type)=>childrenOf(id).filter((o)=>!type || o.type===type);
  bobs.forEach((bob)=>{
    if (bob.bobType === 'admin') {
      if (!state.workspace.name) suggestions.push(makeBobSuggestion(bob,'admin setup','Workspace','Name the workspace','Give the workspace a short operational name that explains what this team is working on.','AdminBob workflow step 1: create a clear workspace container before adding projects.', { workspacePatch:{ name:'Assessment workspace', purpose:'A shared workspace for the team to answer a defined question, manage information requirements, link evidence and produce assessments.' } }));
      if (!state.workspace.purpose) suggestions.push(makeBobSuggestion(bob,'admin setup','Workspace','Add workspace purpose','State why this workspace exists and what kind of questions the team will answer.','A purpose statement prevents the model from becoming a generic data dump.', { workspacePatch:{ purpose:'Define, collect, analyze, assess and refine information requirements for the team project.' } }));
      if (!state.project) suggestions.push(makeBobSuggestion(bob,'admin setup','Project','Create the first project / case','Start with one project and one core question. Everything else should be tied to that need.','The trained workflow starts from question / tasking, not from random indicators.', { projectPatch:{ name:'Untitled assessment project', type:'Warning', coreQuestion:'What question or tasking is this team trying to answer?', supportedDecision:'What decision, warning, risk action or report will this assessment support?' } }));
      if (state.project && !state.project.coreQuestion) suggestions.push(makeBobSuggestion(bob,'admin setup','Core question','Write the core question','Use one clear question with actor, area, timeframe and decision relevance where possible.','A weak or missing core question breaks the CCIR/PIR/SIR chain.', { fieldFocus:'coreQuestion', value:'Is the situation changing in a way that requires a warning, decision, risk response or further collection?' }));
      if (state.project && !state.project.supportedDecision) suggestions.push(makeBobSuggestion(bob,'admin setup','Supported decision','Define the supported decision','Explain who will use the assessment and what action it supports.','Requirements should be decision-relevant rather than merely interesting.', { fieldFocus:'supportedDecision', value:'This assessment supports a warning, risk decision, prioritization of collection, or reporting action.' }));
    }
    if (bob.bobType === 'builder') {
      if (!state.project || !state.project.coreQuestion) {
        suggestions.push(makeBobSuggestion(bob,'model gap','Project','Define the core question first','Create or refine the core question / tasking before building CCIRs or PIRs.',doctrineReason('coreQuestion')));
      }
      if (state.project && !objectsByType('ccir').length) {
        suggestions.push(makeBobSuggestion(bob,'model gap','CCIR','Add the first critical information requirement','Create at least one CCIR / Critical Information Requirement linked to the decision or warning this project supports.',doctrineReason('ccir'), createWorkflowDraft('ccir')));
      }
      objectsByType('ccir').forEach((ccir)=>{
        if (!children(ccir.id,'pir').length) suggestions.push(makeBobSuggestion(bob,'model gap',ccir.id,`Add PIRs under ${ccir.title}`,'Create one or more PIRs that break this critical requirement into answerable information requirements.',doctrineReason('pir'), { ...createWorkflowDraft('pir'), parentId:ccir.id }));
      });
      objectsByType('pir').forEach((pir)=>{
        if (!children(pir.id,'indicator').length) suggestions.push(makeBobSuggestion(bob,'model gap',pir.id,`Add indicators under ${pir.title}`,'Add observable indicators that could confirm or refute this PIR.',doctrineReason('indicator'), { ...createWorkflowDraft('indicator'), parentId:pir.id }));
      });
      objectsByType('indicator').forEach((ind)=>{
        if (!children(ind.id,'sir').length) suggestions.push(makeBobSuggestion(bob,'model gap',ind.id,`Add SIRs under ${ind.title}`,'Add specific information requirements that define exactly what the team needs to collect or receive.',doctrineReason('sir'), { ...createWorkflowDraft('sir'), parentId:ind.id }));
      });
      objectsByType('sir').forEach((sir)=>{
        if (!children(sir.id,'nai').length) suggestions.push(makeBobSuggestion(bob,'model gap',sir.id,`Consider an NAI for ${sir.title}`,'If this requirement has a geographic or network/location dimension, add an NAI / Area of Interest.',doctrineReason('nai'), { ...createWorkflowDraft('nai'), parentId:sir.id }));
      });
    }
    if (bob.bobType === 'evidence') {
      state.incomingItems.forEach((it)=>{
        const links = state.evidenceLinks.filter((l)=>l.itemId===it.id);
        if (!links.length) suggestions.push(makeBobSuggestion(bob,'evidence gap',it.id,`Review unlinked item: ${it.title}`,'This incoming item has no model links. Review it manually or add matching keywords to relevant model objects.',doctrineReason('incoming')));
      });
      objectsByType('sir').forEach((sir)=>{
        const accepted = state.evidenceLinks.some((l)=>l.objectId===sir.id && l.status==='accepted');
        if (!accepted) suggestions.push(makeBobSuggestion(bob,'collection gap',sir.id,`SIR unanswered: ${sir.title}`,'Collect, ingest or link information against this SIR, or mark it as not relevant.',doctrineReason('sir')));
      });
      const pending = state.evidenceLinks.filter((l)=>l.status==='system-suggested').length;
      if (pending) suggestions.push(makeBobSuggestion(bob,'review queue','Evidence links',`${pending} evidence links need review`,'Accept or reject system-suggested evidence links so the assessment trace reflects team judgement.','Pending links do not yet count as accepted evidence. EvidenceBob flags these for human review.'));
    }
    if (bob.bobType === 'challenge') {
      const accepted = state.evidenceLinks.filter((l)=>l.status==='accepted').length;
      const unanswered = objectsByType('sir').filter((sir)=>!state.evidenceLinks.some((l)=>l.objectId===sir.id && l.status==='accepted')).length;
      if (state.assessment && ['High','Critical'].includes(state.assessment.level) && accepted < 3) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Challenge high warning level','The current assessment is high or critical, but accepted evidence is limited. Review whether confidence or level should be adjusted.','ChallengeBob uses structured analytic challenge: strong conclusions require traceable evidence and alternatives review.'));
      if (state.assessment && state.assessment.confidence === 'High' && unanswered > 0) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Challenge high confidence','High confidence is set while some SIRs remain unanswered. Explain why unanswered gaps do not affect the conclusion, or reduce confidence.','Unanswered requirements can hide alternative explanations.'));
      if (state.assessment && !state.assessment.changeDrivers) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Add change drivers','Define what would change the assessment.','Good assessments state what would raise, lower or invalidate the judgement.'));
      if (!state.assessment) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Create an initial assessment','Write an initial Not assessed / Monitoring judgement even if the model is incomplete.',doctrineReason('assessment')));
    }
  });
  if (!suggestions.length) {
    suggestions.push({ id:uid('bobrec'), bobName:'System', mode:'-', type:'status', target:'Workspace', title:'No immediate Bob gaps found', recommendation:'The current workspace has no obvious rule-based Bob gaps. Continue adding information or ask Bobs again after the model changes.', reason:'All active Bob behavior models ran without triggering a gap.', confidence:'Medium', status:'open', createdAt:now(), createdBy:'System' });
  }
  state.bobSuggestions = suggestions.concat(state.bobSuggestions.filter((s)=>s.status!=='open')).slice(0,300);
  log('ran','Bobs',`${suggestions.length} trained suggestions generated`);
  save();
  renderAll();
  setTab('bob');
}


function createBobDraftObject(draft, bobName){
  const type = draft.objectType;
  const obj = {
    id: uid(type),
    type,
    title: draft.title || `${type.toUpperCase()} draft`,
    description: draft.description || '',
    priority: draft.priority || 'Medium',
    keywords: Array.isArray(draft.keywords) ? draft.keywords : String(draft.keywords || '').split(',').map((x)=>x.trim()).filter(Boolean),
    ltiov: draft.ltiov || '',
    status: 'draft',
    createdBy: bobName,
    createdAt: now(),
    updatedAt: now(),
    source: 'bob-draft'
  };
  state.objects.push(obj);
  if (draft.parentId) {
    state.links.push({ id:uid('lnk'), from:draft.parentId, to:obj.id, type:'has-child', createdAt:now(), createdBy:bobName, source:'bob-draft' });
  }
  return obj;
}
function acceptBobSuggestion(suggestionId){
  const r = state.bobSuggestions.find((x)=>x.id===suggestionId);
  if (!r) return;
  if (r.status !== 'open' && r.status !== 'draft-used') return;

  if (r.draft?.workspacePatch && ['Balanced','Autonomous draft'].includes(r.mode)) {
    state.workspace = { ...state.workspace, ...r.draft.workspacePatch, updatedAt:now(), createdAt:state.workspace.createdAt || now() };
    r.status = 'applied-draft'; r.reviewedBy = user.email; r.reviewedAt = now();
    log('applied Bob draft','workspace',`${r.bobName}: ${r.title}`);
    save(); renderAll(); return;
  }
  if (r.draft?.projectPatch && ['Balanced','Autonomous draft'].includes(r.mode)) {
    state.project = { id:state.project?.id || uid('prj'), ...(state.project || {}), ...r.draft.projectPatch, updatedBy:user.email, updatedAt:now(), createdAt:state.project?.createdAt || now() };
    r.status = 'applied-draft'; r.reviewedBy = user.email; r.reviewedAt = now();
    log('applied Bob draft','project',`${r.bobName}: ${r.title}`);
    save(); renderAll(); setTab('project'); return;
  }
  if (r.draft?.fieldFocus && ['Balanced','Autonomous draft'].includes(r.mode)) {
    const el = $(r.draft.fieldFocus);
    if (el) el.value = r.draft.value || '';
    r.status = 'draft-used'; r.reviewedBy = user.email; r.reviewedAt = now();
    log('filled field draft','Bob suggestion',`${r.bobName}: ${r.draft.fieldFocus}`);
    save(); renderAll(); setTab('project'); return;
  }
  if (r.draft?.objectType && ['Balanced','Autonomous draft'].includes(r.mode)) {
    const obj = createBobDraftObject(r.draft, r.bobName);
    r.status = 'applied-draft';
    r.appliedObjectId = obj.id;
    r.reviewedBy = user.email;
    r.reviewedAt = now();
    log('applied Bob draft', 'model object', `${r.bobName}: ${label(obj)}`);
    save();
    renderAll();
    setTab('model');
    return;
  }

  if ((r.draft?.objectType || r.draft?.workspacePatch || r.draft?.projectPatch || r.draft?.fieldFocus) && r.mode === 'Conservative') {
    r.status = 'accepted-needs-human-action';
    r.reviewedBy = user.email;
    r.reviewedAt = now();
    log('accepted', 'Bob suggestion', `${r.title}; human action required`);
    save();
    applyBobDraft(suggestionId);
    return;
  }

  r.status = 'accepted';
  r.reviewedBy = user.email;
  r.reviewedAt = now();
  log('accepted','Bob suggestion',r.title);
  save();
  renderAll();
}
function rejectBobSuggestion(suggestionId){
  const r = state.bobSuggestions.find((x)=>x.id===suggestionId);
  if (!r) return;
  r.status = 'rejected';
  r.reviewedBy = user.email;
  r.reviewedAt = now();
  log('rejected','Bob suggestion',r.title);
  save();
  renderBobSuggestions();
  renderAudit();
}

function applyBobDraft(suggestionId){
  const s = state.bobSuggestions.find((x)=>x.id===suggestionId);
  if (!s) return;
  if (s.draft?.workspacePatch) { setTab('project'); $('workspaceName').value = s.draft.workspacePatch.name || $('workspaceName').value; $('workspacePurpose').value = s.draft.workspacePatch.purpose || $('workspacePurpose').value; }
  else if (s.draft?.projectPatch) { setTab('project'); $('projectName').value = s.draft.projectPatch.name || $('projectName').value; $('projectType').value = s.draft.projectPatch.type || $('projectType').value; $('coreQuestion').value = s.draft.projectPatch.coreQuestion || $('coreQuestion').value; $('supportedDecision').value = s.draft.projectPatch.supportedDecision || $('supportedDecision').value; }
  else if (s.draft?.fieldFocus) { setTab('project'); const el = $(s.draft.fieldFocus); if (el) { el.value = s.draft.value || ''; el.focus(); } }
  else if (s.draft?.objectType) {
    setTab('model');
    $('objectType').value = s.draft.objectType;
    renderParentOptions();
    if (s.draft.parentId) $('parentObject').value = s.draft.parentId;
    $('objectTitle').value = s.draft.title || '';
    $('objectDescription').value = s.draft.description || '';
    $('objectPriority').value = s.draft.priority || 'Medium';
    $('objectKeywords').value = Array.isArray(s.draft.keywords) ? s.draft.keywords.join(', ') : (s.draft.keywords || '');
    $('objectLtiov').value = s.draft.ltiov || '';
  } else {
    setTab(s.target==='Assessment'?'assessment':s.type.includes('evidence')?'incoming':'model');
  }
  if (s.status === 'open') s.status = 'draft-used';
  s.reviewedBy = user.email;
  s.reviewedAt = now();
  log('used draft','Bob suggestion',s.title);
  save();
  renderBobSuggestions();
}

const FIELD_SEQUENCE = ['workspaceName','workspacePurpose','projectName','projectType','coreQuestion','supportedDecision','objectType','parentObject','objectTitle','objectDescription','objectKeywords','objectLtiov','incomingTitle','incomingSource','incomingContent','assessmentLevel','assessmentConfidence','assessmentJudgement','assessmentChange'];
let activeCoach = null;
function matchingCoachBob(fieldId){
  const bobs = activeBobs();
  if (!bobs.length) return null;
  const admin = bobs.find((b)=>b.bobType==='admin');
  if (['workspaceName','workspacePurpose','projectName','projectType','coreQuestion','supportedDecision'].includes(fieldId)) return admin || bobs[0];
  if (['objectType','parentObject','objectTitle','objectDescription','objectKeywords','objectLtiov'].includes(fieldId)) return bobs.find((b)=>b.bobType==='builder') || admin;
  if (['incomingTitle','incomingSource','incomingContent'].includes(fieldId)) return bobs.find((b)=>b.bobType==='evidence') || admin;
  if (['assessmentLevel','assessmentConfidence','assessmentJudgement','assessmentChange'].includes(fieldId)) return bobs.find((b)=>b.bobType==='challenge') || admin;
  return admin || bobs[0];
}
function fieldAdvice(fieldId){
  const type = $('objectType')?.value || 'ccir';
  const projectName = state.project?.name || $('projectName')?.value || 'this project';
  const parent = $('parentObject')?.selectedOptions?.[0]?.textContent || 'the selected parent';
  const objectDrafts = {
    ccir: { title:'Critical information requirement', desc:'What critical information must the team know to answer the core question or support the decision?', keywords:'decision, critical, warning, risk, trigger' },
    pir: { title:'Priority information requirement', desc:'What specific question must be answered to satisfy the parent CCIR?', keywords:'capability, intent, activity, timeline, trigger' },
    indicator: { title:'Observable indicator', desc:'What observable sign would confirm, refute or change the answer to the PIR? Include possible benign explanations.', keywords:'movement, signal, anomaly, posture, change' },
    sir: { title:'Specific information requirement', desc:'What exact information is needed, from what source or area, by when, and what will count as sufficient evidence?', keywords:'observation, report, confirmation, source, location' },
    nai: { title:'Area of interest', desc:'Where should the team monitor or look for this information? Define the area, route, facility, network or logical space.', keywords:'area, route, facility, location, network' }
  };
  const od = objectDrafts[type] || objectDrafts.ccir;
  const map = {
    workspaceName: { step:1, title:'Name the workspace', value:'Analyst team workspace', body:'Use a short name that a team member will recognize later. Avoid over-specific names if several projects may live here.' },
    workspacePurpose: { step:2, title:'Define workspace purpose', value:'Shared workspace for defining questions, building information requirements, linking evidence, producing assessments and refining the model.', body:DOCTRINE_PATTERNS.coreQuestion.principle },
    projectName: { step:3, title:'Name the project / case', value:'New assessment project', body:'The project is the case your team will answer. Name it around the issue, risk or warning problem.' },
    projectType: { step:4, title:'Choose project type', value:'Warning', body:'Choose Warning for escalation/change detection, Risk Mapping for likelihood-impact work, or Information Collection / Assessment for requirements-driven analysis.' },
    coreQuestion: { step:5, title:'Write the core question', value:`What does the team need to know about ${projectName}, by when, and for which decision?`, body:DOCTRINE_PATTERNS.coreQuestion.principle },
    supportedDecision: { step:6, title:'Define supported decision', value:'This assessment supports a warning, risk decision, collection priority, leadership brief or report.', body:'This prevents the model from collecting interesting but non-decision-relevant information.' },
    objectType: { step:7, title:'Select object type', value:type, body:'Recommended order is CCIR → PIR → Indicator → SIR → NAI. Add NAI only where geography, route, facility or network matters.' },
    parentObject: { step:8, title:'Choose parent object', value:'', body:`Attach this object to ${parent}. Parent-child links are what make the model auditable.` },
    objectTitle: { step:9, title:`Title the ${type.toUpperCase()}`, value:od.title, body:`Keep it short. The title should explain the requirement before anyone reads the description.` },
    objectDescription: { step:10, title:`Describe the ${type.toUpperCase()}`, value:od.desc, body:DOCTRINE_PATTERNS[type]?.principle || 'Describe exactly what this object is meant to answer or observe.' },
    objectKeywords: { step:11, title:'Add matching keywords', value:od.keywords, body:'Keywords are used by the first-pass linking engine. Add actor, place, event, object and activity terms.' },
    objectLtiov: { step:12, title:'Add LTIOV / time value', value:type==='indicator'?'':(type==='nai'?'7 days':'24h'), body:'Use time value when information becomes less useful after a deadline.' },
    incomingTitle: { step:13, title:'Summarize incoming item', value:'Incoming information item', body:'Use one line: event or claim + actor/place/time when available.' },
    incomingSource: { step:14, title:'Name the source', value:'manual entry', body:'Source identity is required for evidence trace and confidence review.' },
    incomingContent: { step:15, title:'Paste or summarize content', value:'Who/what/where/when/source confidence/why it may matter.', body:'EvidenceBob will auto-link against titles and keywords, but a human must accept or reject links.' },
    assessmentLevel: { step:16, title:'Set assessment level', value:'Monitoring', body:'Choose a level that matches evidence strength, information gaps and confidence.' },
    assessmentConfidence: { step:17, title:'Set confidence', value:'Medium', body:'Confidence should reflect evidence quality, source reliability, ambiguity and unanswered requirements.' },
    assessmentJudgement: { step:18, title:'Write key judgement', value:'Current judgement: the issue is being monitored; confidence is medium pending additional evidence.', body:DOCTRINE_PATTERNS.assessment.principle },
    assessmentChange: { step:19, title:'Define change drivers', value:'The assessment would change if new evidence confirms the key indicator, refutes the current assumption, or leaves critical SIRs unanswered beyond LTIOV.', body:'ChallengeBob uses change drivers to test whether the assessment is falsifiable.' }
  };
  return map[fieldId];
}
function showFieldCoach(fieldId, target){
  const bob = matchingCoachBob(fieldId);
  const advice = fieldAdvice(fieldId);
  if (!bob || !advice || !$('bobFieldCoach')) return;
  activeCoach = { fieldId, value:advice.value || '', bobId:bob.id };
  $('coachTitle').innerHTML = `${bobType(bob.bobType).html} · Step ${advice.step}`;
  $('coachBody').innerHTML = `<b>${esc(advice.title)}</b><p>${esc(advice.body)}</p><div class="coach-value">${esc(advice.value || 'No direct value; choose from the available options.')}</div><p class="muted small">Mode: ${esc(bob.mode)} · Knowledge base: ${esc((bobType(bob.bobType).trainedFrom||[]).join(', '))}</p>`;
  const rect = target.getBoundingClientRect();
  const box = $('bobFieldCoach');
  box.style.left = `${Math.min(window.innerWidth - 370, Math.max(12, rect.left))}px`;
  box.style.top = `${Math.min(window.innerHeight - 250, Math.max(12, rect.bottom + 8))}px`;
  box.classList.remove('hidden');
}
function hideFieldCoach(){ if ($('bobFieldCoach')) $('bobFieldCoach').classList.add('hidden'); activeCoach=null; }
function applyFieldCoach(){
  if (!activeCoach) return;
  const el = $(activeCoach.fieldId);
  if (!el) return;
  if (activeCoach.value) el.value = activeCoach.value;
  log('used field coach','Bob',`${activeCoach.fieldId}: ${activeCoach.value}`);
  hideFieldCoach();
}
function goNextCoachField(){
  if (!activeCoach) return;
  const i = FIELD_SEQUENCE.indexOf(activeCoach.fieldId);
  const next = FIELD_SEQUENCE.slice(i+1).map((id)=>$(id)).find(Boolean);
  hideFieldCoach();
  if (next) { next.focus(); if (!String(next.value || '').trim()) showFieldCoach(next.id, next); }
}
function wireFieldCoach(){
  FIELD_SEQUENCE.forEach((id)=>{
    const el = $(id);
    if (!el || el.dataset.coachWired) return;
    el.dataset.coachWired = '1';
    el.addEventListener('focus',()=>{ if (!String(el.value || '').trim()) showFieldCoach(id, el); });
    el.addEventListener('input',()=>{ if (String(el.value || '').trim()) hideFieldCoach(); });
  });
  $('coachClose')?.addEventListener('click', hideFieldCoach);
  $('coachApply')?.addEventListener('click', applyFieldCoach);
  $('coachNext')?.addEventListener('click', goNextCoachField);
}

function renderAll(){
  renderWorkspace(); renderTeam(); renderProject(); renderParentOptions(); renderModelTree(); renderCollectionPlan(); renderIncoming(); renderAssessment(); renderSavedViews(); renderBobSuggestions(); renderAudit(); wireFieldCoach();
}
function renderWorkspace(){
  $('workspaceName').value = state.workspace.name || '';
  $('workspacePurpose').value = state.workspace.purpose || '';
}
function renderTeam(){
  const count = state.team.length;
  const teamHtml = state.team.map((m)=>{
    const isBob = m.memberType === 'bob';
    const meta = isBob ? `${bobType(m.bobType).role} · ${m.mode}` : `${m.role} · ${m.status}`;
    const desc = isBob ? `<div class="member-desc">${esc(bobType(m.bobType).description)}</div>` : '';
    const remove = m.role==='Owner' ? '' : `<button class="button ghost" data-remove-member="${esc(m.id)}">Remove</button>`;
    return `<div class="member ${isBob?'bob-member':''}"><div><b>${bobDisplay(m)}</b><br><span class="muted small">${esc(meta)}</span>${desc}</div>${remove}</div>`;
  }).join('') || '<div class="empty-state">No team yet. The first logged-in user becomes Owner.</div>';
  $('teamList').innerHTML = `<div class="team-count"><span>${count}/${MAX_TEAM} team slots used</span><span class="muted small">Humans and Bobs share the same 4-member team limit.</span></div>${teamHtml}`;
  document.querySelectorAll('[data-remove-member]').forEach((b)=>b.addEventListener('click',()=>{
    if (!isOwner()) return alert('Only Owner can remove team members.');
    const member = state.team.find((m)=>m.id===b.dataset.removeMember);
    state.team = state.team.filter((m)=>m.id!==b.dataset.removeMember);
    state.bobSuggestions = state.bobSuggestions.filter((s)=>s.bobMemberId!==b.dataset.removeMember);
    log('removed','team member',bobPlain(member||{})); save(); renderAll();
  }));
  renderBobDescription();
}
function renderProject(){
  const p = state.project;
  $('projectName').value = p?.name || '';
  $('projectType').value = p?.type || 'Warning';
  $('coreQuestion').value = p?.coreQuestion || '';
  $('supportedDecision').value = p?.supportedDecision || '';
  if (!p) {
    $('projectSummary').innerHTML = '<div class="empty-state">No project yet. Start by creating a core question or tasking.</div>';
    return;
  }
  const counts = ['ccir','pir','indicator','sir','nai'].map((t)=>[t, state.objects.filter((o)=>o.type===t).length]);
  $('projectSummary').innerHTML = `
    <article class="summary-card"><span class="muted">Project</span><strong>${esc(p.name)}</strong><small>${esc(p.type)}</small></article>
    <article class="summary-card"><span class="muted">Core question</span><p>${esc(p.coreQuestion)}</p></article>
    <article class="summary-card"><span class="muted">Model objects</span><strong>${state.objects.length}</strong><small>${counts.map(([t,n])=>`${t.toUpperCase()}: ${n}`).join(' · ')}</small></article>
    <article class="summary-card"><span class="muted">Incoming / evidence</span><strong>${state.incomingItems.length}/${state.evidenceLinks.length}</strong><small>items / links</small></article>`;
}
function parentAllowed(type, parent){
  if (!parent) return ['ccir','nai'].includes(type);
  const pt = parent.type;
  return (type==='pir' && pt==='ccir') || (type==='indicator' && pt==='pir') || (type==='sir' && ['pir','indicator'].includes(pt)) || (type==='nai' && ['sir','pir'].includes(pt));
}
function renderParentOptions(){
  const type = $('objectType')?.value || 'ccir';
  const opts = ['<option value="">No parent / top level</option>'].concat(state.objects.filter((o)=>parentAllowed(type,o)).map((o)=>`<option value="${esc(o.id)}">${esc(label(o))}</option>`));
  $('parentObject').innerHTML = opts.join('');
}
function label(o){ return `${o.type.toUpperCase()} · ${o.title}`; }
function childrenOf(id){ return state.links.filter((l)=>l.from===id).map((l)=>state.objects.find((o)=>o.id===l.to)).filter(Boolean); }
function renderObject(o, depth=0){
  const kids = childrenOf(o.id);
  return `<div class="obj ${esc(o.type)}" style="margin-left:${depth*14}px"><div class="obj-head"><div><b>${esc(label(o))}</b><br><span class="muted small">${esc(o.description||'')}</span></div><button class="button ghost" data-delete-object="${esc(o.id)}">Delete</button></div><div class="obj-meta"><span class="pill">Priority: ${esc(o.priority||'Medium')}</span>${o.ltiov?`<span class="pill">LTIOV: ${esc(o.ltiov)}</span>`:''}${o.keywords?.length?`<span class="pill">Keywords: ${esc(o.keywords.join(', '))}</span>`:''}</div></div>${kids.map((k)=>renderObject(k,depth+1)).join('')}`;
}
function renderModelTree(){
  const roots = state.objects.filter((o)=>!state.links.some((l)=>l.to===o.id));
  $('modelTree').innerHTML = roots.length ? roots.map((o)=>renderObject(o)).join('') : '<div class="empty-state">No model objects yet. Add CCIR / PIR / Indicator / SIR / NAI objects from the form.</div>';
  document.querySelectorAll('[data-delete-object]').forEach((b)=>b.addEventListener('click',()=>{
    const id = b.dataset.deleteObject; const obj = state.objects.find((o)=>o.id===id);
    if (!confirm(`Delete ${obj?.title || id}?`)) return;
    state.objects = state.objects.filter((o)=>o.id!==id); state.links = state.links.filter((l)=>l.from!==id && l.to!==id); state.evidenceLinks = state.evidenceLinks.filter((l)=>l.objectId!==id); log('deleted','model object',obj?.title || id); save(); renderAll();
  }));
}
function renderCollectionPlan(){
  const sirs = state.objects.filter((o)=>o.type==='sir');
  if (!sirs.length) { $('collectionPlan').innerHTML = '<div class="empty-state">No SIRs yet. Collection plan appears automatically when you create specific information requirements.</div>'; return; }
  const rows = sirs.map((sir)=>{
    const parents = state.links.filter((l)=>l.to===sir.id).map((l)=>state.objects.find((o)=>o.id===l.from)).filter(Boolean);
    const nais = childrenOf(sir.id).filter((o)=>o.type==='nai');
    const ev = state.evidenceLinks.filter((l)=>l.objectId===sir.id).length;
    return `<tr><td><b>${esc(sir.title)}</b><br><span class="muted">${esc(sir.description)}</span></td><td>${parents.map((p)=>esc(label(p))).join('<br>') || '-'}</td><td>${nais.map((n)=>esc(n.title)).join('<br>') || '-'}</td><td>${esc(sir.ltiov||'-')}</td><td>${ev ? `<span class="pill">${ev} evidence links</span>` : '<span class="pill">unanswered</span>'}</td></tr>`;
  }).join('');
  $('collectionPlan').innerHTML = `<table class="table"><thead><tr><th>SIR</th><th>Parent logic</th><th>NAI / area</th><th>LTIOV</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function autoLink(item){
  const text = `${item.title} ${item.source} ${item.content}`.toLowerCase();
  const matches = [];
  state.objects.forEach((o)=>{
    const words = [o.title, ...(o.keywords||[])].filter(Boolean).map((x)=>String(x).toLowerCase());
    const score = words.reduce((n,w)=>n + (w && text.includes(w) ? 1 : 0),0);
    if (score) matches.push({ id:uid('ev'), itemId:item.id, objectId:o.id, score, status:'system-suggested', createdBy:user.email, createdAt:now() });
  });
  state.evidenceLinks.push(...matches);
  return matches.length;
}
function renderIncoming(){
  if (!state.incomingItems.length) { $('incomingList').innerHTML = '<div class="empty-state">No incoming information yet. Add a note, feed item, report excerpt or observation.</div>'; return; }
  $('incomingList').innerHTML = state.incomingItems.map((it)=>{
    const links = state.evidenceLinks.filter((l)=>l.itemId===it.id).map((l)=>({ ...l, obj: state.objects.find((o)=>o.id===l.objectId) })).filter((x)=>x.obj);
    return `<div class="incoming-item"><b>${esc(it.title)}</b><br><span class="muted small">${esc(it.source)} · ${new Date(it.createdAt).toLocaleString()} · by ${esc(it.createdBy)}</span><p>${esc(it.content)}</p><div>${links.length ? links.map((l)=>`<span class="pill">${esc(label(l.obj))} · score ${l.score}</span>`).join(' ') : '<span class="pill">no model links</span>'}</div><div class="incoming-actions"><button class="button secondary" data-accept="${esc(it.id)}">Accept links</button><button class="button ghost" data-reject="${esc(it.id)}">Reject links</button></div></div>`;
  }).join('');
  document.querySelectorAll('[data-accept]').forEach((b)=>b.addEventListener('click',()=>{ state.evidenceLinks.filter((l)=>l.itemId===b.dataset.accept).forEach((l)=>l.status='accepted'); log('accepted','evidence links',b.dataset.accept); save(); renderIncoming(); renderAssessment(); }));
  document.querySelectorAll('[data-reject]').forEach((b)=>b.addEventListener('click',()=>{ state.evidenceLinks.filter((l)=>l.itemId===b.dataset.reject).forEach((l)=>l.status='rejected'); log('rejected','evidence links',b.dataset.reject); save(); renderIncoming(); renderAssessment(); }));
}
function renderAssessment(){
  const a = state.assessment;
  $('assessmentLevel').value = a?.level || 'Not assessed';
  $('assessmentConfidence').value = a?.confidence || 'Medium';
  $('assessmentJudgement').value = a?.judgement || '';
  $('assessmentChange').value = a?.changeDrivers || '';
  const accepted = state.evidenceLinks.filter((l)=>l.status==='accepted').length;
  const suggested = state.evidenceLinks.filter((l)=>l.status==='system-suggested').length;
  const unansweredSirs = state.objects.filter((o)=>o.type==='sir' && !state.evidenceLinks.some((l)=>l.objectId===o.id && l.status==='accepted')).length;
  $('assessmentTrace').innerHTML = `<div class="summary-grid"><article class="summary-card"><span class="muted">Current level</span><strong class="level-${esc(a?.level||'Not assessed')}">${esc(a?.level || 'Not assessed')}</strong><small>${esc(a?.confidence || 'No confidence set')}</small></article><article class="summary-card"><span class="muted">Accepted evidence</span><strong>${accepted}</strong><small>${suggested} system suggestions pending</small></article><article class="summary-card"><span class="muted">Unanswered SIRs</span><strong>${unansweredSirs}</strong><small>collection gaps</small></article><article class="summary-card"><span class="muted">Last update</span><strong>${a ? new Date(a.updatedAt).toLocaleDateString() : '-'}</strong><small>${a?.updatedBy || ''}</small></article></div>${a?.judgement?`<p><b>Key judgement:</b> ${esc(a.judgement)}</p>`:'<div class="empty-state">No assessment saved yet.</div>'}`;
}
function renderSavedViews(){
  const mine = state.savedViews.filter((v)=>v.userId===user?.id);
  $('viewsList').innerHTML = mine.length ? mine.map((v)=>`<div class="member"><div><b>${esc(v.name)}</b><br><span class="muted small">${new Date(v.createdAt).toLocaleString()} · tab ${esc(v.state.activeTab)}</span></div><button class="button secondary" data-load-view="${esc(v.id)}">Load</button></div>`).join('') : '<div class="empty-state">No personal views saved yet.</div>';
  document.querySelectorAll('[data-load-view]').forEach((b)=>b.addEventListener('click',()=>{ const v=mine.find((x)=>x.id===b.dataset.loadView); if(v) setTab(v.state.activeTab); }));
}
function renderBobSuggestions(){
  if (!$('bobSuggestions')) return;
  const bobs = activeBobs();
  $('bobTeamSummary').innerHTML = bobs.length ? `<div class="bob-team-list">${bobs.map((b)=>`<div class="bob-mini"><b>${bobType(b.bobType).html}</b><span>${esc(b.mode)}</span><small>${esc(bobType(b.bobType).short)}<br>KB: ${esc((bobType(b.bobType).trainedFrom||[]).join(', '))}</small></div>`).join('')}</div>` : '<div class="empty-state">No Bobs in the team yet. Add Bob from the Team panel.</div>';
  const list = state.bobSuggestions || [];
  $('bobSuggestions').innerHTML = list.length ? list.map((r)=>`<div class="incoming-item bob-suggestion ${esc(r.status)}"><div class="suggestion-head"><div><b>${esc(r.title)}</b><br><span class="muted small">${esc(r.bobName)} · ${esc(r.mode)} · ${new Date(r.createdAt).toLocaleString()}</span></div><span class="pill">${esc(r.status)}</span></div><p>${esc(r.recommendation)}</p><p class="muted"><b>Reason:</b> ${esc(r.reason)}</p><p class="muted small"><b>Behavior model:</b> ${esc(bobType(r.bobType || 'admin').behaviorModel || '-')} · <b>KB:</b> ${esc((bobType(r.bobType || 'admin').trainedFrom||[]).join(', '))}</p><div class="incoming-actions"><button class="button secondary" data-use-bob="${esc(r.id)}">Use / open</button><button class="button primary" data-accept-bob="${esc(r.id)}">Accept / apply</button><button class="button ghost" data-reject-bob="${esc(r.id)}">Reject</button></div></div>`).join('') : '<div class="empty-state">No Bob suggestions yet. Add one or more Bobs to the team, then ask them for suggestions.</div>';
  document.querySelectorAll('[data-use-bob]').forEach((b)=>b.addEventListener('click',()=>applyBobDraft(b.dataset.useBob)));
  document.querySelectorAll('[data-accept-bob]').forEach((b)=>b.addEventListener('click',()=>acceptBobSuggestion(b.dataset.acceptBob)));
  document.querySelectorAll('[data-reject-bob]').forEach((b)=>b.addEventListener('click',()=>rejectBobSuggestion(b.dataset.rejectBob)));
}

function renderAudit(){
  $('auditLog').innerHTML = state.audit.length ? state.audit.map((a)=>`<div class="audit-entry"><span>${new Date(a.at).toLocaleString()}</span><span>${esc(a.user)}</span><span><b>${esc(a.action)}</b> ${esc(a.target)} ${a.detail?`· ${esc(a.detail)}`:''}</span></div>`).join('') : '<div class="empty-state">Audit log is empty.</div>';
}

function wire(){
  $('googleLoginBtn').addEventListener('click',()=>socialLogin('google'));
  $('linkedinLoginBtn').addEventListener('click',()=>socialLogin('linkedin_oidc'));
  $('demoLoginBtn').addEventListener('click', demoLogin);
  $('logoutBtn').addEventListener('click', logout);
  document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
  $('saveWorkspaceBtn').addEventListener('click',()=>{ state.workspace.name=$('workspaceName').value.trim(); state.workspace.purpose=$('workspacePurpose').value.trim(); state.workspace.updatedAt=now(); if(!state.workspace.createdAt) state.workspace.createdAt=now(); log('saved','workspace',state.workspace.name); save(); renderAll(); });
  $('addEmailModeBtn').addEventListener('click',()=>setAddMode('email'));
  $('addBobModeBtn').addEventListener('click',()=>setAddMode('bob'));
  $('bobType').addEventListener('change', renderBobDescription);
  $('bobMode').addEventListener('change', renderBobDescription);
  $('inviteBtn').addEventListener('click',()=>{ if(!isOwner()) return alert('Only Owner can add members.'); if(state.team.length>=MAX_TEAM) return alert('Team limit is 4 members total. Humans and Bobs share the same 4 slots.'); const email=$('inviteEmail').value.trim(); if(!email) return; if(state.team.some((m)=>m.email===email)) return alert('Already in team.'); state.team.push({ id:uid('tm'), memberType:'human', email, displayName:email, role:$('inviteRole').value, status:'invited/local', joinedAt:now() }); $('inviteEmail').value=''; log('added','human team member',email); save(); renderAll(); });
  $('addBobBtn').addEventListener('click',()=>{ if(!isOwner()) return alert('Only Owner can add Bobs.'); if(state.team.length>=MAX_TEAM) return alert('Team limit is 4 members total. Remove a member before adding a Bob.'); const type=$('bobType').value; const mode=$('bobMode').value; const b=bobType(type); if(state.team.some((m)=>m.memberType==='bob' && m.bobType===type)) return alert(`${b.name} is already in the team.`); state.team.push({ id:uid('bob'), memberType:'bob', bobType:type, displayName:b.name, email:`${type}@bob.local`, role:b.role, mode, permissions:mode, status:'active', joinedAt:now(), description:b.description }); log('added','Bob team member',`${b.name} · ${mode}`); save(); renderAll(); });
  $('createProjectBtn').addEventListener('click',()=>{ state.project={ id: state.project?.id || uid('prj'), name:$('projectName').value.trim() || 'Untitled project', type:$('projectType').value, coreQuestion:$('coreQuestion').value.trim(), supportedDecision:$('supportedDecision').value.trim(), updatedBy:user.email, updatedAt:now(), createdAt:state.project?.createdAt || now() }; log('saved','project',state.project.name); save(); renderAll(); });
  $('objectType').addEventListener('change', renderParentOptions);
  $('addObjectBtn').addEventListener('click',()=>{ const type=$('objectType').value; const title=$('objectTitle').value.trim(); if(!title) return alert('Add a title.'); const parent=$('parentObject').value; const obj={ id:uid(type), type, title, description:$('objectDescription').value.trim(), priority:$('objectPriority').value, keywords:$('objectKeywords').value.split(',').map((x)=>x.trim()).filter(Boolean), ltiov:$('objectLtiov').value.trim(), createdBy:user.email, createdAt:now(), updatedAt:now() }; state.objects.push(obj); if(parent) state.links.push({ id:uid('lnk'), from:parent, to:obj.id, type:'has-child', createdAt:now(), createdBy:user.email }); log('added','model object',label(obj)); ['objectTitle','objectDescription','objectKeywords','objectLtiov'].forEach((id)=>$(id).value=''); save(); renderAll(); });
  $('addIncomingBtn').addEventListener('click',()=>{ const title=$('incomingTitle').value.trim(); const content=$('incomingContent').value.trim(); if(!title || !content) return alert('Add title and content.'); const item={ id:uid('inc'), title, source:$('incomingSource').value.trim() || 'manual entry', content, createdBy:user.email, createdAt:now() }; state.incomingItems.unshift(item); const matches=autoLink(item); log('added','incoming information',`${title}; ${matches} system links`); ['incomingTitle','incomingSource','incomingContent'].forEach((id)=>$(id).value=''); save(); renderAll(); setTab('incoming'); });
  $('saveAssessmentBtn').addEventListener('click',()=>{ state.assessment={ id:state.assessment?.id || uid('assess'), level:$('assessmentLevel').value, confidence:$('assessmentConfidence').value, judgement:$('assessmentJudgement').value.trim(), changeDrivers:$('assessmentChange').value.trim(), updatedBy:user.email, updatedAt:now() }; log('saved','assessment',state.assessment.level); save(); renderAssessment(); renderAudit(); });
  $('saveViewBtn').addEventListener('click',()=>{ const name=prompt('Name this personal view:', `My ${activeTab} view`); if(!name) return; state.savedViews.unshift({ id:uid('view'), userId:user.id, userEmail:user.email, name, state:{ activeTab }, createdAt:now() }); log('saved','personal view',name); save(); renderSavedViews(); });
  $('runBobsBtn').addEventListener('click',()=>generateBobSuggestions());
  $('exportBtn').addEventListener('click',()=>{ const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='analyst-team-workspace-export.json'; a.click(); URL.revokeObjectURL(a.href); });
}

(async function init(){
  await loadAuthConfig();
  wire();
  load(); loadUser();
  if(!user) await hydrateSupabaseSession();
  renderAuthGate();
})();
