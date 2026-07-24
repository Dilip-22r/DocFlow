"use client";
import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

type Role = "AUTHOR"|"REVIEWER"|"ADMIN"|"VIEWER";
type DocState = "DRAFT"|"SUBMITTED"|"APPROVED"|"PUBLISHED"|"REJECTED"|"ARCHIVED";
type User = { id:string; name:string; email:string; role:Role };
type Doc  = { id:string; title:string; body:string; state:DocState; version:number; authorId:string; createdAt:string; updatedAt:string; author:{id:string;name:string;email:string} };
type Audit = { id:string; action:string; previousState:DocState|null; newState:DocState; comment:string|null; createdAt:string; actor:{id:string;name:string;email:string;role:Role} };

const ACT_COLOR:Record<string,string> = {
  create:"var(--s-approved)",edit:"var(--s-draft)",submit:"var(--s-submitted)",
  approve:"var(--s-approved)",reject:"var(--s-rejected)",publish:"var(--s-published)",
  archive:"var(--s-archived)",reopen:"var(--s-submitted)",
};
const ACT_ICON:Record<string,string> = {
  create:"✦",edit:"✎",submit:"↑",approve:"✓",reject:"✕",publish:"⬆",archive:"⬛",reopen:"↩",
};

function Badge({ state }:{ state:DocState }) {
  return (
    <span className={`badge b-${state}`} style={{fontSize:12,padding:"3px 10px"}}>
      <span className={`b-dot${state==="SUBMITTED"?" pulse":""}`}/>
      {state}
    </span>
  );
}

function Toast({ msg,type,done }:{ msg:string; type:"ok"|"err"|"inf"|"occ"; done:()=>void }) {
  // OCC conflicts stay longer — user needs to read and understand
  const delay = type==="occ" ? 5500 : type==="err" ? 4500 : 3200;
  useEffect(()=>{ const t=setTimeout(done,delay); return ()=>clearTimeout(t); },[done,delay]);
  return (
    <div className="toasts">
      <div className={`toast t-${type=="occ"?"occ":type}`}>
        {type==="ok"?"✓ ":type==="occ"?"⟳ ":type==="err"?"⚠ ":"→ "}{msg}
      </div>
    </div>
  );
}

