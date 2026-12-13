/* KG BURGERS admin dashboard. Driver accounts are created by the admin-only Edge Function. */
const cfg = window.KG_CONFIG || {};
const sb = window.supabase.createClient(cfg.supabaseUrl || '', cfg.supabasePublishableKey || '');
const $ = id => document.getElementById(id);
let currentUser = null;
let vehiclesCache = [];

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function setMessage(id, message, isError = false) {
  $(id).textContent = message;
  $(id).classList.toggle('error', isError);
}

async function loadVehicles() {
  const { data, error } = await sb.from('vehicles').select('id,label,registration_no,vehicle_type,is_active').eq('is_active', true).order('registration_no');
  if (error) throw error;
  vehiclesCache = data || [];
  const options = '<option value="">No vehicle assigned</option>' + vehiclesCache.map(v => `<option value="${esc(v.id)}">${esc(v.registration_no)} — ${esc(v.label || v.vehicle_type)}</option>`).join('');
  $('newDriverVehicle').innerHTML = options;
}

async function refresh() {
  const { data: drivers, error } = await sb.from('drivers')
    .select('id,profile_id,vehicle_id,is_active,profiles(full_name,phone,is_active),vehicles(registration_no,label)')
    .order('created_at', { ascending: false });
  if (error) { $('driversList').textContent = error.message; return; }
  const rows = drivers || [];
  $('driverCount').textContent = rows.filter(d => d.is_active && d.profiles?.is_active).length;
  $('driverSelect').innerHTML = '<option value="">Choose driver</option>' + rows.filter(d => d.is_active && d.profiles?.is_active).map(d => `<option value="${esc(d.id)}">${esc(d.profiles?.full_name || 'Driver')}</option>`).join('');
  const { data: sessions } = await sb.from('duty_sessions').select('id').eq('status', 'active');
  $('activeCount').textContent = (sessions || []).length;
  const { data: deliveries } = await sb.from('deliveries').select('id,customer_name,delivery_address,status,driver_id,created_at').order('created_at', { ascending: false }).limit(50);
  $('deliveryCount').textContent = (deliveries || []).filter(x => !['delivered','cancelled'].includes(x.status)).length;
  $('driversList').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Driver</th><th>Phone</th><th>Vehicle</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map(d => {
    const active = d.is_active && d.profiles?.is_active;
    const vehicleOptions = '<option value="">No vehicle</option>' + vehiclesCache.map(v => `<option value="${esc(v.id)}" ${d.vehicle_id === v.id ? 'selected' : ''}>${esc(v.registration_no)}</option>`).join('');
    return `<tr><td>${esc(d.profiles?.full_name || 'Driver')}</td><td>${esc(d.profiles?.phone || '—')}</td><td><select aria-label="Vehicle for ${esc(d.profiles?.full_name)}" data-vehicle-driver="${esc(d.id)}">${vehicleOptions}</select></td><td><span class="status ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span></td><td><button class="small secondary" data-edit-driver="${esc(d.profile_id)}" data-name="${esc(d.profiles?.full_name || '')}" data-phone="${esc(d.profiles?.phone || '')}">Edit</button> <button class="small ${active ? 'danger' : 'secondary'}" data-toggle-driver="${esc(d.id)}" data-profile="${esc(d.profile_id)}" data-active="${active}">${active ? 'Deactivate' : 'Activate'}</button></td></tr>`;
  }).join('')}</tbody></table></div>` : 'No drivers yet';
  $('deliveriesList').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Address</th><th>Status</th></tr></thead><tbody>' + (deliveries || []).map(d => `<tr><td>${esc(d.customer_name)}</td><td>${esc(d.delivery_address)}</td><td>${esc(d.status)}</td></tr>`).join('') + '</tbody></table></div>';
}

$('loginBtn').onclick = async () => {
  setMessage('message', 'Signing in…');
  const { data, error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
  if (error) { setMessage('message', error.message, true); return; }
  currentUser = data.user;
  const { data: profile, error: profileError } = await sb.from('profiles').select('role,is_active').eq('id', currentUser.id).single();
  if (profileError || profile?.role !== 'admin' || !profile?.is_active) {
    await sb.auth.signOut(); setMessage('message', 'This account is not an active admin.', true); return;
  }
  $('loginCard').classList.add('hidden'); $('dashboard').classList.remove('hidden');
  try { await loadVehicles(); await refresh(); } catch (e) { alert(e.message || String(e)); }
};

$('logoutBtn').onclick = async () => { await sb.auth.signOut(); location.reload(); };

$('addDriverBtn').onclick = async () => {
  const payload = {
    full_name: $('driverName').value.trim(), phone: $('driverPhone').value.trim(),
    email: $('driverEmail').value.trim(), password: $('driverPassword').value,
    preferred_language: $('driverLanguage').value, vehicle_id: $('newDriverVehicle').value || null
  };
  if (!payload.full_name || !payload.email || !payload.password) { setMessage('driverMessage', 'Name, email and password are required.', true); return; }
  if (payload.password.length < 8) { setMessage('driverMessage', 'Password must contain at least 8 characters.', true); return; }
  $('addDriverBtn').disabled = true; setMessage('driverMessage', 'Creating driver account…');
  try {
    const { data, error } = await sb.functions.invoke('create-driver', { body: payload });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'Driver creation failed.');
    ['driverName','driverPhone','driverEmail','driverPassword'].forEach(id => $(id).value = '');
    $('newDriverVehicle').value = '';
    setMessage('driverMessage', `Driver created successfully: ${data.email}`);
    await refresh();
  } catch (e) { setMessage('driverMessage', e.message || String(e), true); }
  finally { $('addDriverBtn').disabled = false; }
};

$('driversList').addEventListener('change', async e => {
  const id = e.target.dataset.vehicleDriver;
  if (!id) return;
  const { error } = await sb.from('drivers').update({ vehicle_id: e.target.value || null }).eq('id', id);
  if (error) { alert('Vehicle update failed: ' + error.message); await refresh(); }
});
$('driversList').addEventListener('click', async e => {
  const editBtn = e.target.closest('[data-edit-driver]');
  if (editBtn) {
    const full_name = prompt('Driver name:', editBtn.dataset.name || '');
    if (full_name === null) return;
    const phone = prompt('Phone number:', editBtn.dataset.phone || '');
    if (phone === null) return;
    if (!full_name.trim()) { alert('Driver name is required.'); return; }
    const { error } = await sb.from('profiles').update({ full_name: full_name.trim(), phone: phone.trim() || null, updated_at: new Date().toISOString() }).eq('id', editBtn.dataset.editDriver);
    if (error) alert('Update failed: ' + error.message);
    await refresh();
    return;
  }
  const btn = e.target.closest('[data-toggle-driver]');
  if (!btn) return;
  const next = btn.dataset.active !== 'true';
  const prompt = next ? 'Activate this driver?' : 'Deactivate this driver? The driver will no longer be able to sign in or start duty.';
  if (!confirm(prompt)) return;
  btn.disabled = true;
  const profileId = btn.dataset.profile;
  const driverId = btn.dataset.toggleDriver;
  const { error: profileError } = await sb.from('profiles').update({ is_active: next, updated_at: new Date().toISOString() }).eq('id', profileId);
  if (profileError) { alert(profileError.message); btn.disabled = false; return; }
  const { error: driverError } = await sb.from('drivers').update({ is_active: next, archived_at: next ? null : new Date().toISOString() }).eq('id', driverId);
  if (driverError) alert(driverError.message);
  await refresh();
});

$('createDelivery').onclick = async () => {
  const payload = { customer_name: $('customerName').value.trim(), customer_phone: $('customerPhone').value.trim() || null, delivery_address: $('deliveryAddress').value.trim(), driver_id: $('driverSelect').value || null, created_by: currentUser.id, assigned_at: $('driverSelect').value ? new Date().toISOString() : null };
  if (!payload.customer_name || !payload.delivery_address) { alert('Enter customer name and address'); return; }
  const { error } = await sb.from('deliveries').insert(payload);
  if (error) { alert(error.message); return; }
  ['customerName','customerPhone','deliveryAddress'].forEach(x => $(x).value = ''); await refresh();
};
