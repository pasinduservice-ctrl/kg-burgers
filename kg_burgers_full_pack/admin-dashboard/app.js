/* KG BURGERS admin starter. Access is limited by Supabase RLS; promote the first admin securely. */
const cfg=window.KG_CONFIG||{};
const sb=window.supabase.createClient(cfg.supabaseUrl||'',cfg.supabasePublishableKey||'');
const $=id=>document.getElementById(id); let currentUser=null;
async function refresh(){
 const {data:drivers,error}=await sb.from('drivers').select('id,profile_id,vehicle_id,profiles(full_name,phone,is_active),vehicles(registration_no)');
 if(error){$('driversList').textContent=error.message;return}
 $('driverCount').textContent=drivers.length;
 $('driverSelect').innerHTML='<option value="">Choose driver</option>'+drivers.map(d=>`<option value="${d.id}">${esc(d.profiles?.full_name||'Driver')}</option>`).join('');
 const {data:sessions}=await sb.from('duty_sessions').select('id,driver_id,started_at').eq('status','active');$('activeCount').textContent=(sessions||[]).length;
 const {data:deliveries}=await sb.from('deliveries').select('id,customer_name,delivery_address,status,driver_id,created_at').order('created_at',{ascending:false}).limit(50);
 $('deliveryCount').textContent=(deliveries||[]).filter(x=>!['delivered','cancelled'].includes(x.status)).length;
 $('driversList').innerHTML=drivers.map(d=>`<p><b>${esc(d.profiles?.full_name||'Driver')}</b> · ${esc(d.vehicles?.registration_no||'No vehicle')} · ${d.profiles?.is_active?'Active':'Disabled'}</p>`).join('')||'No drivers yet';
 $('deliveriesList').innerHTML='<table><thead><tr><th>Customer</th><th>Address</th><th>Status</th></tr></thead><tbody>'+(deliveries||[]).map(d=>`<tr><td>${esc(d.customer_name)}</td><td>${esc(d.delivery_address)}</td><td>${esc(d.status)}</td></tr>`).join('')+'</tbody></table>';
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('loginBtn').onclick=async()=>{const {data,error}=await sb.auth.signInWithPassword({email:$('email').value,password:$('password').value});if(error){$('message').textContent=error.message;return}currentUser=data.user;const {data:p}=await sb.from('profiles').select('role,is_active').eq('id',currentUser.id).single();if(p?.role!=='admin'||!p?.is_active){await sb.auth.signOut();$('message').textContent='This account is not an active admin.';return}$('loginCard').classList.add('hidden');$('dashboard').classList.remove('hidden');await refresh();};
$('logoutBtn').onclick=async()=>{await sb.auth.signOut();location.reload()};
$('createDelivery').onclick=async()=>{const payload={customer_name:$('customerName').value.trim(),customer_phone:$('customerPhone').value.trim()||null,delivery_address:$('deliveryAddress').value.trim(),driver_id:$('driverSelect').value||null,created_by:currentUser.id,assigned_at:$('driverSelect').value?new Date().toISOString():null};if(!payload.customer_name||!payload.delivery_address){alert('Enter customer name and address');return}const {error}=await sb.from('deliveries').insert(payload);if(error){alert(error.message);return}['customerName','customerPhone','deliveryAddress'].forEach(x=>$(x).value='');await refresh();};
