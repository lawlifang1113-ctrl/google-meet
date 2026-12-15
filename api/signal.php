<?php
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$dir=dirname(__DIR__).'/data/rooms'; if(!is_dir($dir)) mkdir($dir,0775,true);
function reply($d,$s=200){http_response_code($s);echo json_encode($d,JSON_UNESCAPED_SLASHES);exit;}
$in=json_decode(file_get_contents('php://input'),true)?:[]; $action=$in['action']??$_GET['action']??'';
$code=strtolower(preg_replace('/[^a-z0-9]/i','',(string)($in['code']??$_GET['code']??'')));
if(strlen($code)!==10) reply(['ok'=>false,'error'=>'Invalid meeting code'],400);
$file="$dir/$code.json"; if(!file_exists($file)) reply(['ok'=>false,'error'=>'Meeting not found'],404);
$fp=fopen($file,'c+'); if(!$fp) reply(['ok'=>false,'error'=>'Storage unavailable'],500); flock($fp,LOCK_EX); $raw=stream_get_contents($fp); $room=json_decode($raw,true)?:['participants'=>[],'signals'=>[],'events'=>[],'nextEventId'=>1];
$now=time(); foreach($room['participants'] as $id=>$p) if($now-($p['lastSeen']??0)>15){unset($room['participants'][$id],$room['signals'][$id]);$room['events'][]=['id'=>$room['nextEventId']++,'type'=>'user_left','participantId'=>$id,'name'=>$p['name']??'Participant','time'=>$now];}
$id=preg_replace('/[^a-zA-Z0-9_-]/','',(string)($in['participantId']??''));
if($action==='join'){
 if(!$id) $id=bin2hex(random_bytes(8)); $name=trim(substr((string)($in['name']??'Google User'),0,40)); if($name==='')$name='Google User';
 $room['participants'][$id]=['id'=>$id,'name'=>$name,'mic'=>!empty($in['mic']),'camera'=>!empty($in['camera']),'screen'=>false,'hand'=>false,'lastSeen'=>$now]; $room['signals'][$id]=[];
 $room['events'][]=['id'=>$room['nextEventId']++,'type'=>'user_joined','participantId'=>$id,'name'=>$name,'time'=>$now];
 reply_save($fp,$room,['ok'=>true,'participantId'=>$id,'participants'=>array_values($room['participants'])]);
}
if(!$id || !isset($room['participants'][$id])) { flock($fp,LOCK_UN);fclose($fp);reply(['ok'=>false,'error'=>'Participant not joined'],403); }
if($action==='heartbeat'){
 $p=&$room['participants'][$id]; $p['lastSeen']=$now; foreach(['mic','camera','screen','hand'] as $k) if(isset($in[$k]))$p[$k]=(bool)$in[$k];
 $signals=$room['signals'][$id]??[]; $room['signals'][$id]=[]; $events=array_values(array_filter($room['events'],fn($e)=>($e['time']??0)>$now-90 && ($e['participantId']??'')!==$id));
 reply_save($fp,$room,['ok'=>true,'participants'=>array_values($room['participants']),'signals'=>$signals,'events'=>$events]);
}
if($action==='signal'){
 $to=preg_replace('/[^a-zA-Z0-9_-]/','',(string)($in['to']??'')); if(!$to||!isset($room['participants'][$to])) reply_unlock($fp,['ok'=>false,'error'=>'Recipient unavailable'],404);
 $room['signals'][$to][]=['from'=>$id,'payload'=>$in['payload']??[],'time'=>$now]; reply_save($fp,$room,['ok'=>true]);
}
if($action==='event'){
 $allowed=['chat','reaction','caption','hand','screen'];$type=$in['type']??''; if(!in_array($type,$allowed,true))reply_unlock($fp,['ok'=>false,'error'=>'Invalid event'],400);
 $room['events'][]=['id'=>$room['nextEventId']++,'type'=>$type,'participantId'=>$id,'name'=>$room['participants'][$id]['name'],'data'=>$in['data']??[],'time'=>$now]; if(count($room['events'])>250)$room['events']=array_slice($room['events'],-200); reply_save($fp,$room,['ok'=>true]);
}
if($action==='leave'){
 $name=$room['participants'][$id]['name']??'Participant';unset($room['participants'][$id],$room['signals'][$id]);$room['events'][]=['id'=>$room['nextEventId']++,'type'=>'user_left','participantId'=>$id,'name'=>$name,'time'=>$now];reply_save($fp,$room,['ok'=>true]);
}
reply_unlock($fp,['ok'=>false,'error'=>'Unknown action'],400);
function reply_save($fp,$room,$out){rewind($fp);ftruncate($fp,0);fwrite($fp,json_encode($room,JSON_UNESCAPED_SLASHES));fflush($fp);flock($fp,LOCK_UN);fclose($fp);reply($out);}
function reply_unlock($fp,$out,$s=200){flock($fp,LOCK_UN);fclose($fp);reply($out,$s);}
