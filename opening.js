import { W, H, index, sprites } from './public/pixels.js'

// Original, editable opening mural. All shapes are rasterized to the game's indexed palette.
export function opening() {
  const pixels = new Uint8Array(W*H).fill(index.w)
  let seed = 189
  const rand = n => (seed = seed*16807 % 2147483647) % n
  const dot = (x,y,c) => {
    x = Math.round(x); y = Math.round(y)
    if(x>=0 && y>=0 && x<W && y<H && c!=='.') pixels[x+y*W] = index[c]
  }
  function rect(x,y,w,h,c) {
    for(let i=0;i<h;i++) for(let j=0;j<w;j++) dot(x+j,y+i,c)
  }
  function oval(x,y,rx,ry,c) {
    for(let i=-ry;i<=ry;i++){
      const r = Math.round(rx*Math.sqrt(1-(i/(ry+0.25))**2))
      rect(x-r,y+i,2*r+1,1,c)
    }
  }
  function line(x,y,X,Y,c,size=1){
    const n = Math.max(Math.abs(X-x),Math.abs(Y-y),1)
    for(let i=0;i<=n;i++) rect(x+(X-x)*i/n,y+(Y-y)*i/n,size,size,c)
  }
  function poly(c,...points){
    const ys=points.filter((_,i)=>i%2)
    for(let y=Math.min(...ys); y<=Math.max(...ys);y++){
      const hits=[]
      for(let i=0, j=points.length-2;i<points.length;j=i,i+=2){
        const x1=points[j],y1=points[j+1],x2=points[i],y2=points[i+1]
        if((y1>y)!=(y2>y))hits.push(Math.round(x1+(y-y1)*(x2-x1)/(y2-y1)))
      }
      hits.sort((a,b)=>a-b)
      for(let i=0;i<hits.length;i+=2)rect(hits[i],y,hits[i+1]-hits[i]+1,1,c)
    }
    for(let i=0;i<points.length;i+=2)line(points[i],points[i+1],points[(i+2)%points.length],points[(i+3)%points.length],c)
  }
  function sprite(x,y,rows,scale=1){
    if(typeof rows==='string') rows=sprites[rows]
    rows.forEach((row,i)=>Array.from(row).forEach((c,j)=>rect(x+j*scale,y+i*scale,scale,scale,c)))
  }
  function scatter(x,y,w,h,n,colors){
    for(let k=0;k<n;k++)dot(x+rand(w),y+rand(h),colors[rand(colors.length)])
  }
  function stripes(x,y,w,colors,step=1){
    Array.from(colors).forEach((c,i)=>rect(x,y+i*step,w,step,c))
  }
  function sparkle(x,y,c='w',r=2){
    rect(x-r,y,r*2+1,1,c);rect(x,y-r,1,r*2+1,c)
    if(r>2)rect(x-1,y-1,3,3,c)
    dot(x,y,'w')
  }
  function cloud(x,y,r=4){
    oval(x,y-2,r,r,'w');oval(x+r+1,y-1,r-1,r-2,'w')
    oval(x-r,y,r-2,r-2,'w');rect(x-r*2,y,4*r+2,2,'w')
    rect(x-r,y+2,2*r,1,'i')
  }
  function tree(x,y,h,c,light=c) {
    rect(x,y-h,1,h,c)
    for(let i=2;i<=h-1;i++){
      const size=Math.floor(i/3)-(i%3===0?1:0)
      rect(x-size,y-h+i,size+1,1,light);rect(x,y-h+i,size+1,1,c)
    }
  }
  const rainbow='roygtbv'
  scatter(0,0,W,H,2000,'vvAbyyrPjmlaqJuu')
  // Sunrise over the Bosphorus
  rect(0,0,70,44,'X')
  oval(29,18,13,13,'w');oval(33,18,10,10,'X')
  poly('w',39,18,45,16,45,10,49,15,55,13,51,18,55,23,49,21,45,26,45,20)
  for(let x=0;x<70;x++){
    const h=rand(4)+2
    rect(x,44-h,1,h,'R')
    rect(x,44-rand(3)-1,1,4,'n')
  }
  function dome(x,y,r){
    oval(x,y,r,r,'n');rect(x-r,y,r*2+1,44-y,'n');rect(x,y-r-2,1,3,'n')
    for(let i=-r+1;i<r;i+=2)rect(x+i,y+1,1,2,'X')
  }
  dome(12,35,5);dome(6,38,3);dome(18,38,3)
  for(const x of [2,6,18,22]){
    const tip=x===2||x===22?26:23
    rect(x,tip,1,43-tip,'n');rect(x-1,tip+5,3,1,'n');rect(x-1,tip+9,3,1,'n')
  }
  rect(57,31,6,12,'n');rect(56,32,8,2,'n');rect(59,20,1,12,'n')
  poly('n',55,31,59,23,64,31);rect(58,32,1,1,'X');rect(61,32,1,1,'X')
  rect(33,33,2,11,'n');rect(48,33,2,11,'n')
  line(23,40,33,34,'n');line(34,34,41,38,'n');line(41,38,48,34,'n');line(49,34,57,39,'n')
  rect(0,41,70,3,'n')
  // A diagonal rainbow crosses a violet nebula
  rect(89,0,90,43,'D')
  for(let i=0;i<39;i++){
    const x=96+rand(80),y=rand(43)
    oval(x,y,rand(7)+1,rand(4)+1,rand(2)?'N':'I')
  }
  scatter(90,0,88,41,170,'wwuVqnIi')
  for(let x=68;x<122;x++)for(let i=0;i<21;i++){
    const y=105-x+i
    dot(x,y,rainbow[Math.floor(i/3)])
  }
  for(const [x,y] of [[113,9],[145,6],[145,32],[170,33],[103,34],[155,29],[173,14]])sparkle(x,y,'Y')
  function planet(x,y) {
    oval(x,y,15,15,'n');oval(x,y,14,14,'U');oval(x-1,y-2,13,12,'V')
    for(let i=-13;i<=13;i++)for(let j=-13;j<=13;j++){
      if(i*i+j*j>192)continue
      const k=Math.round(i/3+j+2*Math.sin(i/7))
      if(k===-10||k===-9||k===-7)dot(x+i,y+j,'P')
      if(k===-2||k===-3||k===6||k===7)dot(x+i,y+j,'U')
    }
    for(let i=-23;i<=23;i++){
      const d=Math.round(4*Math.sqrt(1-(i/23)**2)),j=Math.round(-i*0.36)
      if(Math.abs(i)>14)rect(x+i,y+j-d-1,1,3,'S')
      rect(x+i,y+j+d,1,4,'C')
      rect(x+i,y+j+d,1,3,'c')
      rect(x+i,y+j+d,1,1,'Y')
    }
    sparkle(x-6,y-8,'w',1)
  }
  planet(125,20)
  sprite(151,5,[
    '..............nnnnn','............nnrrrRn','..........nnwwrrrRn','.........nwwwwwrRRn','......nnnwwwwwwwRn',
    '....nnrrnwwnnnwwun','...nrrrnwwnaabnuun','..nrrrnwwwnabBnun','..nnnnwwwwwnnnuun','.....nuw wwwwuuun'.replace(' ',''),
    '....nnuuwwwuuunn','...nornnuuuunnRn','..nooyornnnnrrn','.noyYoorn.nrrn','noyYyon...nrn','noyoon....nn','nonn','nn'])
  sprite(72,2,'Kalp',2);sprite(72,19,'Yıldız')
  sprite(84,18,'Kalp');sprite(71,31,'Kalp')
  // Distant peaks, setting sun, shoreline and a pagoda
  stripes(209,0,91,'NNIIUUVVppzzsscc',3)
  for(let i=0;i<33;i++)rect(210+rand(90),1+rand(24),2+rand(10),1,'qVPz'[rand(4)])
  scatter(211,0,88,9,31,'wiP')
  oval(265,24,14,14,'Y');oval(265,23,13,13,'e')
  rect(250,27,33,1,'s');rect(246,31,35,2,'S')
  poly('U',209,34,225,22,244,37,276,24,299,34,299,45,209,45)
  poly('N',209,39,230,25,239,16,245,16,256,28,275,41,209,43)
  poly('I',209,38,227,29,238,18,242,17,237,29,228,33,224,38)
  poly('q',220,33,240,16,244,16,229,30,233,25)
  poly('W',226,28,239,16,245,16,257,29,248,24,249,27,242,22,239,27,239,23,232,28,235,23)
  poly('D',209,36,216,34,220,35,225,39,252,40,263,38,271,35,278,36,299,30,299,46,209,46)
  rect(209,42,91,17,'I')
  for(let i=0;i<110;i++)rect(209+rand(90),42+rand(17),rand(7)+1,1,'qVNU'[rand(4)])
  for(let i=0;i<27;i++)rect(250+rand(18),42+rand(17),rand(11)+1,1,'zPscY'[rand(5)])
  for(let i=0;i<18;i++)tree(210+rand(20),43,5+rand(10),'n')
  rect(277,33,14,10,'n');rect(283,8,1,27,'n')
  for(let i=0;i<3;i++){
    const w=6+i*2,y=14+i*7
    rect(283-w+2,y,2*w-3,7,'n')
    for(let j=286-w;j<282+w;j+=3) rect(j,y+2,1,3,'z')
    poly('n',283-w-2,y-1,283-w+1,y,283,y-4,283+w-1,y,283+w+2,y-1,283+w,y+2,283-w,y+2)
    rect(283-w+2,y+2,2*w-3,1,'x')
  }
  poly('n',299,25,293,37,278,39,267,44,289,49,299,50)
  for(let i=0;i<8;i++)tree(291+rand(9),42,12+rand(13),'n')
  // Flowering branches hang into the sunset
  line(298,0,292,10,'n',2);line(295,6,278,7,'n',2);line(289,6,283,0,'n',2)
  for(let i=0;i<45;i++){
    const x=272+rand(28),y=rand(5)+Math.floor((x-270)/6)
    oval(x,y,1+rand(4),1+rand(2),'xEpP'[rand(4)])
  }
  scatter(268,1,32,15,45,'WzPp')
  rect(209,58,91,2,'n')

  // Hills, pines and a little cabin
  rect(0,69,92,53,'a')
  rect(0,81,92,21,'A')
  oval(31,87,10,10,'Y')
  cloud(10,77,4);cloud(52,81,4);cloud(69,75,3)
  poly('b',0,97,12,79,25,95,37,87,42,92,61,77,83,97,92,91,92,111,0,111)
  poly('d',0,100,12,80,22,100,32,95,40,100,61,78,78,102,0,112)
  poly('w',0,93,12,79,24,93,17,89,17,92,12,86,10,91,9,88)
  poly('w',44,92,61,77,75,92,66,87,70,94,60,85,55,91,56,86)
  poly('i',12,80,12,86,17,92,17,89,24,93)
  poly('i',61,78,60,85,70,94,66,87,75,92)
  poly('G',0,92,25,102,39,99,67,96,82,89,91,91,91,115,0,115)
  rect(0,105,92,18,'a')
  for(let i=0;i<106;i++)rect(rand(89),105+rand(18),rand(7)+1,1,'ATbii'[rand(5)])
  poly('l',0,92,29,102,50,104,32,107,19,108,8,115,0,119)
  poly('L',48,109,84,95,91,93,91,121,75,118,87,115)
  poly('G',0,102,21,113,36,115,21,118,16,122,0,122)
  for(let i=0;i<12;i++)tree(62+rand(30),102+rand(6),rand(12)+7,'F','G')
  for(let i=0;i<10;i++)tree(rand(15),110+rand(12),rand(14)+12,'n','F')
  for(let i=0;i<5;i++)tree(76+rand(16),118+rand(5),rand(10)+10,'n','F')
  rect(21,96,14,9,'C');rect(23,96,10,8,'s');rect(26,99,4,6,'C')
  rect(33,90,2,6,'C')
  poly('n',18,97,27,88,30,88,38,97);poly('r',20,95,28,88,36,95)
  rect(28,93,2,2,'Y');rect(23,99,2,3,'Y')
  for(let i=0;i<4;i++)rect(33+rand(4),88-i*2,2,1,'w')
  // Small contributions around the edge
  rect(0,44,37,25,'w');scatter(0,44,37,25,34,'rgyuiPq')
  oval(13,56,11,11,'n');oval(13,56,10,10,'y')
  rect(9,50,2,6,'n');rect(16,50,2,6,'n')
  sprite(6,57,['nn...........nn','.nn.........nn.','..nn.......nn..','...nnnnnnnnn...','.....nnnnn.....'])
  sprite(27,46,'Kalp');sprite(26,56,sprites.Papatya.map(row=>row.replaceAll('w','P')))
  rect(37,44,31,25,'I')
  for(let y=44;y<69;y++)for(let x=37;x<68;x++)if((x+y)%7<2)dot(x,y,'q')
  // Purple gamepad
  sprite(39,48,[
    '....nnnnnn......nnnnnn....','...nwwwwwwnnnnnnwwwwwwn...','..nwwwwwwwwwwwwwwwwwwwwn..','..nwwnnwwwwwwwwwwwwrwwwn..',
    '.nwwwnnwwwwwwwwwwwrRrwwwn.','.nwnnnnnnwwwwwwwywwrwwwwn.','.nwnnnnnnwwwwwwyoywwwlwwn.','nwwwwnnwwwwwwwwwywwwlggwwn',
    'nwwwwnnwwwnnwnnwwwbwwlwwwn','nwwwwwwwwwwwwwwwwbBwwwwwwn','nwwwwwuuuuuuuuuuuubwwwwwwn','nwwwuun nnnnnnnnnnnnuuwwwwn'.replace(' ',''),
    'nwwuun............nnuuwwwn','nuuun..............nnuuuun','.nnn..................nnn.'])
  // The crowned frog
  rect(179,0,30,36,'m')
  scatter(179,0,30,35,42,'wlLY')
  sprite(179,2,[
    '.......n.......','.....nny nn.....'.replace(' ',''),'.....nyyyn.....','.....nyyyn.....','..nnnnnnnnnnn..',
    '.nggggn nnggggn.'.replace(' ',''),'nllwwll lllwwlln'.replace(' ',''),'nlwwnnlllwwnnln','nlwwnnlllwwnnln','nllllllllllllln',
    'nlPnnlllllnnPln','nllllnnnnnlllln','.nllmmmmm mmlln.'.replace(' ',''),'..nmmmmmmmmm n..'.replace(' ',''),'...nnnnnnnnn...'],2)
  rect(276,60,24,35,'n')
  for(let i=0;i<6;i++) for(let j=0;j<8;j++) if((i+j)%2===0) rect(276+i*4,60+j*4,4,4,'w')
  poly('n',290,61,277,78,285,78,282,91,298,71,290,71,294,61)
  poly('y',290,63,280,76,287,76,285,85,294,73,288,73,292,63)
  rect(216,60,32,33,'q')
  for(let i=0;i<18;i++)sparkle(217+rand(30),61+rand(30),'Q',1)
  sprite(219,63,[
    '....nnnnn....','..nnwwwwwnn..','.nwwwwwwwwwn.','.nwwwwwwwwwn.','nwwnnwwnnwwwn','nwwnnwwnnwwwn','nwPwwnnwwPwwn','nwwwwwwwwwwwn',
    'nwwwwwwwwwwwn','nwwwwwwwwwwwn','nwwwwwwwwwwwn','nwwwnwwwnwwwn','nwwn.nwn.nwwn','.nn...n...nn.'],2)
  sprite(251,64,'Uzaylı',2);sprite(251,83,'Kalp');sprite(263,83,'Yıldız')
  // Night skyline
  stripes(245,93,55,'DNNIIUUVEpzz',3)
  scatter(246,93,54,16,54,'wYiQ')
  oval(280,103,7,7,'Y');oval(283,101,6,6,'N')
  sparkle(263,100);sparkle(292,105,'P')
  for(let x=245;x<300;){
    const width=3+rand(6),y=107+rand(12)
    rect(x,y,width,128-y,'D');rect(x+1,y-1,width-2,1,'D');rect(x+1,y-rand(5),1,6,'D')
    for(let i=1;i<width;i+=2)for(let j=y+1;j<127;j+=3)if(rand(3))rect(x+i,j,1,2,'YPpIb'[rand(5)])
    x+=width+1
  }
  rect(245,127,55,12,'N')
  for(let i=0;i<110;i++)rect(245+rand(55),127+rand(12),rand(5)+1,1,'IUVEpB'[rand(6)])
  for(let x=245;x<300;){
    const width=4+rand(6),y=116+rand(12)
    rect(x,y,width,131-y,'n')
    for(let i=1;i<width;i+=2)for(let j=y+1;j<130;j+=2)if(rand(2))dot(x+i,j,'PYqT'[rand(4)])
    x+=width
  }
  for(let x=245;x<300;x+=4)for(let y=139;y<150;y+=4)rect(x,y,4,4,(x+y)%8?'n':'w')
  // Rubber duck
  rect(201,93,44,36,'A');rect(201,113,44,16,'a')
  for(let i=0;i<50;i++)rect(201+rand(41),114+rand(15),3,1,'bAi'[rand(3)])
  oval(223,117,16,3,'b');oval(221,112,14,8,'n');oval(221,112,13,7,'y')
  poly('n',205,104,218,109,212,117,206,113);poly('y',206,106,216,109,213,116,207,113)
  oval(228,105,9,9,'n');oval(228,105,8,8,'y');rect(221,107,9,9,'y')
  rect(230,102,3,4,'n');dot(230,102,'w')
  rect(235,106,7,4,'n');rect(235,107,6,2,'o');rect(236,110,3,1,'n')
  rect(226,107,3,2,'z');rect(213,112,8,1,'c');rect(217,114,5,1,'c')
  sparkle(213,99,'w',2);sparkle(237,119,'w',2)

  // Meadow at the center of the board
  rect(98,43,82,18,'a');rect(94,60,122,33,'A');rect(94,93,108,22,'i')
  rect(109,40,54,3,'a');rect(179,57,37,6,'A')
  for(const [x,y,r] of [[108,53,5],[164,49,4],[190,75,6],[122,76,6],[103,88,5],[162,84,5],[210,82,3]])cloud(x,y,r)
  for(let x=94;x<204;x++){
    const y=98+Math.floor(2*Math.cos(x/6))-rand(3)
    rect(x,y,1,116-y,'G');rect(x,y+1,1,114-y,'l');rect(x,110+rand(3),1,5,'L')
  }
  scatter(95,100,108,15,165,'lmYLg')
  sprite(69,55,'Mantar',2)
  sprite(183,37,'Kiraz',2)
  sprite(179,61,'Kalp',2)
  sparkle(107,63,'Y',3);sparkle(113,83,'Y',2);sparkle(175,49,'w',2)
  sprite(97,94,'Papatya');sprite(114,101,'Papatya');sprite(193,91,'Papatya')
  // Curled, striped tail
  oval(179,94,15,15,'n');oval(179,94,13,13,'o')
  oval(179,92,12,11,'c');oval(178,94,6,6,'n');oval(178,94,4,4,'l')
  poly('O',183,81,189,85,184,90,181,88);poly('O',191,90,192,95,185,95,185,92)
  oval(171,85,7,6,'n');oval(171,85,5,4,'e')
  // Cat body and white chest
  oval(147,95,25,17,'n');oval(147,95,23,15,'o');oval(147,95,21,14,'c')
  oval(147,98,14,13,'e');oval(147,97,12,12,'w')
  rect(126,97,7,3,'O');rect(161,97,7,3,'O')
  for(const x of [133,159]){
    oval(x,106,9,6,'n');oval(x,106,7,4,'e');oval(x,105,6,3,'w')
    rect(x-2,107,1,3,'s');rect(x+2,107,1,3,'s')
  }
  // Ears and cheeks
  poly('n',118,70,119,50,121,45,126,45,139,56,156,56,168,45,173,45,175,50,176,70)
  poly('o',120,67,121,50,123,47,125,47,139,58,156,58,169,47,171,47,173,50,174,67)
  poly('C',123,64,124,51,136,61);poly('P',124,65,125,53,134,61)
  poly('C',160,60,170,51,171,65);poly('P',161,62,169,53,170,65)
  oval(147,74,31,21,'n');oval(147,74,29,19,'c')
  poly('c',120,67,124,63,136,59,147,58,160,59,172,63,174,70)
  oval(147,79,29,14,'c')
  oval(147,83,28,11,'n');oval(147,82,27,10,'w')
  oval(147,75,9,11,'w')
  poly('w',137,78,146,64,148,64,157,78)
  for(const x of [139,147,155]){
    const y=x===147?55:56
    poly('O',x-3,y+1,x+3,y+1,x+1,y+7,x-1,y+7)
  }
  for(const x of [133,161]){
    oval(x,73,4,5,'n');rect(x-3,69,3,3,'w');rect(x+1,75,2,2,'h')
    rect(x-6,79,7,3,'P')
  }
  rect(161,79,6,3,'P');rect(153,79,6,3,'w')
  rect(169,66,5,3,'O');rect(171,70,5,2,'O');rect(120,66,5,3,'O');rect(118,70,5,2,'O')
  sprite(141,76,['....nnnnn....','.....nPn.....','......n......','..n...n...n..','..nn.nnn.nn..','...nnnrnnn...','....nzzzn....','.....nnn.....'])
  for(const s of [-1,1]){
    line(147+s*22,78,147+s*34,76,'n',1)
    line(147+s*23,81,147+s*35,83,'n',1)
    line(147+s*21,84,147+s*31,89,'n',1)
  }
  // Coffee corner and community pennants
  rect(0,123,35,27,'s')
  for(let i=0;i<17;i++)rect(rand(33),124+rand(25),2,1,'e')
  oval(16,146,14,2,'h')
  oval(24,138,7,6,'n');oval(24,138,5,4,'w');oval(24,138,3,2,'h')
  rect(5,131,20,12,'n');oval(15,142,9,4,'n');rect(7,133,16,10,'w');oval(15,141,7,4,'w')
  oval(15,132,10,2,'n');oval(15,132,8,1,'h');sprite(11,136,'Kalp')
  for(const x of [9,15,21])sprite(x,124,['.ww','ww.','ww.','.ww','.ww'])
  rect(35,123,41,12,'n')
  for(let i=0;i<4;i++)sprite(36+10*i,125,sprites.Kalp.map(row=>row.replaceAll('r','rgyb'[i]).replaceAll('n','w')))
  stripes(35,135,20,'nry',5);stripes(55,135,20,'bwy',5)
  rect(55,135,20,8,'b');rect(55,143,20,7,'y')
  // A honey bee and flowers
  rect(76,120,39,30,'w');scatter(76,120,39,30,52,'ryguiAP')
  oval(89,127,6,5,'n');oval(89,127,5,4,'i');oval(97,127,5,6,'n');oval(97,127,4,5,'i')
  rect(79,135,6,2,'n');oval(94,135,12,7,'n');oval(94,135,11,6,'y')
  rect(87,130,4,11,'n');rect(94,129,3,13,'n');rect(101,133,2,3,'n');rect(99,137,3,1,'z')
  sprite(106,119,'Kalp');sprite(105,140,'Papatya')
  // A hand-lettered greeting
  const letters = {
    M:['10001','11011','10101','10001','10001','10001','10001'],
    E:['1111','1000','1000','1110','1000','1000','1111'],
    R:['1110','1001','1001','1110','1010','1001','1001'],
    H:['1001','1001','1001','1111','1001','1001','1001'],
    A:['0110','1001','1001','1111','1001','1001','1001'],
    B:['1110','1001','1001','1110','1001','1001','1110'],
    '!':['1','1','1','1','1','0','1']
  }
  function lettering(x,y,pass){
    Array.from('MERHABA!').forEach((letter,i)=>{
      const rows=letters[letter]
      rows.forEach((row,j)=>Array.from(row).forEach((bit,k)=>{
        if(bit==='1')rect(x+k*2-pass,y+j*2-pass,2+pass*2,2+pass*3,pass?'n':'roylabvp'[i])
      }))
      x+=rows[0].length*2+3
    })
  }
  lettering(117,121,1);lettering(117,121,0)
  for(let i=0;i<9;i++)sprite(116+i*10,141,sprites.Kalp.map(row=>row.replaceAll('r','ropylgtbv'[i]).replaceAll('R','ropylgtbv'[i])))
  rect(205,129,40,21,'D')
  scatter(205,129,40,21,32,'ViA')
  sprite(207,131,'Uzaylı',2); sprite(233,134,'Yıldız')
  return pixels
}
