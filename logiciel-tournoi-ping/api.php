<?php
declare(strict_types=1);
session_name('tournoi_tt_session');
session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS']),'samesite'=>'Lax']);
session_start();
if (empty($_SESSION['csrf'])) { $_SESSION['csrf'] = bin2hex(random_bytes(32)); }
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
$dir=__DIR__;
if(!is_dir($dir.'/data')) mkdir($dir.'/data',0750,true);
if(!is_dir($dir.'/uploads')) mkdir($dir.'/uploads',0755,true);
try {
  $db=new PDO('sqlite:'.$dir.'/data/tournoi.sqlite');
  $db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
  $db->exec('PRAGMA foreign_keys=ON');
  $db->exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  $db->exec("CREATE TABLE IF NOT EXISTS tournaments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, date TEXT, group_size INTEGER NOT NULL DEFAULT 4, status TEXT NOT NULL DEFAULT 'registration', created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
  $db->exec("CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, club TEXT DEFAULT '', rank INTEGER NOT NULL DEFAULT 500, avatar TEXT DEFAULT '', approved INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
  $db->exec("CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY AUTOINCREMENT, tournament_id INTEGER NOT NULL, player_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', UNIQUE(tournament_id,player_id), FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE, FOREIGN KEY(player_id) REFERENCES players(id) ON DELETE CASCADE)");
  $db->exec("CREATE TABLE IF NOT EXISTS matches (id INTEGER PRIMARY KEY AUTOINCREMENT, tournament_id INTEGER NOT NULL, group_name TEXT NOT NULL, player_a INTEGER NOT NULL, player_b INTEGER NOT NULL, sets_a INTEGER, sets_b INTEGER, status TEXT NOT NULL DEFAULT 'todo', submitted_by INTEGER, confirmed_by INTEGER, contested_by INTEGER, dispute TEXT DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE, FOREIGN KEY(player_a) REFERENCES players(id), FOREIGN KEY(player_b) REFERENCES players(id))");
  $q=$db->prepare("SELECT value FROM settings WHERE key='admin_hash'");$q->execute();
  if(!$q->fetchColumn()){$s=$db->prepare("INSERT INTO settings(key,value) VALUES('admin_hash',?)");$s->execute([password_hash('Ping1max',PASSWORD_DEFAULT)]);}
} catch(Throwable $e){http_response_code(500);echo json_encode(['error'=>'Base de données indisponible. Vérifiez PHP PDO SQLite et les droits du dossier.']);exit;}
function out($data,$code=200){http_response_code($code);echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;}
function body(){return json_decode(file_get_contents('php://input'),true)??[];}
function admin(){return !empty($_SESSION['admin']);}
function playerId(){return (int)($_SESSION['player_id']??0);}
function needAdmin(){if(!admin())out(['error'=>'Accès administrateur requis.'],401);}
function needPlayer(){if(!playerId())out(['error'=>'Connectez-vous avec votre compte joueur.'],401);}
function playerRow($db,$id){$q=$db->prepare('SELECT id,name,email,club,rank,avatar,approved FROM players WHERE id=?');$q->execute([$id]);return $q->fetch(PDO::FETCH_ASSOC);}
function tournamentRow($db,$id){$q=$db->prepare('SELECT * FROM tournaments WHERE id=?');$q->execute([$id]);return $q->fetch(PDO::FETCH_ASSOC);}
function scoreCheck($a,$b){return is_int($a)&&is_int($b)&&$a>=0&&$b>=0&&$a<=3&&$b<=3&&$a!==$b&&max($a,$b)===3&&min($a,$b)<=2;}
$action=$_GET['action']??'';
if($_SERVER['REQUEST_METHOD']==='POST' && !hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN']??'')) out(['error'=>'Session expirée. Actualisez la page puis réessayez.'],419);
if($action==='bootstrap'){
 $t=$db->query("SELECT t.*, (SELECT COUNT(*) FROM entries e WHERE e.tournament_id=t.id AND e.status='approved') AS players_count FROM tournaments t ORDER BY t.id DESC")->fetchAll(PDO::FETCH_ASSOC);
 $me=playerId()?playerRow($db,playerId()):null;
 $res=['tournaments'=>$t,'me'=>$me,'admin'=>admin(),'csrf'=>$_SESSION['csrf']];
 if(admin()){
  $res['entries']=$db->query("SELECT e.id entry_id,e.status entry_status,t.name tournament_name,p.id player_id,p.name,p.email,p.club,p.rank,p.avatar FROM entries e JOIN tournaments t ON t.id=e.tournament_id JOIN players p ON p.id=e.player_id ORDER BY e.id DESC")->fetchAll(PDO::FETCH_ASSOC);
  $res['all_matches']=$db->query("SELECT m.*,t.name tournament_name,a.name player_a_name,b.name player_b_name FROM matches m JOIN tournaments t ON t.id=m.tournament_id JOIN players a ON a.id=m.player_a JOIN players b ON b.id=m.player_b ORDER BY m.id DESC")->fetchAll(PDO::FETCH_ASSOC);
 }
 if(playerId()){
  $q=$db->prepare("SELECT e.tournament_id,e.status entry_status,t.name tournament_name FROM entries e JOIN tournaments t ON t.id=e.tournament_id WHERE e.player_id=?");$q->execute([playerId()]);$res['my_entries']=$q->fetchAll(PDO::FETCH_ASSOC);
  $q=$db->prepare("SELECT m.*,t.name tournament_name,a.name player_a_name,b.name player_b_name FROM matches m JOIN tournaments t ON t.id=m.tournament_id JOIN players a ON a.id=m.player_a JOIN players b ON b.id=m.player_b WHERE m.player_a=? OR m.player_b=? ORDER BY m.id DESC");$q->execute([playerId(),playerId()]);$res['my_matches']=$q->fetchAll(PDO::FETCH_ASSOC);
  $q=$db->prepare("SELECT t.* FROM entries e JOIN tournaments t ON t.id=e.tournament_id WHERE e.player_id=? AND e.status='approved' ORDER BY COALESCE(t.date,'') DESC,t.id DESC LIMIT 1");$q->execute([playerId()]);$latest=$q->fetch(PDO::FETCH_ASSOC);
  if($latest){
   $latest['players_count']=(int)$db->query("SELECT COUNT(*) FROM entries WHERE tournament_id=".(int)$latest['id']." AND status='approved'")->fetchColumn();
   $res['latest_tournament']=$latest;
   $q=$db->prepare("SELECT m.*,t.name tournament_name,a.name player_a_name,b.name player_b_name FROM matches m JOIN tournaments t ON t.id=m.tournament_id JOIN players a ON a.id=m.player_a JOIN players b ON b.id=m.player_b WHERE m.tournament_id=? ORDER BY m.group_name,m.id");$q->execute([(int)$latest['id']]);$res['latest_matches']=$q->fetchAll(PDO::FETCH_ASSOC);
  }
 }
 out($res);
}
if($action==='admin_login'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $b=body();$q=$db->prepare("SELECT value FROM settings WHERE key='admin_hash'");$q->execute();$hash=$q->fetchColumn();
 if(password_verify((string)($b['password']??''),$hash)){session_regenerate_id(true);$_SESSION['admin']=true;out(['ok'=>true]);}out(['error'=>'Mot de passe incorrect.'],403);
}
if($action==='admin_logout'&&$_SERVER['REQUEST_METHOD']==='POST'){$_SESSION=[];session_destroy();out(['ok'=>true]);}
if($action==='player_register'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $name=trim($_POST['name']??'');$email=strtolower(trim($_POST['email']??''));$pass=$_POST['password']??'';$club=trim($_POST['club']??'');$rank=(int)($_POST['rank']??500);$tid=(int)($_POST['tournament_id']??0);
 if(strlen($name)<2||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($pass)<8||!$tid)out(['error'=>'Vérifiez votre nom, email, mot de passe (8 caractères minimum) et tournoi.'],400);
 $t=tournamentRow($db,$tid);if(!$t||$t['status']!=='registration')out(['error'=>'Les inscriptions à ce tournoi ne sont pas ouvertes.'],400);
 $q=$db->prepare('SELECT id FROM players WHERE email=?');$q->execute([$email]);if($q->fetch())out(['error'=>'Cette adresse email possède déjà un compte. Connectez-vous pour vous inscrire.'],409);
 $avatar='';
 if(!empty($_FILES['avatar']['tmp_name'])){
  if($_FILES['avatar']['size']>2*1024*1024)out(['error'=>'Image limitée à 2 Mo.'],400);
  $mime=(new finfo(FILEINFO_MIME_TYPE))->file($_FILES['avatar']['tmp_name']);
  $ext=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'][$mime]??null;
  if(!$ext)out(['error'=>'Avatar accepté : JPG, PNG ou WEBP.'],400);
  $avatar='uploads/'.bin2hex(random_bytes(12)).'.'.$ext;move_uploaded_file($_FILES['avatar']['tmp_name'],$dir.'/'.$avatar);
 }
 $clubRank=$club!==''?max(500,$rank):500;
 $q=$db->prepare('INSERT INTO players(name,email,password_hash,club,rank,avatar) VALUES(?,?,?,?,?,?)');
 try{$q->execute([$name,$email,password_hash($pass,PASSWORD_DEFAULT),$club,$clubRank,$avatar]);$pid=(int)$db->lastInsertId();$q=$db->prepare("INSERT INTO entries(tournament_id,player_id,status) VALUES(?,?,'pending')");$q->execute([$tid,$pid]);}
 catch(Throwable $e){out(['error'=>'Impossible de créer cette inscription.'],400);}
 out(['ok'=>true,'message'=>'Demande envoyée. Elle sera visible après validation par l’organisateur.']);
}
if($action==='player_login'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $b=body();$q=$db->prepare('SELECT * FROM players WHERE email=?');$q->execute([strtolower(trim($b['email']??''))]);$p=$q->fetch(PDO::FETCH_ASSOC);
 if(!$p||!password_verify((string)($b['password']??''),$p['password_hash']))out(['error'=>'Email ou mot de passe incorrect.'],403);
 session_regenerate_id(true);$_SESSION['player_id']=(int)$p['id'];out(['ok'=>true]);
}
if($action==='player_logout'&&$_SERVER['REQUEST_METHOD']==='POST'){unset($_SESSION['player_id']);out(['ok'=>true]);}
if($action==='player_join'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needPlayer();$b=body();$tid=(int)($b['tournament_id']??0);$t=tournamentRow($db,$tid);if(!$t||$t['status']!=='registration')out(['error'=>'Les inscriptions à ce tournoi ne sont pas ouvertes.'],400);
 try{$q=$db->prepare("INSERT INTO entries(tournament_id,player_id,status) VALUES(?,?,'pending')");$q->execute([$tid,playerId()]);}catch(Throwable $e){out(['error'=>'Vous avez déjà demandé votre inscription à ce tournoi.'],409);}
 out(['ok'=>true]);
}
if($action==='admin_create_tournament'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$name=trim($b['name']??'');if(!$name)out(['error'=>'Nom du tournoi obligatoire.'],400);
 $q=$db->prepare('INSERT INTO tournaments(name,date,group_size,status) VALUES(?,?,?,?)');$q->execute([$name,$b['date']??'',max(3,min(6,(int)($b['group_size']??4))),'registration']);out(['ok'=>true]);
}
if($action==='admin_tournament_status'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$status=$b['status']??'';if(!in_array($status,['registration','ongoing','closed'],true))out(['error'=>'Statut invalide.'],400);
 $q=$db->prepare('UPDATE tournaments SET status=? WHERE id=?');$q->execute([$status,(int)$b['id']]);out(['ok'=>true]);
}
if($action==='admin_entry'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$status=$b['status']??'';if(!in_array($status,['approved','rejected'],true))out(['error'=>'Décision invalide.'],400);
 $q=$db->prepare('UPDATE entries SET status=? WHERE id=?');$q->execute([$status,(int)$b['entry_id']]);
 if($status==='approved'){$q=$db->prepare('UPDATE players SET approved=1 WHERE id=(SELECT player_id FROM entries WHERE id=?)');$q->execute([(int)$b['entry_id']]);}
 out(['ok'=>true]);
}
if($action==='admin_generate'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$tid=(int)($b['id']??0);$t=tournamentRow($db,$tid);if(!$t)out(['error'=>'Tournoi introuvable.'],404);
 $q=$db->prepare("SELECT p.id FROM entries e JOIN players p ON p.id=e.player_id WHERE e.tournament_id=? AND e.status='approved' ORDER BY p.name");$q->execute([$tid]);$ids=array_map('intval',$q->fetchAll(PDO::FETCH_COLUMN));if(count($ids)<3)out(['error'=>'Il faut au moins trois inscriptions approuvées.'],400);
 $q=$db->prepare('SELECT COUNT(*) FROM matches WHERE tournament_id=?');$q->execute([$tid]);if((int)$q->fetchColumn()>0)out(['error'=>'Les poules sont déjà générées. La régénération est bloquée pour protéger les scores existants.'],409);$groups=array_chunk($ids,(int)$t['group_size']);$insert=$db->prepare("INSERT INTO matches(tournament_id,group_name,player_a,player_b) VALUES(?,?,?,?)");
 foreach($groups as $gi=>$group){$gn='Poule '.chr(65+$gi);$arr=$group;if(count($arr)%2)$arr[]=null;$n=count($arr);for($r=0;$r<$n-1;$r++){for($i=0;$i<$n/2;$i++){if($arr[$i]!==null&&$arr[$n-1-$i]!==null)$insert->execute([$tid,$gn,$arr[$i],$arr[$n-1-$i]]);} $arr=[$arr[0],$arr[$n-1],...array_slice($arr,1,$n-2)];}}
 $db->prepare("UPDATE tournaments SET status='ongoing' WHERE id=?")->execute([$tid]);out(['ok'=>true]);
}
if($action==='admin_change_password'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$old=$b['old']??'';$new=$b['new']??'';$q=$db->prepare("SELECT value FROM settings WHERE key='admin_hash'");$q->execute();if(!password_verify($old,$q->fetchColumn()))out(['error'=>'Mot de passe actuel incorrect.'],403);if(strlen($new)<8)out(['error'=>'Le nouveau mot de passe doit contenir au moins 8 caractères.'],400);$q=$db->prepare("UPDATE settings SET value=? WHERE key='admin_hash'");$q->execute([password_hash($new,PASSWORD_DEFAULT)]);out(['ok'=>true]);
}
if($action==='score_submit'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needPlayer();$b=body();$id=(int)$b['id'];$q=$db->prepare('SELECT * FROM matches WHERE id=?');$q->execute([$id]);$m=$q->fetch(PDO::FETCH_ASSOC);if(!$m||!in_array(playerId(),[(int)$m['player_a'],(int)$m['player_b']],true))out(['error'=>'Cette rencontre ne vous concerne pas.'],403);if(!scoreCheck($b['sets_a']??null,$b['sets_b']??null))out(['error'=>'Score invalide : format au meilleur des cinq manches, 3 manches gagnantes.'],400);
 $q=$db->prepare("UPDATE matches SET sets_a=?,sets_b=?,status='review',submitted_by=?,confirmed_by=NULL,contested_by=NULL,dispute='',updated_at=CURRENT_TIMESTAMP WHERE id=?");$q->execute([(int)$b['sets_a'],(int)$b['sets_b'],playerId(),$id]);out(['ok'=>true]);
}
if($action==='score_decision'&&$_SERVER['REQUEST_METHOD']==='POST'){
 $b=body();$id=(int)$b['id'];$q=$db->prepare('SELECT * FROM matches WHERE id=?');$q->execute([$id]);$m=$q->fetch(PDO::FETCH_ASSOC);if(!$m)out(['error'=>'Rencontre introuvable.'],404);
 $isAdmin=admin();$pid=playerId();$decision=$b['decision']??'';
 if(!$isAdmin){needPlayer();if(!in_array($pid,[(int)$m['player_a'],(int)$m['player_b']],true)||$pid===(int)$m['submitted_by'])out(['error'=>'Seul l’adversaire direct peut prendre cette décision.'],403);}
 if($decision==='confirm'){$q=$db->prepare("UPDATE matches SET status='confirmed',confirmed_by=?,contested_by=NULL,dispute='',updated_at=CURRENT_TIMESTAMP WHERE id=?");$q->execute([$isAdmin?0:$pid,$id]);}
 elseif($decision==='contest'){$reason=trim($b['reason']??'');if(!$reason)out(['error'=>'Indiquez le motif de contestation.'],400);$q=$db->prepare("UPDATE matches SET status='disputed',contested_by=?,dispute=?,updated_at=CURRENT_TIMESTAMP WHERE id=?");$q->execute([$isAdmin?0:$pid,$reason,$id]);}
 elseif($decision==='reopen'&&$isAdmin){$q=$db->prepare("UPDATE matches SET status='todo',sets_a=NULL,sets_b=NULL,submitted_by=NULL,confirmed_by=NULL,contested_by=NULL,dispute='',updated_at=CURRENT_TIMESTAMP WHERE id=?");$q->execute([$id]);}
 else out(['error'=>'Décision non autorisée.'],403);out(['ok'=>true]);
}
if($action==='admin_score_submit'&&$_SERVER['REQUEST_METHOD']==='POST'){
 needAdmin();$b=body();$id=(int)$b['id'];if(!scoreCheck($b['sets_a']??null,$b['sets_b']??null))out(['error'=>'Score invalide.'],400);$q=$db->prepare("UPDATE matches SET sets_a=?,sets_b=?,status='review',submitted_by=0,confirmed_by=NULL,contested_by=NULL,dispute='',updated_at=CURRENT_TIMESTAMP WHERE id=?");$q->execute([(int)$b['sets_a'],(int)$b['sets_b'],$id]);out(['ok'=>true]);
}
out(['error'=>'Action inconnue.'],404);
