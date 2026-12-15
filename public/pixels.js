export let W = 300, H = 150
export function dimensions(width,height){ W=width; H=height }
// The first 20 colors live on the dock. The others are selectable with the eyedropper.
const inks = {
  r:'ff384b', o:'ff842b', y:'ffcf35', l:'9bdf47', g:'21bd6b', t:'00c5af', a:'3acaf4',
  b:'3485f6', B:'354ad5', v:'7844f4', V:'af64f5', p:'fa54af', P:'ffa7c7', s:'ffcc95',
  h:'a3613e', w:'ffffff', u:'d5dbe6', j:'9198aa', k:'515568', n:'191932',
  R:'bc183e', f:'fb2850', z:'fa6176', O:'e7541d', Y:'fff28c', e:'fff3d7',
  G:'13875a', F:'104954', L:'66ce48', m:'baf886', T:'69f6df', A:'88dfff', i:'c7f4ff',
  d:'193d88', D:'222059', N:'332877', I:'5541b6', q:'a28cf9', Q:'d9c6ff',
  U:'7539b9', x:'a92673', S:'ef977e', c:'ffab37', C:'69363c', M:'8fdee7',
  K:'101027', J:'f3f5ff', E:'dd3885', X:'ee142e', Z:'165fb3', H:'614074', W:'fcdaec'
}
export const codes = Object.keys(inks)
export const palette = Object.values(inks).map(hex => '#' + hex)
export const index = Object.fromEntries(codes.map((code, i) => [code,i]))
export const names = ('Kırmızı|Turuncu|Sarı|Limon|Yeşil|Turkuaz|Gök mavisi|Mavi|Lacivert|Mor|Lila|Pembe|Açık pembe|Şeftali|Kahverengi|Beyaz|Açık gri|Gri|Koyu gri|Siyah').split('|')
export const sprites = {
  Kalp: ['.nn..nn.','nrrnnrrn','nwrzrrrn','nrrrrrRn','.nrrrRn.','..nrRn..','...nn...'],
  Yıldız: ['....n....','...nyn...','...nyn...','nnnyyynnn','nyYyyyoon','.nyyyyyn.','..nyyyn..','.nyynoyn.','.nn...nn.'],
  Papatya: ['...www...','..wwwww..','wwwwwww.w','wwwyyywww','.wwyoyww.','wwwyyywww','wwwwwwwww','..wwwww..','...www...'],
  Uzaylı: ['..v.....v..','...v...v...','..vvvvvvv..','.vvnvvvnvv.','vvvvvvvvvvv','v.vvvvvvv.v','v.v.....v.v','...vv.vv...'],
  Mantar: ['....nnnnnn....','..nnrrrrrrnn..','.nwwrrrwwwrrn.','.nwwrrwwwwwrn.','nrrrrrwwwwwrrn','nrwwwrrwwwrrrn','nwwwwwrrrrrwwn','nrwwwrrrrrrwwn','nRrrrrrrrrrrRn','.nnnnnnnnnnnn.','...newwwwen...','...nwnwwnwn...','...nwnwwnwn...','...neewween...','....nnnnnn....'],
  Kedi: ['.nn.......nn.','.non.....non.','.nconnnnnocn.','.nococococon.','nccccococcccn','nccncccccnccn','ncsncewecnscn','newwwnwnwwwen','.newwwwww wen.'.replace(' ',''),'..nnnnnnnnn..'],
  Kiraz: ['......nnnn...','.....nggnn...','....ngnnlgn..','....nn.nnnn..','...nn...n....','..nn....nn...','.nrrnn.nrrnn.','nrwrrnnrwrrrn','nrrrRnnrrrrRn','.nRRn..nRRRn.','..nn....nnn..']
}
export function stencil(rows) {
  return { w: rows[0].length, h: rows.length, cells: rows.flatMap(row =>
    Array.from(row, c => index[c] ?? 255)) }
}
