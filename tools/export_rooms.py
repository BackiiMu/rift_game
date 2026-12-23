# python3 -I tools/export_rooms.py — 방 틀(game/rooms)과 규칙(game/rules)을 data/로 복사하고,
# 방 시안(game/rooms_mock.html)의 타일·배경·몹 그림을 PNG로 뽑는다. Chrome 필요.
import base64, json, pathlib, re, shutil, subprocess, tempfile
here = pathlib.Path(__file__).resolve().parent.parent
game = here.parent / "Character_editor" / "game"
subprocess.run(["node", str(here / "tools" / "widen.mjs")], check=True)
bundle = (here / "data" / "rooms_wide" / "rooms_bundle.js").read_text()
rooms = json.loads(bundle[bundle.index("window.ROOM_TEMPLATES=") + len("window.ROOM_TEMPLATES="):].rstrip().rstrip(";"))
(here / "data" / "rooms.json").write_text(json.dumps(rooms, ensure_ascii=False))
for f in (game / "rules").glob("*.json"):
    shutil.copy(f, here / "data" / f.name)

html = (game / "rooms_mock.html").read_text()
html = html.replace('src="../rig.bundle.js', f'src="{(game.parent / "rig.bundle.js").as_uri()}').replace('src="game_data.js', f'src="{(game / "game_data.js").as_uri()}')
tail = "setRoom(clamp((+Q.get(\"room\")||1)-1,0,3));\nrequestAnimationFrame(frame);"
assert tail in html
dump = """
var S=12;
// 시안의 buildTiles를 12px 칸으로 옮긴 것. 이끼와 풀은 없다.
function buildBig(G,o){
  var W=G.cols*S,H=G.rows*S,M=new Uint8Array(W*H),I=new Img(W,H);
  for(var py=0;py<H;py++)for(var px=0;px<W;px++){
    var tx=(px/S)|0,ty=(py/S)|0,lx=px%%S,ly=py%%S;if(!G.solid(tx,ty))continue;var s=1;
    if(ty<G.rows-1&&!G.solid(tx,ty+1)){var cut=(hash(px>>1,tx,ty)*4)|0;if(ly>=S-cut)s=0}
    if(s&&tx>0&&!G.solid(tx-1,ty)&&lx<2&&hash(px,py,5)<.3)s=0;
    if(s&&tx<G.cols-1&&!G.solid(tx+1,ty)&&lx>S-3&&hash(px,py,6)<.3)s=0;
    M[py*W+px]=s}
  var isS=function(x,y){return y<0?true:x<0||x>=W||y>=H?true:M[y*W+x]===1};
  var pal=o.pal.map(H2);
  for(var py=0;py<H;py++)for(var px=0;px<W;px++){
    if(!M[py*W+px])continue;
    var ty=(py/S)|0,tx=(px/S)|0,off=(ty&1)*S,u=px+off,lx=u%%(S*2),ly=py%%S,bid=(u/(S*2))|0,bh=hash(bid,ty,11);
    var c=pal[(bh*4)|0];
    if(lx===0||ly===S-1)c=mix(c,[9,7,20],.75);
    else{
      if(ly===0||lx===1)c=sh(c,1.26);else if(lx===S*2-1||ly===S-2)c=sh(c,.84);
      c=sh(c,.9+hash(px,py,3)*.2);
      if(bh>.82&&Math.abs(lx-S-(ly-5)*1.4)<.7&&ly>0&&ly<S-1)c=sh(c,.5);
      if(bh<.1&&hash(px,py,8)<.18)c=sh(c,.7)}
    if(G.get(tx,ty)===6){
      if((((px*3+py*5+ty*7)%%13)<=1||((px*5-py*3+tx*11)%%17)<=1)&&ly>0&&ly<S-1)c=hash(px,py,2)>.86?[230,100,36]:[8,5,14];
      c=sh(c,.86);if(ly===0)c=mix(c,[190,90,50],.35)}
    if(!isS(px,py-1))c=mix(sh(c,1.35),o.rim,.28);
    if(px>0&&!isS(px-1,py))c=sh(c,1.2);
    if(px<W-1&&!isS(px+1,py))c=sh(c,.7);
    if(py<H-1&&!isS(px,py+1))c=sh(c,.55);else if(py<H-2&&!isS(px,py+2))c=sh(c,.78);
    if(py>H-50)c=sh(c,1-(py-(H-50))/50*.82);
    if(o.tint)c=mix(c,o.tint,o.ta);
    I.set(px,py,c)}
  return I.done()}
var TPL=%s, out={}, STYLE=[makeR1(),makeR2(),makeR3(),makeR4()], NAMES=["combat","memory","shop","hazard"];
var BIG={W:1440,H:368};
STYLE.forEach(function(R,i){
  var w=function(f){return Math.round(VW+(BIG.W-VW)*f)},h=function(f){return Math.round(VH+(BIG.H-VH)*f)},n=NAMES[i];
  out["rooms/"+n+"_far"]=buildFar(w(FAR_F),h(FAR_F),R.far).toDataURL();
  out["rooms/"+n+"_mid"]=buildMid(w(MID_F),h(MID_F),R.mid).img.toDataURL();
  out["rooms/"+n+"_near"]=buildNear(w(NEAR_F),h(NEAR_F),R.near).img.toDataURL();
});
TPL.forEach(function(t){
  var style=STYLE[{memory:1,shop:2,rest:2,hazard:3}[t.type]||0].tile, groups=Object.keys(t.opt).sort();
  for(var mir=0;mir<(t.mirror?2:1);mir++)for(var mask=0;mask<(1<<groups.length);mask++){
    var a=t.grid.map(function(s){return s.split("")});
    var R=function(c,x0,y0,x1,y1){for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++)if(x>=0&&y>=0&&x<t.cols&&y<t.rows)a[y][x]=c};
    var on=groups.filter(function(g,k){return mask>>k&1});
    on.forEach(function(g){t.opt[g].forEach(function(op){R(op[0],op[1],op[2],op[3],op[4])})});
    t.doors.forEach(function(d){var y=d.y==null?t.rf-5:d.y,h=d.h==null?5:d.h;
      if(d.side==="L")R(".",0,y,1,y+h-1);else if(d.side==="R")R(".",t.cols-2,y,t.cols-1,y+h-1);else if(d.side==="U")R(".",d.x,0,d.x+d.w-1,1);else R(".",d.x,t.rf,d.x+d.w-1,t.rows-1)});
    if(mir)a.forEach(function(r){r.reverse()});
    var G=new Grid(t.cols,t.rows);
    for(var y=0;y<t.rows;y++)for(var x=0;x<t.cols;x++)G.g[y*t.cols+x]={"#":1,"-":1,"~":6}[a[y][x]]||0;
    var c=buildBig(G,style),x2=c.getContext("2d");
    for(var y2=1;y2<t.rows;y2++)for(var x3=0;x3<t.cols;x3++)if(a[y2][x3]==="^"){var e=x3;while(e+1<t.cols&&a[y2][e+1]==="^")e++;spikeRow(x2,x3*S,(e+1)*S,(y2+1)*S,"U",x3);x3=e}
    out["rooms/"+t.id+"_"+mir+"_"+mask]=c.toDataURL();
  }
});
// 몹: 64x64 칸, 발이 (32,56). 8프레임을 가로로 늘어놓는다.
function strip(name,draw){
  var s=mk(512,64),sx=s.getContext("2d");
  for(var f=0;f<8;f++){cx.clearRect(0,0,VW,VH);draw(80,100,f*0.35);sx.drawImage(cv,80-32,100-56,64,64,f*64,0,64,64)}
  out["mobs/"+name]=s.toDataURL();
}
strip("boil",monBoil);strip("cell",monCell);strip("beast",monBeast);strip("machine",monMachine);strip("merchant",function(x,y,t){merchant(x,y,t)});
Object.keys(ICONS).forEach(function(k){var I=ICONS[k],c=mk(9,9),x=c.getContext("2d");I.r.forEach(function(row,j){for(var i=0;i<9;i++){var col=I.m[row[i]];if(col){x.fillStyle=css(col);x.fillRect(i,j,1,1)}}});out["mobs/icon_"+k]=c.toDataURL()});
// 함정: 톱날 8프레임, 진자 도끼날(각도 0, 축이 (24,24)), 낙석
(function(){var s=mk(240,30),x=s.getContext("2d");for(var f=0;f<8;f++){var sp=getSaw(f*(Math.PI*2/3)/8);x.drawImage(sp,f*30,0)}out["mobs/saw"]=s.toDataURL()})();
cx.clearRect(0,0,VW,VH);drawBlade(80,100,0,false);(function(){var s=mk(48,48);s.getContext("2d").drawImage(cv,56,76,48,48,0,0,48,48);out["mobs/blade"]=s.toDataURL()})();
out["mobs/rock"]=rockSprite(1).toDataURL();
var p=document.createElement("pre");p.id="dump";p.textContent=JSON.stringify(out);document.body.appendChild(p);
""" % json.dumps(rooms)
html = html.replace(tail, dump)
with tempfile.TemporaryDirectory() as tmp:
    page = pathlib.Path(tmp) / "rooms.html"
    page.write_text(html)
    dom = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
        "--allow-file-access-from-files", f"--user-data-dir={tmp}/profile", "--virtual-time-budget=60000", "--dump-dom", page.as_uri()],
        capture_output=True, text=True, timeout=300).stdout
data = json.loads(re.search(r'<pre id="dump">(.*?)</pre>', dom, re.S).group(1))
for name, url in data.items():
    (here / "assets" / f"{name}.png").write_bytes(base64.b64decode(url.split(",", 1)[1]))
print(len(rooms), "rooms,", len(data), "images")
