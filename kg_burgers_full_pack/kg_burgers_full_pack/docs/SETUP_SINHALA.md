# KG BURGERS Setup Guide (සරල සිංහලෙන්)

## 1. Supabase Database එක
1. Supabase Dashboard එකේ KG BURGERS project එක open කරන්න.
2. වම් පැත්තේ **SQL Editor** → **New query** යන්න.
3. `supabase/schema.sql` file එකේ සියල්ල copy කර SQL Editor එකට paste කරන්න.
4. **Run** ඔබන්න. Error එකක් ආවොත් ඉදිරියට නොගොස් error text එක පරීක්ෂා කරන්න.

## 2. Admin account එක
1. Supabase → Authentication → Users → Add user මඟින් ඔයාගේ admin email එකෙන් user එකක් සාදන්න.
2. ඒ user එකට අදාළ profile row එක `profiles` table එකට එකතු කරන්න (Auth user ID එකම `id` ලෙස යොදන්න; full_name සහ role='admin').
3. Driver users සඳහා Auth user එකක් සාදා `profiles` row එක `role='driver'` ලෙස එක්කර `drivers` table එකට සම්බන්ධ කරන්න.
4. `service_role` key එක browser/app එකට දාන්න එපා.

## 3. Admin Dashboard
1. `admin-dashboard/config.example.js` copy කර `config.js` ලෙස rename කරන්න.
2. `PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE` වෙනුවට ඔයාගේ publishable key එක දාන්න.
3. `index.html` browser එකෙන් local test කළ හැක. Hosting සඳහා GitHub repository එකකට push කර Netlify deploy කරන්න.
4. Admin login එකෙන් ඇතුළු වීමට `profiles.role` අගය `admin` සහ `is_active=true` විය යුතුයි.

## 4. Driver App
1. Flutter SDK සහ Android Studio install කරන්න.
2. `driver-app` folder එක open කර terminal එකේ `flutter pub get` run කරන්න.
3. `driver-app/lib/main.dart` හි publishable key එක දාන්න.
4. Android device එකකට `flutter run` කර පරීක්ෂා කරන්න.

## 5. GPS ගැන වැදගත්
- මේ starter එකේ 10 seconds target timer එකක් සහ foreground app open තිබෙන විට location capture එකක් ඇත.
- **මෙය තවම production background tracking service එකක් නොවේ.** App එක background/minimized වුවත් duty පුරා reliable tracking ලබාගැනීමට Android foreground service + persistent notification සහ iOS background location capability/permission නිසි ලෙස එක්කර, සැබෑ devices වල test කළ යුතුයි.
- iOS build/signing සඳහා macOS + Xcode අවශ්‍යයි (හෝ අනුමත cloud build service එකක්).
- Phone එක off නම් GPS ලබාගත නොහැක. OS permission, battery saver, force-stop සහ network තත්ත්වය update frequency එකට බලපායි.
- Offline GPS queue එක SQLite තුළ තබා server එක acknowledge කළ පසු පමණක් ඉවත් කරයි.

## 6. මාස 6ක retention
`schema.sql` තුළ `delete_old_tracking_data()` function එක ඇත. Supabase Dashboard → Integrations/Extensions/Cron available නම් daily schedule එකක් සකස් කර එම function එක privileged scheduler එකකින් call කරන්න. Cron enable කර නොමැති නම් cleanup ස්වයංක්‍රීයව සිදු නොවේ. Service role/secret key එක client app එකට නොදමන්න.

## 7. Logo
`docs/LOGO_PLACEMENT.md` බලන්න.

## 4.1 Driver account create කිරීම (Admin Dashboard)
1. Supabase → Edge Functions → create-driver function එක deploy කර තිබිය යුතුයි.
2. Function එකේ JWT verification ON තබන්න. `SUPABASE_SERVICE_ROLE_KEY` එක function server-side secret එකක් පමණයි; HTML/JS/app code එකට දාන්න එපා.
3. Admin Dashboard එකට login වුණාම Add Driver form එකෙන් නම, phone, email, password, language සහ optional vehicle තෝරන්න.
4. Driver create කළ පසු Driver Management list එකෙන් නම/phone edit කරන්න, vehicle assign කරන්න, අවශ්‍ය විට deactivate කරන්න පුළුවන්.
5. Driver deactivate කළ විට profile සහ driver record දෙකම inactive වේ. නැවත Activate කළ හැක.
