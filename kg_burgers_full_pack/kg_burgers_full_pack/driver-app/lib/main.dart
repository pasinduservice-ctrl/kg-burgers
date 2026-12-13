import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:geolocator/geolocator.dart';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import 'package:connectivity_plus/connectivity_plus.dart';

const supabaseUrl = 'https://gamlbzhhknsxwfjuuqbi.supabase.co';
const supabasePublishableKey = 'sb_publishable_3BxEuxKncI4XEAwFexyWJg_V33qn18h';
final dbClient = Supabase.instance.client;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Supabase.initialize(url: supabaseUrl, anonKey: supabasePublishableKey);
  await LocalQueue.instance.open();
  runApp(const KgDriverApp());
}

class KgDriverApp extends StatelessWidget {
  const KgDriverApp({super.key});
  @override Widget build(BuildContext context) => MaterialApp(title:'KG BURGERS Driver',theme:ThemeData.dark().copyWith(colorScheme:ColorScheme.fromSeed(seedColor:const Color(0xffe2b52b),brightness:Brightness.dark)),home:const DriverHome());
}

class LocalQueue {
  LocalQueue._(); static final instance=LocalQueue._(); Database? db;
  Future<void> open() async { final path=p.join(await getDatabasesPath(),'kg_driver_queue.db'); db=await openDatabase(path,version:1,onCreate:(d,v)=>d.execute('CREATE TABLE gps_queue(client_event_id TEXT PRIMARY KEY,duty_session_id TEXT,driver_id TEXT,latitude REAL,longitude REAL,speed_kmh REAL,accuracy_m REAL,recorded_at TEXT)')); }
  Future<void> add(Map<String,dynamic> row) async { await db!.insert('gps_queue',row,conflictAlgorithm:ConflictAlgorithm.ignore); }
  Future<List<Map<String,dynamic>>> pending() async => db!.query('gps_queue',orderBy:'recorded_at ASC',limit:300);
  Future<void> ack(String id) async { await db!.delete('gps_queue',where:'client_event_id=?',whereArgs:[id]); }
}

class DriverHome extends StatefulWidget { const DriverHome({super.key}); @override State<DriverHome> createState()=>_DriverHomeState(); }
class _DriverHomeState extends State<DriverHome> {
  final email=TextEditingController(),password=TextEditingController(); String status='Sign in to continue'; String? activeDuty; String? driverId; Timer? gpsTimer; bool busy=false;
  Future<void> login() async { try { await dbClient.auth.signInWithPassword(email:email.text.trim(),password:password.text); final u=dbClient.auth.currentUser!; final d=await dbClient.from('drivers').select('id').eq('profile_id',u.id).single(); driverId=d['id'] as String; setState(()=>status='Signed in'); } catch(e){setState(()=>status='Login failed: $e');} }
  Future<void> startDuty() async { if(driverId==null)return; try { final id=await dbClient.rpc('start_duty'); activeDuty=id as String; await _requestLocationPermission(); gpsTimer=Timer.periodic(const Duration(seconds:10),(_)=>capture()); setState(()=>status='Duty active — location tracking is ON'); } catch(e){setState(()=>status='Could not start duty: $e');} }
  Future<void> _requestLocationPermission() async { bool enabled=await Geolocator.isLocationServiceEnabled(); if(!enabled)throw Exception('Please enable Location Services'); LocationPermission perm=await Geolocator.checkPermission(); if(perm==LocationPermission.denied)perm=await Geolocator.requestPermission(); if(perm==LocationPermission.denied||perm==LocationPermission.deniedForever)throw Exception('Location permission required'); }
  Future<void> capture() async { if(activeDuty==null)return; try { final pos=await Geolocator.getCurrentPosition(locationSettings:const LocationSettings(accuracy:LocationAccuracy.high,timeLimit:Duration(seconds:9))); await LocalQueue.instance.add({'client_event_id':const Uuid().v4(),'duty_session_id':activeDuty,'driver_id':driverId,'latitude':pos.latitude,'longitude':pos.longitude,'speed_kmh':pos.speed>=0?pos.speed*3.6:null,'accuracy_m':pos.accuracy,'recorded_at':DateTime.now().toUtc().toIso8601String()}); await syncQueue(); } catch(e){setState(()=>status='Duty active — GPS/sync issue: $e');} }
  Future<void> syncQueue() async { final connectivity=await Connectivity().checkConnectivity(); if(connectivity.contains(ConnectivityResult.none))return; for(final row in await LocalQueue.instance.pending()){ try { await dbClient.from('location_points').insert(row); await LocalQueue.instance.ack(row['client_event_id'] as String); } catch(_) { break; } } }
  Future<void> endDuty() async { try { gpsTimer?.cancel(); gpsTimer=null; await syncQueue(); await dbClient.rpc('end_duty'); activeDuty=null; setState(()=>status='Duty ended — location tracking stopped'); } catch(e){setState(()=>status='End duty error: $e');} }
  @override void dispose(){gpsTimer?.cancel();email.dispose();password.dispose();super.dispose();}
  @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('KG BURGERS Driver')),body:Padding(padding:const EdgeInsets.all(20),child:ListView(children:[const Text('Driver Login',style:TextStyle(fontSize:20)),TextField(controller:email,decoration:const InputDecoration(labelText:'Email')),TextField(controller:password,obscureText:true,decoration:const InputDecoration(labelText:'Password')),ElevatedButton(onPressed:busy?null:login,child:const Text('Sign in')),const SizedBox(height:20),Text(status),const SizedBox(height:12),ElevatedButton(onPressed:activeDuty==null?startDuty:null,child:const Text('START DUTY')),ElevatedButton(onPressed:activeDuty!=null?endDuty:null,child:const Text('END DUTY')),const Padding(padding:EdgeInsets.only(top:12),child:Text('When duty is active, location tracking continues between deliveries. Tracking stops when End Duty is completed. Your phone displays location permission/status indicators. A 10-second interval is a target and may be limited by the phone OS.',style:TextStyle(color:Colors.amber)))])));
}
