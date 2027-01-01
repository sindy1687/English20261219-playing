/* 家具目錄：用途子分類、功能說明，以及詳細資訊要顯示的數字。只給建造介面看，不會改存檔。
 * 數字一律從 config.js、furniture.js、people.js、dishes.js 和現有的規則函式取得；這裡只寫分類和說明文字。
 * 新增家具時要在 T 加一行：家具編號: [子分類, 說明]，沒寫的話 tests/cafe-catalog.check.cjs 會提醒。 */
(function () {
  'use strict';
  var C = window.CAFE, F = C.cfg;
  /* 每個大分類底下的用途子分類。沒有家具的子分類不會顯示（例如出餐設備，等出餐櫃做好才有） */
  var SUB = {
    seat: [['small', '單格桌'], ['large', '長桌大桌'], ['chair', '椅子沙發']],
    kitchen: [['coffee', '咖啡飲品'], ['hot', '熱食料理'], ['bake', '烘焙器具'], ['sweet', '甜點器具'], ['pass', '出餐設備'], ['clean', '餐具清潔'], ['keep', '食材保存']],
    shelf: [['mini', '小型貨架'], ['big', '大型貨架'], ['expo', '專門展示']], cake: [['cake', '蛋糕展示']], cool: [['one', '單格冷藏'], ['two', '雙格冷藏']],
    till: [['reg', '收銀台'], ['line', '排隊動線'], ['side', '櫃台配件']], depot: [['box', '貨箱貨袋'], ['move', '搬運工具'], ['keep', '儲存設備']],
    sign: [['area', '區域招牌'], ['info', '迎賓告示'], ['sale', '促銷牌']], part: [['wall', '隔間牆'], ['arch', '拱門']], wc: [['room', '洗手間'], ['wash', '洗手清潔'], ['guide', '指示牌']],
    deco: [['plant', '盆栽花台'], ['desk', '小桌擺設'], ['art', '收藏擺件'], ['rug', '地毯']], live: [['light', '發光擺飾'], ['toy', '動態小物'], ['water', '水池水景']],
    wall: [['window', '窗戶'], ['hang', '掛飾'], ['rack', '層板壁燈']], skin: [['floor', '地板'], ['wall', '牆面']]
  };
  var D = '擺飾，只增加美觀度，沒有其他經營效果。';
  var T = {
    'table-round': ['small', '最基本的用餐桌，四面都可以擺椅子，適合剛開店時使用。'], 'table-star': ['small', '桌面有星辰花紋的圓桌，用法和圓木桌一樣，美觀度更高。'], 'table-square': ['small', '鋪著星星桌巾的方桌，靠牆或排成一列都整齊。'], 'table-marble': ['small', '白玉桌面的圓桌，適合明亮的用餐區。'], 'table-stump': ['small', '蘑菇造型的樹樁桌，適合森林風格的店。'], 'table-violet': ['small', '鋪著紫色絨布的方桌，和紫絨椅是一套。'], 'table-petal': ['small', '花瓣形狀的圓桌，適合擺在花店附近。'], 'table-moon': ['small', '有月牙裝飾的圓桌，和月牙椅是一套。'], 'table-astro': ['small', '刻著星盤的八角桌，美觀度在單格桌裡算高的。'], 'table-crystal': ['small', '紫水晶做的桌子，是美觀度最高的單格桌。'],
    'table-long': ['large', '占 2 格的長桌，六個位置可以擺椅子，適合朋友一起坐。'], 'table-linen': ['large', '鋪著星星桌巾的長桌，占 2 格，六個位置可以擺椅子。'], 'table-grand': ['large', '占 4 格的大方桌，八個位置可以擺椅子，是目前能坐最多人的桌子。'],
    'chair-wood': ['chair', '最便宜的椅子，要正對著桌子才算有效座位。'], 'chair-velvet': ['chair', '紫色絨布椅，要正對著桌子才算有效座位。'], 'chair-rattan': ['chair', '藤編的椅子，適合自然風格的用餐區。'], 'sofa': ['chair', '一人坐的小沙發，只有兩個方向，擺放時要注意朝向桌子。'], 'chair-rose': ['chair', '有玫瑰雕花的貴族椅，適合高級用餐區。'], 'chair-moon': ['chair', '月牙造型的椅子，是美觀度最高的椅子。'],
    'bar': ['coffee', '製作咖啡、茶和各種飲品的基本設備。'], 'bar-juice': ['coffee', '飲品設備，外觀是果汁台。能做的飲品和速度跟飲品吧台一樣。'], 'bar-boba': ['coffee', '飲品設備，外觀是珍珠奶茶台。能做的飲品和速度跟飲品吧台一樣。'], 'bar-tea': ['coffee', '飲品設備，外觀是銅壺茶台。能做的飲品和速度跟飲品吧台一樣。'], 'bar-soda': ['coffee', '飲品設備，外觀是星空汽水台。能做的飲品和速度跟飲品吧台一樣。'], 'bar-purple': ['coffee', '飲品設備，外觀是紫金咖啡機。能做的飲品和速度跟飲品吧台一樣。'], 'bar-mix': ['coffee', '飲品設備，外觀是調飲吧台。能做的飲品和速度跟飲品吧台一樣。'], 'bar-royal': ['coffee', '飲品設備，外觀是皇家咖啡機。能做的飲品和速度跟飲品吧台一樣，美觀度最高。'], 'mill': ['coffee', '磨咖啡豆的機器。' + D],
    'stove': ['hot', '製作熱食和正餐的基本設備。'], 'stove-cauldron': ['hot', '熱食設備，外觀是魔法大釜。能做的料理和速度跟魔法爐台一樣，美觀度更高。'],
    'oven': ['bake', '製作餅乾、麵包和蛋糕的基本設備。'], 'oven-cream': ['bake', '烘焙設備，外觀是奶油白烤箱。能做的料理和速度跟魔法烤爐一樣。'], 'oven-stone': ['bake', '烘焙設備，外觀是石砌麵包窯。能做的料理和速度跟魔法烤爐一樣。'], 'oven-twin': ['bake', '烘焙設備，外觀是雙層烤爐。一次還是做一份，能做的料理和速度跟魔法烤爐一樣。'], 'mixer': ['bake', '攪拌麵糊的機器。' + D], 'table-dough': ['bake', '揉麵團的工作台。' + D],
    'oven-waffle': ['sweet', '烘焙設備，外觀是鬆餅工作台。能做的料理和速度跟魔法烤爐一樣。'], 'bar-ice': ['sweet', '飲品設備，外觀是冰淇淋機。能做的飲品和速度跟飲品吧台一樣。'], 'table-icing': ['sweet', '裝飾蛋糕的工作台。' + D],
    'sink': ['clean', '木製流理台。目前不需要洗餐具，' + D], 'cabinet': ['clean', '收納杯盤的櫃子。目前不需要洗餐具，' + D],
    'fridge': ['keep', '復古造型的冰箱。食材都放在背包，' + D], 'pantry': ['keep', '補貨員搬貨時，會到這裡拿成品倉庫的商品。擺在貨架附近，補貨路程比較短；沒有擺的話會從門口搬。'],
    'sh-small': ['mini', '占 1 格的基本貨架，適合剛開始賣商品時使用。'], 'sh-corner': ['mini', '占 1 格，適合放在牆角。'], 'sh-round': ['mini', '占 1 格的矮圓台，適合放在走道中間。'], 'sh-barrel': ['mini', '占 1 格的木桶造型貨架，價格便宜。'], 'sh-basket': ['mini', '占 1 格的三層藤籃貨架。'],
    'sh-tier': ['big', '占 2 格，格數和價格平均，適合當主要貨架。'], 'sh-big': ['big', '占 2 格，是能放最多商品的貨架之一。'], 'sh-low': ['big', '占 2 格的矮架，格數少，不會擋住後面的東西。'], 'sh-two': ['big', '占 2 格的兩層木架。'], 'sh-tall': ['big', '占 2 格的四層高架，格數多。'], 'sh-double': ['big', '占 2 格，前後兩面都能拿商品，適合放在走道中間。'], 'sh-crystal': ['big', '占 2 格的水晶貨架，美觀度高。'], 'sh-star': ['big', '占 2 格的星空貨架，格數多，美觀度也高。'],
    'sh-bread': ['expo', '只放麵包餅乾的展示架。'], 'sh-press': ['expo', '書報架造型，可以放小型商品、麵包、禮盒和生鮮。'], 'sh-gift': ['expo', '展示禮盒和小型商品的櫃子。'], 'sh-flower': ['expo', '花店專用，用來賣花卉植物。'], 'sh-magic': ['expo', '魔法道具專用的櫃子。'], 'sh-moon': ['expo', '高級的月亮造型櫃，可以放禮盒和魔法道具。'],
    'sh-cake': ['cake', '占 1 格的玻璃蛋糕櫃。'], 'sh-cakelux': ['cake', '占 2 格的豪華蛋糕櫃，格數是基本款的兩倍。'], 'sh-arc': ['cake', '占 2 格的圓弧玻璃蛋糕櫃，格數多，美觀度高。'], 'sh-wglass': ['cake', '占 2 格的木框玻璃櫃，蛋糕和麵包都能放，價格便宜。'],
    'sh-drink': ['one', '占 1 格的冷藏飲料櫃。'], 'sh-fmini': ['one', '放在小桌上的迷你冰箱，格數少。'], 'sh-fone': ['one', '占 1 格的單門冷藏櫃。'], 'sh-fcrys': ['one', '占 1 格的水晶冰櫃，美觀度高。'], 'sh-island': ['one', '占 1 格的矮冷藏櫃，適合放在走道中間。'], 'sh-ftwo': ['two', '占 2 格的雙門冷藏櫃，格數多。'], 'sh-fopen': ['two', '占 2 格的開放式冷藏架，還可以放生鮮蔬果。'], 'sh-fish': ['two', '占 2 格的冰台，專門放冷藏生鮮。'],
    'register': ['reg', '客人結帳的地方，店裡至少要有一座。'], 'register-star': ['reg', '收銀設備，外觀是星紋收銀台。結帳速度和基本款一樣。'], 'register-wood': ['reg', '收銀設備，木製外觀。結帳速度和基本款一樣。'], 'register-scan': ['reg', '收銀設備，外觀有掃描器。結帳速度和基本款一樣。'], 'register-pumpkin': ['reg', '收銀設備，南瓜造型。結帳速度和基本款一樣。'], 'register-crystal': ['reg', '收銀設備，水晶造型，美觀度最高。結帳速度和基本款一樣。'],
    'sc-rope': ['line', '用來標示排隊位置的紅龍，可以一段一段接起來。' + D], 'sc-arrow': ['line', '指示排隊方向的牌子。' + D], 'sc-basket': ['line', '放購物籃的架子。客人不用來這裡拿籃子，' + D], 'sc-wrap': ['side', '包裝商品的櫃台。' + D], 'sc-scale': ['side', '有磅秤的櫃台。' + D], 'sc-bell': ['side', '有服務鈴的櫃台。' + D],
    'box-small': ['box', '一個小紙箱。' + D], 'box-large': ['box', '一個大紙箱。' + D], 'crate': ['box', '一個木箱。' + D], 'box-pile': ['box', '疊起來的紙箱。' + D], 'sacks': ['box', '裝食材的麻布袋。' + D], 'pallet': ['box', '放在棧板上的貨物。' + D], 'flatcart': ['move', '搬貨用的平板車。' + D], 'handtruck': ['move', '進貨用的推車。' + D], 'coolbox': ['keep', '保溫箱造型的擺設。' + D], 'depot-rack': ['keep', '倉庫用的層架。成品倉庫的容量在「貨架」擴充，這座架子是' + D],
    'sign-kitchen': ['area', '標示廚房的招牌。一鍵佈置時會排到廚房區。' + D], 'sign-dine': ['area', '標示內用區的招牌。一鍵佈置時會排到內用區。' + D], 'sign-shop': ['area', '標示購物區的招牌。一鍵佈置時會排到購物區。' + D], 'sign-depot': ['area', '標示倉庫的招牌。一鍵佈置時會排到倉庫區。' + D], 'sign-flower': ['area', '標示花店的招牌。一鍵佈置時會排到花店區。' + D], 'sign-open': ['info', '寫著營業資訊的告示牌。' + D], 'sign-hello': ['info', '迎接客人的星光牌。' + D],
    'sign-sale': ['sale', '特價牌。不會真的打折，' + D], 'sign-pair': ['sale', '第二件優惠牌。不會真的打折，' + D], 'sign-daily': ['sale', '每日限定牌。不會改變商品，' + D],
    'pt-low': ['wall', '矮的隔牆，人不能穿過，可以看到後面。'], 'pt-wood': ['wall', '木製的高隔間牆，人不能穿過，用來分開不同區域。'], 'pt-violet': ['wall', '紫色鑲金的高隔間牆，人不能穿過。'], 'pt-glass': ['wall', '透明的玻璃隔間，人不能穿過。'], 'pt-bloom': ['wall', '有花窗的高隔間牆，人不能穿過。'], 'ar-vine': ['arch', '爬滿藤蔓的拱門，人可以從下面走過去。'], 'ar-moon': ['arch', '星星和月亮造型的拱門，人可以從下面走過去。'], 'ar-crystal': ['arch', '水晶拱門，人可以從下面走過去，是美觀度最高的拱門。'],
    'wc-wood': ['room', '開店必備。客人等餐、用餐後或結帳後可能會來使用。'], 'wc-star': ['room', '紫色星月造型的洗手間，使用方式和木製洗手間一樣，美觀度更高。'], 'wc-family': ['room', '占 2 格的洗手間，一次還是一組客人使用，美觀度最高。'], 'wc-basin': ['wash', '客人用完洗手間後洗手的地方。沒有擺的話，客人不洗手，照常離開或回座位。'], 'wc-rack': ['wash', '打掃洗手間的人會先來這裡拿工具。有擺的話，打掃時間比較短。'], 'wc-sign': ['guide', '指示洗手間方向的牌子。' + D],
    'plant': ['plant', '有月光的小盆栽，價格便宜。' + D], 'flower': ['plant', '開滿花的花台。' + D], 'pot-lily': ['plant', '星百合盆栽。' + D], 'pot-star': ['plant', '會發出柔光的星星花盆栽。' + D], 'desk-board': ['desk', '放著砧板的小桌。不能做料理，' + D], 'desk-bowl': ['desk', '放著料理盆的小桌。不能做料理，' + D], 'desk-grinder': ['desk', '放著磨豆機的小桌。' + D], 'desk-scale': ['desk', '放著磅秤的小桌。' + D], 'desk-teapot': ['desk', '放著星星茶壺的小桌。' + D], 'desk-shaker': ['desk', '放著雪克杯的小桌。' + D], 'case-cake': ['desk', '甜點櫃造型的擺設。不能賣商品，要賣蛋糕請買蛋糕櫃。' + D],
    'board-menu': ['art', '寫著菜單的立牌。' + D], 'bookcase': ['art', '有雕花的書架。' + D], 'books': ['art', '占 2 格的魔法書櫃。' + D], 'cat-statue': ['art', '貓咪造型的石像。' + D], 'gramophone': ['art', '復古留聲機。不會改變背景音樂，' + D], 'telescope': ['art', '天文望遠鏡。' + D], 'globe': ['art', '會發光的星象儀。' + D], 'hourglass': ['art', '裝著星砂的沙漏。' + D], 'lamp': ['art', '水晶立燈，會發出柔光。' + D], 'fountain': ['art', '占 4 格的許願噴泉，美觀度很高。' + D],
    'rug-star': ['rug', '占 4 格的星星地毯，人可以走上去，上面也可以擺家具。'], 'rug-long': ['rug', '占 2 格的紫金長毯，人可以走上去，上面也可以擺家具。'], 'rug-night': ['rug', '占 4 格的星空圓毯，人可以走上去，上面也可以擺家具。'], 'rug-flower': ['rug', '占 2 格的花草長毯，人可以走上去，上面也可以擺家具。'],
    'moonfirefly': ['light', '裝著螢火蟲的燈，會一閃一閃發光。' + D], 'mushdome': ['light', '玻璃罩裡的發光蘑菇。' + D], 'pearllamp': ['light', '會發光的珍珠貝。' + D], 'cloudpot': ['toy', '會飄動的小雲盆栽。' + D], 'fishbowl': ['toy', '金魚會游來游去。' + D], 'teaset': ['toy', '會自己動的魔法茶壺。' + D], 'snowglobe': ['toy', '裡面會下雪的水晶球。' + D], 'ottercup': ['toy', '水獺坐在奶茶杯裡泡澡。' + D], 'lotusbox': ['toy', '會轉動的蓮花音樂盒。不會播放音樂，' + D], 'moonclock': ['toy', '鐘擺會左右擺動的月亮鐘。' + D], 'lilyfount': ['water', '占 4 格的蓮花水池。' + D], 'crystalfall': ['water', '占 4 格的水晶瀑布，是美觀度最高的家具。' + D],
    'window': ['window', '拱形的窗戶，地板上會有柔和的光。' + D], 'window-drape': ['window', '掛著紫色窗簾的窗戶。' + D], 'window-round': ['window', '圓形的玻璃窗。' + D], 'window-star': ['window', '有星星圖案的彩繪窗。' + D], 'painting': ['hang', '畫著月夜的畫框。' + D], 'banner': ['hang', '星語學院的旗幟。' + D], 'wreath': ['hang', '薰衣草編成的花環。' + D], 'clock': ['hang', '木框掛鐘。' + D], 'star-chart': ['hang', '刻著星座的圓盤。' + D], 'rack-tools': ['rack', '掛著鍋鏟的架子。' + D], 'shelf-cup': ['rack', '放著茶杯的層板。' + D], 'sconce': ['rack', '掛在牆上的星光燈。' + D],
    'fl-oak': ['floor', '溫暖的橡木地板，是開店時的地板。'], 'fl-violet': ['floor', '紫色水晶地磚。'], 'fl-marble': ['floor', '有星星紋路的大理石地板。'], 'fl-herring': ['floor', '人字形排列的木地板。'], 'fl-checker': ['floor', '奶油色和粉紫色相間的地磚。'], 'fl-night': ['floor', '畫著星座的地磚，美觀度最高。'],
    'wl-plum': ['wall', '梅紫色的壁紙，是開店時的牆面。'], 'wl-night': ['wall', '星夜圖案的壁紙。'], 'wl-cream': ['wall', '奶油色鑲金的壁紙，美觀度最高。'], 'wl-mint': ['wall', '薄荷綠的花葉壁紙。'], 'wl-rose': ['wall', '玫瑰色的條紋壁紙。']
  };
  function get(k) { return C.fu[k] || C.skin[k]; }
  function sub(k) { return T[k] ? T[k][0] : ''; }
  function keys(cat) { return cat === 'skin' ? Object.keys(C.skin) : Object.keys(C.fu).filter(function (k) { return C.build.group(k) === cat; }); }
  function subs(cat) { var K = keys(cat), L = (SUB[cat] || []).filter(function (s) { return K.some(function (k) { return sub(k) === s[0]; }); }); return L.length > 1 ? [['all', '全部']].concat(L) : []; }
  function list(cat, s) { return keys(cat).filter(function (k) { return !s || s === 'all' || sub(k) === s; }); }
  function crew(t) { return Object.keys(C.job).filter(function (j) { return t.some(function (x) { return C.job[j].can.indexOf(x) >= 0; }); }).map(function (j) { return C.job[j].name; }).join('、') + '，或自己'; }
  function pct(n) { return Math.round(n * 100) + '%'; }
  function sec(a) { return a[0] === a[1] ? a[0] + ' 秒' : a[0] + '～' + a[1] + ' 秒'; }
  function dishes(r) { return Object.keys(C.dish).filter(function (k) { return C.dish[k].eq === r; }).sort(function (a, b) { return C.dish[a].lv - C.dish[b].lv || C.dish[a].price - C.dish[b].price; }); }
  /* 詳細資訊：[名稱, 內容]，只列這件家具用得到的。id＝點的是店裡已經擺好的那一件，會多顯示它現在的狀況 */
  function rows(S, k, id) {
    var f = get(k), o = [], r = f.role, L, z, Q, n, add = function (a, b) { o.push([a, b]); }; if (f.part && C.skin[k]) { add('美觀度', f.deco); add('範圍', f.part === 'floor' ? '整間店的地板一起換' : '整間店的牆面一起換'); return o; }
    add('占地', f.wall ? '掛在牆上，不占地板' : f.size[0] * f.size[1] + ' 格（' + f.size[0] + '×' + f.size[1] + '）'); add('美觀度', f.deco);
    if (r === 'oven' || r === 'bar' || r === 'stove') {
      L = dishes(r).map(function (d) { return C.dish[d].sec; }); add('負責員工', crew([r])); add('製作時間', sec([Math.min.apply(null, L), Math.max.apply(null, L)]) + '，看料理種類'); add('同時製作', '1 份；也可以批量做成品，一批最多 ' + F.shop.batch + ' 份'); gear(S, id, add);
    } else if (r === 'register') {
      add('負責員工', crew(['pay'])); add('結帳時間', F.worker.pay + ' 秒；買商品的客人每件再加 ' + F.shop.pay + ' 秒'); if (F.queue) { n = id && C.grid.lines(S)[id]; add('排隊容量', n ? '現在排得下 ' + n.length + ' 位（最多 ' + F.queue.max + ' 位）' : '最多 ' + F.queue.max + ' 位'); } gear(S, id, add);
    } else if (r === 'table') {
      add('最多座位', 2 * (f.size[0] + f.size[1]) + ' 位，要擺椅子而且正對桌子'); if (id) add('現在的座位', C.grid.seats(S).filter(function (c) { var t = C.grid.tableOf(S, c); return t && t.id === id; }).length + ' 位'); add('負責員工', crew(['serve', 'clean']));
    } else if (r === 'chair') add('座位', f.seat + ' 位'); else if (f.shelf) {
      z = f.shelf; add('可以賣', z.take.map(function (t) { return C.goodsType[t]; }).join('、')); add('陳列容量', '1 級 ' + z.cap[0] + ' 格、2 級 ' + z.cap[1] + ' 格、3 級 ' + z.cap[2] + ' 格'); if (id && C.shop.sh(S, id)) add('現在', C.shop.sh(S, id).lv + ' 級，可以用 ' + C.shop.cap(S, id) + ' 格'); add('負責員工', crew(['fill']));
    } else if (r === 'wc' || r === 'basin') {
      Q = F.wc.line; add('使用容量', '一次 1 位'); add('使用時間', sec(r === 'wc' ? Q ? Q.use : F.wc.use : Q ? Q.wash : F.wc.wash)); if (r === 'wc' && Q) add('排隊容量', '全店共用一排，最多 ' + Q.max + ' 位'); z = F.wc.hy; if (z) { add('清潔需求', '每用一次，清潔度減少 ' + (r === 'wc' ? z.use : z.wash) + '；低於 ' + z.low + ' 要打掃'); add('打掃時間', z.sec[r] + ' 秒'); if (id) add('現在的清潔度', C.hy.lvl(S, id)); add('負責員工', crew(['clean'])); }
    } else if (k === 'wc-rack' && F.wc.hy) add('清潔效率', '沒有這座架子時，打掃時間會多 ' + pct(F.wc.hy.bare - 1)); else if (k === 'pantry') add('負責員工', crew(['fill']));
    if (f.walk || f.flat) add('通行', '人可以走過去'); else if (f.part) add('通行', '會擋路'); if (f.use === 'front') add('擺放條件', '正面的黃色格子要留空'); else if (f.use === 'both') add('擺放條件', '前後兩面至少一面要留空'); else if (r === 'table') add('擺放條件', '旁邊要留空間擺椅子'); else if (r === 'chair') add('擺放條件', '黃色格子要是桌子'); if (!f.wall && f.dirs > 1) add('旋轉', f.dirs + ' 個方向'); return o;
  }
  function gear(S, id, add) { var G = F.gear; if (id) { var l = C.econ.gear(S, id); add('設備等級', l + ' 級，時間是原本的 ' + pct(G.fx[l - 1])); } else add('設備升級', G.fx.slice(1).map(function (x, i) { return (i + 2) + ' 級時間變成 ' + pct(x) + '（店鋪 ' + G.lv[i] + ' 級）'; }).join('、')); }
  /* ---------- 前置條件和運作檢查：[有沒有問題(1＝沒有), 說明]。只提醒，不會禁止購買 ---------- */
  function hand(S, t, doing) { // 有沒有員工會做這件事、今天有沒有上班
    var J = Object.keys(C.job).filter(function (j) { return t.some(function (x) { return C.job[j].can.indexOf(x) >= 0; }); }), L = C.staff.list(S).filter(function (w) { return J.indexOf(w.k) >= 0 && t.some(function (x) { return C.job[w.k].can.indexOf(x) >= 0 && !(w.off && w.off[x]); }); }), N = J.map(function (j) { return C.job[j].name; }).join('或');
    return !L.length ? [0, '沒有可以' + doing + '的員工（' + N + '），要自己做'] : L.some(C.staff.on) ? [1, L.filter(C.staff.on)[0].name + '可以' + doing] : [0, L[0].name + '會' + doing + '，但是今天沒有上班'];
  }
  function needs(S, k, id, room) {
    var f = C.fu[k], r = f && f.role, o = [], n, L, s, has = function (x) { return S.items.some(function (i) { return C.fu[i.k].role === x; }); }, add = function (a, b) { o.push([a ? 1 : 0, b]); }; if (!f) return o;
    if (id) { C.grid.check(S).err.concat(C.grid.check(S).warn).forEach(function (e) { if (e.ids.indexOf(id) >= 0) add(0, e.t); }); if (!o.length && r && r !== 'chair') add(1, '位置正確，走得到'); } else if (room === false) add(0, '這一層現在沒有放得下的空位');
    if (r === 'oven' || r === 'bar' || r === 'stove') o.push(hand(S, [r], '操作')); else if (r === 'register') o.push(hand(S, ['pay'], '結帳'));
    else if (r === 'table') { if (id) { n = C.grid.seats(S).filter(function (c) { var t = C.grid.tableOf(S, c); return t && t.id === id; }).length; add(n, n ? '有 ' + n + ' 個座位可以用' : '旁邊還沒有面對桌子的椅子，客人不能坐'); } else { n = Object.keys(S.bag.fu).reduce(function (a, c) { return a + (C.fu[c] && C.fu[c].role === 'chair' ? S.bag.fu[c] : 0); }, 0); add(n, n ? '背包裡有 ' + n + ' 張椅子可以搭配' : '要另外準備椅子，客人才能坐'); } o.push(hand(S, ['serve'], '送餐')); }
    else if (r === 'chair') { if (!id) add(has('table'), has('table') ? '要正對著桌子才算座位' : '店裡還沒有桌子'); else if (!o.length) add(1, '正對著桌子，可以坐'); }
    else if (f.shelf) { L = Object.keys(C.goods).filter(function (g) { return f.shelf.take.indexOf(C.goods[g].type) >= 0; }); n = L.filter(function (g) { return C.goods[g].lv <= S.lv; }); s = id && C.shop.sh(S, id); if (!n.length) add(0, '店鋪 ' + Math.min.apply(null, L.map(function (g) { return C.goods[g].lv; })) + ' 級才有這一類商品可以賣'); else if (s && !s.set.some(Boolean)) add(0, '還沒有設定要賣的商品，完成建造後點貨架設定'); else if (!s || !s.on.some(Boolean)) { s = n.some(function (g) { return C.shop.have(S, g); }); add(s, s ? '倉庫裡有可以賣的商品' : '倉庫裡沒有這一類商品，要先進貨或製作'); } else add(1, '架上有商品'); o.push(hand(S, ['fill'], '補貨')); }
    else if (r === 'wc') { add(has('basin'), has('basin') ? '店裡有洗手台' : '店裡沒有洗手台，客人不會洗手'); o.push(hand(S, ['clean'], '打掃')); } else if (r === 'basin' || k === 'wc-rack') { add(has('wc'), has('wc') ? '店裡有洗手間' : '店裡沒有洗手間，現在用不到'); if (r === 'basin') o.push(hand(S, ['clean'], '打掃')); } else if (k === 'pantry') o.push(hand(S, ['fill'], '補貨'));
    return o;
  }
  /* ---------- 搜尋：名稱、分類、說明都找，空格隔開的字全部要符合；名稱符合的排前面 ---------- */
  function find(q) {
    var W = q.toLowerCase().split(/\s+/).filter(Boolean), L = []; if (!W.length) return L; Object.keys(T).forEach(function (k, i) { var f = get(k), c, n, a; if (!f || f.cat === 'fix') return; c = C.skin[k] ? 'skin' : C.build.group(k); n = f.name.toLowerCase(); a = n + ' ' + C.build.tabs[c] + ' ' + (SUB[c] || []).filter(function (s) { return s[0] === T[k][0]; }).map(function (s) { return s[1]; }).join() + ' ' + T[k][1]; if (W.every(function (w) { return a.toLowerCase().indexOf(w) >= 0; })) L.push([W.every(function (w) { return n.indexOf(w) >= 0; }) ? 0 : 1, i, k]); });
    return L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  C.catalog = { needs: needs, find: find, SUB: SUB, T: T, get: get, sub: sub, subs: subs, list: list, keys: keys, rows: rows, dishes: dishes, text: function (k) { return T[k] ? T[k][1] : ''; } };
})();
