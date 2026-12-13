/* KG BURGERS Admin dashboard. Driver accounts are created by the protected create-driver Edge Function. */
(() => {
 const cfg=window.KG_CONFIG||{};
 const sb=window.supabase.createClient(cfg.supabaseUrl||'',cfg.supabasePublishableKey||'');
 const $=id=>document.getElementById(id); let currentUser=null;
 const say=(id,message)=>{$(id).textContent=message||'';};
 function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 async function refresh(){
  const {data:drivers,error}=await sb.from('drivers').select('id,profile_id,vehicle_id,is_active,profiles(full_name,phone,is_active),vehicles(registration_no)').order('created_at',{ascending:false});
  if(error){$('driversList').textContent='Could not load drivers: '+error.message;return;}
  $('driverCount').textContent=drivers.length;
  const activeDrivers=drivers.filter(d=>d.is_active!==false && d.profiles?.is_active!==false);
  $('driverSelect').innerHTML='<option value="">Choose driver</option>'+activeDrivers.map(d=>`<option value="${esc(d.id)}">${esc(d.profiles?.full_name||'Driver')}</option>`).join('');
  $('driversList').innerHTML=drivers.length?'<table><thead><tr><th>Name</th><th>Phone</th><th>Vehicle</th><th>Status</th></tr></thead><tbody>'+drivers.map(d=>`<tr><td>${esc(d.profiles?.full_name||'Driver')}</td><td>${esc(d.profiles?.phone||'')}</td><td>${esc(d.vehicles?.registration_no||'Not assigned')}</td><td>${d.is_active!==false&&d.profiles?.is_active!==false?'Active':'Inactive'}</td></tr>`).join('')+'</tbody></table>':'No drivers added yet.';
  const {data:sessions,error:sessionError}=await sb.from('duty_sessions').select('id').eq('status','active');
  if(sessionError){$('activeCount').textContent='—';}else{$('activeCount').textContent=(sessions||[]).length;}
  const {data:deliveries,error:deliveryError}=await sb.from('deliveries').select('id,customer_name,customer_phone,delivery_address,status,driver_id,created_at,drivers(profiles(full_name))').order('created_at',{ascending:false}).limit(100);
  if(deliveryError){$('deliveriesList').textContent='Could not load deliveries: '+deliveryError.message;return;}
  $('deliveryCount').textContent=(deliveries||[]).filter(d=>!['delivered','cancelled'].includes(d.status)).length;
  $('deliveriesList').innerHTML=deliveries?.length?'<table><thead><tr><th>Customer</th><th>Phone</th><th>Address</th><th>Driver</th><th>Status</th></tr></thead><tbody>'+deliveries.map(d=>`<tr><td>${esc(d.customer_name)}</td><td>${esc(d.customer_phone||'')}</td><td>${esc(d.delivery_address)}</td><td>${esc(d.drivers?.profiles?.full_name||'Unassigned')}</td><td>${esc(d.status)}</td></tr>`).join('')+'</tbody></table>':'No deliveries yet.';
 }
 async function showDashboard(){
  const {data:{user},error}=await sb.auth.getUser(); if(error||!user)return;
  currentUser=user;
  const {data:p,error:profileError}=await sb.from('profiles').select('role,is_active').eq('id',user.id).single();
  if(profileError||p?.role!=='admin'||!p?.is_active){await sb.auth.signOut();say('message','This account is not an active admin.');return;}
  $('loginCard').classList.add('hidden');$('dashboard').classList.remove('hidden');await refresh();
 }
 $('loginBtn').onclick=async()=>{say('message','Signing in…');const {error}=await sb.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error){say('message',error.message);return;}await showDashboard();};
 $('logoutBtn').onclick=async()=>{await sb.auth.signOut();location.reload();};
 $('addDriverBtn').onclick=async()=>{
  const full_name=$('driverName').value.trim(), phone=$('driverPhone').value.trim(), email=$('driverEmail').value.trim(), password=$('driverPassword').value, preferred_language=$('driverLanguage').value;
  if(!full_name||!email||password.length<8){say('driverMessage','Enter driver name, email and a password with at least 8 characters.');return;}
  $('addDriverBtn').disabled=true;say('driverMessage','Creating driver account…');
  try{
   const {data,error}=await sb.functions.invoke('create-driver',{body:{full_name,phone,email,password,preferred_language}});
   if(error)throw error;
   if(data?.error)throw new Error(data.error);
   say('driverMessage','Driver account created successfully.');
   ['driverName','driverPhone','driverEmail','driverPassword'].forEach(id=>$(id).value='');
   await refresh();
  }catch(e){say('driverMessage','Could not add driver: '+(e.message||String(e))+' (Check create-driver function logs if needed.)');}
  finally{$('addDriverBtn').disabled=false;}
 };
 $('createDelivery').onclick=async()=>{
  const payload={customer_name:$('customerName').value.trim(),customer_phone:$('customerPhone').value.trim()||null,delivery_address:$('deliveryAddress').value.trim(),driver_id:$('driverSelect').value||null,created_by:currentUser.id,assigned_at:$('driverSelect').value?new Date().toISOString():null};
  if(!payload.customer_name||!payload.delivery_address){say('deliveryMessage','Enter customer name and delivery address.');return;}
  const {error}=await sb.from('deliveries').insert(payload);if(error){say('deliveryMessage',error.message);return;}
  say('deliveryMessage','Delivery created successfully.');['customerName','customerPhone','deliveryAddress'].forEach(id=>$(id).value='');await refresh();
 };
 sb.auth.getSession().then(({data})=>{if(data.session)showDashboard();});
})();