export default function DocDetailPage() {
  const { id } = useParams<{ id:string }>();
  const router = useRouter();
  const [user,   setUser]   = useState<User|null>(null);
  const [doc,    setDoc]    = useState<Doc|null>(null);
  const [audit,  setAudit]  = useState<Audit[]>([]);
  const [loading,setLoading]= useState(true);
  const [acting, setActing] = useState<string|null>(null);
  const [rejComment, setRejComment] = useState("");
  const [showRej, setShowRej] = useState(false);
  const [editing, setEditing] = useState(false);
  const [eTitle, setETitle] = useState("");
  const [eBody,  setEBody]  = useState("");
  const [saving, setSaving] = useState(false);
  const [toast,  setToast]  = useState<{msg:string;type:"ok"|"err"|"inf"|"occ"}|null>(null);

  const showToast = useCallback((msg:string,type:"ok"|"err"|"inf"|"occ"="inf")=>setToast({msg,type}),[]);

  const refresh = useCallback(async()=>{
    const [dr,ar] = await Promise.all([
      fetch(`/api/documents/${id}`),
      fetch(`/api/documents/${id}/audit`),
    ]);
    if (!dr.ok){ router.push("/dashboard"); return; }
    const [d,a] = await Promise.all([dr.json(), ar.ok?ar.json():[]]);
    setDoc(d); setAudit(a);
  },[id,router]);

  useEffect(()=>{
    (async()=>{
      const mr = await fetch("/api/auth/me");
      if (!mr.ok){ router.push("/login"); return; }
      setUser(await mr.json());
      await refresh();
      setLoading(false);
    })();
  },[router,refresh]);

  async function act(action:string, extra:Record<string,unknown>={}) {
    if (!doc) return;
    setActing(action);
    try {
      const r = await fetch(`/api/documents/${doc.id}/${action}`,{
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({expectedVersion:doc.version,...extra}),
      });
      const d = await r.json();
      if (!r.ok){
        if (r.status === 409) {
          // OCC conflict — someone else changed this document between when
          // this user loaded the page and when they clicked the action.
          showToast("This document was just updated by someone else — reloading the latest version…","occ");
          await refresh(); // pull the current state so version is up-to-date
        } else if (r.status === 403) {
          showToast(d.error ?? "You don't have permission to perform this action","err");
        } else if (r.status === 422) {
          showToast(d.error ?? "This action is not allowed in the document's current state","err");
        } else {
          showToast(d.error ?? `Failed to ${action}`,"err");
        }
        return;
      }
      await refresh();
      showToast(`${action.charAt(0).toUpperCase()+action.slice(1)} successful`,"ok");
      setShowRej(false); setRejComment("");
    } finally { setActing(null); }
  }

  async function saveEdit() {
    if (!doc) return;
    setSaving(true);
    try {
      const r = await fetch(`/api/documents/${doc.id}`,{
        method:"PATCH", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({title:eTitle,body:eBody,expectedVersion:doc.version}),
      });
      const d = await r.json();
      if (!r.ok){
        if (r.status === 409) {
          showToast("This document was updated by someone else — reloading. Your changes were not saved.","occ");
          await refresh();
          setEditing(false); // close edit mode, show fresh content
        } else {
          showToast(d.error ?? "Save failed","err");
        }
        return;
      }
      await refresh(); setEditing(false); showToast("Saved","ok");
    } finally { setSaving(false); }
  }

  if (loading||!user||!doc) return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo"><div className="logo-mark">D</div><span className="logo-text">DocFlow</span></div>
      </aside>
      <main className="main">
        <div style={{display:"flex",flexDirection:"column",gap:14}}>
          <div className="skeleton" style={{height:32,width:"40%"}}/>
          <div className="skeleton" style={{height:240}}/>
        </div>
      </main>
    </div>
  );

  const isOwner = user.id===doc.authorId;
  const canEdit = user.role==="AUTHOR"&&isOwner&&(doc.state==="DRAFT"||doc.state==="REJECTED");

  type ActionDef = { label:string; action:string; cls:string };
  const actions:ActionDef[] = [];
  if (user.role==="AUTHOR"&&isOwner&&doc.state==="DRAFT")
    actions.push({label:"Submit for Review",action:"submit",cls:"btn-amber"});
  if (user.role==="AUTHOR"&&isOwner&&doc.state==="REJECTED")
    actions.push({label:"Reopen as Draft",action:"reopen",cls:"btn-ghost"});
  if (user.role==="REVIEWER"&&!isOwner&&doc.state==="SUBMITTED")
    actions.push(
      {label:"Approve",action:"approve",cls:"btn-green"},
      {label:"Reject",action:"reject",cls:"btn-red"},
    );
  if ((user.role==="REVIEWER"||user.role==="ADMIN")&&doc.state==="APPROVED")
    actions.push({label:"Publish",action:"publish",cls:"btn-lime"});
  if (user.role==="ADMIN"&&doc.state!=="ARCHIVED")
    actions.push({label:"Archive",action:"archive",cls:"btn-ghost"});

  return (
    <div className="shell">
      {toast&&<Toast msg={toast.msg} type={toast.type} done={()=>setToast(null)}/>}

      <aside className="sidebar fade-left">
        <div className="logo"><div className="logo-mark">D</div><span className="logo-text">DocFlow</span></div>
        <Link href="/dashboard" className="nav-link">▤ Documents</Link>
        {user.role==="AUTHOR"&&<Link href="/documents/new" className="nav-link">＋ New Document</Link>}
        <div style={{marginTop:"auto"}}/>
        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="flex items-c justify-b gap-2">
              <div>
                <div className="user-name">{user.name}</div>
                <div className="user-email">{user.email}</div>
              </div>
              <span className={`badge r-${user.role}`} style={{fontSize:9}}>{user.role}</span>
            </div>
          </div>
          <button className="btn btn-ghost btn-full btn-sm" onClick={async()=>{ await fetch("/api/auth/logout",{method:"POST"}); router.push("/login"); }}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        {/* Breadcrumb */}
        <div className="flex items-c gap-2 fade-up" style={{marginBottom:18,fontSize:12.5,color:"var(--t3)"}}>
          <Link href="/dashboard" style={{color:"var(--t3)"}}>Documents</Link>
          <span>›</span>
          <span className="truncate" style={{color:"var(--t2)"}}>{doc.title}</span>
        </div>

        <div className="detail-grid">
          {/* Main content */}
          <div style={{display:"flex",flexDirection:"column",gap:16}}>
            <div className="card fade-up" style={{padding:24}}>
              {/* State + version + meta */}
              <div className="flex items-c justify-b gap-3" style={{marginBottom:16,flexWrap:"wrap"}}>
                <div className="flex items-c gap-2">
                  <Badge state={doc.state}/>
                  <span className="ver">v{doc.version}</span>
                </div>
                <div className="doc-meta">
                  <span>by {doc.author.name}</span>
                  <span>{new Date(doc.updatedAt).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</span>
                </div>
              </div>

              {editing ? (
                <div style={{display:"flex",flexDirection:"column",gap:16}}>
                  <div className="field">
                    <label className="label" htmlFor="edit-title">Title</label>
                    <input id="edit-title" className="input" value={eTitle} onChange={e=>setETitle(e.target.value)}/>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="edit-body">Body</label>
                    <textarea id="edit-body" className="input" rows={12} value={eBody} onChange={e=>setEBody(e.target.value)}/>
                  </div>
                  <div className="flex gap-2" style={{justifyContent:"flex-end"}}>
                    <button className="btn btn-ghost btn-sm" onClick={()=>setEditing(false)}>Cancel</button>
                    <button id="save-btn" className="btn btn-lime btn-sm" onClick={saveEdit} disabled={saving||!eTitle.trim()||!eBody.trim()}>
                      {saving?<><span className="spin"/>Saving…</>:"Save changes"}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h1 className="doc-title" style={{marginBottom:14}}>{doc.title}</h1>
                  <p className="doc-body">{doc.body}</p>
                  {canEdit&&(
                    <button id="edit-btn" className="btn btn-ghost btn-sm" style={{marginTop:16}}
                      onClick={()=>{ setETitle(doc.title); setEBody(doc.body); setEditing(true); }}>
                      ✎ Edit
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right column */}
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {/* Actions */}
            <div className="panel fade-up" style={{animationDelay:".06s"}}>
              <div className="panel-title" style={{marginBottom:8}}>Actions</div>

              {actions.length===0&&(
                <div style={{fontSize:12.5,color:"var(--t3)",display:"flex",flexDirection:"column",gap:5}}>
                  {doc.state==="PUBLISHED" && <span>✓ Document is published and live.</span>}
                  {doc.state==="ARCHIVED" && <span>⬛ Document is archived. No further actions available.</span>}
                  {doc.state==="DRAFT" && user.role!=="AUTHOR" && <span>Waiting for the author to submit this document.</span>}
                  {doc.state==="DRAFT" && user.role==="AUTHOR" && !isOwner && <span>This is another author's draft — only they can submit it.</span>}
                  {doc.state==="SUBMITTED" && user.role==="AUTHOR" && <span>Under review. A reviewer will approve or reject this document.</span>}
                  {doc.state==="SUBMITTED" && user.role==="REVIEWER" && isOwner && <span>Reviewers cannot approve their own authored documents.</span>}
                  {doc.state==="APPROVED" && user.role==="AUTHOR" && <span>Approved — waiting for a reviewer or admin to publish.</span>}
                  {doc.state==="REJECTED" && user.role==="REVIEWER" && <span>Author must reopen and resubmit before further review.</span>}
                  {doc.state!=="PUBLISHED" && doc.state!=="ARCHIVED" && user.role==="VIEWER" && <span>You have read-only access to this document.</span>}
                </div>
              )}

              {actions.map(a=>{
                if (a.action==="reject") return (
                  <div key="reject">
                    {!showRej ? (
                      <button id="reject-btn" className={`btn ${a.cls} btn-full`} onClick={()=>setShowRej(true)}>
                        ✕ {a.label}
                      </button>
                    ) : (
                      <div style={{display:"flex",flexDirection:"column",gap:7}}>
                        <label className="label">Reason (required)</label>
                        <textarea id="reject-comment" className="input" rows={3}
                          placeholder="Why is this being rejected?"
                          value={rejComment} onChange={e=>setRejComment(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <button className="btn btn-ghost btn-sm" style={{flex:1,justifyContent:"center"}} onClick={()=>setShowRej(false)}>Cancel</button>
                          <button id="confirm-reject" className="btn btn-red btn-sm" style={{flex:1,justifyContent:"center"}}
                            disabled={!rejComment.trim()||!!acting}
                            onClick={()=>act("reject",{comment:rejComment})}>
                            {acting==="reject"?<span className="spin"/>:"Confirm"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
                return (
                  <button key={a.action} id={`action-${a.action}`}
                    className={`btn ${a.cls} btn-full`}
                    disabled={!!acting}
                    onClick={()=>act(a.action)}>
                    {acting===a.action?<><span className="spin"/>Working…</>:a.label}
                  </button>
                );
              })}

              <hr className="divider" style={{margin:"4px 0"}}/>
              <div style={{fontSize:11.5,color:"var(--t3)",display:"flex",flexDirection:"column",gap:4}}>
                {[
                  ["Author",   doc.author.name],
                  ["Created",  new Date(doc.createdAt).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})],
                  ["Version",  `v${doc.version}`],
                ].map(([l,v])=>(
                  <div key={l} className="flex justify-b">
                    <span>{l}</span>
                    <span style={{color:l==="Version"?"var(--lime)":"var(--t2)",fontWeight:l==="Version"?700:400}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Audit timeline */}
            {audit.length>0&&(
              <div className="panel fade-up" style={{animationDelay:".1s"}}>
                <div className="panel-title" style={{marginBottom:14}}>Audit Trail</div>
                <div className="timeline">
                  {audit.map(ev=>(
                    <div key={ev.id} className="t-item">
                      <div className="t-dot" style={{color:ACT_COLOR[ev.action]??"var(--t3)",borderColor:ACT_COLOR[ev.action]??"var(--border-2)"}}>
                        {ACT_ICON[ev.action]??"·"}
                      </div>
                      <div className="t-body">
                        <div className="t-action">
                          {ev.action}
                          {ev.previousState&&ev.previousState!==ev.newState&&(
                            <span style={{fontSize:10.5,color:"var(--t3)",fontWeight:400,marginLeft:6}}>
                              {ev.previousState} → {ev.newState}
                            </span>
                          )}
                        </div>
                        <div className="t-actor">
                          {ev.actor.name}
                          <span className={`badge r-${ev.actor.role}`} style={{fontSize:9,marginLeft:5,padding:"1px 5px"}}>{ev.actor.role}</span>
                        </div>
                        {ev.comment&&<div className="t-comment">&quot;{ev.comment}&quot;</div>}
                        <div className="t-time">
                          {new Date(ev.createdAt).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
