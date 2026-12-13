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

let lastReportRows = [];

const reportDate = d => {
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
};

function setReportDates() {
  const now = new Date();
  const period = document.getElementById('reportPeriod').value;

  let start = new Date(now.getFullYear(),now.getMonth(),now.getDate());
  let end = new Date(start);

  if(period === 'weekly') {
    const day = (start.getDay()+6)%7;
    start.setDate(start.getDate()-day);
    end = new Date(start);
    end.setDate(end.getDate()+6);
  }

  if(period === 'monthly') {
    start = new Date(now.getFullYear(),now.getMonth(),1);
    end = new Date(now.getFullYear(),now.getMonth()+1,0);
  }

  if(period !== 'custom') {
    document.getElementById('reportStart').value = reportDate(start);
    document.getElementById('reportEnd').value = reportDate(end);
  }
}

async function generateOrdersReport() {
  const startValue = document.getElementById('reportStart').value;
  const endValue = document.getElementById('reportEnd').value;

  if(!startValue || !endValue || startValue > endValue) {
    document.getElementById('reportMessage').textContent =
      'Please select valid dates.';
    return;
  }

  const start = new Date(startValue+'T00:00:00');
  const end = new Date(endValue+'T00:00:00');
  end.setDate(end.getDate()+1);

  const btn = document.getElementById('generateReport');
  btn.disabled = true;

  try {
    const {data,error} = await sb
      .from('deliveries')
      .select('id,customer_name,customer_phone,delivery_address,status,created_at,driver_id,drivers(profiles(full_name))')
      .gte('created_at',start.toISOString())
      .lt('created_at',end.toISOString())
      .order('created_at',{ascending:false});

    if(error) throw error;

    lastReportRows = data || [];

    const delivered = lastReportRows.filter(x=>x.status==='delivered').length;
    const cancelled = lastReportRows.filter(x=>x.status==='cancelled').length;
    const pending = lastReportRows.length-delivered-cancelled;

    document.getElementById('reportTotal').textContent=lastReportRows.length;
    document.getElementById('reportDelivered').textContent=delivered;
    document.getElementById('reportPending').textContent=pending;
    document.getElementById('reportCancelled').textContent=cancelled;

    document.getElementById('reportRange').textContent =
      `Report: ${startValue} to ${endValue}`;

    const drivers = {};

    lastReportRows.forEach(order=>{
      const name = order.drivers?.profiles?.full_name || 'Unassigned';

      if(!drivers[name]) {
        drivers[name]={total:0,delivered:0,pending:0,cancelled:0};
      }

      drivers[name].total++;

      if(order.status==='delivered') drivers[name].delivered++;
      else if(order.status==='cancelled') drivers[name].cancelled++;
      else drivers[name].pending++;
    });

    const safe = value => String(value ?? '').replace(/[&<>"']/g,c=>({
      '&':'&amp;','<':'&lt;','>':'&gt;',
      '"':'&quot;',"'":'&#39;'
    }[c]));

    document.getElementById('driverReport').innerHTML =
      `<table><tr><th>Driver</th><th>Total</th><th>Delivered</th><th>Pending</th><th>Cancelled</th></tr>`+
      Object.entries(drivers).map(([name,v])=>
        `<tr><td>${safe(name)}</td><td>${v.total}</td><td>${v.delivered}</td><td>${v.pending}</td><td>${v.cancelled}</td></tr>`
      ).join('')+'</table>';

    document.getElementById('orderReport').innerHTML =
      `<table><tr><th>Date</th><th>Customer</th><th>Driver</th><th>Status</th></tr>`+
      lastReportRows.map(o=>
        `<tr><td>${safe(new Date(o.created_at).toLocaleString())}</td><td>${safe(o.customer_name)}</td><td>${safe(o.drivers?.profiles?.full_name || 'Unassigned')}</td><td>${safe(o.status)}</td></tr>`
      ).join('')+'</table>';

    document.getElementById('reportMessage').textContent =
      'Report generated successfully.';

    document.getElementById('exportReport').disabled =
      lastReportRows.length===0;

  } catch(error) {
    document.getElementById('reportMessage').textContent =
      'Report Error: '+error.message;
  } finally {
    btn.disabled=false;
  }
}

function exportOrdersReport() {
  if(!lastReportRows.length) return;

  const rows = [
    ['Date','Customer','Phone','Address','Driver','Status'],
    ...lastReportRows.map(o=>[
      o.created_at,
      o.customer_name,
      o.customer_phone || '',
      o.delivery_address,
      o.drivers?.profiles?.full_name || 'Unassigned',
      o.status
    ])
  ];

  const csv = rows.map(row=>row.map(value=>
    '"'+String(value??'').replace(/"/g,'""')+'"'
  ).join(',')).join('\r\n');

  const blob = new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');

  a.href=url;
  a.download='KG_BURGERS_Orders_Report.csv';
  a.click();

  URL.revokeObjectURL(url);
}

document.getElementById('reportPeriod')
  .addEventListener('change',setReportDates);

document.getElementById('generateReport')
  .addEventListener('click',generateOrdersReport);

document.getElementById('exportReport')
  .addEventListener('click',exportOrdersReport);

setReportDates();


// =====================================
// KG BURGERS - RIDER MANAGEMENT
// =====================================

const riderMessage = document.getElementById('riderMessage');

function riderText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]));
}

