// Local preview only — a stand-in for the Kissflow SDK with sample Expense Claims / Advances
// and a sample workflow (Start → Refex / Venwind / RMC branches → Completed).
// Loaded by scripts/preview-mock.js; never part of the Kissflow upload.
(function () {
const css=document.createElement('style');css.textContent="\n  #kf-preview-toast{position:fixed;right:20px;bottom:20px;z-index:9999;max-width:380px;padding:14px 16px;border-radius:14px;background:#0f172a;color:#fff;font:500 13px/1.45 Inter,system-ui,sans-serif;box-shadow:0 18px 40px rgba(15,23,42,.3);display:none}\n  #kf-preview-toast b{color:#7dd3fc}\n";document.head.appendChild(css);
document.addEventListener('DOMContentLoaded',()=>{const t=document.createElement('div');t.id='kf-preview-toast';t.setAttribute('role','status');document.body.appendChild(t)});
const ME={_id:"u1",Name:"Preview User",Email:"preview@refex.co.in"};
const L1={_id:"u2",Name:"Sudharshan N C"}, FIN={_id:"u3",Name:"Finance Team"};
const day=d=>{const x=new Date();x.setDate(x.getDate()-d);return x.toISOString()};
const claims=[
 {_id:"EXP1",_activity_instance_id:"EACT1",_created_by:ME,_status:"InProgress",_created_at:day(2),_current_step:"L1 Manager Approval",_current_assigned_to:[{Name:"Sudharshan N C"}],Expense_ID:"Exp-RIL_Ash Handling-FY26-005",Expense_Type:"Local Conveyance",Expense_Purpose:"Client site visit — local cab and auto",Department:"Finance",Requester_Email:ME.Email,Total_Raised_Amount:500,Local_Conveyance_Claim_Amount:500,Total_Claimable_Amount:480,Employee_Record:[{Name:"RXIL001857",EMAIL_ADDRESS_2:ME.Email}]},
 {_id:"EXP2",_activity_instance_id:"EACT2",_created_by:ME,_status:"InProgress",_created_at:day(4),_current_step:"Finance Approval",_current_assigned_to:[{Name:"Krishnananth S"},{Name:"Rajasekar Lr"}],Expense_ID:"Exp-RIL_Ash Handling-FY26-006",Expense_Type:"Food Claim",Expense_Purpose:"Team lunch during the ash-handling shutdown",Department:"Operations",Requester_Email:ME.Email,Total_Raised_Amount:1250,Claim_Amount_1:1250,Total_Claimable_Amount:1100,Have_Advance:true,Remaining_Advance_Amount:3500,Employee_Record:[{Name:"RXIL001857",EMAIL_ADDRESS_2:ME.Email}]},
 {_id:"EXP3",_activity_instance_id:"EACT3",_created_by:ME,_status:"Completed",_created_at:day(9),Expense_ID:"Exp-RIL_Ash Handling-FY26-003",Expense_Type:"Site Expense",Total_Raised_Amount:3400,Employee_Record:[{Name:"RXIL001857"}]},
];
const advances=[
 {_id:"ADV1",_activity_instance_id:"AACT1",_created_by:ME,_status:"InProgress",_created_at:day(1),_current_step:"Manager's Approval",Advance_Id:"Adv-FY26-011",Request:"Project Advance",Created_By_Email:ME.Email},
 {_id:"ADV2",_activity_instance_id:"AACT2",_created_by:ME,_status:"Completed",_created_at:day(12),Advance_Id:"Adv-FY26-004",Request:"Local Advance",Created_By_Email:ME.Email},
];
// My Team samples: records from other employees.
const RAVI={_id:"u7",Name:"Ravi Kumar"}, ANITHA={_id:"u8",Name:"Anitha R"};
const teamPending={ // waiting on the preview user (My Tasks)
 Travel_Expense_A00:[{_id:"EXP7",_activity_instance_id:"TACT7",_created_by:RAVI,_status:"InProgress",_created_at:day(1),_current_step:"L1 Manager Approval",Expense_ID:"Exp-RIL_Ash Handling-FY26-021",Expense_Type:"Food Claim",Total_Raised_Amount:860,Employee_Record:[{Name:"RXIL001857"}]}],
 Refex_Advance_Management_A00:[{_id:"ADV7",_activity_instance_id:"TACT8",_created_by:ANITHA,_status:"InProgress",_created_at:day(2),_current_step:"L1 Manager Approval",Advance_Id:"Adv-FY26-019",Request:"Travel Advance"}]};
const teamParticipated={ // already approved by the preview user, or finished
 Travel_Expense_A00:[{_id:"EXP8",_activity_instance_id:"PACT8",_created_by:ANITHA,_status:"Completed",_created_at:day(6),Expense_ID:"Exp-RIL_Ash Handling-FY26-014",Expense_Type:"Local Conveyance",Total_Raised_Amount:420,Employee_Record:[{Name:"RXIL001857"}]},{_id:"EXP9",_activity_instance_id:"PACT9",_created_by:RAVI,_status:"InProgress",_created_at:day(3),_current_step:"Finance Validation",Expense_ID:"Exp-RIL_Ash Handling-FY26-017",Expense_Type:"Site Expense",Total_Raised_Amount:2600,Employee_Record:[{Name:"RXIL001857"}]}],
 Refex_Advance_Management_A00:[{_id:"ADV8",_activity_instance_id:"PACT10",_created_by:RAVI,_status:"Completed",_created_at:day(8),Advance_Id:"Adv-FY26-015",Request:"Project Advance"}]};
const all=[...claims,...advances,...Object.values(teamPending).flat(),...Object.values(teamParticipated).flat()];
// Sample progress shaped like the real Kissflow workflow (Start → parallel Refex / Venwind / RMC branches → Completed).
const P=n=>({Name:n});
const REFEX_STEPS=[["L1 Manager Approval",[P("Gowtham S")]],["HOD",[P("Srivaths Varadharajan")]],["Finance Validation",[P("Krishnananth S"),P("Rajasekar Lr")]],["Treasury Manager",[P("Tapas Das")]],["Treasury Execution 1",[P("Tapas Das")]]];
function progressFor(row){
  const done=row._status==="Completed";
  const cur=done?REFEX_STEPS.length:(row._id==="EXP2"?2:row._id==="EXP9"?2:0); // index of the in-progress step
  const steps=REFEX_STEPS.map(([n,people],i)=>i<cur
    ?{Name:n,NodeType:"UserTask",_status:"Completed",ActedBy:[people[0]],AssignedTo:people,ActedAt:row._created_at}
    :{Name:n,NodeType:"UserTask",_status:i===cur?"InProgress":"NotStarted",AssignedTo:people});
  // Venwind / RMC branch steps as in Kissflow (unassigned until the branch runs).
  const BRANCH={Venwind:["L1 Manager Approval","Venwind Validation","Management Approval","Finance Validation","Treasury Manager","Treasury Execution 1"],
                RMC:["L1 Manager","Finance Checker","Finance Validation","Treasury Manager","Treasury Execution"]};
  const skipped=n=>({ProcessName:n,_status:"Skipped",Steps:BRANCH[n].map(x=>({Name:x,NodeType:"UserTask",_status:"NotStarted",AssignedTo:[]}))});
  return {_progress:done?100:Math.round(cur/REFEX_STEPS.length*100),Steps:[
    {Name:"Start",NodeType:"Start",_status:"Completed",ActedBy:[ME],ActedAt:row._created_at},
    {Name:"Website",NodeType:"Parallel",_status:done?"Completed":"InProgress",Process:[
      {ProcessName:"Refex",_status:done?"Completed":"InProgress",Steps:steps},skipped("Venwind"),skipped("RMC")]},
    {Name:"Completed",NodeType:"End",_status:done?"Completed":"NotStarted"}]};
}
function toast(html){const t=document.getElementById("kf-preview-toast");if(!t)return;t.innerHTML=html;t.style.display="block";clearTimeout(window.__tt);window.__tt=setTimeout(()=>t.style.display="none",4000)}
window.__KF_PREVIEW_MOCK = true
window.kf={account:{_id:"preview"},user:{...ME,Company:"Preview Co",AppRoles:[{Name:"Admin"}]},
 api:async(url)=>{
  const p1=/page_number=1(&|$)/.test(url);
  for(const [pid,rows] of [["Travel_Expense_A00",claims],["Refex_Advance_Management_A00",advances]]){
    for(const s of ["InProgress","Completed","Draft"]) if(url.includes(pid+"/myitems/"+s)) return p1?{Data:rows.filter(r=>r._status===s)}:{Data:[]};
    if(url.includes(pid+"/pending/activity/count")) return [{_id:"ActPend_"+pid,StepName:"L1 Manager Approval",Count:teamPending[pid].length}];
    if(url.includes(pid+"/pending/ActPend_"+pid)) return p1?{Data:teamPending[pid]}:{Data:[]};
    if(url.includes(pid+"/participated/activity/count")) return [{_id:"ActPart_"+pid,StepName:"L1 Manager Approval",Count:teamParticipated[pid].length}];
    if(url.includes(pid+"/participated/activity/ActPart_"+pid)) return p1?{Data:teamParticipated[pid]}:{Data:[]};
    const m=url.match(new RegExp(pid+"/([^/?]+)/progress"));
    if(m){const r=all.find(x=>x._id===decodeURIComponent(m[1]));return r?progressFor(r):{Steps:[]};}
    const d=url.match(new RegExp(pid+"/([^/?]+)/([^/?]+)(\\?|$)"));
    if(d&&!["myitems","pending","participated","admin"].includes(d[1])){const r=all.find(x=>x._id===d[1]);if(r)return {...r};}
    const one=url.match(new RegExp(pid+"/([^/?]+)(\\?|$)"));
    if(one&&!["myitems","pending","participated","admin"].includes(one[1])){const r=all.find(x=>x._id===decodeURIComponent(one[1]));if(r)return {...r};}
  }
  if(/Org_Employee_Master_1\/list/.test(url)&&p1)return {Data:[{Name:"RXIL001857",EMAIL_ADDRESS_2:ME.Email,LEGAL_ENTITY_CODE_1:"RIL_Ash Handling",REFEX_COMPANY_NAME_1:"Refex Industries Limited",Company_Name:"Refex Industries Limited"}]};
  return {Data:[]};
 },
 app:{getProcess:(id)=>({openForm:(x)=>{const label=id==="Refex_Advance_Management_A00"?"Expense Advance":"Expense Claim";
     window.__opened={process:id,...x};console.info("[preview] openForm",id,x);
     toast(`Kissflow would now open the <b>${label}</b> form<br>Instance: <b>${x._id}</b> · Activity instance: <b>${x._activity_instance_id}</b>`);
     return new Promise(()=>{});},createItem:async()=>({_id:"NEW1",_activity_instance_id:"NACT1"})}),
   setVariable:()=>{},getVariable:async()=>null,page:{openPopup:(id,p)=>{console.info("[preview] openPopup",id,p);toast("Kissflow would open popup <b>"+id+"</b>")}}},
 client:{showInfo:(m)=>toast(String(m))}};

})();