// Load vehicles into the Add Rider form
async function loadRiderVehicles() {
  const select = document.getElementById('riderVehicle');

  const { data, error } = await sb
    .from('vehicles')
    .select('id,label,registration_no')
    .eq('is_active', true)
    .order('label');

  if (error) {
    riderMessage.textContent = 'Vehicle loading error: ' + error.message;
    return;
  }

  select.innerHTML = '<option value="">No Vehicle Assigned</option>';

  (data || []).forEach(vehicle => {
    const option = document.createElement('option');
    option.value = vehicle.id;
    option.textContent =
      `${vehicle.label} - ${vehicle.registration_no}`;
    select.appendChild(option);
  });
}

// Load active riders
async function loadRiders() {
  const list = document.getElementById('riderList');
  list.textContent = 'Loading riders...';

  const { data, error } = await sb
    .from('drivers')
    .select(`
      id,
      profile_id,
      profiles(full_name,phone),
      vehicles(label,registration_no)
    `)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error) {
    list.textContent = 'Rider loading error: ' + error.message;
    return;
  }

  if (!data || data.length === 0) {
    list.textContent = 'No active riders found.';
    return;
  }

  list.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Phone</th>
          <th>Vehicle</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.map(rider => `
          <tr>
            <td>${riderText(rider.profiles?.full_name)}</td>
            <td>${riderText(rider.profiles?.phone || '-')}</td>
            <td>${riderText(
              rider.vehicles
                ? rider.vehicles.label + ' - ' +
                  rider.vehicles.registration_no
                : 'Not assigned'
            )}</td>
            <td>
              <button
                type="button"
                class="deactivateRiderBtn"
                data-id="${riderText(rider.id)}">
                Deactivate
              </button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

// Add Rider using the deployed Edge Function
async function addRider() {
  const name = document.getElementById('riderName').value.trim();
  const phone = document.getElementById('riderPhone').value.trim();
  const email = document.getElementById('riderEmail').value.trim();
  const password = document.getElementById('riderPassword').value;
  const vehicleId = document.getElementById('riderVehicle').value || null;
  const language = document.getElementById('riderLanguage').value;

  if (!name || !email || !password) {
    riderMessage.textContent =
      'Please enter rider name, email and password.';
    return;
  }

  if (password.length < 8) {
    riderMessage.textContent =
      'Password must have at least 8 characters.';
    return;
  }

  const button = document.getElementById('addRiderBtn');
  button.disabled = true;
  riderMessage.textContent = 'Creating rider account...';

  try {
    const { data, error } = await sb.functions.invoke(
      'create-driver',
      {
        body: {
          full_name: name,
          phone: phone,
          email: email,
          password: password,
          vehicle_id: vehicleId,
          preferred_language: language
        }
      }
    );

    if (error) throw error;

    if (data?.error) {
      throw new Error(data.error);
    }

    riderMessage.textContent = 'Rider added successfully!';

    document.getElementById('riderName').value = '';
    document.getElementById('riderPhone').value = '';
    document.getElementById('riderEmail').value = '';
    document.getElementById('riderPassword').value = '';
    document.getElementById('riderVehicle').value = '';

    await loadRiders();

  } catch (error) {
    riderMessage.textContent =
      'Add Rider Error: ' + error.message;
  } finally {
    button.disabled = false;
  }
}

// Deactivate Rider
async function deactivateRider(driverId) {
  const confirmed = confirm(
    'Are you sure you want to deactivate this rider?'
  );

  if (!confirmed) return;

  riderMessage.textContent = 'Deactivating rider...';

  const { error } = await sb.rpc(
    'admin_deactivate_driver',
    { p_driver_id: driverId }
  );

  if (error) {
    riderMessage.textContent =
      'Deactivate Error: ' + error.message;
    return;
  }

  riderMessage.textContent =
    'Rider deactivated successfully.';

  await loadRiders();
}

// Button events
document.getElementById('addRiderBtn')
  .addEventListener('click', addRider);

document.getElementById('riderList')
  .addEventListener('click', event => {
    const button = event.target.closest('.deactivateRiderBtn');

    if (button) {
      deactivateRider(button.dataset.id);
    }
  });

// Initial loading
loadRiderVehicles();
loadRiders();
